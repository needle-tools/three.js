import { Camera, Scene, WebGLRenderer } from "three";
import { WebGPURenderer } from "three/webgpu";
import { InteractionManager } from "three/examples/jsm/interaction/InteractionManager.js";
import type { HTMLTexturePicker } from "./HTMLTexturePicker.js";

export class WebGPUInteractionManager extends InteractionManager {
    readFrame?: (...args: Parameters<HTMLTexturePicker['pick']>) => ReturnType<HTMLTexturePicker['pick']> | undefined;
    refineHitRegion?: (hit: NonNullable<Awaited<ReturnType<HTMLTexturePicker['pick']>>>, geometry: {
        canvasTransform: DOMMatrix; canvasClip: {x: number; y: number; width: number; height: number};
    }) => void;
    connect(renderer: WebGPURenderer | WebGLRenderer, camera: Camera, scene?: Scene): this;
}
