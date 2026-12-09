import type { Camera, Mesh, Scene, Texture, Vector2 } from 'three';
import type { WebGPURenderer } from 'three/webgpu';

export class HTMLTexturePicker {
    constructor(renderer: WebGPURenderer);
    pick(scene: Scene, camera: Camera, clientX: number, clientY: number, radius?: number): Promise<{
        object: Mesh;
        texture: Texture;
        uv: Vector2;
        dx: Vector2;
        dy: Vector2;
        neighborhood?: {radius: number; scaleX: number; scaleY: number; offsetX: number; offsetY: number; sample(x: number, y: number, value: Vector2): boolean};
    } | null>;
    dispose(): void;
}
