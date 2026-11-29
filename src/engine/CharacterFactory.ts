import * as THREE from 'three';
import { RARITY_CONFIGS } from '../game/constants';
import { Fighter, FighterClassId } from '../game/types';
import { assetManager, CharAssetKey } from './AssetManager';

const TARGET_CHAR_HEIGHT = 104;

let clonesThisFrame = 0;
export function resetFrameCloneBudget(): void {
  clonesThisFrame = 0;
}

type AnimKey =
  | 'idle'
  | 'run'
  | 'walk'
  | 'attack1h'
  | 'attack2h'
  | 'shoot'
  | 'dodge'
  | 'block'
  | 'hit'
  | 'death';

export interface FighterRig3D {
  root: THREE.Group;
  modelHolder: THREE.Group;
  mixer: THREE.AnimationMixer | null;
  actions: Partial<Record<AnimKey, THREE.AnimationAction>>;
  currentAnim: AnimKey | null;
  rightArmBone: THREE.Object3D | null;
  handSlotR: THREE.Object3D | null;
  charKey: CharAssetKey;
  handWorldScale: number;
  weaponPivot: THREE.Group;
  weaponMeshes: Partial<Record<FighterClassId, THREE.Group>>;
  displayedWeaponClass: FighterClassId | null;
  shadowDisc: THREE.Mesh;
  auraRing: THREE.Mesh;
  focusRing: THREE.Mesh;
  parryArc: THREE.Mesh;
  hyperRing: THREE.Mesh;
  kimChungDome: THREE.Mesh;
  mixerAccumDt: number;
  classId: FighterClassId;
  glbAttached: boolean;
}

function createBaguaRuneTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(64, 64, 54, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 2;
  ctx.setLineDash([9, 7]);
  ctx.beginPath();
  ctx.arc(64, 64, 42, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(64 + Math.cos(a) * 44, 64 + Math.sin(a) * 44);
    ctx.lineTo(64 + Math.cos(a) * 56, 64 + Math.sin(a) * 56);
    ctx.stroke();
  }
  return new THREE.CanvasTexture(c);
}

function createSoftShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(2, 6, 23, 0.58)');
  grad.addColorStop(0.55, 'rgba(2, 6, 23, 0.24)');
  grad.addColorStop(1, 'rgba(2, 6, 23, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

const RUNE_TEX = createBaguaRuneTexture();
const SHADOW_TEX = createSoftShadowTexture();

export const ELEMENTAL_GLOW: Record<FighterClassId, number> = {
  sword: 0x38bdf8,
  assassin: 0xc026d3,
  greatsword: 0xff5500,
  spear: 0x0ea5e9,
  archer: 0x10b981,
  tangmen: 0xec4899,
  monk: 0xfacc15,
};

const GEO = {
  shadowDisc: new THREE.PlaneGeometry(82, 82),
  auraRing: new THREE.PlaneGeometry(104, 104),
  focusRing: new THREE.RingGeometry(52, 60, 32),
  parryArc: new THREE.TorusGeometry(50, 4.2, 8, 24, Math.PI * 0.9),
  hyperRing: new THREE.TorusGeometry(48, 3.8, 8, 24),
  kimChungDome: new THREE.SphereGeometry(62, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.65),
};

function findBoneByPatterns(root: THREE.Object3D, patterns: RegExp[]): THREE.Object3D | null {
  for (const rx of patterns) {
    let found: THREE.Object3D | null = null;
    root.traverse((obj) => {
      if (!found && obj.name && rx.test(obj.name)) {
        found = obj;
      }
    });
    if (found) return found;
  }
  return null;
}

function findClip(animations: THREE.AnimationClip[], names: string[]): THREE.AnimationClip | null {
  for (const name of names) {
    const found = animations.find((a) => a.name.toLowerCase() === name.toLowerCase());
    if (found) return found;
  }
  return animations[0] ?? null;
}

/**
 * Mounts KayKit capitalized GLB weapon (/models/weapons/Sword.glb, Greatsword.glb, etc.)
 * directly inside KayKit `handslot.r` in native 1:1 KayKit coordinate space!
 */
function buildCalibratedHandWeapon(wClass: FighterClassId): THREE.Group | null {
  const res = assetManager.cloneWeapon(wClass);
  if (!res) return null;

  const { cloned } = res;
  const scale =
    wClass === 'greatsword' || wClass === 'spear'
      ? 1.15
      : wClass === 'assassin' || wClass === 'tangmen'
        ? 0.95
        : 1.08;
  cloned.scale.setScalar(scale);

  const grp = new THREE.Group();
  grp.add(cloned);
  return grp;
}

export function createFighterRig3D(classId: FighterClassId): FighterRig3D {
  const root = new THREE.Group();

  const shadowDisc = new THREE.Mesh(
    GEO.shadowDisc,
    new THREE.MeshBasicMaterial({
      map: SHADOW_TEX,
      transparent: true,
      depthWrite: false,
    })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.scale.set(1.15, 0.85, 1);
  shadowDisc.position.y = 1.2;
  root.add(shadowDisc);

  // Rotating Bagua Rune Pedestal showing Armor/Weapon Rarity (ZERO flat body tint!)
  const auraRing = new THREE.Mesh(
    GEO.auraRing,
    new THREE.MeshBasicMaterial({
      map: RUNE_TEX,
      color: 0x2dd4bf,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  auraRing.rotation.x = -Math.PI / 2;
  auraRing.position.y = 1.8;
  root.add(auraRing);

  const modelHolder = new THREE.Group();
  root.add(modelHolder);

  const weaponPivot = new THREE.Group();

  const focusRing = new THREE.Mesh(
    GEO.focusRing,
    new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
    })
  );
  focusRing.rotation.x = -Math.PI / 2;
  focusRing.position.y = 2.2;
  focusRing.visible = false;
  root.add(focusRing);

  const parryArc = new THREE.Mesh(
    GEO.parryArc,
    new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
    })
  );
  parryArc.rotation.x = Math.PI / 2;
  parryArc.rotation.z = -Math.PI * 0.4;
  parryArc.position.y = 64;
  parryArc.visible = false;
  root.add(parryArc);

  const hyperRing = new THREE.Mesh(
    GEO.hyperRing,
    new THREE.MeshBasicMaterial({
      color: 0xff5500,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
    })
  );
  hyperRing.rotation.x = Math.PI / 2;
  hyperRing.position.y = 46;
  hyperRing.visible = false;
  root.add(hyperRing);

  const kimChungDome = new THREE.Mesh(
    GEO.kimChungDome,
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.42,
      wireframe: true,
    })
  );
  kimChungDome.position.y = 14;
  kimChungDome.visible = false;
  root.add(kimChungDome);

  return {
    root,
    modelHolder,
    mixer: null,
    actions: {},
    currentAnim: null,
    rightArmBone: null,
    handSlotR: null,
    charKey: 'knight',
    handWorldScale: 1,
    weaponPivot,
    weaponMeshes: {},
    displayedWeaponClass: null,
    shadowDisc,
    auraRing,
    focusRing,
    parryArc,
    hyperRing,
    kimChungDome,
    mixerAccumDt: 0,
    classId,
    glbAttached: false,
  };
}

