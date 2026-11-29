import * as THREE from 'three';
import { RARITY_CONFIGS } from './constants';
import { CharacterModelType, getCachedCharacterGLB, getCachedWeaponGLB } from './glbAssets';
import { Fighter, FighterClassId } from './types';

let clonesThisFrame = 0;
export function resetFrameCloneBudget(): void {
  clonesThisFrame = 0;
}

type AnimKey = 'idle' | 'run' | 'walk';

export interface FighterRig3D {
  root: THREE.Group;
  modelHolder: THREE.Group;
  placeholderMesh: THREE.Mesh;
  mixer: THREE.AnimationMixer | null;
  actions: Partial<Record<AnimKey, THREE.AnimationAction>>;
  currentAnim: AnimKey | null;
  rightArmBone: THREE.Object3D | null;
  handSlotR: THREE.Object3D | null;
  modelType: CharacterModelType;
  weaponPivot: THREE.Group;
  weaponMeshes: Partial<Record<FighterClassId, THREE.Group>>;
  displayedWeaponClass: FighterClassId | null;
  shadowDisc: THREE.Mesh;
  auraRing: THREE.Mesh;
  focusRing: THREE.Mesh;
  telegraphMesh: THREE.Mesh;
  lineTelegraphMesh: THREE.Mesh;
  parryArc: THREE.Mesh;
  hyperRing: THREE.Mesh;
  kimChungDome: THREE.Mesh;
  deathPlayed: boolean;
  mixerAccumDt: number;
  classId: FighterClassId;
  glbAttached: boolean;
}

function createRuneRingTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(64, 64, 54, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 2.5;
  ctx.setLineDash([10, 8]);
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
  grad.addColorStop(0, 'rgba(2, 6, 23, 0.62)');
  grad.addColorStop(0.55, 'rgba(2, 6, 23, 0.28)');
  grad.addColorStop(1, 'rgba(2, 6, 23, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

const RUNE_TEX = createRuneRingTexture();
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
  shadowDisc: new THREE.PlaneGeometry(84, 84),
  auraRing: new THREE.PlaneGeometry(102, 102),
  focusRing: new THREE.RingGeometry(52, 60, 32),
  telegraphCone: new THREE.CircleGeometry(1, 18, -Math.PI * 0.38, Math.PI * 0.76),
  parryArc: new THREE.TorusGeometry(50, 4.2, 8, 24, Math.PI * 0.9),
  hyperRing: new THREE.TorusGeometry(48, 3.8, 8, 24),
  kimChungDome: new THREE.SphereGeometry(62, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.65),
  swordBlade: new THREE.ConeGeometry(4.5, 48, 4),
  greatswordBlade: new THREE.BoxGeometry(9, 4, 54),
};

const OUTLINE_MAT = new THREE.MeshBasicMaterial({
  color: 0x050811,
  side: THREE.BackSide,
});

function addOutline(mesh: THREE.Mesh, scale = 1.11): void {
  const out = new THREE.Mesh(mesh.geometry, OUTLINE_MAT);
  out.scale.setScalar(scale);
  mesh.add(out);
}

/**
 * Mounts real 3D GLB Weapon (/models/weapons/*.glb) directly on character RightHand bone!
 * Mixamo rigs (Soldier/Michelle) use cm bone space (~100x), CesiumMan uses meter bone space (~1x).
 */
function buildHandWeaponGLB(wClass: FighterClassId, modelType: CharacterModelType): THREE.Group | null {
  const glb = getCachedWeaponGLB(wClass);
  if (!glb) return null;

  const grp = new THREE.Group();
  const baseScale = modelType === 'cesium' ? 1.15 : 108;
  const classScale =
    wClass === 'greatsword' ? 1.25 : wClass === 'spear' || wClass === 'monk' ? 1.32 : 1.05;
  glb.scale.setScalar(baseScale * classScale);

  if (wClass === 'archer') {
    glb.rotation.set(Math.PI * 0.48, Math.PI * 0.5, 0);
  } else {
    glb.rotation.set(Math.PI * 0.45, 0, 0);
  }
  grp.add(glb);
  return grp;
}

function findClip(animations: THREE.AnimationClip[], names: string[]): THREE.AnimationClip | null {
  for (const name of names) {
    const found = animations.find((a) => a.name.toLowerCase() === name.toLowerCase());
    if (found) return found;
  }
  return animations[0] ?? null;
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
  shadowDisc.scale.set(1.2, 0.8, 1);
  shadowDisc.position.y = 1.2;
  root.add(shadowDisc);

  const auraRing = new THREE.Mesh(
    GEO.auraRing,
    new THREE.MeshBasicMaterial({
      map: RUNE_TEX,
      color: 0x2dd4bf,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  auraRing.rotation.x = -Math.PI / 2;
  auraRing.position.y = 1.8;
  root.add(auraRing);

  // Tall Realistic Human Proportions (scale 52 x 56 x 52 -> clean heroic silhouette, NEVER chibi!)
  const modelHolder = new THREE.Group();
  modelHolder.scale.set(52, 56, 52);
  root.add(modelHolder);

  const placeholderMesh = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.24, 1.2, 4, 8),
    new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.4, roughness: 0.5 })
  );
  placeholderMesh.position.y = 0.92;
  modelHolder.add(placeholderMesh);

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

  const telegraphMesh = new THREE.Mesh(
    GEO.telegraphCone,
    new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.44,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  telegraphMesh.rotation.x = -Math.PI / 2;
  telegraphMesh.position.y = 2.4;
  telegraphMesh.visible = false;
  root.add(telegraphMesh);

  const lineTelegraphGeo = new THREE.PlaneGeometry(1, 1);
  lineTelegraphGeo.translate(0.5, 0, 0);
  const lineTelegraphMesh = new THREE.Mesh(
    lineTelegraphGeo,
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  lineTelegraphMesh.rotation.x = -Math.PI / 2;
  lineTelegraphMesh.position.y = 2.6;
  lineTelegraphMesh.visible = false;
  root.add(lineTelegraphMesh);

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
    placeholderMesh,
    mixer: null,
    actions: {},
    currentAnim: null,
    rightArmBone: null,
    handSlotR: null,
    modelType: 'soldier',
    weaponPivot,
    weaponMeshes: {},
    displayedWeaponClass: null,
    shadowDisc,
    auraRing,
    focusRing,
    telegraphMesh,
    lineTelegraphMesh,
    parryArc,
    hyperRing,
    kimChungDome,
    deathPlayed: false,
    mixerAccumDt: 0,
    classId,
    glbAttached: false,
  };
}

function tryAttachGLB(rig: FighterRig3D): void {
  const res = getCachedCharacterGLB(rig.classId);
  if (!res) return;
  rig.glbAttached = true;
  rig.modelType = res.modelType;
  clonesThisFrame++;

  const { cloned, animations, modelType } = res;
  rig.placeholderMesh.visible = false;

  // Keep 100% original PBR diffuse textures, faces, hair & detailed clothing!
  // Soldier faces -Z natively; Michelle & CesiumMan face +Z natively.
  if (modelType === 'soldier') {
    cloned.rotation.y = Math.PI;
    rig.modelHolder.scale.set(52, 56, 52);
  } else if (modelType === 'michelle') {
    cloned.rotation.y = 0;
    rig.modelHolder.scale.set(52, 56, 52);
  } else {
    cloned.rotation.y = 0;
    rig.modelHolder.scale.set(54, 58, 54);
  }
  rig.modelHolder.add(cloned);

  rig.rightArmBone =
    cloned.getObjectByName('mixamorig:RightArm') ??
    cloned.getObjectByName('mixamorigRightArm') ??
    cloned.getObjectByName('Skeleton_arm_joint_R') ??
    null;

  const handR =
    cloned.getObjectByName('mixamorig:RightHand') ??
    cloned.getObjectByName('mixamorigRightHand') ??
    cloned.getObjectByName('Skeleton_arm_joint_R__3_') ??
    null;

  if (handR) {
    rig.handSlotR = handR;
    handR.add(rig.weaponPivot);
  }

  const mixer = new THREE.AnimationMixer(cloned);
  rig.mixer = mixer;

  const bind = (key: AnimKey, candidates: string[], speed = 1) => {
    const clip = findClip(animations, candidates);
    if (!clip) return;
    const action = mixer.clipAction(clip);
    action.timeScale = speed;
    rig.actions[key] = action;
  };

  if (modelType === 'cesium') {
    // CesiumMan ships with a single smooth locomotion clip
    bind('idle', ['unnamed'], 0.25);
    bind('run', ['unnamed'], 1.45);
    bind('walk', ['unnamed'], 1.0);
  } else {
    bind('idle', ['Idle', 'idle'], 1.0);
    bind('run', ['Run', 'run'], 1.32);
    bind('walk', ['Walk', 'walk'], 1.15);
  }

  if (rig.actions.idle) {
    rig.actions.idle.play();
    rig.currentAnim = 'idle';
  }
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
    new THREE.CylinderGeometry(7, 15, 230, 10, 1, true),
    new THREE.MeshBasicMaterial({
      color: rarityColor,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  beam.position.y = 115;
  root.add(beam);

  const itemHolder = new THREE.Group();
  itemHolder.position.y = 32;
  itemHolder.name = 'itemSpin';

  const mat = new THREE.MeshStandardMaterial({
    color: rarityColor,
    emissive: rarityColor,
    emissiveIntensity: 0.65,
    roughness: 0.2,
    metalness: 0.75,
  });

  if (kind === 'weapon') {
    const blade = new THREE.Mesh(
      weaponClass === 'greatsword' ? GEO.greatswordBlade : GEO.swordBlade,
      mat
    );
    blade.rotation.x = -0.5;
    blade.scale.setScalar(1.15);
    addOutline(blade, 1.12);
    itemHolder.add(blade);
  } else if (kind === 'armor') {
    const shield = new THREE.Mesh(new THREE.CylinderGeometry(16, 12, 8, 6), mat);
    shield.rotation.x = Math.PI / 2;
    addOutline(shield, 1.12);
    itemHolder.add(shield);
  } else if (kind === 'scroll') {
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 30, 10), mat);
    roll.rotation.z = Math.PI / 2;
    addOutline(roll, 1.12);
    itemHolder.add(roll);
  } else if (kind === 'potion') {
    const flask = new THREE.Mesh(new THREE.OctahedronGeometry(13, 1), mat);
    flask.scale.set(0.9, 1.35, 0.9);
    addOutline(flask, 1.12);
    itemHolder.add(flask);
  } else {
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(14, 0), mat);
    addOutline(gem, 1.12);
    itemHolder.add(gem);
  }

  root.add(itemHolder);
  return root;
}

