import {
	Matrix4,
	Raycaster,
	Vector2,
	Vector3
} from 'three';

const _pixelToLocal = new Matrix4();
const _mvp = new Matrix4();
const _viewport = new Matrix4();
const _raycaster = new Raycaster();
const _origin = new Vector3();
const _direction = new Vector3();
const _inverseWorld = new Matrix4();
const _pixelBasis = new Matrix4();
const _hits = [];
const _points = [ new Vector3(), new Vector3(), new Vector3() ];
const _pixels = [ new Vector2(), new Vector2(), new Vector2() ];
const legacyProperties = [ 'position', 'left', 'top', 'transform-origin', 'transform' ];

function getVisibleFace( mesh, camera ) {

	const geometry = mesh.geometry;
	if ( ! geometry.boundingBox ) geometry.computeBoundingBox();
	const bounds = geometry.boundingBox;
	bounds.getCenter( _origin );
	_inverseWorld.copy( mesh.matrixWorld ).invert();
	if ( camera.isOrthographicCamera ) {

		camera.getWorldDirection( _direction ).negate().transformDirection( _inverseWorld );

	} else {

		_direction.setFromMatrixPosition( camera.matrixWorld ).applyMatrix4( _inverseWorld ).sub( _origin );

	}
	const side = Math.sign( _direction.z );
	if ( side === 0 ) return null;
	_origin.z = side > 0 ? bounds.max.z + 1 : bounds.min.z - 1;
	_raycaster.layers.mask = camera.layers.mask;
	_raycaster.set( _origin.applyMatrix4( mesh.matrixWorld ), _direction.set( 0, 0, - side ).transformDirection( mesh.matrixWorld ) );
	_hits.length = 0;
	// Only the flat front or rear can represent one native DOM rectangle.
	const face = _raycaster.intersectObject( mesh, false, _hits )[ 0 ]?.face;
	return face && Math.abs( face.normal.z ) > 0.999 ? face : null;

}

function getFaceTransform( mesh, face, texture, width, height ) {

	const uv = mesh.geometry.getAttribute( texture.channel ? 'uv' + texture.channel : 'uv' );
	if ( ! uv ) return false;

	if ( texture.matrixAutoUpdate ) texture.updateMatrix();
	for ( const [ i, index ] of [ face.a, face.b, face.c ].entries() ) {

		mesh.getVertexPosition( index, _points[ i ] );
		const p = _pixels[ i ].fromBufferAttribute( uv, index ).applyMatrix3( texture.matrix );
		p.set( p.x * width, ( texture.flipY ? 1 - p.y : p.y ) * height );

	}

	const [ a, b, c ] = _points;
	const [ p, q, r ] = _pixels;
	b.sub( a );
	c.sub( a );
	q.sub( p );
	r.sub( p );
	// Map source pixels through the hit triangle's UV basis into mesh-local space.
	_pixelBasis.set( q.x, r.x, 0, p.x, q.y, r.y, 0, p.y, 0, 0, 1, 0, 0, 0, 0, 1 );
	if ( _pixelBasis.determinant() === 0 ) return false;
	_pixelToLocal.set( b.x, c.x, 0, a.x, b.y, c.y, 0, a.y, b.z, c.z, 1, a.z, 0, 0, 0, 1 );
	_pixelToLocal.multiply( _pixelBasis.invert() );
	return true;

}

/**
 * Manages interaction for 3D objects independently of the scene graph.
 *
 * Aligns an {@link HTMLTexture}'s native hit region with its mesh's flat front
 * or rear face. The browser dispatches input directly to the live element.
 *
 * ```js
 * const interactions = new InteractionManager();
 * interactions.connect( renderer, camera );
 *
 * // Objects live anywhere in the scene graph
 * scene.add( mesh );
 *
 * // Register for interaction separately
 * interactions.add( mesh );
 *
 * // In the animation loop
 * interactions.update();
 * ```
 * @three_import import { InteractionManager } from 'three/addons/interaction/InteractionManager.js';
 */
class InteractionManager {

	constructor() {

		/**
		 * The registered interactive objects.
		 *
		 * @type {Array<Object3D>}
		 */
		this.objects = [];

		/**
		 * The canvas element.
		 *
		 * @type {?HTMLCanvasElement}
		 * @default null
		 */
		this.element = null;

		/**
		 * The camera used for computing the element transforms.
		 *
		 * @type {?Camera}
		 * @default null
		 */
		this.camera = null;

		this._cachedCssW = - 1;
		this._cachedCssH = - 1;
		this._activeElements = new Set();
		this._legacyStyles = new Map();

	}

