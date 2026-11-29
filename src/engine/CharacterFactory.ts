import * as THREE from 'three';
import { RARITY_CONFIGS } from '../game/constants';
import { Fighter, FighterClassId } from '../game/types';
import { assetManager, CharAssetKey } from './AssetManager';

const TARGET_CHAR_HEIGHT = 104;

let clonesThisFrame = 0;
export function resetFrameCloneBudget(): void {
  clonesThisFrame = 0;
}

type AnimKey = 'idle' | 'run' | 'walk';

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
 * Mounts a Box3-calibrated real .glb weapon directly onto the character's RightHand bone
 * so the hilt sits cleanly in hand and never scales too big or pierces the torso!
 */
function buildCalibratedHandWeapon(wClass: FighterClassId, handWorldScale: number): THREE.Group | null {
  const res = assetManager.cloneWeapon(wClass);
  if (!res) return null;

  const { cloned, asset } = res;
  const maxDim = Math.max(asset.size.x, asset.size.y, asset.size.z, 0.01);
  const desiredWorldLen =
    wClass === 'spear' || wClass === 'monk'
      ? 112
      : wClass === 'greatsword'
        ? 96
        : wClass === 'archer'
          ? 64
          : wClass === 'assassin'
            ? 58
            : 78;

  const safeHandScale = Math.max(0.005, handWorldScale);
  const localScale = desiredWorldLen / (maxDim * safeHandScale);

  // Center weapon slightly forward from grip
  const center = new THREE.Vector3();
  asset.bounds.getCenter(center);
  cloned.position.set(-center.x * localScale, (-asset.bounds.min.y - asset.size.y * 0.15) * localScale, -center.z * localScale);
  cloned.scale.setScalar(localScale);

  const grp = new THREE.Group();
  grp.add(cloned);
  grp.rotation.set(Math.PI * 0.44, 0, 0);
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
    charKey: 'char_3',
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

  const { cloned, asset, charKey } = res;

  // Dynamic Box3 height normalization -> every character is exactly TARGET_CHAR_HEIGHT tall & grounded at y=0!
  const rawHeight = Math.max(asset.size.y, 0.1);
  const normScale = TARGET_CHAR_HEIGHT / rawHeight;
  cloned.scale.setScalar(normScale);
  cloned.position.y = -asset.bounds.min.y * normScale;

  // Orient forward cleanly (+Z)
  if (charKey === 'char_3') {
    cloned.rotation.y = Math.PI;
  } else {
    cloned.rotation.y = 0;
  }

  rig.modelHolder.add(cloned);
  rig.modelHolder.updateMatrixWorld(true);

  // Locate exact RightArm & RightHand bones verified in Stage 2 Checkpoint
  rig.rightArmBone = findBoneByPatterns(cloned, [
    /Bip01.*R.*UpperArm/i,
    /mixamorig:?RightArm/i,
    /RightArm/i,
    /Skeleton_arm_joint_R$/i,
  ]);

  const handR = findBoneByPatterns(cloned, [
    /Bip01.*R.*Hand_022$/i,
    /Bip01.*R.*Hand/i,
    /mixamorig:?RightHand(_\d+)?$/i,
    /RightHand/i,
    /Skeleton_arm_joint_R__3_/i,
  ]);

  if (handR) {
    rig.handSlotR = handR;
    const ws = new THREE.Vector3();
    handR.getWorldScale(ws);
    rig.handWorldScale = Math.max(0.01, (ws.x + ws.y + ws.z) / 3);
    handR.add(rig.weaponPivot);
  }

  const mixer = new THREE.AnimationMixer(cloned);
  rig.mixer = mixer;

  const bind = (key: AnimKey, candidates: string[], speed = 1) => {
    const clip = findClip(asset.animations, candidates);
    if (!clip) return;
    const action = mixer.clipAction(clip);
    action.timeScale = speed;
    rig.actions[key] = action;
  };

  if (charKey === 'char_3') {
    bind('idle', ['Idle', 'idle'], 1.0);
    bind('run', ['Run', 'run'], 1.38);
    bind('walk', ['Walk', 'walk'], 1.15);
  } else {
    bind('idle', ['Idle', 'Take 001', 'mixamo.com', 'unnamed'], 0.25);
    bind('run', ['Run', 'Take 001', 'mixamo.com', 'unnamed'], 1.35);
    bind('walk', ['Walk', 'Take 001', 'mixamo.com', 'unnamed'], 0.95);
  }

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

  // Smooth upper-body slash spin on active melee attacks
  let attackSpin = 0;
  if (f.attack && f.attack.phase === 'active') {
    const p = Math.min(1, f.attack.timer / Math.max(1, f.attack.activeMs));
    attackSpin = p * Math.PI * 2;
  }
  rig.modelHolder.rotation.y = Math.PI / 2 - f.facing + attackSpin;

  // Mount calibrated real .glb weapon on RightHand bone
  const activeSlot = f.weapons[f.activeWeaponIdx];
  const wantWeapon = activeSlot ? activeSlot.classId : null;
  if (rig.glbAttached && (rig.displayedWeaponClass !== wantWeapon || (wantWeapon && !rig.weaponMeshes[wantWeapon]))) {
    if (rig.displayedWeaponClass && rig.weaponMeshes[rig.displayedWeaponClass]) {
      rig.weaponMeshes[rig.displayedWeaponClass]!.visible = false;
    }
    if (wantWeapon) {
      let wm = rig.weaponMeshes[wantWeapon];
      if (!wm) {
        const built = buildCalibratedHandWeapon(wantWeapon, rig.handWorldScale);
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

  // Smooth AnimationMixer: 60Hz for 16 nearest fighters, 4-group staggered update for distant ones!
  const speed = Math.hypot(f.vx, f.vy);
  if (rig.mixer) {
    const desired: AnimKey = speed > 12 || f.dashTimer > 0 ? 'run' : 'idle';
    switchAnim(rig, desired, 0.15);
    rig.mixerAccumDt += dtSec;
    const frameGroup = Math.floor(nowSec * 60) & 3;
    if (isHighPriority || distToCam <= 1150 || (f.id & 3) === frameGroup) {
      rig.mixer.update(rig.mixerAccumDt);
      rig.mixerAccumDt = 0;
    }
  }

  // Shoulder/RightArm weapon swing & parry guard pose
  if (rig.rightArmBone) {
    if (f.parryWindowTimer > 0) {
      rig.rightArmBone.rotation.x = -1.15;
      rig.rightArmBone.rotation.z = 0.65;
    } else if (f.attack) {
      const p =
        f.attack.phase === 'startup'
          ? Math.min(1, f.attack.timer / Math.max(1, f.attack.startupMs))
          : f.attack.phase === 'active'
            ? Math.min(1, f.attack.timer / Math.max(1, f.attack.activeMs))
            : 0;
      if (f.attack.phase === 'startup') {
        rig.rightArmBone.rotation.x = -1.45 * p;
      } else if (f.attack.phase === 'active') {
        rig.rightArmBone.rotation.x = -1.45 + p * 2.65;
      }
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
