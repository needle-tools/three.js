import {
	FloatType, Matrix4, NearestFilter, NoBlending, RenderTarget, RendererUtils, Vector2
} from 'three/webgpu';
import { Fn, modelViewProjection, outputStruct, texture, uniform, uv, vec4 } from 'three/tsl';
import { getHTMLTextureSampler, getInteractionTexture } from './HTMLTextureBinding.js';

/** Reads the visible mesh, material UV and UV gradient at a canvas CSS pixel. */
class HTMLTexturePicker {

	constructor( renderer ) {

		this.renderer = renderer;
		this.target = new RenderTarget( 1, 1, {
			count: 2, type: FloatType, minFilter: NearestFilter, magFilter: NearestFilter
		} );
		this.crop = uniform( new Matrix4() );
		this.materials = new Map();

	}

	_getMaterial( material ) {

		const sampler = getHTMLTextureSampler( material );
		const map = getInteractionTexture( material );
		if ( map?.isHTMLTexture && map.matrixAutoUpdate ) map.updateMatrix();
		const cached = this.materials.get( material );
		if ( cached && cached.version === material.version && cached.map === map && cached.channel === map?.channel &&
			cached.sampler === sampler && cached.uvNode === sampler?.uvNode && cached.updateMatrix === sampler?.updateMatrix &&
			cached.position === material.positionNode && cached.vertex === material.vertexNode ) {

			return cached.pick;

		}

		cached?.release();
		const source = this.renderer.library.fromMaterial( material );
		if ( ! source ) throw new Error( 'HTMLTexturePicker: Unsupported material ' + material.type );
		const pick = source.clone();
		let coords = null;
		if ( map?.isHTMLTexture ) {

			const sample = sampler ?? texture( map );
			coords = Fn( builder => {

				const context = builder.context;
				const explicit = context.forceUVContext && context.getUV ? null : sample.uvNode;
				return explicit ?? context.getUV?.( sample, builder ) ?? uv( map.channel );

			} )();
			if ( sample.updateMatrix ) coords = sample.getTransformedUV( coords );

		}
		const objectId = uniform( 0 ).onObjectUpdate( ( { object } ) => object.id + 1 );
		const values = outputStruct(
			coords ? vec4( coords, objectId, material.id ) : vec4( 0 ),
			coords ? vec4( coords.dFdx(), coords.dFdy().negate() ) : vec4( 0 )
		);

		pick.vertexNode = this.crop.mul( source.vertexNode || modelViewProjection );
		pick.blending = NoBlending;
		pick.fog = false;
		if ( source.fragmentNode ) {

			pick.fragmentNode = values.bypass( source.fragmentNode );

		} else {

			pick.mrtNode = values;

		}

		const release = () => {

			material.removeEventListener( 'dispose', release );
			this.materials.delete( material );
			pick.dispose();

		};
		material.addEventListener( 'dispose', release );
		this.materials.set( material, {
			version: material.version, map, channel: map?.channel, sampler, uvNode: sampler?.uvNode,
			updateMatrix: sampler?.updateMatrix, position: material.positionNode, vertex: material.vertexNode, pick, release
		} );
		return pick;

	}

	async pick( scene, camera, clientX, clientY, radius = 0 ) {

		const renderer = this.renderer;
		const rect = renderer.domElement.getBoundingClientRect();
		const x = clientX - rect.left, y = clientY - rect.top;
		if ( x < 0 || y < 0 || x >= rect.width || y >= rect.height ) return null;

		// Crop after the original vertex shader, keeping its camera and GPU deformation.
		const size = 2 * radius + 1;
		this.target.setSize( size, size );
		this.crop.value.set( rect.width / size, 0, 0, ( rect.width - 2 * x ) / size,
			0, rect.height / size, 0, ( 2 * y - rect.height ) / size, 0, 0, 1, 0, 0, 0, 0, 1 );
		const state = RendererUtils.resetRendererAndSceneState( renderer, scene );
		let pixels;
		try {

			renderer.setRenderTarget( this.target );
			renderer.setRenderObjectFunction( ( object, world, view, geometry, material, group, lights, clipping, pass ) => {

				renderer.renderObject( object, world, view, geometry, this._getMaterial( material ), group, lights, clipping, pass );

			} );
			renderer.clear();
			renderer.render( scene, camera );
			pixels = Promise.all( [
				renderer.readRenderTargetPixelsAsync( this.target, 0, 0, size, size, 0 ),
				renderer.readRenderTargetPixelsAsync( this.target, radius, radius, 1, 1, 1 )
			] );

		} finally {

			RendererUtils.restoreRendererAndSceneState( renderer, scene, state );

		}

		const [ samples, [ ux, vx, uy, vy ] ] = await pixels;
		const stride = radius ? ( samples.length - size * 4 ) / ( size - 1 ) : 4;
		const center = radius * stride + radius * 4;
		const [ u, v, id, materialId ] = samples.subarray( center, center + 4 );
		const object = id && scene.getObjectById( id - 1 );
		if ( ! object ) return null;
		const material = Array.isArray( object.material ) ? object.material.find( item => item.id === materialId ) : object.material;
		const map = getInteractionTexture( material );
		if ( material?.id !== materialId || ! map?.isHTMLTexture ) return null;
		const neighborhood = radius ? { radius, scaleX: 1, scaleY: 1, offsetX: 0, offsetY: 0, sample( ox, oy, value ) {
			if ( Math.abs( ox ) > radius || Math.abs( oy ) > radius || x + ox < 0 || y + oy < 0 || x + ox >= rect.width || y + oy >= rect.height ) return false;
			const i = center + oy * stride + ox * 4;
			if ( samples[ i + 2 ] !== id || samples[ i + 3 ] !== materialId ) return false;
			value.set( samples[ i ], samples[ i + 1 ] );
			return true;
		} } : undefined;
		return { object, texture: map, uv: new Vector2( u, v ), dx: new Vector2( ux, vx ), dy: new Vector2( uy, vy ), neighborhood };

	}

	dispose() {

		for ( const entry of this.materials.values() ) entry.release();
		this.target.dispose();

	}

}

export { HTMLTexturePicker };