function tryAttachGLB(rig: FighterRig3D): void {
  const res = assetManager.cloneCharacter(rig.classId);
  if (!res) return;

  rig.glbAttached = true;
  rig.charKey = res.charKey;
  clonesThisFrame++;

  const { cloned, asset } = res;

  // Hide built-in default weapon/offhand props inside KayKit character GLBs so equipped weapons never double up!
  cloned.traverse((obj) => {
    if (
      /^(1H_|2H_|Knife|Shield|Spellbook|Mug|Quiver|Crossbow|Staff|Wand)/i.test(obj.name)
    ) {
      obj.visible = false;
    }
  });

  // Dynamic Box3 height normalization -> tall heroic stature grounded cleanly at y=0
  const rawHeight = Math.max(asset.size.y, 0.1);
  const normScale = TARGET_CHAR_HEIGHT / rawHeight;
  cloned.scale.setScalar(normScale);
  cloned.position.y = -asset.bounds.min.y * normScale;
  cloned.rotation.y = 0; // KayKit warriors face +Z natively

  rig.modelHolder.add(cloned);
  rig.modelHolder.updateMatrixWorld(true);

  // Locate exact KayKit `handslot.r` & `upperarm.r` verified in Audit
  rig.rightArmBone = findBoneByPatterns(cloned, [
    /^upperarm\.r$/i,
    /RightArm/i,
  ]);

  const handR = findBoneByPatterns(cloned, [
    /^handslot\.r$/i,
    /^hand\.r$/i,
    /RightHand/i,
  ]);

  if (handR) {
    rig.handSlotR = handR;
    handR.add(rig.weaponPivot);
  }

  const mixer = new THREE.AnimationMixer(cloned);
  rig.mixer = mixer;

  const bind = (key: AnimKey, candidates: string[], speed = 1, once = false) => {
    const clip = findClip(asset.animations, candidates);
    if (!clip) return;
    const action = mixer.clipAction(clip);
    action.timeScale = speed;
    if (once) {
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
    }
    rig.actions[key] = action;
  };

  // Bind full real combat animation set from the 76-clip KayKit animation library!
  bind('idle', ['Idle', '2H_Melee_Idle', 'Unarmed_Idle'], 1.0);
  bind('run', ['Running_A', 'Running_B'], 1.25);
  bind('walk', ['Walking_A', 'Walking_B'], 1.1);
  bind('attack1h', ['1H_Melee_Attack_Slice_Diagonal', '1H_Melee_Attack_Chop'], 1.65);
  bind('attack2h', ['2H_Melee_Attack_Slice', '2H_Melee_Attack_Chop', '2H_Melee_Attack_Spin'], 1.55);
  bind('shoot', ['2H_Ranged_Shoot', '1H_Ranged_Shoot', 'Spellcast_Shoot'], 1.6);
  bind('dodge', ['Dodge_Forward', 'Dodge_Right', 'Dodge_Left'], 1.5);
  bind('block', ['Block', 'Blocking'], 1.2);
  bind('hit', ['Hit_A', 'Hit_B'], 1.4);
  bind('death', ['Death_A', 'Death_B'], 1.15, true);

  if (rig.actions.idle) {
    rig.actions.idle.play();
    rig.currentAnim = 'idle';
  }
}

function switchAnim(rig: FighterRig3D, key: AnimKey, fadeSec = 0.15): void {
  if (rig.currentAnim === key) return;
  const next = rig.actions[key] ?? rig.actions.idle;
  if (!next) return;
  const prev = rig.currentAnim ? rig.actions[rig.currentAnim] : null;
  if (prev && prev !== next) {
    next.reset().setEffectiveTimeScale(next.timeScale).setEffectiveWeight(1).play();
    prev.crossFadeTo(next, fadeSec, true);
  } else {
    next.reset().play();
  }
  rig.currentAnim = key;
}

