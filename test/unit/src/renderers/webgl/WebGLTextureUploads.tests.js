import WebGLTextureUtils from '../../../../../src/renderers/webgl-fallback/utils/WebGLTextureUtils.js';
import { CompressedTexture } from '../../../../../src/textures/CompressedTexture.js';
import { CompressedArrayTexture } from '../../../../../src/textures/CompressedArrayTexture.js';
import { HalfFloatType, RGBAFormat, RGBA_ETC2_EAC_Format, UnsignedByteType } from '../../../../../src/constants.js';

QUnit.module( 'WebGL fallback texture uploads', () => {

	for ( const blockCompressed of [ false, true ] ) {

		const format = blockCompressed ? RGBA_ETC2_EAC_Format : RGBAFormat;
		const type = blockCompressed ? UnsignedByteType : HalfFloatType;
		const label = blockCompressed ? 'ETC2' : 'decoded RGBA16F';

		QUnit.test( label + ' mip uploads, layer updates and CPU copies', assert => {

			const calls = [];
			const gl = { RGBA: 0x1908, HALF_FLOAT: 0x140b, TEXTURE_2D: 0x0de1, TEXTURE_2D_ARRAY: 0x8c1a };
			for ( const name of [ 'texSubImage2D', 'compressedTexSubImage2D', 'texSubImage3D', 'compressedTexSubImage3D' ] ) {

				gl[ name ] = ( ...args ) => calls.push( [ name, ...args ] );

			}

			const glFormat = blockCompressed ? 0x9278 : gl.RGBA;
			const glType = blockCompressed ? 0x1401 : gl.HALF_FLOAT;
			const gpuArgs = blockCompressed ? [ glFormat ] : [ glFormat, glType ];
			const upload = blockCompressed ? 'compressedTexSubImage' : 'texSubImage';
			const utils = Object.assign( Object.create( WebGLTextureUtils.prototype ), {
				gl, setTextureParameters() {},
				backend: {
					get: t => ( { textureGPU: {}, glTextureType: t.isArrayTexture ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D, glFormat, glType } ),
					has: () => false,
					state: { bindTexture() {}, unbindTexture() {}, pixelStorei() {}, getParameter: () => 0 }
				}
			} );
			const data = size => blockCompressed ? new Uint8Array( 16 ) : new Uint16Array( size * size * 4 );
			const levels = [ 4, 2 ].map( size => ( { width: size, height: size, data: data( size ) } ) );
			const texture = new CompressedTexture( levels, 4, 4, format, type );
			utils.updateTexture( texture, { image: texture.image } );
			assert.deepEqual( calls.splice( 0 ), levels.map( ( mip, i ) => [
				upload + '2D', gl.TEXTURE_2D, i, 0, 0, mip.width, mip.height, ...gpuArgs, mip.data
			] ), 'each mip uses its decoded format and type' );
			utils.copyTextureToTexture( texture, texture.clone() );
			assert.deepEqual( calls.shift(), [ upload + '2D', gl.TEXTURE_2D, 0, 0, 0, 4, 4, ...gpuArgs, levels[ 0 ].data ] );

			const layer = levels[ 0 ].data;
			const both = new layer.constructor( layer.length * 2 );
			both.fill( 1, layer.length );
			const array = new CompressedArrayTexture( [ { width: 4, height: 4, data: both } ], 4, 4, 2, format, type );
			utils.updateTexture( array, { image: array.image } );
			assert.deepEqual( calls.shift(), [ upload + '3D', gl.TEXTURE_2D_ARRAY, 0, 0, 0, 0, 4, 4, 2, ...gpuArgs, both ] );
			array.addLayerUpdate( 1 );
			utils.updateTexture( array, { image: array.image } );
			assert.deepEqual( calls.shift(), [ upload + '3D', gl.TEXTURE_2D_ARRAY, 0, 0, 0, 1, 4, 4, 1, ...gpuArgs, both.subarray( layer.length ) ] );
			assert.strictEqual( array.layerUpdates.size, 0 );

		} );

	}

} );
