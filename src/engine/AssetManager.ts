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

export type CharAssetKey = 'char_1' | 'char_2' | 'char_3' | 'char_4';

export const CHAR_MODEL_PATHS: Record<FighterClassId, string> = {
  sword: '/models/chars/char_1.glb',      // Sketchfab 3DRT Fantasy Warrior
  greatsword: '/models/chars/char_1.glb', // Sketchfab 3DRT Fantasy Warrior
  archer: '/models/chars/char_2.glb',     // Sketchfab Fire Emblem Takumi Archer
  tangmen: '/models/chars/char_2.glb',    // Sketchfab Fire Emblem Takumi Archer
  assassin: '/models/chars/char_3.glb',   // Three.js Soldier (full Mixamo Idle/Run/Walk)
  spear: '/models/chars/char_3.glb',      // Three.js Soldier
  monk: '/models/chars/char_4.glb',       // Khronos CesiumMan
};

export const WEAPON_MODEL_PATHS: Record<FighterClassId, string> = {
  sword: '/models/weapons/sword.glb',           // Sketchfab Katana
  greatsword: '/models/weapons/greatsword.glb', // Sketchfab Great Sword of Frozen Night
  spear: '/models/weapons/spear.glb',           // Sketchfab Glaive
  archer: '/models/weapons/bow.glb',            // KayKit Crossbow/Bow
  monk: '/models/weapons/staff.glb',            // Sketchfab Stylized Wood Staff
  tangmen: '/models/weapons/staff.glb',         // Sketchfab Stylized Wood Staff
  assassin: '/models/weapons/sword.glb',        // Sketchfab Katana (scaled sleek)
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

    const charKey: CharAssetKey = path.includes('char_1')
      ? 'char_1'
      : path.includes('char_2')
        ? 'char_2'
        : path.includes('char_4')
          ? 'char_4'
          : 'char_3';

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
