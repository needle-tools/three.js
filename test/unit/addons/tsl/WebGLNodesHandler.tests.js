import {
	AmbientLight,
	BoxGeometry,
	Material,
	Mesh,
	PerspectiveCamera,
	PointLight,
	Scene,
	WebGLRenderer,
} from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { WebGLNodesHandler } from '../../../../examples/jsm/tsl/WebGLNodesHandler.js';

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'TSL', () => {

		QUnit.module( 'WebGLNodesHandler', () => {

			QUnit.test( 'precompiles and draws with the legacy material hooks installed', async ( assert ) => {

				const { onBuild, onBeforeRender } = Material.prototype;
				const renderer = new WebGLRenderer();
				const material = new MeshBasicNodeMaterial( { color: 0x00ff00 } );
				const geometry = new BoxGeometry();

				try {

					await import( '../../../../examples/jsm/renderers/webgl-legacy/nodes/WebGLNodes.js' );
					renderer.setNodesHandler( new WebGLNodesHandler() );
					renderer.debug.onShaderError = () => assert.true( false, 'Shader compilation failed' );
					renderer.setSize( 16, 16, false );

					const scene = new Scene();
					const camera = new PerspectiveCamera();
					camera.position.z = 2;
					scene.add( new Mesh( geometry, material ) );
					await renderer.compileAsync( scene, camera );
					renderer.render( scene, camera );

					const gl = renderer.getContext();
					const pixel = new Uint8Array( 4 );
					gl.readPixels( 8, 8, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel );
					assert.deepEqual( Array.from( pixel ), [ 0, 255, 0, 255 ], 'The node shader draws the green box.' );

				} finally {

					Material.prototype.onBuild = onBuild;
					Material.prototype.onBeforeRender = onBeforeRender;
					geometry.dispose();
					material.dispose();
					renderer.dispose();

				}

			} );

			QUnit.test( 'nested render lifecycle', ( assert ) => {

				const handler = new WebGLNodesHandler();
				handler.setRenderer( {
					extensions: {},
					getContext: () => ( {} ),
				} );
				assert.strictEqual( handler.nodeFrame.renderer, handler.renderer, 'initializes the renderer proxy' );

				const scene = new Scene();
				const outerCamera = new PerspectiveCamera();
				const nestedCamera = new PerspectiveCamera();
				const outerLight = new AmbientLight();
				const nestedLight = new PointLight();

				handler.renderStart( scene, outerCamera );
				handler.updateLights( [ outerLight ] );
				handler.renderStart( scene, nestedCamera );
				handler.updateLights( [ nestedLight ] );
				handler.renderEnd();

				const sceneContext = handler.renderStack[ 0 ].sceneContext;
				assert.deepEqual( sceneContext.lightsNode.getLights(), [ outerLight ], 'restores lights for the outer render' );
				assert.strictEqual( handler.nodeFrame.camera, outerCamera, 'restores the outer camera' );

				handler.renderEnd();
				assert.strictEqual( handler.renderStack.length, 0, 'balances the render stack' );

			} );

		} );

	} );

} );
