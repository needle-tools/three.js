import { HalfFloatType, LinearMipmapLinearFilter, RGBAFormat } from 'three';
import { KTX2Loader } from '../../../../examples/jsm/loaders/KTX2Loader.js';

export default QUnit.module( 'Addons > Loaders > KTX2Loader', () => {

	QUnit.test( 'uncompressed 2D HDR transcode preserves the half-float mip chain', assert => {

		const mipmaps = [
			{ data: new Uint16Array( 16 ), width: 2, height: 2 },
			{ data: new Uint16Array( 4 ), width: 1, height: 1 }
		];
		const texture = new KTX2Loader()._createTextureFrom( {
			type: 'transcode',
			data: { faces: [ { mipmaps } ], width: 2, height: 2, format: RGBAFormat, type: HalfFloatType, dfdFlags: 0 }
		}, { faceCount: 1, layerCount: 0, dataFormatDescriptor: [ { colorPrimaries: 0 } ] } );

		assert.true( texture.isDataTexture === true, 'Raw pixels use the data texture upload path' );
		assert.strictEqual( texture.image.data, mipmaps[ 0 ].data );
		assert.strictEqual( texture.mipmaps, mipmaps );
		assert.strictEqual( texture.type, HalfFloatType );
		assert.strictEqual( texture.minFilter, LinearMipmapLinearFilter );
		assert.false( texture.generateMipmaps );

	} );

} );
