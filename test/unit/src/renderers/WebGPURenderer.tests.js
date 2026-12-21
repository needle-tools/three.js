import { ArrayCamera, BoxGeometry, BufferGeometry, CubeUVReflectionMapping, DataTexture, LinearFilter, Matrix4, Mesh, MeshBasicNodeMaterial, MeshStandardNodeMaterial, PerspectiveCamera, RenderPipeline, Scene, Vector4, WebGPURenderer } from '../../../../src/Three.WebGPU.js';
import WGSLNodeBuilder from '../../../../src/renderers/webgpu/nodes/WGSLNodeBuilder.js';
import { Fn, float, mrt, output, pass, vec3, vec4, velocity } from '../../../../src/nodes/TSL.js';

QUnit.module( 'WebGPURenderer', () => {

	QUnit.test( 'WGSL builtin helpers have a stable declaration order', ( assert ) => {

		function build( methods ) {

			const builder = new WGSLNodeBuilder( null, { backend: {}, debug: { diagnostics: { keywords: false } } } );
			builder.setShaderStage( 'fragment' );
			builder.setBuildStage( 'generate' );

			for ( const [ method, type ] of methods ) builder.getMethod( method, type );

			return builder.getCodes( 'fragment' );

		}

		const methods = [ [ 'inverse', 'mat3' ], [ 'mod', 'float' ] ];
		const first = build( methods );
		assert.true( first.includes( 'tsl_inverse_mat3' ) );
		assert.strictEqual( first, build( methods.slice().reverse() ) );

	} );


	QUnit.test( 'WGSL generated function order is independent of cached include order', ( assert ) => {

		function build( reverse ) {

			const builder = new WGSLNodeBuilder( null, { backend: {}, debug: { diagnostics: { keywords: false } } } );
			const child = { name: 'fn490', isAutoNamedFunction: true, code: 'fn fn490( v : f32 ) -> f32 { return v * 0.5; }' };
			const outer = { name: 'fn491', isAutoNamedFunction: true, code: 'fn fn491( v : f32 ) -> f32 { return fn490( v ) + 0.2; }' };
			const separate = { name: 'fn492', isAutoNamedFunction: true, code: 'fn fn492( v : f32 ) -> f32 { return v + 0.1; }' };
			builder.codes.fragment = reverse ? [ separate, outer, child ] : [ child, outer, separate ];
			const flow = '@fragment fn main() -> @location(0) vec4f { return vec4f( fn491( fn492( 0.6 ) ) ); }';

			return builder._getStableWGSL( builder.getCodes( 'fragment' ) + flow, 'fragment' );

		}

		assert.strictEqual( build( true ), build( false ) );

	} );

	QUnit.test( 'WGSL function names are stable across unrelated TSL graph construction', async ( assert ) => {

		if ( ! navigator.gpu || ! await navigator.gpu.requestAdapter() ) {

			assert.true( true, 'WebGPU unavailable.' );
			return;

		}

		async function compile( extraFunctions ) {

			for ( let i = 0; i < extraFunctions; i ++ ) {

				Fn( ( [ value ] ) => value, { value: 'float', return: 'float' } );

			}

			const child = Fn( ( [ value ] ) => value.mul( 0.5 ), { value: 'float', return: 'float' } );
			const parent = Fn( ( [ value ] ) => child( value ).add( 0.2 ), { value: 'float', return: 'float' } );
			const named = Fn( ( [ value ] ) => parent( value ), 'float' ).setLayout( { name: 'fn123', type: 'float', inputs: [ { name: 'value', type: 'float' } ] } );
			const colliding = Fn( ( [ value ] ) => named( value ), 'float' ).setLayout( { name: 'tslFn0', type: 'float', inputs: [ { name: 'value', type: 'float' } ] } );
			const renderer = new WebGPURenderer();
			renderer.setSize( 16, 16 );
			await renderer.init();
			const scene = new Scene();
			const camera = new PerspectiveCamera();
			camera.position.z = 3;
			const geometry = new BoxGeometry();
			const material = new MeshBasicNodeMaterial();
			material.name = 'Stable TSL function names';
			material.colorNode = vec3( colliding( float( 0.6 ) ) );
			scene.add( new Mesh( geometry, material ) );
			const device = renderer.backend.device;
			const create = device.createShaderModule.bind( device );
			let fragment;
			device.createShaderModule = descriptor => {

				if ( descriptor.label === 'fragment_Stable TSL function names' ) fragment = descriptor.code;
				return create( descriptor );

			};
			try {

				device.pushErrorScope( 'validation' );
				await renderer.compileAsync( scene, camera );
				assert.strictEqual( await device.popErrorScope(), null, 'WGSL compiles without validation errors.' );
				return fragment;

			} finally {

				device.createShaderModule = create;
				geometry.dispose();
				material.dispose();
				renderer.dispose();

			}

		}

		const first = await compile( 0 );
		const second = await compile( 5 );
		assert.true( typeof first === 'string' && first.includes( 'fn fn123' ), 'Explicit function names are preserved.' );
		assert.true( first.includes( 'fn tslFn0' ) && first.includes( 'fn tslFn1' ), 'Explicit names in the generated namespace are reserved.' );
		assert.strictEqual( second, first, 'Generated WGSL is byte-identical.' );

	} );


	QUnit.test( 'offscreen pipeline compilation restores the live renderer target before yielding', async ( assert ) => {

		if ( ! navigator.gpu || ! await navigator.gpu.requestAdapter() ) {

			assert.true( true, 'WebGPU unavailable.' );
			return;

		}

		const renderer = new WebGPURenderer();
		renderer.setSize( 16, 16 );
		await renderer.init();
		const scene = new Scene(), camera = new PerspectiveCamera(), geometry = new BoxGeometry();
		const material = new MeshBasicNodeMaterial();
		material.name = 'Background MRT compilation';
		camera.position.z = 3;
		scene.add( new Mesh( geometry, material ) );
		const scenePass = pass( scene, camera, { samples: 0 } );
		scenePass.setMRT( mrt( { output, velocity } ) );
		scenePass.getTextureNode( 'velocity' );
		const device = renderer.backend.device;
		const originalCreate = device.createShaderModule.bind( device );
		let fragment;
		device.createShaderModule = descriptor => {

			if ( descriptor.label === 'fragment_Background MRT compilation' ) fragment = descriptor.code;
			return originalCreate( descriptor );

		};
		try {

			const compiling = scenePass.compileAsync( renderer, 1 );
			assert.strictEqual( renderer.getRenderTarget(), null, 'The visible canvas target is available immediately.' );
			assert.strictEqual( renderer.getMRT(), null, 'The live MRT configuration is restored before asynchronous node building.' );
			await compiling;
			assert.true( fragment?.includes( 'OutputType' ), 'The background pipeline still uses its captured MRT configuration.' );
			assert.strictEqual( renderer.getRenderTarget(), null );

		} finally {

			device.createShaderModule = originalCreate;
			scenePass.dispose();
			geometry.dispose();
			material.dispose();
			renderer.dispose();

		}

	} );

	QUnit.test( 'compileAsync resolves temporary materials and reports each completed material once', async ( assert ) => {

		if ( ! navigator.gpu || ! await navigator.gpu.requestAdapter() ) {

			assert.true( true, 'WebGPU unavailable.' );
			return;

		}

		const renderer = new WebGPURenderer();
		renderer.setSize( 16, 16 );
		await renderer.init();
		const scene = new Scene(), camera = new PerspectiveCamera(), geometry = new BoxGeometry();
		camera.position.z = 3;
		const full = new MeshBasicNodeMaterial(), preview = new MeshBasicNodeMaterial();
		full.name = 'Original material';
		preview.name = 'Temporary preview';
		preview.colorNode = vec3( 1, 0, 0 );
		const objects = [ new Mesh( geometry, full ), new Mesh( geometry, full ) ];
		scene.add( ...objects );
		const device = renderer.backend.device, create = device.createShaderModule.bind( device );
		const labels = [], ready = [];
		device.createShaderModule = descriptor => {

			labels.push( descriptor.label );
			return create( descriptor );

		};
		try {

			await renderer.compileAsync( scene, camera, null, null, 0, {
				resolveMaterial: material => material === full ? preview : material,
				onMaterialReady: material => ready.push( material )
			} );
			assert.true( labels.includes( 'fragment_Temporary preview' ) );
			assert.false( labels.includes( 'fragment_Original material' ) );
			assert.deepEqual( ready, [ preview ] );
			assert.true( objects.every( object => object.material === full ), 'Authored material references are unchanged.' );

		} finally {

			device.createShaderModule = create;
			full.dispose();
			preview.dispose();
			geometry.dispose();
			renderer.dispose();

		}

	} );

	QUnit.test( 'velocity retains the per-view projections of an array camera', async ( assert ) => {

		if ( ! navigator.gpu || ! await navigator.gpu.requestAdapter() ) {

			assert.true( true, 'WebGPU unavailable.' );
			return;

		}
		const renderer = new WebGPURenderer();
		const cameras = [ new PerspectiveCamera(), new PerspectiveCamera() ];
		for ( const [ index, camera ] of cameras.entries() ) {

			camera.position.z = 3;
			camera.viewport = new Vector4( index * 16, 0, 16, 16 );

		}
		const camera = new ArrayCamera( cameras );
		const scene = new Scene();
		const geometry = new BoxGeometry();
		const material = new MeshBasicNodeMaterial();
		material.name = 'Array camera velocity';
		scene.add( new Mesh( geometry, material ) );
		const scenePass = pass( scene, camera, { samples: 0 } );
		scenePass.setMRT( mrt( { output, velocity } ) );
		scenePass.getTextureNode( 'velocity' );
		renderer.setSize( 32, 16 );
		await renderer.init();
		const device = renderer.backend.device;
		const create = device.createShaderModule.bind( device );
		let fragment;
		device.createShaderModule = descriptor => {

			if ( descriptor.label === 'fragment_Array camera velocity' ) fragment = descriptor.code;
			return create( descriptor );

		};
		try {

			await scenePass.compileAsync( renderer );
			assert.true( fragment?.includes( 'cameraProjectionMatrices' ), 'The velocity shader uses the array of per-view projection matrices.' );

		} finally {

			device.createShaderModule = create;
			scenePass.dispose();
			geometry.dispose();
			material.dispose();
			renderer.dispose();

		}

	} );

	QUnit.test( 'a nested scene pass reuses its precompiled material with transient lighting and velocity', async ( assert ) => {

		if ( ! navigator.gpu || ! await navigator.gpu.requestAdapter() ) {

			assert.true( true, 'WebGPU unavailable.' );
			return;

		}
		const renderer = new WebGPURenderer();
		const camera = new PerspectiveCamera();
		camera.position.z = 3;
		const scene = new Scene();
		const geometry = new BoxGeometry();
		const material = new MeshStandardNodeMaterial();
		material.name = 'Startup material';
		const mesh = new Mesh( geometry, material );
		const otherMaterial = new MeshStandardNodeMaterial( { metalness: 1 } );
		otherMaterial.name = 'Second startup material';
		const parkedGeometry = new BufferGeometry();
		const otherMesh = new Mesh( parkedGeometry, otherMaterial );
		scene.add( mesh, otherMesh );
		const environment = new DataTexture( new Uint8Array( 336 * 256 * 4 ), 336, 256 );
		environment.mapping = CubeUVReflectionMapping;
		environment.minFilter = environment.magFilter = LinearFilter;
		environment.needsUpdate = true;
		const restore = () => { scene.environment = null; otherMesh.geometry = parkedGeometry; };
		scene.onBeforeRender = () => {

			scene.environment = environment;
			otherMesh.geometry = geometry;
			queueMicrotask( restore );

		};
		scene.onAfterRender = restore;
		const scenePass = pass( scene, camera, { samples: 0 } );
		scenePass.setMRT( mrt( { output, velocity } ) );
		scenePass.getTextureNode( 'velocity' );
		const pipeline = new RenderPipeline( renderer, scenePass.getTextureNode() );
		const builders = [];
		renderer.debug.onNodeBuilderCreated = builder => { if ( builder.object === mesh || builder.object === otherMesh ) builders.push( builder ); };
		renderer.setSize( 16, 16 );
		await renderer.init();
		try {

			await scenePass.compileAsync( renderer, 1 );
			assert.strictEqual( builders.length, 2, 'Two material graphs are built during precompilation.' );
			assert.true( builders.every( builder => builder.environmentNode?.value === environment ), 'Both graphs captured the same environment from the render hook.' );
			assert.true( builders.every( builder => builder.geometry === geometry ), 'Both graphs use the geometry active during the render hook.' );
			assert.strictEqual( scene.environment, null, 'The temporary scene environment was restored.' );
			const unjittered = new Matrix4().copy( camera.projectionMatrix );
			unjittered.elements[ 8 ] += 0.1;
			velocity.setProjectionMatrix( unjittered );
			pipeline.render();
			await renderer.backend.device.queue.onSubmittedWorkDone();
			assert.strictEqual( builders.length, 2, 'The nested render reuses the precompiled node graphs.' );
			assert.true( velocity.currentProjectionMatrix?.value.equals( unjittered ), 'The velocity uniform follows the active projection.' );
			assert.strictEqual( scene.environment, null, 'The rendered scene restored the temporary environment.' );

		} finally {

			velocity.setProjectionMatrix( null );
			pipeline.dispose();
			scenePass.dispose();
			geometry.dispose();
			material.dispose();
			otherMaterial.dispose();
			parkedGeometry.dispose();
			environment.dispose();
			renderer.dispose();

		}

	} );

	QUnit.test( 'compileAsync overlaps bounded pipeline creation and waits for completion', async ( assert ) => {

		if ( ! navigator.gpu || ! await navigator.gpu.requestAdapter() ) {

			assert.true( true, 'WebGPU unavailable.' );
			return;

		}

		const renderer = new WebGPURenderer();
		const scene = new Scene();
		const camera = new PerspectiveCamera();
		const geometry = new BoxGeometry();
		const materials = [];
		camera.position.z = 5;
		for ( let i = 0; i < 5; i ++ ) {

			const material = new MeshBasicNodeMaterial();
			material.colorNode = vec4( i / 5, 0, 0, 1 );
			materials.push( material );
			scene.add( new Mesh( geometry, material ) );

		}

		await renderer.init();
		const device = renderer.backend.device;
		const create = device.createRenderPipelineAsync.bind( device );
		const pop = device.popErrorScope.bind( device );
		let started = 0, popped = 0, progress = 0;
		let release, releaseFirst, reachedLimit, reachedFifth;
		const gate = new Promise( resolve => { release = resolve; } );
		const firstGate = new Promise( resolve => { releaseFirst = resolve; } );
		const limit = new Promise( resolve => { reachedLimit = resolve; } );
		const fifth = new Promise( resolve => { reachedFifth = resolve; } );
		device.popErrorScope = () => { popped ++; return pop(); };
		device.createRenderPipelineAsync = descriptor => {

			started ++;
			const pipeline = create( descriptor );
			if ( started === 4 ) reachedLimit();
			if ( started === 5 ) reachedFifth();
			return Promise.all( [ pipeline, started === 1 ? firstGate : gate ] ).then( ( [ result ] ) => result );

		};

		const compilation = renderer.compileAsync( scene, camera, null, event => { progress = event.loaded; } );
		let secondCompilation;
		try {

			await Promise.race( [ limit, new Promise( resolve => setTimeout( resolve, 2000 ) ) ] );
			await new Promise( resolve => setTimeout( resolve, 0 ) );
			assert.strictEqual( started, 4, 'Four independent pipelines are submitted before the first completes.' );
			assert.strictEqual( popped, started, 'Each validation scope is popped before yielding.' );
			assert.strictEqual( progress, 0, 'Progress waits for the pipeline.' );
			let secondFinished = false;
			secondCompilation = renderer.compileAsync( scene.children[ 0 ], camera, scene ).then( () => { secondFinished = true; } );
			await new Promise( resolve => setTimeout( resolve, 100 ) );
			assert.false( secondFinished, 'A second compilation waits for the cached pending pipeline.' );
			releaseFirst();
			await Promise.race( [ fifth, new Promise( resolve => setTimeout( resolve, 2000 ) ) ] );
			assert.strictEqual( started, 5, 'The next pipeline starts when the first slot is free.' );

		} finally {

			releaseFirst();
			release();
			await compilation;
			await secondCompilation;
			device.createRenderPipelineAsync = create;
			device.popErrorScope = pop;
			assert.strictEqual( started, 5, 'Every distinct pipeline was compiled.' );
			assert.strictEqual( progress, 5, 'All render objects completed.' );
			for ( const material of materials ) material.dispose();
			geometry.dispose();
			renderer.dispose();

		}

	} );

} );