function switchAnim(rig: FighterRig3D, target: AnimKey, fadeSec = 0.14): void {
  if (rig.currentAnim === target) return;
  const nextAction = rig.actions[target] ?? rig.actions.idle;
  if (!nextAction) return;

  const prevAction = rig.currentAnim ? rig.actions[rig.currentAnim] : null;
  nextAction.reset();
  nextAction.enabled = true;
  nextAction.play();
  if (prevAction && prevAction !== nextAction) {
    prevAction.crossFadeTo(nextAction, fadeSec, true);
  }
  rig.currentAnim = target;
}

export function updateFighterRig3D(
  rig: FighterRig3D,
  f: Fighter,
  isFocused: boolean,
  nowSec: number,
  dtSec = 0.016,
  distToCam = 0
): void {
  if (!f.alive) {
    rig.root.visible = false;
    return;
  }

  if (distToCam > 2500) {
    rig.root.visible = false;
    return;
  }

  if (!rig.glbAttached && clonesThisFrame < 2) {
    tryAttachGLB(rig);
  }

  rig.root.visible = true;
  rig.root.position.set(f.x, 0, f.y);
  rig.modelHolder.rotation.y = Math.PI / 2 - f.facing;

  const activeSlot = f.weapons[f.activeWeaponIdx];
  const wantWeapon = activeSlot ? activeSlot.classId : null;
  if (rig.glbAttached && (rig.displayedWeaponClass !== wantWeapon || (wantWeapon && !rig.weaponMeshes[wantWeapon]))) {
    if (rig.displayedWeaponClass && rig.weaponMeshes[rig.displayedWeaponClass]) {
      rig.weaponMeshes[rig.displayedWeaponClass]!.visible = false;
    }
    if (wantWeapon) {
      let wm = rig.weaponMeshes[wantWeapon];
      if (!wm) {
        const built = buildHandWeaponGLB(wantWeapon, rig.modelType);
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

  const speed = Math.hypot(f.vx, f.vy);
  if (rig.mixer) {
    const desired: AnimKey = speed > 18 || f.dashTimer > 0 ? 'run' : 'idle';
    switchAnim(rig, desired, 0.12);
    rig.mixerAccumDt += dtSec;
    const isInCameraView = distToCam <= 1150;
    const frameGroup = Math.floor(nowSec * 60) & 3;
    if (isInCameraView || (f.id & 3) === frameGroup) {
      rig.mixer.update(rig.mixerAccumDt);
      rig.mixerAccumDt = 0;
    }
  }

  // Upper-Body Attack Swing & Parry Guard Pose layered on RightArm bone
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
        rig.rightArmBone.rotation.x = -1.45 + p * 2.5;
      }
    }
  }

  // Slow-Rotating Tiên Hiệp Glowing Rune Pedestal under feet
  rig.auraRing.rotation.z = nowSec * 1.15 + f.id;
  const tier = RARITY_CONFIGS[activeSlot ? activeSlot.rarity : f.weaponRarity].tier;
  const auraHex = tier >= 5 ? 0xef4444 : tier >= 3 ? 0xfacc15 : 0x2dd4bf;
  (rig.auraRing.material as THREE.MeshBasicMaterial).color.setHex(auraHex);

  // Ground Skill Telegraphs (Red-orange fan / Cyan-blue linear arrow)
  if (f.attack && (f.attack.phase === 'startup' || f.attack.phase === 'active')) {
    const wc = f.attack.weaponClassId;
    const isLinear = wc === 'spear' || wc === 'archer' || wc === 'tangmen';
    const p =
      f.attack.phase === 'startup'
        ? Math.min(1, f.attack.timer / Math.max(1, f.attack.startupMs))
        : 1;
    if (isLinear) {
      rig.telegraphMesh.visible = false;
      rig.lineTelegraphMesh.visible = true;
      rig.lineTelegraphMesh.rotation.z = -f.attack.angle;
      const len = Math.max(120, Math.min(f.attack.range, 360));
      rig.lineTelegraphMesh.scale.set(len, 22, 1);
      (rig.lineTelegraphMesh.material as THREE.MeshBasicMaterial).opacity = 0.36 + p * 0.4;
    } else {
      rig.lineTelegraphMesh.visible = false;
      rig.telegraphMesh.visible = true;
      rig.telegraphMesh.rotation.z = -f.attack.angle;
      const sc = Math.max(72, Math.min(f.attack.range * 1.25, 210));
      rig.telegraphMesh.scale.set(sc, sc, 1);
      (rig.telegraphMesh.material as THREE.MeshBasicMaterial).color.setHex(
        f.attack.hyperArmor ? 0xff5500 : 0xf43f5e
      );
      (rig.telegraphMesh.material as THREE.MeshBasicMaterial).opacity = 0.34 + p * 0.38;
    }
  } else {
    rig.telegraphMesh.visible = false;
    rig.lineTelegraphMesh.visible = false;
  }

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
