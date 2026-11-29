import * as THREE from 'three';
import { CLASS_CONFIGS, RARITY_CONFIGS } from './constants';
import { getCachedCharacterGLB } from './glbAssets';
import { Fighter, FighterClassId } from './types';

let clonesThisFrame = 0;
export function resetFrameCloneBudget(): void {
  clonesThisFrame = 0;
}

type AnimKey =
  | 'idle'
  | 'run'
  | 'attack1H'
  | 'attack2H'
  | 'attackDual'
  | 'attackRanged'
  | 'attackUnarmed'
  | 'dodge'
  | 'block'
  | 'hit'
  | 'death';

export interface FighterRig3D {
  root: THREE.Group;
  modelHolder: THREE.Group;
  placeholderMesh: THREE.Mesh;
  mixer: THREE.AnimationMixer | null;
  actions: Partial<Record<AnimKey, THREE.AnimationAction>>;
  currentAnim: AnimKey | null;
  handSlotR: THREE.Object3D | null;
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

// Procedural Rotating Golden/Elemental Rune Circle Texture under feet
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

// Soft radial shadow disc under each 3D character
function createSoftShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(2, 6, 23, 0.65)');
  grad.addColorStop(0.55, 'rgba(2, 6, 23, 0.32)');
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
  shadowDisc: new THREE.PlaneGeometry(76, 76),
  auraRing: new THREE.PlaneGeometry(88, 88),
  focusRing: new THREE.RingGeometry(46, 54, 32),
  telegraphCone: new THREE.CircleGeometry(1, 18, -Math.PI * 0.38, Math.PI * 0.76),
  parryArc: new THREE.TorusGeometry(44, 4.0, 8, 24, Math.PI * 0.9),
  hyperRing: new THREE.TorusGeometry(42, 3.4, 8, 24),
  kimChungDome: new THREE.SphereGeometry(52, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.65),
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

function buildHandWeaponMesh(wClass: FighterClassId): THREE.Group {
  const grp = new THREE.Group();
  const color = ELEMENTAL_GLOW[wClass];
  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    emissive: color,
    emissiveIntensity: 0.75,
    metalness: 0.85,
    roughness: 0.2,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    metalness: 0.88,
    roughness: 0.25,
  });
  const glowMat = new THREE.MeshBasicMaterial({ color });

  // Scale relative to KayKit bone space (character is ~2 units tall, scaled x46 in world)
  if (wClass === 'sword' || wClass === 'assassin') {
    const len = wClass === 'sword' ? 1.35 : 0.95;
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.1), goldMat);
    guard.position.set(0, 0.12, 0);
    grp.add(guard);
    const blade = new THREE.Mesh(new THREE.ConeGeometry(0.08, len, 4), bladeMat);
    blade.position.set(0, 0.15 + len * 0.5, 0);
    grp.add(blade);
  } else if (wClass === 'greatsword') {
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.08, 0.14), goldMat);
    guard.position.set(0, 0.14, 0);
    grp.add(guard);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.75, 0.06), bladeMat);
    blade.position.set(0, 1.02, 0);
    grp.add(blade);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.65, 0.08), glowMat);
    edge.position.set(0.11, 1.02, 0);
    grp.add(edge);
  } else if (wClass === 'spear' || wClass === 'monk') {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 2.35, 6), goldMat);
    shaft.position.set(0, 0.9, 0);
    grp.add(shaft);
    if (wClass === 'spear') {
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.45, 4), bladeMat);
      tip.position.set(0, 2.2, 0);
      grp.add(tip);
      const tassel = new THREE.Mesh(
        new THREE.ConeGeometry(0.1, 0.28, 6),
        new THREE.MeshBasicMaterial({ color: 0xef4444 })
      );
      tassel.rotation.x = Math.PI;
      tassel.position.set(0, 1.9, 0);
      grp.add(tassel);
    } else {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.03, 6, 12), glowMat);
      ring.position.set(0, 2.12, 0);
      grp.add(ring);
    }
  } else if (wClass === 'archer') {
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.045, 6, 14, Math.PI), bladeMat);
    bow.rotation.z = -Math.PI / 2;
    bow.position.set(0, 0.1, 0.25);
    grp.add(bow);
  } else {
    const fan = new THREE.Mesh(
      new THREE.CylinderGeometry(0.62, 0.06, 0.04, 8, 1, false, -0.8, 1.6),
      glowMat
    );
    fan.rotation.x = Math.PI / 2;
    fan.position.set(0, 0.35, 0.15);
    grp.add(fan);
  }

  // Point weapon forward along bone +Z/+Y
  grp.rotation.x = Math.PI * 0.45;
  return grp;
}

function findClip(animations: THREE.AnimationClip[], names: string[]): THREE.AnimationClip | null {
  for (const name of names) {
    const found = animations.find((a) => a.name === name);
    if (found) return found;
  }
  return animations[0] ?? null;
}