	/**
	 * Adds one or more objects to the manager.
	 *
	 * @param {...Object3D} objects - The objects to add.
	 * @return {this}
	 */
	add( ...objects ) {

		for ( const object of objects ) {

			if ( this.objects.indexOf( object ) === - 1 ) {

				this.objects.push( object );

			}

		}

		return this;

	}

	/**
	 * Removes one or more objects from the manager.
	 *
	 * @param {...Object3D} objects - The objects to remove.
	 * @return {this}
	 */
	remove( ...objects ) {

		for ( const object of objects ) {

			const index = this.objects.indexOf( object );

			if ( index !== - 1 ) {

				this.objects.splice( index, 1 );

			}

		}

		return this;

	}

	/**
	 * Stores the renderer and camera needed for computing element transforms.
	 *
	 * @param {(WebGPURenderer|WebGLRenderer)} renderer - The renderer.
	 * @param {Camera} camera - The camera.
	 */
	connect( renderer, camera ) {

		if ( this.element && this.element !== renderer.domElement ) this.disconnect();
		this.camera = camera;
		this.element = renderer.domElement;

	}

	/**
	 * Updates the element transforms for all registered objects.
	 * Call this once per frame in the animation loop.
	 */
	update() {

		const canvas = this.element;
		const camera = this.camera;

		if ( canvas === null || camera === null ) return;

		// Viewport: NDC (-1,1) to canvas CSS pixels, Y flipped.
		// Using CSS pixels (clientWidth/clientHeight) so the resulting matrix
		// can be applied directly as a CSS transform without DPR conversion.

		const cssW = canvas.clientWidth;
		const cssH = canvas.clientHeight;

		if ( cssW !== this._cachedCssW || cssH !== this._cachedCssH ) {

			_viewport.set(
				cssW / 2, 0, 0, cssW / 2,
				0, - cssH / 2, 0, cssH / 2,
				0, 0, 1, 0,
				0, 0, 0, 1
			);

			this._cachedCssW = cssW;
			this._cachedCssH = cssH;

		}

		const inactive = this._activeElements;
		this._activeElements = new Set();
		for ( const object of this.objects ) {

			if ( ! object.isMesh || ! object.visible || ! camera.layers.test( object.layers ) ) continue;
			const face = getVisibleFace( object, camera );
			if ( ! face ) continue;
			const material = Array.isArray( object.material ) ? object.material[ face.materialIndex ] : object.material;
			const texture = material?.visible && material.map;

			if ( ! texture || ! texture.isHTMLTexture ) continue;

			const element = texture.image;

			if ( ! element ) continue;

			const elemW = element.offsetWidth;
			const elemH = element.offsetHeight;
			if ( elemW === 0 || elemH === 0 ) continue;

			if ( ! getFaceTransform( object, face, texture, elemW, elemH ) ) continue;

			// Model-View-Projection

			_mvp.multiplyMatrices( camera.projectionMatrix, camera.matrixWorldInverse );
			_mvp.multiply( object.matrixWorld );
			_mvp.multiply( _pixelToLocal );

			// Apply viewport

			_mvp.premultiply( _viewport );

			if ( canvas.updateElementGeometry ) {

				if ( ! texture._hasPaint || element.closest( 'canvas' ) !== canvas ) continue;
				canvas.updateElementGeometry( element, { canvasTransform: new DOMMatrix( _mvp.elements ) } );

			} else {

				if ( ! this._legacyStyles.has( element ) ) {

					this._legacyStyles.set( element, legacyProperties.map( key =>
						[ key, element.style.getPropertyValue( key ), element.style.getPropertyPriority( key ) ] ) );

				}
				element.style.position = 'absolute';
				element.style.left = '0';
				element.style.top = '0';
				element.style.transformOrigin = '0 0';
				element.style.transform = 'matrix3d(' + _mvp.elements.join( ',' ) + ')';

			}
			inactive.delete( element );
			this._activeElements.add( element );

		}

		for ( const element of inactive ) {

			this._clearElement( element );

		}

	}

	_clearElement( element ) {

		if ( element.hasAttribute( 'drawable' ) && element.closest( 'canvas' ) === this.element ) {

			this.element.clearElementGeometry?.( element );

		}
		const styles = this._legacyStyles.get( element );
		if ( styles ) {

			for ( const [ key, value, priority ] of styles ) element.style.setProperty( key, value, priority );
			this._legacyStyles.delete( element );

		}

	}

	/**
	 * Disconnects this manager, clearing the renderer and camera references.
	 */
	disconnect() {

		for ( const element of this._activeElements ) {

			this._clearElement( element );

		}
		this._activeElements.clear();
		this.camera = null;
		this.element = null;
		this._cachedCssW = - 1;
		this._cachedCssH = - 1;

	}

}

export { InteractionManager };
