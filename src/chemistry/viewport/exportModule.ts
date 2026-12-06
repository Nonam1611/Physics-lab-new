import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { OBJExporter } from 'three/examples/jsm/exporters/OBJExporter.js';
import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js';
import type { MolecularSceneDocument } from '../types';

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function sanitizeFileBase(name: string): string {
  return (
    name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/gi, '_')
      .replace(/^_+|_+$/g, '') || 'molecule_scene'
  );
}

export async function exportViewportPng(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  fileBase: string
): Promise<void> {
  renderer.render(scene, camera);
  const blob = await new Promise<Blob | null>((resolve) => {
    renderer.domElement.toBlob((b) => resolve(b), 'image/png');
  });
  if (!blob) throw new Error('Không thể chụp ảnh PNG từ WebGL canvas.');
  triggerDownload(blob, `${sanitizeFileBase(fileBase)}.png`);
}

export function serializeGroupToGlbBuffer(modelGroup: THREE.Group): Promise<ArrayBuffer> {
  const exporter = new GLTFExporter();
  return new Promise<ArrayBuffer>((resolve, reject) => {
    exporter.parse(
      modelGroup,
      (result) => {
        if (result instanceof ArrayBuffer) {
          resolve(result);
        } else {
          const json = JSON.stringify(result);
          resolve(new TextEncoder().encode(json).buffer);
        }
      },
      (err) => reject(err instanceof Error ? err : new Error(String(err))),
      { binary: true, onlyVisible: true }
    );
  });
}

export async function exportGroupGlb(modelGroup: THREE.Group, fileBase: string): Promise<number> {
  const buf = await serializeGroupToGlbBuffer(modelGroup);
  triggerDownload(
    new Blob([buf], { type: 'model/gltf-binary' }),
    `${sanitizeFileBase(fileBase)}.glb`
  );
  return buf.byteLength;
}

export function serializeGroupToObjString(modelGroup: THREE.Group): string {
  const exporter = new OBJExporter();
  return exporter.parse(modelGroup);
}

export function exportGroupObj(modelGroup: THREE.Group, fileBase: string): number {
  const objText = serializeGroupToObjString(modelGroup);
  const blob = new Blob([objText], { type: 'text/plain;charset=utf-8' });
  triggerDownload(blob, `${sanitizeFileBase(fileBase)}.obj`);
  return blob.size;
}

export function serializeGroupToStlBuffer(modelGroup: THREE.Group): ArrayBuffer {
  const exporter = new STLExporter();
  const res = exporter.parse(modelGroup, { binary: true });
  if (res instanceof DataView) {
    return res.buffer.slice(res.byteOffset, res.byteOffset + res.byteLength);
  }
  return new TextEncoder().encode(String(res)).buffer;
}

export function exportGroupStl(modelGroup: THREE.Group, fileBase: string): number {
  const buf = serializeGroupToStlBuffer(modelGroup);
  triggerDownload(
    new Blob([buf], { type: 'application/octet-stream' }),
    `${sanitizeFileBase(fileBase)}.stl`
  );
  return buf.byteLength;
}

export function exportSceneJson(sceneDoc: MolecularSceneDocument, fileBase: string): number {
  const json = JSON.stringify(sceneDoc, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  triggerDownload(blob, `${sanitizeFileBase(fileBase)}.scene.json`);
  return blob.size;
}
