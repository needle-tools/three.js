import { RepeatWrapping, MirroredRepeatWrapping } from 'three';
import { getInteractionTexture } from './HTMLTextureBinding.js';
import { InteractionManager } from './InteractionManager.js';

const canvasEvents = [ 'pointermove', 'pointerdown', 'pointerup', 'pointercancel', 'pointerleave' ];
const frameEvents = [ 'pointermove', 'pointerdown', 'pointerup', 'pointercancel' ];
const stationaryMouseInterval = 1000 / 15;
let Picker;
let loadPicker;

function hasNodeMap( object ) {

	const check = material => material?.isNodeMaterial && getInteractionTexture( material )?.isHTMLTexture;
	return Array.isArray( object.material ) ? object.material.some( check ) : check( object.material );

}

function wrapCoordinate( value, mode ) {

	if ( value >= 0 && value <= 1 ) return [ value, 1 ];
	const tile = Math.floor( value );
	if ( mode === RepeatWrapping ) return [ value - tile, 1 ];
	if ( mode === MirroredRepeatWrapping ) return Math.abs( tile % 2 ) === 1 ? [ 1 - ( value - tile ), - 1 ] : [ value - tile, 1 ];
	return [ Math.max( 0, Math.min( 1, value ) ), 0 ];

}

// Invert the local screen-to-page derivative so the browser performs its own hit test.
function pageGeometry( hit, canvas, point ) {

	const { texture, uv, dx, dy } = hit;
	const element = texture.image;
	if ( ! texture._hasPaint || element?.closest( 'canvas' ) !== canvas ) return null;
	const width = element.offsetWidth, height = element.offsetHeight;
	const [ u, scaleU ] = wrapCoordinate( uv.x, texture.wrapS );
	const [ v, scaleV ] = wrapCoordinate( uv.y, texture.wrapT );
	const origin = uv.clone().set( u * width, ( texture.flipY ? 1 - v : v ) * height );
	const scale = uv.clone().set( scaleU * width, scaleV * height * ( texture.flipY ? - 1 : 1 ) );
	const alongX = dx.clone().multiply( scale ), alongY = dy.clone().multiply( scale );
	const rect = canvas.getBoundingClientRect();
	const view = canvas.ownerDocument.defaultView;
	const transform = new view.DOMMatrix( [ alongX.x, alongX.y, alongY.x, alongY.y, origin.x, origin.y ] ).inverse();
	if ( ! Number.isFinite( transform.a ) ) return null;
	transform.e += point.x - rect.left;
	transform.f += point.y - rect.top;
	const radiusX = Math.max( 1, Math.abs( alongX.x ) + Math.abs( alongY.x ) );
	const radiusY = Math.max( 1, Math.abs( alongX.y ) + Math.abs( alongY.y ) );
	return { canvasTransform: transform, canvasClip: {
		x: origin.x - radiusX, y: origin.y - radiusY, width: 2 * radiusX, height: 2 * radiusY
	} };

}

/**
 * Enables native mouse controls on shader-deformed meshes with HTML textures.
 * Connect with the scene so other visible meshes can occlude the page.
 *
 *     manager.connect( renderer, camera, scene ).add( mesh );
 *     // After rendering each frame:
 *     manager.update();
 *
 * A material map works automatically. For a custom UV graph, pass the same
 * texture sampling node to setHTMLTextureInteraction( material, sampler ).
 */
class WebGPUInteractionManager extends InteractionManager {

	connect( renderer, camera, scene ) {

		super.connect( renderer, camera );
		this.scene = scene;
		if ( this.renderer === renderer ) return this;
		this.renderer = renderer;
		this.listen = event => this._pointer( event );
		for ( const type of canvasEvents ) {

			this.element.addEventListener( type, this.listen, true );

		}
		return this;

	}

	_pointer( event ) {

		if ( event.pointerType !== 'mouse' ) return;
		if ( event.type === 'pointerleave' && event.target !== this.element ) return;
		if ( event.buttons ) {

			this.pressed = true;
			return;

		}
		this.pressed = false;
		if ( event.type === 'pointerleave' || event.type === 'pointercancel' ) {

			this.point = null;
			this._releaseHit();
			return;

		}
		let x = event.clientX, y = event.clientY;
		if ( event.currentTarget === this.frameDocument ) {

			const p = this.geometry.canvasTransform.transformPoint( { x: x + this.hitElement.clientLeft, y: y + this.hitElement.clientTop } );
			const rect = this.element.getBoundingClientRect();
			x = p.x + rect.left;
			y = p.y + rect.top;

		}
		if ( event.target === this.element && this.hitElement ) this._releaseHit();
		this.point = { x, y };
		this.dirty = true;

	}