export function createFighterRig3D(classId: FighterClassId): FighterRig3D {
  const elemColor = ELEMENTAL_GLOW[classId];
  const root = new THREE.Group();

  // 1. Soft Oval Ground Drop Shadow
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

  // 2. Rotating Tiên Hiệp Elemental Rune Circle Under Feet
  const auraRing = new THREE.Mesh(
    GEO.auraRing,
    new THREE.MeshBasicMaterial({
      map: RUNE_TEX,
      color: elemColor,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  auraRing.rotation.x = -Math.PI / 2;
  auraRing.position.y = 1.8;
  root.add(auraRing);

  // 3. Rigged 3D GLB Model Holder (scale 46 -> ~92px tall warrior!)
  const modelHolder = new THREE.Group();
  modelHolder.scale.setScalar(46);
  root.add(modelHolder);

  // Lightweight placeholder until GLB finishes streaming (<0.3s)
  const placeholderMesh = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.32, 0.9, 4, 8),
    new THREE.MeshStandardMaterial({ color: CLASS_CONFIGS[classId].color, roughness: 0.5 })
  );
  placeholderMesh.position.y = 0.85;
  modelHolder.add(placeholderMesh);

  const weaponPivot = new THREE.Group();

  // 4. Focus / Telegraph / Parry / HyperArmor / KimChung Rings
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
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  telegraphMesh.rotation.x = -Math.PI / 2;
  telegraphMesh.position.y = 2.4;
  telegraphMesh.visible = false;
  root.add(telegraphMesh);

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
  parryArc.position.y = 42;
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
  hyperRing.position.y = 32;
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
  kimChungDome.position.y = 10;
  kimChungDome.visible = false;
  root.add(kimChungDome);

  const lineTelegraphGeo = new THREE.PlaneGeometry(1, 1);
  lineTelegraphGeo.translate(0.5, 0, 0);
  const lineTelegraphMesh = new THREE.Mesh(
    lineTelegraphGeo,
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  lineTelegraphMesh.rotation.x = -Math.PI / 2;
  lineTelegraphMesh.position.y = 2.6;
  lineTelegraphMesh.visible = false;
  root.add(lineTelegraphMesh);

  const rig: FighterRig3D = {
    root,
    modelHolder,
    placeholderMesh,
    mixer: null,
    actions: {},
    currentAnim: null,
    handSlotR: null,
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

  return rig;
}

function tryAttachGLB(rig: FighterRig3D): void {
  const res = getCachedCharacterGLB(rig.classId);
  if (!res) return;
  rig.glbAttached = true;
  clonesThisFrame++;

  const { cloned, animations } = res;
  rig.placeholderMesh.visible = false;
  rig.modelHolder.add(cloned);

  const handR = cloned.getObjectByName('handslot.r') ?? cloned.getObjectByName('hand.r') ?? null;
  if (handR) {
    rig.handSlotR = handR;
    handR.add(rig.weaponPivot);
  }

  const mixer = new THREE.AnimationMixer(cloned);
  rig.mixer = mixer;

  const bind = (key: AnimKey, candidates: string[], once = false, speed = 1) => {
    const clip = findClip(animations, candidates);
    if (!clip) return;
    const action = mixer.clipAction(clip);
    action.timeScale = speed;
    if (once) {
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
    }
    rig.actions[key] = action;
  };

  bind('idle', ['Idle', 'Unarmed_Idle', '2H_Melee_Idle']);
  bind('run', ['Running_A', 'Running_B', 'Walking_A'], false, 1.2);
  bind('attack1H', ['1H_Melee_Attack_Chop', '1H_Melee_Attack_Slice_Horizontal', '1H_Melee_Attack_Stab'], true, 1.65);
  bind('attack2H', ['2H_Melee_Attack_Chop', '2H_Melee_Attack_Slice', '2H_Melee_Attack_Spin'], true, 1.5);
  bind('attackDual', ['Dualwield_Melee_Attack_Chop', 'Dualwield_Melee_Attack_Slice'], true, 1.75);
  bind('attackRanged', ['2H_Ranged_Shoot', '1H_Ranged_Shoot', 'Spellcast_Shoot'], true, 1.6);
  bind('attackUnarmed', ['Unarmed_Melee_Attack_Punch_A', 'Unarmed_Melee_Attack_Kick'], true, 1.6);
  bind('dodge', ['Dodge_Forward', 'Jump_Full_Short'], true, 1.5);
  bind('block', ['Block', 'Blocking'], false, 1.2);
  bind('hit', ['Hit_A', 'Hit_B'], true, 1.5);
  bind('death', ['Death_A', 'Death_B'], true, 1.2);

  if (rig.actions.idle) {
    rig.actions.idle.play();
    rig.currentAnim = 'idle';
  }
}

/**
 * Large, bright, spinning 3D Loot Drop Mesh with Ground Rune Circle & Vertical Loot Beam!
 */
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

function switchAnim(rig: FighterRig3D, target: AnimKey, fadeSec = 0.12): void {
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

/**
 * Updates 3D Rigged Character with THREE.AnimationMixer, smooth crossFadeTo transitions,
 * active weapon bone attachment, and Tiên Hiệp ground aura.
 */
export function updateFighterRig3D(
  rig: FighterRig3D,
  f: Fighter,
  isFocused: boolean,
  nowSec: number,
  dtSec = 0.016,
  distToCam = 0
): void {
  if (!f.alive) {
    if (distToCam > 2500) {
      rig.root.visible = false;
      return;
    }
    if (!rig.deathPlayed) {
      rig.deathPlayed = true;
      switchAnim(rig, 'death', 0.15);
    }
    if (rig.mixer) rig.mixer.update(dtSec);
    rig.focusRing.visible = false;
    rig.telegraphMesh.visible = false;
    rig.parryArc.visible = false;
    rig.hyperRing.visible = false;
    rig.kimChungDome.visible = false;
    rig.auraRing.visible = false;
    rig.shadowDisc.visible = false;
    return;
  }

  // Distance Culling (> 2500px): hide 3D mesh and skip mixer updates completely!
  if (distToCam > 2500) {
    rig.root.visible = false;
    return;
  }

  // Staggered GLB attachment: max 2 SkeletonUtils clones per frame (ZERO frame freeze!)
  if (!rig.glbAttached && clonesThisFrame < 2) {
    tryAttachGLB(rig);
  }

  rig.deathPlayed = false;
  rig.root.visible = true;
  rig.auraRing.visible = true;
  rig.shadowDisc.visible = true;
  rig.root.position.set(f.x, 0, f.y);
  rig.modelHolder.rotation.y = Math.PI / 2 - f.facing;

  // Update active weapon attached to handslot.r
  const activeSlot = f.weapons[f.activeWeaponIdx];
  const wantWeapon = activeSlot ? activeSlot.classId : null;
  if (rig.displayedWeaponClass !== wantWeapon) {
    if (rig.displayedWeaponClass && rig.weaponMeshes[rig.displayedWeaponClass]) {
      rig.weaponMeshes[rig.displayedWeaponClass]!.visible = false;
    }
    rig.displayedWeaponClass = wantWeapon;
    if (wantWeapon) {
      let wm = rig.weaponMeshes[wantWeapon];
      if (!wm) {
        wm = buildHandWeaponMesh(wantWeapon);
        rig.weaponMeshes[wantWeapon] = wm;
        rig.weaponPivot.add(wm);
      }
      wm.visible = true;
      rig.weaponPivot.visible = true;
    } else {
      rig.weaponPivot.visible = false;
    }
  }

  // Animation State Machine -> THREE.AnimationMixer (60Hz in view, 10Hz offscreen!)
  if (rig.mixer) {
    const speed = Math.hypot(f.vx, f.vy);
    let desired: AnimKey = 'idle';
    if (f.parryWindowTimer > 0) {
      desired = 'block';
    } else if (f.dashTimer > 0) {
      desired = 'dodge';
    } else if (f.attack !== null) {
      const wc = f.attack.weaponClassId;
      if (wc === 'unarmed') desired = 'attackUnarmed';
      else if (wc === 'archer' || wc === 'tangmen') desired = 'attackRanged';
      else if (wc === 'assassin') desired = 'attackDual';
      else if (wc === 'greatsword' || wc === 'spear' || wc === 'monk') desired = 'attack2H';
      else desired = 'attack1H';
    } else if (f.hitFlashTimer > 0) {
      desired = 'hit';
    } else if (speed > 18) {
      desired = 'run';
    }

    switchAnim(rig, desired, 0.11);
    rig.mixerAccumDt += dtSec;
    const isInCameraView = distToCam <= 1150;
    const frameGroup = Math.floor(nowSec * 60) & 3;
    if (isInCameraView || (f.id & 3) === frameGroup) {
      rig.mixer.update(rig.mixerAccumDt);
      rig.mixerAccumDt = 0;
    }
  }

  // Rotating Tiên Hiệp Pedestal Aura (Emerald / Gold / Red by weapon rarity!)
  rig.auraRing.rotation.z = nowSec * 1.45 + f.id;
  const tier = RARITY_CONFIGS[activeSlot ? activeSlot.rarity : f.weaponRarity].tier;
  const auraHex = tier >= 5 ? 0xef4444 : tier >= 3 ? 0xfacc15 : 0x10b981;
  (rig.auraRing.material as THREE.MeshBasicMaterial).color.setHex(auraHex);

  // Ground Skill Telegraphs (Fan for melee, Long Cyan Line for Spear/Archer/Tangmen!)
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

  // Combat Aura States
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
