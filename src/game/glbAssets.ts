import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { autoDebug } from './autoDebug';
import { FighterClassId } from './types';

export interface LoadedGLB {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
}

const CLASS_MODEL_PATH: Record<FighterClassId, string> = {
  sword: '/models/Soldier.glb',
  assassin: '/models/Soldier.glb',
  greatsword: '/models/Soldier.glb',
  spear: '/models/Soldier.glb',
  archer: '/models/Soldier.glb',
  tangmen: '/models/Soldier.glb',
  monk: '/models/Soldier.glb',
};

const loader = new GLTFLoader();
const glbCache = new Map<string, LoadedGLB>();
const inflight = new Map<string, Promise<LoadedGLB | null>>();

export function loadGLB(path: string): Promise<LoadedGLB | null> {
  const cached = glbCache.get(path);
  if (cached) return Promise.resolve(cached);

  const pending = inflight.get(path);
  if (pending) return pending;

  const p = new Promise<LoadedGLB | null>((resolve) => {
    let settled = false;
    const timeoutId = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      inflight.delete(path);
      autoDebug.recordAssetError(path, 'Timeout > 15s loading GLB');
      resolve(null);
    }, 15000);

    loader.load(
      path,
      (gltf) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);
        const entry: LoadedGLB = {
          scene: gltf.scene,
          animations: gltf.animations || [],
        };
        entry.scene.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
          }
        });
        glbCache.set(path, entry);
        inflight.delete(path);
        resolve(entry);
      },
      undefined,
      (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);
        inflight.delete(path);
        autoDebug.recordAssetError(path, err instanceof Error ? err.message : String(err));
        resolve(null);
      }
    );
  });

  inflight.set(path, p);
  return p;
}

export function preloadAllGLBModels(): void {
  const paths = new Set<string>([
    ...Object.values(CLASS_MODEL_PATH),
    '/models/chest_gold.glb',
    '/models/torch_lit.glb',
    '/models/pillar.glb',
    '/models/Horse.glb',
  ]);
  for (const path of paths) {
    void loadGLB(path);
  }
}

export function getCachedCharacterGLB(
  classId: FighterClassId
): { cloned: THREE.Group; animations: THREE.AnimationClip[] } | null {
  const path = CLASS_MODEL_PATH[classId];
  const asset = glbCache.get(path);
  if (!asset) return null;
  const cloned = SkeletonUtils.clone(asset.scene) as THREE.Group;
  return { cloned, animations: asset.animations };
}

export function loadCharacterGLB(
  classId: FighterClassId
): Promise<{ cloned: THREE.Group; animations: THREE.AnimationClip[] } | null> {
  const path = CLASS_MODEL_PATH[classId];
  return loadGLB(path).then((asset) => {
    if (!asset) return null;
    const cloned = SkeletonUtils.clone(asset.scene) as THREE.Group;
    return { cloned, animations: asset.animations };
  });
}

export function loadPropGLB(path: string): Promise<THREE.Group | null> {
  return loadGLB(path).then((asset) => {
    if (!asset) return null;
    return asset.scene.clone(true);
  });
}
