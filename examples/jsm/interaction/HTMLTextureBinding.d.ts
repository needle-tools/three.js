import type { Material, Texture } from "three";
import type { NodeMaterial, TextureNode } from "three/webgpu";

export function setHTMLTextureInteraction(material: NodeMaterial, sampler: TextureNode | null): void;
export function getHTMLTextureSampler(material: Material): TextureNode | undefined;
export function getInteractionTexture(material: Material): Texture | null | undefined;
