import * as THREE from 'three';
import { CLASS_CONFIGS, RARITY_CONFIGS } from './constants';
import { getCharacterSpriteTexture } from './spriteAssets';
import { Fighter, FighterClassId } from './types';

export interface FighterRig3D {
  root: THREE.Group;
  sprite: THREE.Sprite;
  spriteMat: THREE.SpriteMaterial;
  shadowDisc: THREE.Mesh;
  auraRing: THREE.Mesh;
  focusRing: THREE.Mesh;
  telegraphMesh: THREE.Mesh;
  parryArc: THREE.Mesh;
  hyperRing: THREE.Mesh;
  kimChungDome: THREE.Mesh;
  displayedClass: FighterClassId;
  flipSign: number;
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

// Soft radial shadow disc under each 2.5D character sprite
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

// Elemental glow colors per weapon class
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
  shadowDisc: new THREE.PlaneGeometry(78, 78),
  auraRing: new THREE.PlaneGeometry(88, 88),
  focusRing: new THREE.RingGeometry(48, 56, 32),
  telegraphCone: new THREE.CircleGeometry(1, 18, -Math.PI * 0.38, Math.PI * 0.76),
  parryArc: new THREE.TorusGeometry(46, 4.2, 8, 24, Math.PI * 0.9),
  hyperRing: new THREE.TorusGeometry(44, 3.6, 8, 24),
  kimChungDome: new THREE.SphereGeometry(54, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.65),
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

export function createFighterRig3D(classId: FighterClassId): FighterRig3D {
  const elemColor = ELEMENTAL_GLOW[classId];
  const root = new THREE.Group();

  // 1. Soft Oval Ground Drop Shadow (Chân Đế Tiên Hiệp)
  const shadowDisc = new THREE.Mesh(
    GEO.shadowDisc,
    new THREE.MeshBasicMaterial({
      map: SHADOW_TEX,
      transparent: true,
      depthWrite: false,
    })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.scale.set(1.25, 0.78, 1);
  shadowDisc.position.y = 1.4;
  shadowDisc.renderOrder = 3;
  root.add(shadowDisc);

  // 2. Rotating Elemental Rune Circle Under Feet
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
  auraRing.position.y = 1.9;
  auraRing.renderOrder = 4;
  root.add(auraRing);

  // 3. 2.5D Billboard Character Sprite (Auto white-background cutout PNG!)
  const tex = getCharacterSpriteTexture(classId);
  const spriteMat = new THREE.SpriteMaterial({
    map: tex,
    color: 0xffffff,
    transparent: true,
    alphaTest: 0.08,
    depthWrite: true,
  });
  const sprite = new THREE.Sprite(spriteMat);
  sprite.scale.set(108, 108, 1);
  sprite.position.set(0, 52, 0);
  sprite.renderOrder = 10;
  root.add(sprite);

  // 4. Camera Focus Ring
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
  focusRing.position.y = 2.4;
  focusRing.renderOrder = 5;
  focusRing.visible = false;
  root.add(focusRing);

  // 5. Attack Telegraph Cone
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
  telegraphMesh.position.y = 2.6;
  telegraphMesh.renderOrder = 5;
  telegraphMesh.visible = false;
  root.add(telegraphMesh);

  // 6. Parry Golden Shield Arc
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
  parryArc.renderOrder = 18;
  parryArc.visible = false;
  root.add(parryArc);

  // 7. Hyper Armor Ring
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
  hyperRing.renderOrder = 16;
  hyperRing.visible = false;
  root.add(hyperRing);

  // 8. Kim Chung Invulnerability Dome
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
  kimChungDome.renderOrder = 16;
  kimChungDome.visible = false;
  root.add(kimChungDome);

  return {
    root,
    sprite,
    spriteMat,
    shadowDisc,
    auraRing,
    focusRing,
    telegraphMesh,
    parryArc,
    hyperRing,
    kimChungDome,
    displayedClass: classId,
    flipSign: 1,
  };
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

/**
 * Procedural 2.5D Sprite Physics Animation:
 * - Idle Breathing: scaleY oscillates 0.96 -> 1.04
 * - Run Bounce & Lean: Math.abs(Math.sin(nowSec * 14)) * 12px bounce + 15deg forward lean + auto flipX
 * - Attack Lunge & Squash: 35px forward lunge + 1.18x scale punch for 0.12s
 * - Hit Flash & Shake: white/red flash + ±8px horizontal shake for 0.1s
 * - Tiên Hiệp Pedestal: oval shadow + rotating rarity rune ring (emerald / gold / red)
 */
export function updateFighterRig3D(
  rig: FighterRig3D,
  f: Fighter,
  isFocused: boolean,
  nowSec: number
): void {
  rig.root.visible = f.alive;
  if (!f.alive) return;

  // Swap 2.5D character sprite dynamically to match active weapon
  const activeSlot = f.weapons[f.activeWeaponIdx];
  const wantClass = activeSlot ? activeSlot.classId : f.classId;
  if (rig.displayedClass !== wantClass) {
    rig.displayedClass = wantClass;
    rig.spriteMat.map = getCharacterSpriteTexture(wantClass);
    rig.spriteMat.needsUpdate = true;
  }

  // Auto flip left/right (scaleX = -1 / 1)
  const cosFacing = Math.cos(f.facing);
  if (Math.abs(cosFacing) > 0.12) {
    rig.flipSign = cosFacing >= 0 ? 1 : -1;
  }

  const speed = Math.hypot(f.vx, f.vy);
  const isMoving = speed > 18 || f.dashTimer > 0;
  const baseSize = wantClass === 'greatsword' || wantClass === 'monk' ? 118 : 108;

  // 1. Idle Breathing (0.96 -> 1.04) vs Run Bounce (12px) & 15deg Forward Lean
  let scaleXMult = 1.0;
  let scaleYMult = isMoving ? 1.0 : 1.0 + Math.sin(nowSec * 4.2 + f.id) * 0.04; // 0.96..1.04
  const bounceY = isMoving ? Math.abs(Math.sin(nowSec * 14 + f.id)) * 12 : 0;
  const leanRad = isMoving ? -rig.flipSign * (f.dashTimer > 0 ? 0.34 : 0.26) : 0; // ~15 deg

  // 2. Attack Lunge (35px forward) & 1.18x Squash for 0.12s
  let lungeX = 0;
  let lungeZ = 0;
  if (f.attack) {
    if (f.attack.phase === 'startup') {
      const p = Math.min(1, f.attack.timer / Math.max(1, f.attack.startupMs));
      lungeX = -Math.cos(f.attack.angle) * (p * 10);
      lungeZ = -Math.sin(f.attack.angle) * (p * 10);
      scaleXMult = 0.95;
      scaleYMult = 1.06;
    } else if (f.attack.phase === 'active') {
      const p = Math.min(1, f.attack.timer / Math.max(1, f.attack.activeMs));
      const lungeDist = Math.sin(p * Math.PI) * 35;
      lungeX = Math.cos(f.attack.angle) * lungeDist;
      lungeZ = Math.sin(f.attack.angle) * lungeDist;
      if (f.attack.timer <= 120) {
        scaleXMult = 1.18;
        scaleYMult = 1.18;
      }
    } else {
      const p = Math.min(1, f.attack.timer / Math.max(1, f.attack.recoveryMs));
      const recoil = (1 - p) * 14;
      lungeX = Math.cos(f.attack.angle) * recoil;
      lungeZ = Math.sin(f.attack.angle) * recoil;
    }
  }

  // 3. Hit Flash & ±8px Horizontal Shake for 0.1s
  let shakeX = 0;
  if (f.hitFlashTimer > 0) {
    shakeX = Math.sin(nowSec * 95 + f.id) * 8;
    rig.spriteMat.color.setHex(f.hitFlashTimer > 70 ? 0xffffff : 0xff5a6e);
  } else if (f.parryFlashTimer > 0) {
    rig.spriteMat.color.setHex(0xfef08a);
  } else if (f.staggerTimer > 0) {
    rig.spriteMat.color.setHex(0x94a3b8);
  } else {
    rig.spriteMat.color.setHex(0xffffff);
  }

  rig.root.position.set(f.x + lungeX, 0, f.y + lungeZ);
  rig.sprite.scale.set(
    rig.flipSign * baseSize * scaleXMult,
    baseSize * scaleYMult,
    1
  );
  rig.sprite.position.set(shakeX, 52 + bounceY, 0);
  rig.spriteMat.rotation = leanRad;
  rig.spriteMat.opacity = f.stealthAlpha;

  // 4. Tiên Hiệp Rotating Pedestal Aura (Emerald / Gold / Red by weapon rarity!)
  rig.auraRing.rotation.z = nowSec * 1.45 + f.id;
  const tier = RARITY_CONFIGS[activeSlot ? activeSlot.rarity : f.weaponRarity].tier;
  const auraHex = tier >= 5 ? 0xef4444 : tier >= 3 ? 0xfacc15 : 0x10b981;
  (rig.auraRing.material as THREE.MeshBasicMaterial).color.setHex(auraHex);

  // Ground Telegraph Cone during attack startup
  if (f.attack && f.attack.phase === 'startup') {
    const p = Math.min(1, f.attack.timer / Math.max(1, f.attack.startupMs));
    rig.telegraphMesh.visible = true;
    rig.telegraphMesh.rotation.z = -f.attack.angle;
    const sc = Math.max(48, Math.min(f.attack.range, 190));
    rig.telegraphMesh.scale.set(sc, sc, 1);
    (rig.telegraphMesh.material as THREE.MeshBasicMaterial).color.setHex(
      f.attack.hyperArmor ? 0xff5500 : 0xf43f5e
    );
    (rig.telegraphMesh.material as THREE.MeshBasicMaterial).opacity = 0.3 + p * 0.35;
  } else {
    rig.telegraphMesh.visible = false;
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
  void CLASS_CONFIGS[f.classId];
}