export function buildLootDropMesh3D(
  kind: 'weapon' | 'armor' | 'scroll' | 'potion' | 'boots' | 'gem',
  rarityColor: number,
  weaponClass?: FighterClassId
): THREE.Group {
  const root = new THREE.Group();

  const rune = new THREE.Mesh(
    new THREE.PlaneGeometry(66, 66),
    new THREE.MeshBasicMaterial({
      map: RUNE_TEX,
      color: rarityColor,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  rune.rotation.x = -Math.PI / 2;
  rune.position.y = 1.6;
  root.add(rune);

  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(7, 15, 220, 10, 1, true),
    new THREE.MeshBasicMaterial({
      color: rarityColor,
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  beam.position.y = 110;
  root.add(beam);

  const itemHolder = new THREE.Group();
  itemHolder.position.y = 32;
  itemHolder.name = 'itemSpin';

  const mat = new THREE.MeshStandardMaterial({
    color: rarityColor,
    emissive: rarityColor,
    emissiveIntensity: 0.65,
    metalness: 0.72,
    roughness: 0.25,
  });

  if (kind === 'weapon' && weaponClass) {
    const wep = assetManager.cloneWeapon(weaponClass);
    if (wep) {
      const maxD = Math.max(wep.asset.size.x, wep.asset.size.y, wep.asset.size.z, 0.1);
      wep.cloned.scale.setScalar(54 / maxD);
      wep.cloned.rotation.z = Math.PI * 0.22;
      itemHolder.add(wep.cloned);
    } else {
      itemHolder.add(new THREE.Mesh(new THREE.OctahedronGeometry(16, 0), mat));
    }
  } else {
    itemHolder.add(new THREE.Mesh(new THREE.OctahedronGeometry(15, 0), mat));
  }

  root.add(itemHolder);
  return root;
}

export function updateFighterRig3D(
  rig: FighterRig3D,
  f: Fighter,
  isFocused: boolean,
  nowSec: number,
  dtSec = 0.016,
  distToCam = 0,
  isHighPriority = false
): void {
  if (!f.alive) {
    rig.root.visible = false;
    return;
  }

  if (distToCam > 2800) {
    rig.root.visible = false;
    return;
  }

  if (!rig.glbAttached && clonesThisFrame < 10) {
    tryAttachGLB(rig);
  }

  rig.root.visible = true;
  rig.root.position.set(f.x, 0, f.y);
  rig.modelHolder.rotation.y = Math.PI / 2 - f.facing;

  // Mount native KayKit .glb weapon directly inside handslot.r
  const activeSlot = f.weapons[f.activeWeaponIdx];
  const wantWeapon = activeSlot ? activeSlot.classId : null;
  if (rig.glbAttached && (rig.displayedWeaponClass !== wantWeapon || (wantWeapon && !rig.weaponMeshes[wantWeapon]))) {
    if (rig.displayedWeaponClass && rig.weaponMeshes[rig.displayedWeaponClass]) {
      rig.weaponMeshes[rig.displayedWeaponClass]!.visible = false;
    }
    if (wantWeapon) {
      let wm = rig.weaponMeshes[wantWeapon];
      if (!wm) {
        const built = buildCalibratedHandWeapon(wantWeapon);
        if (built) {
          wm = built;
          rig.weaponMeshes[wantWeapon] = wm;
          rig.weaponPivot.add(wm);
        }
      }
      if (wm) {
        rig.displayedWeaponClass = wantWeapon;
        wm.visible = true;
        rig.weaponPivot.visible = true;
      }
    } else {
      rig.displayedWeaponClass = null;
      rig.weaponPivot.visible = false;
    }
  }

  // Smooth AnimationMixer driven by real 76-clip combat states!
  const speed = Math.hypot(f.vx, f.vy);
  if (rig.mixer) {
    let desired: AnimKey = 'idle';
    if (f.parryWindowTimer > 0) {
      desired = 'block';
    } else if (f.staggerTimer > 0) {
      desired = 'hit';
    } else if (f.dashTimer > 0) {
      desired = 'dodge';
    } else if (f.attack) {
      const wc = f.attack.weaponClassId;
      if (wc === 'archer' || wc === 'tangmen') desired = 'shoot';
      else if (wc === 'greatsword' || wc === 'spear' || wc === 'monk') desired = 'attack2h';
      else desired = 'attack1h';
    } else if (speed > 12) {
      desired = 'run';
    }

    switchAnim(rig, desired, 0.12);
    rig.mixerAccumDt += dtSec;
    const frameGroup = Math.floor(nowSec * 60) & 3;
    if (isHighPriority || distToCam <= 1150 || (f.id & 3) === frameGroup) {
      rig.mixer.update(rig.mixerAccumDt);
      rig.mixerAccumDt = 0;
    }
  }

  // Rotating Bagua Rune Pedestal showing Armor Rarity (Blue/Purple/Gold/Red)
  rig.auraRing.rotation.z = nowSec * 1.15 + f.id;
  const aTier = RARITY_CONFIGS[f.armorRarity].tier;
  const wTier = RARITY_CONFIGS[activeSlot ? activeSlot.rarity : f.weaponRarity].tier;
  const bestTier = Math.max(aTier, wTier);
  const auraHex =
    bestTier >= 5 ? 0xef4444 : bestTier >= 4 ? 0xfacc15 : bestTier >= 3 ? 0xa855f7 : 0x38bdf8;
  (rig.auraRing.material as THREE.MeshBasicMaterial).color.setHex(auraHex);

  rig.focusRing.visible = isFocused;
  if (isFocused) {
    rig.focusRing.rotation.z = nowSec * 2.4;
    (rig.focusRing.material as THREE.MeshBasicMaterial).color.setHex(
      f.isPlayer ? 0x38bdf8 : 0xfacc15
    );
  }
  rig.parryArc.visible = f.parryWindowTimer > 0;
  if (f.parryWindowTimer > 0) {
    rig.parryArc.rotation.z = -f.facing - Math.PI * 0.45;
  }
  rig.hyperRing.visible = f.attack !== null && f.attack.hyperArmor;
  rig.kimChungDome.visible = f.invulnerableTimer > 0;
  if (f.invulnerableTimer > 0) rig.kimChungDome.rotation.y = nowSec * 3.8;
}
