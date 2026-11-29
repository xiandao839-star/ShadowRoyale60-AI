import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { autoDebug } from './autoDebug';
import { FighterClassId } from './types';

export interface LoadedGLB {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
}

export type CharacterModelType = 'soldier' | 'michelle' | 'cesium';

const CLASS_MODEL_PATH: Record<FighterClassId, string> = {
  sword: '/models/chars/Soldier.glb',
  greatsword: '/models/chars/Soldier.glb',
  spear: '/models/chars/CesiumMan.glb',
  monk: '/models/chars/CesiumMan.glb',
  assassin: '/models/chars/Michelle.glb',
  archer: '/models/chars/Michelle.glb',
  tangmen: '/models/chars/Michelle.glb',
};

const WEAPON_MODEL_PATH: Record<FighterClassId, string> = {
  sword: '/models/weapons/Sword.glb',
  greatsword: '/models/weapons/Greatsword.glb',
  spear: '/models/weapons/Spear.glb',
  archer: '/models/weapons/Bow.glb',
  monk: '/models/weapons/Staff.glb',
  tangmen: '/models/weapons/Staff.glb',
  assassin: '/models/weapons/Dagger.glb',
};

export const ENV_MODEL_PATHS = {
  bridge: '/models/env/Bridge_Stone.glb',
  chest: '/models/env/Chest.glb',
  desertRuins: '/models/env/Desert_Ruins.glb',
  mountainGreen: '/models/env/Mountain_Green.glb',
  mountainSnow: '/models/env/Mountain_Snow.glb',
  pagodaHouse: '/models/env/Pagoda_House.glb',
  pineSnow: '/models/env/PineTree_Snow.glb',
  rockDesert: '/models/env/Rock_Desert.glb',
  rockMoss: '/models/env/Rock_Moss.glb',
  treeForest: '/models/env/Tree_Forest.glb',
  watchTower: '/models/env/WatchTower.glb',
} as const;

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
    ...Object.values(WEAPON_MODEL_PATH),
    ...Object.values(ENV_MODEL_PATHS),
  ]);
  for (const path of paths) {
    void loadGLB(path);
  }
}

export function getCachedCharacterGLB(
  classId: FighterClassId
): { cloned: THREE.Group; animations: THREE.AnimationClip[]; modelType: CharacterModelType } | null {
  const path = CLASS_MODEL_PATH[classId];
  const asset = glbCache.get(path);
  if (!asset) return null;

  const modelType: CharacterModelType = path.includes('Michelle')
    ? 'michelle'
    : path.includes('CesiumMan')
      ? 'cesium'
      : 'soldier';

  // Michelle uses identical Mixamo bone names (`mixamorig:...`) as Soldier.glb!
  // Share Soldier.glb's smooth Idle/Walk/Run clips onto Michelle once Soldier is cached.
  let animations = asset.animations;
  if (modelType === 'michelle') {
    const soldier = glbCache.get('/models/chars/Soldier.glb');
    if (soldier && soldier.animations.length > 0) {
      animations = soldier.animations;
    }
  }

  const cloned = SkeletonUtils.clone(asset.scene) as THREE.Group;
  return { cloned, animations, modelType };
}

export function getCachedWeaponGLB(classId: FighterClassId): THREE.Group | null {
  const path = WEAPON_MODEL_PATH[classId];
  const asset = glbCache.get(path);
  if (!asset) return null;
  return asset.scene.clone(true);
}

export function loadPropGLB(path: string): Promise<THREE.Group | null> {
  return loadGLB(path).then((asset) => {
    if (!asset) return null;
    return asset.scene.clone(true);
  });
}
