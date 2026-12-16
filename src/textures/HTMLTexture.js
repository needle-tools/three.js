import { LinearFilter } from '../constants.js';
import { Texture } from './Texture.js';

const mounts = new WeakMap();

function moveElement( parent, element, before = null ) {

	if ( parent.moveBefore && element.parentNode && parent.ownerDocument === element.ownerDocument && parent.isConnected === element.isConnected ) {

		parent.moveBefore( element, before );

	} else {

		parent.insertBefore( element, before );

	}

}

/**
 * Creates a texture from an HTML element.
 *
 * This is almost the same as the base texture class, except that it sets {@link Texture#needsUpdate}
 * to `true` immediately and listens for the parent canvas's paint events to trigger updates.
 *
 * @augments Texture
 */
class HTMLTexture extends Texture {

	/**
	 * Constructs a new texture.
	 *
	 * @param {HTMLElement} [element] - The HTML element.
	 * @param {number} [mapping=Texture.DEFAULT_MAPPING] - The texture mapping.
	 * @param {number} [wrapS=ClampToEdgeWrapping] - The wrapS value.
	 * @param {number} [wrapT=ClampToEdgeWrapping] - The wrapT value.
	 * @param {number} [magFilter=LinearFilter] - The mag filter value.
	 * @param {number} [minFilter=LinearFilter] - The min filter value.
	 * @param {number} [format=RGBAFormat] - The texture format.
	 * @param {number} [type=UnsignedByteType] - The texture type.
	 * @param {number} [anisotropy=Texture.DEFAULT_ANISOTROPY] - The anisotropy value.
	 */
	constructor( element, mapping, wrapS, wrapT, magFilter, minFilter = LinearFilter, format, type, anisotropy ) {

		super( element, mapping, wrapS, wrapT, magFilter, minFilter, format, type, anisotropy );

		/**
		 * This flag can be used for type testing.
		 *
		 * @type {boolean}
		 * @readonly
		 * @default true
		 */
		this.isHTMLTexture = true;
		this.viewport = null;
		this.pixelDensity = 1;
		this.generateMipmaps = false;

		this.needsUpdate = true;

		this._canvas = null;
		this._element = null;
		this._hasPaint = false;
		this._paintImage = null;
		this._width = 1;
		this._height = 1;
		this._onPaint = ( event ) => {

			const canvas = this._canvas;
			if ( event.changedElements && ! event.changedElements.includes( this.image ) && ! this._checkExistingPaint ) return;
			this._checkExistingPaint = false;

			let size;
			try {

				size = canvas.getElementImageDefaultSize?.( this.image );

			} catch ( error ) {

				// An eligible drawable can still be waiting for its first paint record.
				if ( error.name !== 'InvalidStateError' || canvas.getAttribute( 'content' ) !== 'drawable' ||
					! this.image.hasAttribute( 'drawable' ) || this.image.closest( 'canvas' ) !== canvas ) throw error;
				this._hasPaint = false;
				return;

			}
			const width = Math.ceil( ( size ? size.width : this.image.offsetWidth ) * this.pixelDensity );
			const height = Math.ceil( ( size ? size.height : this.image.offsetHeight ) * this.pixelDensity );

			this._width = width;
			this._height = height;

			this._hasPaint = width > 0 && height > 0;
			// WebGPU can upload between paints, after the live record has been discarded.
			const paintImage = this._capturePaint && this._hasPaint ? canvas.captureElementImage( this.image ) : null;
			this._paintImage?.close();
			this._paintImage = paintImage;
			this.needsUpdate = true;

		};

	}

	_attach( canvas, capturePaint = false ) {

		if ( canvas.ownerDocument !== this.image.ownerDocument ) throw new Error( 'HTMLTexture needs an element in the renderer document. Use the iframe for a whole embedded page.' );
		if ( this._canvas === canvas && this._element === this.image && this.image.closest( 'canvas' ) === canvas ) return;

		if ( typeof canvas.requestPaint !== 'function' ) throw new Error( 'HTMLTexture requires HTML-in-Canvas support.' );

		this._detach();
		const element = this.image;
		let mount = mounts.get( element );
		if ( mount && mount.canvas !== canvas ) throw new Error( 'HTMLTexture source is already mounted in another canvas.' );
		if ( mount && ( mount.viewport?.width !== this.viewport?.width || mount.viewport?.height !== this.viewport?.height ) ) {

			throw new Error( 'Textures sharing a live HTML element must use the same layout dimensions.' );

		}
		if ( ! mount ) {

			mount = { canvas, parent: element.parentNode, next: element.nextSibling, drawable: element.hasAttribute( 'drawable' ), users: 0 };
			mount.viewport = this.viewport;
			if ( this.viewport ) {

				mount.styles = [ 'width', 'height' ].map( key => [ key, element.style.getPropertyValue( key ), element.style.getPropertyPriority( key ) ] );
				for ( const [ key ] of mount.styles ) element.style.setProperty( key, this.viewport[ key ] + 'px', 'important' );

			}
			const alreadyMounted = typeof canvas.getElementImageDefaultSize === 'function' ? element.closest( 'canvas' ) === canvas : element.parentNode === canvas;
			if ( ! alreadyMounted ) moveElement( canvas, element );
			mounts.set( element, mount );

		}

		mount.users ++;
		this._element = element;
		this._canvas = canvas;
		this._hasPaint = false;
		this._capturePaint = capturePaint && typeof canvas.captureElementImage === 'function';
		// A second texture can bind an already-painted element without changing it.
		this._checkExistingPaint = element.hasAttribute( 'drawable' ) || typeof canvas.getElementImageDefaultSize !== 'function';

		if ( typeof canvas.getElementImageDefaultSize === 'function' ) {

			canvas.setAttribute( 'content', 'drawable' );
			this.image.setAttribute( 'drawable', '' );

		} else {

			canvas.setAttribute( 'layoutsubtree', 'true' );

		}

		canvas.addEventListener( 'paint', this._onPaint );
		canvas.requestPaint();

	}

	_detach() {

		const element = this._element;
		if ( ! element ) return;
		this._canvas?.removeEventListener( 'paint', this._onPaint );
		const mount = mounts.get( element );
		if ( -- mount.users === 0 ) {

			mounts.delete( element );
			for ( const [ key, value, priority ] of mount.styles || [] ) element.style.setProperty( key, value, priority );
			if ( ! mount.drawable ) element.removeAttribute( 'drawable' );
			if ( element.parentNode === mount.canvas && mount.parent !== mount.canvas ) {

				if ( mount.parent ) moveElement( mount.parent, element, mount.next?.parentNode === mount.parent ? mount.next : null );
				else element.remove();

			}

		}

		this._element = null;
		this._canvas = null;
		this._hasPaint = false;
		this._paintImage?.close();
		this._paintImage = null;

	}

	dispose() {

		this._detach();
		super.dispose();

	}

}

export { HTMLTexture };