	update() {

		if ( ! this.renderer?.backend?.isWebGPUBackend || ! this.element.updateElementGeometry || ! this.scene ||
			! this.objects.some( hasNodeMap ) ) {

			if ( this.picker ) {

				this._releaseHit();
				for ( const el of this.disabled?.keys() || [] ) this._enableTarget( el );
				this.picker.dispose();
				this.picker = null;

			}
			super.update();
			return;

		}
		if ( ! Picker ) {

			loadPicker ??= import( './HTMLTexturePicker.js' ).then( module => { Picker = module.HTMLTexturePicker; } );
			return;

		}
		if ( ! this.picker ) {

			for ( const element of this._activeElements ) this._clearElement( element );
			this._activeElements.clear();
			this.picker = new Picker( this.renderer );
			this.dirty = true;

		}
		this._syncTargets();
		if ( ! this.point || this.pending || this.pressed ) return;
		const now = performance.now();
		if ( ! this.dirty && now < this.nextHover ) return;
		this.nextHover = now + stationaryMouseInterval;
		this.dirty = false;
		const { picker, point, camera, scene } = this;
		const read = this.readFrame?.( scene, camera, point.x, point.y ) ?? picker.pick( scene, camera, point.x, point.y, this.refineHitRegion ? 16 : 0 );
		this.pending = read.then( hit => {

			if ( picker !== this.picker || ! this.point || camera !== this.camera || scene !== this.scene || this.pressed ) return;
			const geometry = hit && this.objects.includes( hit.object ) && pageGeometry( hit, this.element, point );
			if ( geometry ) this.refineHitRegion?.( hit, geometry );
			if ( point !== this.point ) {

				if ( ! geometry ) return;
				const rect = this.element.getBoundingClientRect();
				const current = geometry.canvasTransform.inverse().transformPoint( { x: this.point.x - rect.left, y: this.point.y - rect.top } );
				const clip = geometry.canvasClip;
				if ( current.x < clip.x || current.x >= clip.x + clip.width || current.y < clip.y || current.y >= clip.y + clip.height ) return;

			}
			const element = geometry && hit.texture.image;
			if ( this.hitElement !== element ) this._releaseHit();
			if ( ! element ) return;
			this.hitElement = element;
			this._enableTarget( element );
			this.geometry = geometry;
			this.element.updateElementGeometry( element, geometry );
			// Mouse events inside an embedded document do not bubble through the canvas.
			const doc = element.contentDocument;
			if ( this.frameDocument !== doc ) this._listenFrame( doc );

		} ).finally( () => { this.pending = null; } );

	}

	_syncTargets() {

		const targets = new Set();
		for ( const mesh of this.objects ) {

			const materials = Array.isArray( mesh.material ) ? mesh.material : [ mesh.material ];
			for ( const material of materials ) {

				const map = getInteractionTexture( material );
				if ( map?.isHTMLTexture && map.image ) targets.add( map.image );

			}

		}
		if ( this.hitElement && ! targets.has( this.hitElement ) ) this._releaseHit();
		for ( const element of this.disabled?.keys() || [] ) {

			if ( ! targets.has( element ) ) this._enableTarget( element );

		}
		for ( const element of targets ) {

			if ( element !== this.hitElement ) this._disableTarget( element );

		}

	}

	_disableTarget( element ) {

		this.disabled ??= new Map();
		if ( this.disabled.has( element ) ) return;
		// Keep the browser from reusing a previous mouse target while the GPU pick is pending.
		const style = element.style;
		this.disabled.set( element, [ style.getPropertyValue( 'pointer-events' ), style.getPropertyPriority( 'pointer-events' ) ] );
		style.setProperty( 'pointer-events', 'none', 'important' );

	}

	_enableTarget( element ) {

		const previous = this.disabled?.get( element );
		if ( ! previous ) return;
		element.style.setProperty( 'pointer-events', ...previous );
		this.disabled.delete( element );

	}

	_listenFrame( doc ) {

		for ( const type of frameEvents ) {

			this.frameDocument?.removeEventListener( type, this.listen, true );
			doc?.addEventListener( type, this.listen, true );

		}
		this.frameDocument = doc;

	}

	_releaseHit() {

		if ( this.hitElement?.closest( 'canvas' ) === this.element && this.hitElement?.hasAttribute( 'drawable' ) ) {

			this._disableTarget( this.hitElement );
			this.element.clearElementGeometry( this.hitElement );

		}
		this._listenFrame( null );
		this.hitElement = null;
		this.geometry = null;

	}

	disconnect() {

		this._releaseHit();
		for ( const type of canvasEvents ) {

			this.element?.removeEventListener( type, this.listen, true );

		}
		for ( const el of this.disabled?.keys() || [] ) this._enableTarget( el );
		this.picker?.dispose();
		this.picker = null;
		this.renderer = null;
		this.scene = null;
		this.point = null;
		this.pressed = false;
		super.disconnect();

	}

}

export { WebGPUInteractionManager };
