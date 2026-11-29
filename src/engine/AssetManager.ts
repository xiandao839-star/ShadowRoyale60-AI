import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { autoDebug } from '../game/autoDebug';
import { FighterClassId } from '../game/types';

export interface LoadedGLBAsset {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  bounds: THREE.Box3;
  size: THREE.Vector3;
}

export type CharAssetKey = 'knight' | 'barbarian' | 'rogue' | 'ranger' | 'mage';

export const CHAR_MODEL_PATHS: Record<FighterClassId, string> = {
  sword: '/models/Knight.glb',
  greatsword: '/models/Barbarian.glb',
  assassin: '/models/Rogue.glb',
  spear: '/models/Knight.glb',
  archer: '/models/Ranger.glb',
  tangmen: '/models/Rogue.glb',
  monk: '/models/Mage.glb',
};

export const WEAPON_MODEL_PATHS: Record<FighterClassId, string> = {
  sword: '/models/weapons/Sword.glb',
  greatsword: '/models/weapons/Greatsword.glb',
  assassin: '/models/weapons/Dagger.glb',
  spear: '/models/weapons/Spear.glb',
  archer: '/models/weapons/Bow.glb',
  tangmen: '/models/weapons/Dagger.glb',
  monk: '/models/weapons/Staff.glb',
};

export const ENV_MODEL_PATHS = {
  pineSnow: '/models/env/pine_snow.glb',
  bamboo: '/models/env/bamboo.glb',
  stoneBridge: '/models/env/stone_bridge.glb',
  pagoda: '/models/env/pagoda.glb',
  desertRuin: '/models/env/desert_ruin.glb',
  rock: '/models/env/rock.glb',
  chest: '/models/env/chest.glb',
} as const;

class AssetManagerImpl {
  private loader = new GLTFLoader();
  private cache = new Map<string, LoadedGLBAsset>();
  private inflight = new Map<string, Promise<LoadedGLBAsset | null>>();

  public loadGLB(path: string): Promise<LoadedGLBAsset | null> {
    const cached = this.cache.get(path);
    if (cached) return Promise.resolve(cached);

    const pending = this.inflight.get(path);
    if (pending) return pending;

    const p = new Promise<LoadedGLBAsset | null>((resolve) => {
      let settled = false;
      const timeoutId = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        this.inflight.delete(path);
        autoDebug.recordAssetError(path, 'Timeout > 18s loading GLB');
        resolve(null);
      }, 18000);

      this.loader.load(
        path,
        (gltf) => {
          if (settled) return;
          settled = true;
          clearTimeout(timeoutId);

          const scene = gltf.scene;
          scene.updateMatrixWorld(true);
          scene.traverse((obj) => {
            const mesh = obj as THREE.Mesh;
            if (mesh.isMesh) {
              mesh.castShadow = true;
              mesh.receiveShadow = true;
              if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) {
                mesh.frustumCulled = false;
              }
            }
          });

          const bounds = new THREE.Box3().setFromObject(scene);
          const size = new THREE.Vector3();
          bounds.getSize(size);
          if (!isFinite(size.y) || size.y < 0.001) {
            size.set(1, 1.8, 1);
          }

          const entry: LoadedGLBAsset = {
            scene,
            animations: gltf.animations || [],
            bounds,
            size,
          };
          this.cache.set(path, entry);
          this.inflight.delete(path);
          resolve(entry);
        },
        undefined,
        (err) => {
          if (settled) return;
          settled = true;
          clearTimeout(timeoutId);
          this.inflight.delete(path);
          autoDebug.recordAssetError(path, err instanceof Error ? err.message : String(err));
          resolve(null);
        }
      );
    });

    this.inflight.set(path, p);
    return p;
  }

  public preloadAll(): void {
    const paths = new Set<string>([
      ...Object.values(CHAR_MODEL_PATHS),
      ...Object.values(WEAPON_MODEL_PATHS),
      ...Object.values(ENV_MODEL_PATHS),
    ]);
    for (const p of paths) {
      void this.loadGLB(p);
    }
  }

  public getCached(path: string): LoadedGLBAsset | null {
    return this.cache.get(path) ?? null;
  }

  public cloneCharacter(classId: FighterClassId): {
    cloned: THREE.Group;
    asset: LoadedGLBAsset;
    charKey: CharAssetKey;
  } | null {
    const path = CHAR_MODEL_PATHS[classId];
    const asset = this.cache.get(path);
    if (!asset) return null;

    const cloned = SkeletonUtils.clone(asset.scene) as THREE.Group;
    cloned.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = true;
        if ((m as THREE.SkinnedMesh).isSkinnedMesh) {
          m.frustumCulled = false;
        }
      }
    });

    const charKey: CharAssetKey = path.includes('Barbarian')
      ? 'barbarian'
      : path.includes('Rogue')
        ? 'rogue'
        : path.includes('Ranger')
          ? 'ranger'
          : path.includes('Mage')
            ? 'mage'
            : 'knight';

    return { cloned, asset, charKey };
  }

  public cloneWeapon(classId: FighterClassId): { cloned: THREE.Group; asset: LoadedGLBAsset } | null {
    const path = WEAPON_MODEL_PATHS[classId];
    const asset = this.cache.get(path);
    if (!asset) return null;
    return { cloned: asset.scene.clone(true), asset };
  }
}

export const assetManager = new AssetManagerImpl();
