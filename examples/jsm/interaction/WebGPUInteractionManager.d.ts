import { Camera, Scene, WebGLRenderer } from "three";
import { WebGPURenderer } from "three/webgpu";
import { InteractionManager } from "three/examples/jsm/interaction/InteractionManager.js";

export class WebGPUInteractionManager extends InteractionManager {
    connect(renderer: WebGPURenderer | WebGLRenderer, camera: Camera, scene?: Scene): this;
}
