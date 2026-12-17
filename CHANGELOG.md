# Changelog

All notable changes to this package will be documented in this file.

The format is based on [Keep a Changelog](http://keepachangelog.com/en/1.0.0/)
and this project adheres to [Semantic Versioning](http://semver.org/spec/v2.0.0.html).

## 0.186.3-alpha – 2026-12-17 – Interactive HTML on 3D meshes

### Added

- Render native `HTMLTexture` content with `WebGPURenderer`, its WebGL fallback, and `WebGLRenderer`. Put interactive HTML controls directly on a mesh.
- Use `WebGPUInteractionManager` to pick native HTML controls on GPU-deformed meshes and decals that override UVs.

### Changed

- Use the page’s CSS cursor by default in `OrbitControls` (upstream #35347).
- Return a `DataTexture` from `KTX2Loader` when a 2D texture transcodes to uncompressed pixels.

### Fixed

- Keep native HTML textures paintable between WebGPU frames and size them from available browser paint records.
- Keep native HTML hit regions aligned with the visible texture as the pointer moves.
- Restore `OrbitControls` zoom after pointer capture crosses native HTML controls.
- Fix uploads and copies of decoded RGBA mipmaps in the WebGL fallback.
- Fix screen-space reflection shader compilation and missed reflection hits on hardware WebGL2.
- Fix `WebGLRenderer` material compilation when the legacy `onBuild` hook is absent.
- Preserve shaders built by the active WebGL nodes handler when the legacy node hook is installed.

## [0.186.2-alpha.2] – 2026-11-21
- Fix node materials on WebGLRenderer drawing nothing once many are alive: uniform blocks now reuse binding points instead of each holding one until disposed (upstream #34669).

## [0.186.2-alpha.1] – 2026-11-21
- Fix TSL expressions shared by several conditional blocks reading an unassigned value: r186 cached the expression inside the first block that used it (upstream #34531).

## [0.186.2-alpha.0] – 2026-11-09
- Base the Needle package on upstream three.js 0.186.1, retaining CubeUV PMREM support for existing FastHDR environments.
- Carry Needle controls, exporter extensions, WebGL node materials, USD Preview Surface, Disney principled and bounded volumes.
- Include MaterialX editable uniforms, nodegraph implementations, geometry properties, texture defaults and color-space fixes.
- Include Gaussian Float32 SH/HDR inputs, projection, opacity-aware tails and GPU resource disposal fixes.
- Clamp TRAA border reads and backport framebuffer texture cloning and storage-buffer disposal fixes.

## [0.185.2-alpha.8] – 2026-11-03
- Keep cloned framebuffer texture dimensions independent, fixing WebGPU transmission copies after preview and capture resizes (upstream #34636).
- Fix `viewportSafeUV()` using zero coordinates when its optional UV input is omitted.
- Integrate the MaterialX loader with nodegraph implementations, TSL resolvers, editable uniforms, USD Preview Surface, Disney principled and bounded volumes.
- Preserve the rendered object argument in material `onBeforeRender` callbacks.

## [0.185.2-alpha.7] – 2026-10-26
- fix WebGPU material `onBeforeRender` receiving the material instead of the rendered object

## [0.185.2-alpha.6] – 2026-10-05
- add `MaterialXLoader.setNodeResolver()` so a host can build nodes of its own node library (e.g. the three.js TSL nodes)
- add `MaterialXLoader.setLibrary()`: inputs a document leaves out take their nodedef defaults, including `defaultgeomprop` geometry such as `position` or `normal`
- add `MaterialXLoader.setValuesAsUniforms()` to expose every authored value as a uniform; uniforms are keyed and named by input path, so they no longer collide
- fix noise, fractal and Worley noise nodes always using the float variant; vector and color outputs now get one channel per component
- fix shader inputs being read by node name instead of input name
- fix matrix44 `creatematrix`, which built a mat3 and produced invalid shaders
- fix float, vector2 and color3 images converting the texture's vec4 instead of reading its first channels

## [0.185.2-alpha.5] – 2026-09-09
- fix disposed WebGL renderers being retained by the shared DFG lookup texture; each renderer now owns and disposes its texture while sharing the pixel data
- fix FBXLoader embedded texture loading in web workers

## [0.185.2-alpha.3] – 2026-08-13
- fix WebGL node-material precompilation when meshes receive shadows
- update node-material program caching when the scene environment changes

## [0.185.2-alpha.2] – 2026-08-12
- fix WebGL node-material compilation through `WebGLRenderer.compile()` and `compileAsync()`
- reuse WebGLRenderer scene analysis for node materials and preserve nested render state

## [0.185.1] – 2026-07-07
- update to r185 (rebased onto upstream release 0.185.1)
- rebased all needle patches from r183
- removed FBXLoader missing-rotation-curves patch (r185 handles partial rotation curves upstream via `synchronizeCurve`)
- kept WebGLNodeBuilder / WebGLNodes group (still needed for node materials on the WebGLRenderer; candidate for future removal)

## [0.183.0] – 2026-03-29
- update to r183
- rebased all needle patches from r169
- removed GLTFLoaderAnimationPointer (no longer needed)
- removed KTX2 patches (r183 includes all upstream KTX2 improvements)
- removed Camera scale fix (r183 includes upstream #32805)
- removed WebXRManager layers check (r183 already has supportsGlBinding)
- removed DEVTOOLS AnimationMixer/Loaders (r183 includes upstream #32616)

## [0.169.16] – 2026-02-05
- fix: Camera scale affecting lighting

## [0.169.15] – 2026-02-19
- add: beforeRenderListPush callback for WebGLRenderLists
- fix: onBeforeRenderlist nullcheck

## [0.169.14] – 2026-02-16
- add: prebuild script to update REVISION constant

## [0.169.13] – 2026-02-14
- add: material force refresh uniforms flag

## [0.169.12] – 2026-01-27
- fix: OBJLoader mtlfile path safety checks

## [0.169.11] – 2025-08-28
- add: GLTFLoaderAnimationPointer back in for Needle Engine backwards compatibility

## [0.169.10] – 2025-08-27
- remove: GLTFLoaderAnimationPointer, the code has been moved to `@needle-tools/three-animation-pointer`

## [0.169.9] – 2025-08-20
- update KTX2Loader for .ktx2 PMREM loading
- update KTX2Exporter

## [0.169.7] – 2025-08-04
- fix: handling of endMovement event in OrbitControls when damping is disabled
- fix: GLTFExporter was not handling color morph targets

## [0.169.6] – 2025-08-04
- fix: some checks inside OrbitControls were using direct floating point comparisons, now using `EPSILON` for checks
- add: add `endDamping` event to OrbitControls
- add: warning for edge topology in FBXLoader

## [0.169.5] – 2025-02-21
- fix: FBXLoader didn't handle invalid material indices so far
- add: FBXLoader now exposes `getFbxTree()` for debugging and validation
- add: GLTFLoader now exposes `json` and `jsonErrorData` for debugging and validation

## [0.169.4] – 2025-01-22
- fix: backport WebXRManager layers support check

## [0.169.3] – 2025-01-10
- feat: OrbitControls smooth zoom to cursor

## [0.169.1] – 2024-10-17
- update to 169

## [0.166.1] – 2024-07-01
- update to 166
- feat: log which three.js versions collide on the window object when multiple versions are imported
- feat: ability to retarget animations loaded with GLTFLoader

## [0.162.12] - 2024-12-20
- fix: OBJLoader `blob:` URL fix

## [0.162.11] - 2024-12-20
- feat: OBJLoader `load` function now automatically loads mtl files

## [0.162.3] - 2024-05-06
- feat: GLTFExporter: add OffscreenCanvas to list of supported image types

## [0.162.2] - 2024-04-02
- add: BatchedMesh addUpdateRanges (#27981)
- fix: BatchedMesh error caused by InterleavedBuffers

## [0.162.1] - 2024-03-05
- fix: restore pointer capture on OrbitControls
- fix: audio.pause causing exceptions when internal buffer has been released
- feat: better log for multiple three.js revisions being imported

## [0.160.3] - 2024-02-06
- fix: OrbitControls `pointerup` event not received in some cases

## [0.154.3] - 2023-08-03
- add: KHR_animation_pointer support to resolve morphTargets on Group (multi-material skinned mesh with blendshapes)

## [0.154.2] - 2023-07-29
- fix GLTFLoader loadAnimation refactor (#26477)
- fix KHR_animation_pointer not working with SkinnedMesh

## [0.154.0] - 2023-07-10
- update to 154

## [0.153.0] - 2023-06-22
- update to 153

## [0.146.10] - 2023-06-06
- fix OrbitControls: turn off mouse wheel damping when enableDamping is off

## [0.146.9] - 2023-05-29
- fix GLTFLoader: memory leak caused by KHR_animation_pointer extension

## [0.146.8] - 2023-04-28
- fix USDZExporter: fix export where object names are only a number

## [0.146.7] - 2023-04-06
- fix USDZExporter: wrong variable name in warning log

## [0.146.6] - 2023-03-24
- change USDZExporter: pass writer into onAfterHierarchy callback, move onAfterHierarchy callback after scene hierarchy write
- fix USDZExporter: fix exception when trying to process render targets
- fix WebXRManager: Correctly update the user camera when it has a parent with a non-identity transform.

## [0.146.5] - 2023-01-20
- feat: add mipmap bias
- change: default mipmap bias set to -0.5

## [0.146.4] - 2023-01-18
- fix: property binding should not fall back to root node on incorrect path names
- change: OrbitControls disabling pointerCapture, causing mouse events to be captured

## [0.146.3] - 2023-01-12
- change: define loadAnimation loop variables outside of if statement to avoid react-scripts bundling error

## [0.146.2] - 2022-12-08
- change: USDZExporter ensure names dont contain umlaute
- change: USDZExporter dont print complete log when not in debug mode

## [0.145.4] - 2022-11-09
- feat: USDZExporter add uv2 support, make sure TextureTransform is only written when needed, use uv2 for occlusion
- fix: USDZExporter don't export opacity if model is opaque, leads to incorrect rendering effects
- change: USDZExporter simplify st / st2 access
- change: PMREM generator hack, don't re-use generator since it still caused issues with reflection probes

## [0.145.2] - 2022-10-28
- fix: allow passing GLTFLoader parameters into OculusHandModel/XRHandMeshModel

## [0.145.1] - 2022-10-26
- PMREM generator hack for reflection probe bug causing false textures being generated for certain skybox sizes (256)
