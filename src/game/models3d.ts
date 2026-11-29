import * as THREE from 'three';
import { CLASS_CONFIGS, RARITY_CONFIGS } from './constants';
import { Fighter, FighterClassId } from './types';

export interface FighterRig3D {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  weaponPivot: THREE.Group;
  capeMesh: THREE.Mesh;
  pauldronL: THREE.Mesh;
  pauldronR: THREE.Mesh;
  weaponGlowMeshes: THREE.Mesh[];
  auraRing: THREE.Mesh;
  focusRing: THREE.Mesh;
  telegraphMesh: THREE.Mesh;
  parryArc: THREE.Mesh;
  hyperRing: THREE.Mesh;
  kimChungDome: THREE.Mesh;
  weaponMat: THREE.MeshStandardMaterial;
  armorMat: THREE.MeshStandardMaterial;
  bodyMat: THREE.MeshStandardMaterial;
  baseColor: number;
}

// Procedural Rotating Rune Circle Texture (Vòng hào quang pháp trận dưới chân)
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

  // 8 Bagua rune ticks
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(64 + Math.cos(a) * 44, 64 + Math.sin(a) * 44);
    ctx.lineTo(64 + Math.cos(a) * 56, 64 + Math.sin(a) * 56);
    ctx.stroke();
  }
  return new THREE.CanvasTexture(c);
}

const RUNE_TEX = createRuneRingTexture();

// Shared reusable geometries for 60 FPS performance with 60 3D warriors
const GEO = {
  torso: new THREE.CylinderGeometry(10.5, 13.5, 22, 8),
  belt: new THREE.CylinderGeometry(12.2, 12.2, 4.5, 8),
  head: new THREE.SphereGeometry(8.5, 12, 10),
  pauldron: new THREE.SphereGeometry(6.8, 10, 8),
  cape: new THREE.BoxGeometry(17, 23, 2.2),
  hand: new THREE.SphereGeometry(3.8, 8, 8),
  hatCone: new THREE.ConeGeometry(16, 8.5, 14),
  helmCrest: new THREE.BoxGeometry(4, 10, 14),
  horn: new THREE.ConeGeometry(2.6, 9, 6),
  hairBun: new THREE.SphereGeometry(4.2, 8, 8),
  auraRing: new THREE.PlaneGeometry(52, 52),
  focusRing: new THREE.RingGeometry(27, 31, 28),
  telegraphCone: new THREE.CircleGeometry(1, 16, -Math.PI * 0.38, Math.PI * 0.76),
  parryArc: new THREE.TorusGeometry(26, 2.4, 8, 20, Math.PI * 0.72),
  hyperRing: new THREE.TorusGeometry(24, 2.2, 8, 24),
  kimChungDome: new THREE.SphereGeometry(30, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.65),
  // Weapons (oversized stylized MOBA proportions!)
  swordBlade: new THREE.BoxGeometry(3.2, 4.2, 48),
  swordGuard: new THREE.BoxGeometry(15, 3.5, 3.5),
  daggerBlade: new THREE.BoxGeometry(2.6, 3.2, 27),
  greatswordBlade: new THREE.BoxGeometry(4.2, 10.5, 58),
  spearShaft: new THREE.CylinderGeometry(1.7, 1.7, 74, 6),
  spearTip: new THREE.ConeGeometry(4.6, 17, 6),
  tassel: new THREE.SphereGeometry(3.6, 8, 8),
  bowArc: new THREE.TorusGeometry(19, 2.2, 8, 18, Math.PI * 0.95),
  fanBlade: new THREE.CylinderGeometry(18, 2, 2.2, 10, 1, false, -0.7, 1.4),
};

export function createFighterRig3D(classId: FighterClassId): FighterRig3D {
  const cfg = CLASS_CONFIGS[classId];
  const root = new THREE.Group();
  root.scale.setScalar(1.58); // 1.6x Heroic MOBA Scale!
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: cfg.color,
    roughness: 0.45,
    metalness: 0.25,
  });

  const robeDarkMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.65,
    metalness: 0.15,
  });

  const armorMat = new THREE.MeshStandardMaterial({
    color: RARITY_CONFIGS.common.color,
    roughness: 0.3,
    metalness: 0.65,
  });

  const weaponMat = new THREE.MeshStandardMaterial({
    color: RARITY_CONFIGS.common.color,
    emissive: RARITY_CONFIGS.common.color,
    emissiveIntensity: 0.32,
    roughness: 0.2,
    metalness: 0.8,
  });

  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xfde68a,
    roughness: 0.6,
  });

  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    roughness: 0.25,
    metalness: 0.85,
  });

  // 1. Torso & Martial Belt
  const torso = new THREE.Mesh(GEO.torso, bodyMat);
  torso.position.y = 14;
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyGroup.add(torso);

  const belt = new THREE.Mesh(GEO.belt, goldMat);
  belt.position.y = 10.5;
  bodyGroup.add(belt);

  // 2. Layered Armored Pauldrons (Shoulders)
  const pauldronL = new THREE.Mesh(GEO.pauldron, armorMat);
  pauldronL.position.set(-12.5, 22, 0);
  pauldronL.scale.set(1.15, 0.85, 1.05);
  pauldronL.castShadow = true;
  bodyGroup.add(pauldronL);

  const pauldronR = new THREE.Mesh(GEO.pauldron, armorMat);
  pauldronR.position.set(12.5, 22, 0);
  pauldronR.scale.set(1.15, 0.85, 1.05);
  pauldronR.castShadow = true;
  bodyGroup.add(pauldronR);

  // 3. Flowing 3D Cape behind back (-Z is backward, +Z is forward facing)
  const capeMat = new THREE.MeshStandardMaterial({
    color: cfg.cloakColor,
    roughness: 0.7,
    side: THREE.DoubleSide,
  });
  const capeMesh = new THREE.Mesh(GEO.cape, capeMat);
  capeMesh.position.set(0, 15, -13);
  capeMesh.rotation.x = 0.28;
  capeMesh.castShadow = true;
  bodyGroup.add(capeMesh);

  // 4. Head & Class-Specific 3D Wuxia Headgear
  const head = new THREE.Mesh(GEO.head, classId === 'assassin' ? robeDarkMat : skinMat);
  head.position.set(0, 31, 0);
  head.castShadow = true;
  bodyGroup.add(head);

  if (classId === 'spear') {
    // Iconic 3D Conical Bamboo Martial Hat (Đấu Lạp / Nón lá võ hiệp!)
    const hatMat = new THREE.MeshStandardMaterial({
      color: 0xd9b36c,
      roughness: 0.75,
    });
    const hat = new THREE.Mesh(GEO.hatCone, hatMat);
    hat.position.set(0, 38, 0);
    hat.castShadow = true;
    bodyGroup.add(hat);
    const hatPeak = new THREE.Mesh(GEO.tassel, goldMat);
    hatPeak.position.set(0, 42.5, 0);
    hatPeak.scale.setScalar(0.65);
    bodyGroup.add(hatPeak);
  } else if (classId === 'greatsword') {
    // Iron Horned War Helm
    const helm = new THREE.Mesh(GEO.head, armorMat);
    helm.position.set(0, 32, 0);
    helm.scale.setScalar(1.08);
    bodyGroup.add(helm);
    const crest = new THREE.Mesh(GEO.helmCrest, bodyMat);
    crest.position.set(0, 40, -1);
    bodyGroup.add(crest);
    const hornL = new THREE.Mesh(GEO.horn, goldMat);
    hornL.position.set(-9, 38, 2);
    hornL.rotation.z = 0.65;
    bodyGroup.add(hornL);
    const hornR = new THREE.Mesh(GEO.horn, goldMat);
    hornR.position.set(9, 38, 2);
    hornR.rotation.z = -0.65;
    bodyGroup.add(hornR);
  } else if (classId === 'assassin') {
    // Shadow Hood + Glowing Violet Eyes
    const hood = new THREE.Mesh(GEO.head, capeMat);
    hood.position.set(0, 32, -1);
    hood.scale.set(1.12, 1.12, 1.15);
    bodyGroup.add(hood);
    const visorMat = new THREE.MeshBasicMaterial({ color: 0xe879f9 });
    const visor = new THREE.Mesh(new THREE.BoxGeometry(9, 2.2, 2), visorMat);
    visor.position.set(0, 31.5, 8);
    bodyGroup.add(visor);
  } else if (classId === 'archer') {
    // Forest Ranger Hood + Quiver on back
    const hood = new THREE.Mesh(GEO.head, capeMat);
    hood.position.set(0, 32, -1.5);
    hood.scale.set(1.12, 1.08, 1.15);
    bodyGroup.add(hood);
    const quiver = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 2.8, 16, 8),
      new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8 })
    );
    quiver.position.set(6, 20, -11);
    quiver.rotation.z = -0.35;
    bodyGroup.add(quiver);
  } else if (classId === 'tangmen') {
    // Tangmen Crimson-Gold Hairpin Crown
    const hair = new THREE.Mesh(GEO.head, robeDarkMat);
    hair.position.set(0, 32.5, -1);
    hair.scale.setScalar(1.04);
    bodyGroup.add(hair);
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 22, 6), goldMat);
    pin.position.set(0, 38, -2);
    pin.rotation.z = Math.PI / 2;
    bodyGroup.add(pin);
  } else {
    // Kiếm Khách: Dark Hair Topknot + Glowing Cyan Headband
    const hair = new THREE.Mesh(GEO.head, robeDarkMat);
    hair.position.set(0, 32.5, -0.5);
    hair.scale.setScalar(1.03);
    bodyGroup.add(hair);
    const bun = new THREE.Mesh(GEO.hairBun, robeDarkMat);
    bun.position.set(0, 40.5, -2);
    bodyGroup.add(bun);
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(8.8, 1.4, 6, 16),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee })
    );
    band.position.set(0, 34, 0);
    band.rotation.x = Math.PI / 2;
    bodyGroup.add(band);
  }

  // 5. Weapon Pivot Group (Oversized Stylized 3D Weapons!)
  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0, 18, 0);
  bodyGroup.add(weaponPivot);

  const weaponGlowMeshes: THREE.Mesh[] = [];

  if (classId === 'sword') {
    const rHand = new THREE.Mesh(GEO.hand, skinMat);
    rHand.position.set(13, 0, 12);
    weaponPivot.add(rHand);
    const guard = new THREE.Mesh(GEO.swordGuard, goldMat);
    guard.position.set(13, 0, 16);
    weaponPivot.add(guard);
    const blade = new THREE.Mesh(GEO.swordBlade, weaponMat);
    blade.position.set(13, 0, 41);
    blade.castShadow = true;
    weaponPivot.add(blade);
    weaponGlowMeshes.push(blade);
  } else if (classId === 'assassin') {
    const rHand = new THREE.Mesh(GEO.hand, skinMat);
    rHand.position.set(13, 0, 12);
    weaponPivot.add(rHand);
    const lHand = new THREE.Mesh(GEO.hand, skinMat);
    lHand.position.set(-13, 0, 12);
    weaponPivot.add(lHand);
    const d1 = new THREE.Mesh(GEO.daggerBlade, weaponMat);
    d1.position.set(14, 0, 26);
    d1.castShadow = true;
    weaponPivot.add(d1);
    const d2 = new THREE.Mesh(GEO.daggerBlade, weaponMat);
    d2.position.set(-14, 0, 26);
    d2.castShadow = true;
    weaponPivot.add(d2);
    weaponGlowMeshes.push(d1, d2);
  } else if (classId === 'greatsword') {
    const rHand = new THREE.Mesh(GEO.hand, skinMat);
    rHand.position.set(14, 0, 12);
    weaponPivot.add(rHand);
    const blade = new THREE.Mesh(GEO.greatswordBlade, weaponMat);
    blade.position.set(14, 2, 43);
    blade.castShadow = true;
    weaponPivot.add(blade);
    weaponGlowMeshes.push(blade);
  } else if (classId === 'spear') {
    const rHand = new THREE.Mesh(GEO.hand, skinMat);
    rHand.position.set(13, 0, 10);
    weaponPivot.add(rHand);
    const shaft = new THREE.Mesh(
      GEO.spearShaft,
      new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.7 })
    );
    shaft.rotation.x = Math.PI / 2;
    shaft.position.set(13, 0, 24);
    shaft.castShadow = true;
    weaponPivot.add(shaft);
    const tassel = new THREE.Mesh(
      GEO.tassel,
      new THREE.MeshBasicMaterial({ color: 0xef4444 })
    );
    tassel.position.set(13, 0, 56);
    weaponPivot.add(tassel);
    const tip = new THREE.Mesh(GEO.spearTip, weaponMat);
    tip.rotation.x = Math.PI / 2;
    tip.position.set(13, 0, 66);
    tip.castShadow = true;
    weaponPivot.add(tip);
    weaponGlowMeshes.push(tip);
  } else if (classId === 'archer') {
    const bow = new THREE.Mesh(GEO.bowArc, weaponMat);
    bow.position.set(0, 2, 16);
    bow.rotation.x = Math.PI / 2;
    bow.rotation.z = -Math.PI / 2;
    bow.castShadow = true;
    weaponPivot.add(bow);
    weaponGlowMeshes.push(bow);
  } else if (classId === 'tangmen') {
    const rHand = new THREE.Mesh(GEO.hand, skinMat);
    rHand.position.set(13, 0, 12);
    weaponPivot.add(rHand);
    const fan = new THREE.Mesh(GEO.fanBlade, weaponMat);
    fan.position.set(13, 1, 20);
    fan.castShadow = true;
    weaponPivot.add(fan);
    weaponGlowMeshes.push(fan);
  }

  // 6. Ground Rotating Magical Rune Circle (Vòng pháp trận xoay nhẹ)
  const auraRing = new THREE.Mesh(
    GEO.auraRing,
    new THREE.MeshBasicMaterial({
      map: RUNE_TEX,
      color: RARITY_CONFIGS.common.color,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  auraRing.rotation.x = -Math.PI / 2;
  auraRing.position.y = 0.7;
  root.add(auraRing);

  // 6b. Ground Attack Telegraph Cone (Vùng chỉ báo chiêu thức phát sáng trên mặt đất)
  const telegraphMesh = new THREE.Mesh(
    GEO.telegraphCone,
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  telegraphMesh.rotation.x = -Math.PI / 2;
  telegraphMesh.position.y = 1.0;
  telegraphMesh.visible = false;
  root.add(telegraphMesh);

  // 7. Focus Selection Ring
  const focusRing = new THREE.Mesh(
    GEO.focusRing,
    new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    })
  );
  focusRing.rotation.x = -Math.PI / 2;
  focusRing.position.y = 1.2;
  focusRing.visible = false;
  root.add(focusRing);

  // 8. Parry Stance Golden Guard Arc
  const parryArc = new THREE.Mesh(
    GEO.parryArc,
    new THREE.MeshBasicMaterial({ color: 0xfacc15 })
  );
  parryArc.rotation.x = Math.PI / 2;
  parryArc.rotation.z = Math.PI * 0.14;
  parryArc.position.y = 19;
  parryArc.visible = false;
  bodyGroup.add(parryArc);

  // 9. Hyper-Armor (Bá Thể) Fiery Golden Ring
  const hyperRing = new THREE.Mesh(
    GEO.hyperRing,
    new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.85 })
  );
  hyperRing.rotation.x = Math.PI / 2;
  hyperRing.position.y = 15;
  hyperRing.visible = false;
  root.add(hyperRing);

  // 10. Hộ Thể Kim Chung Golden Invulnerable Bell Dome
  const kimChungDome = new THREE.Mesh(
    GEO.kimChungDome,
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      wireframe: false,
    })
  );
  kimChungDome.position.y = 4;
  kimChungDome.visible = false;
  root.add(kimChungDome);

  return {
    root,
    bodyGroup,
    weaponPivot,
    capeMesh,
    pauldronL,
    pauldronR,
    weaponGlowMeshes,
    auraRing,
    focusRing,
    telegraphMesh,
    parryArc,
    hyperRing,
    kimChungDome,
    weaponMat,
    armorMat,
    bodyMat,
    baseColor: cfg.color,
  };
}

/**
 * Sync 3D Warrior Rig position, facing, procedural 3D weapon swing, cape flutter & VFX
 */
export function updateFighterRig3D(
  rig: FighterRig3D,
  f: Fighter,
  isFocused: boolean,
  nowSec: number
): void {
  rig.root.visible = f.alive;
  if (!f.alive) return;

  rig.root.position.set(f.x, 0, f.y);
  rig.bodyGroup.rotation.y = Math.PI / 2 - f.facing;

  const isTransparent = f.stealthAlpha < 0.95;
  rig.bodyMat.transparent = isTransparent;
  rig.bodyMat.opacity = f.stealthAlpha;
  rig.armorMat.transparent = isTransparent;
  rig.armorMat.opacity = f.stealthAlpha;

  if (f.hitFlashTimer > 0) {
    rig.bodyMat.color.setHex(0xffffff);
  } else if (f.parryFlashTimer > 0) {
    rig.bodyMat.color.setHex(0xfacc15);
  } else if (f.corroded) {
    rig.bodyMat.color.setHex(0xb91c1c);
  } else {
    rig.bodyMat.color.setHex(rig.baseColor);
  }

  const wCfg = RARITY_CONFIGS[f.weaponRarity];
  const aCfg = RARITY_CONFIGS[f.armorRarity];
  rig.weaponMat.color.setHex(wCfg.color);
  rig.weaponMat.emissive.setHex(wCfg.color);
  rig.weaponMat.emissiveIntensity = 0.28 + wCfg.tier * 0.16;
  rig.armorMat.color.setHex(aCfg.color);

  // Rotating Magical Rune Ring under feet
  const auraMat = rig.auraRing.material as THREE.MeshBasicMaterial;
  auraMat.color.setHex(wCfg.tier >= aCfg.tier ? wCfg.color : aCfg.color);
  auraMat.opacity = wCfg.tier >= 2 ? 0.45 + Math.sin(nowSec * 3.5 + f.id) * 0.14 : 0.2;
  rig.auraRing.rotation.z = nowSec * 0.95 + f.id;

  // Ground Attack Telegraph Cone during Startup!
  if (f.attack && f.attack.phase === 'startup') {
    rig.telegraphMesh.visible = true;
    const progress = f.attack.timer / Math.max(1, f.attack.startupMs);
    const rScale = Math.min(140, f.attack.range) / 1.58;
    rig.telegraphMesh.scale.set(rScale, rScale, 1);
    rig.telegraphMesh.rotation.z = -f.attack.angle;
    const tMat = rig.telegraphMesh.material as THREE.MeshBasicMaterial;
    tMat.color.setHex(
      f.attack.hyperArmor ? 0xf97316 : f.attack.kind !== 'light' ? 0xf43f5e : 0x38bdf8
    );
    tMat.opacity = 0.18 + progress * 0.34;
  } else {
    rig.telegraphMesh.visible = false;
  }

  // Focus Ring
  rig.focusRing.visible = isFocused;
  if (isFocused) {
    (rig.focusRing.material as THREE.MeshBasicMaterial).color.setHex(
      f.isPlayer ? 0x38bdf8 : 0xfacc15
    );
    const s = 1 + Math.sin(nowSec * 5) * 0.06;
    rig.focusRing.scale.set(s, s, 1);
  }

  // Flowing 3D Cape flutter
  const speed = Math.hypot(f.vx, f.vy);
  rig.capeMesh.rotation.x = 0.22 + (speed > 20 ? 0.48 : 0) + Math.sin(f.walkPhase * 2.2) * 0.12;
  rig.bodyGroup.position.y = speed > 20 ? Math.abs(Math.sin(f.walkPhase * 2.2)) * 2.2 : 0;

  // Procedural 3D Weapon Swing
  const atk = f.attack;
  if (!atk) {
    rig.weaponPivot.rotation.y *= 0.78;
    rig.weaponPivot.position.z *= 0.78;
  } else {
    const dir = atk.swingDir;
    const halfArc = Math.min(atk.arcRad * 0.55, 1.35);
    if (atk.phase === 'startup') {
      const t = Math.min(1, atk.timer / Math.max(1, atk.startupMs));
      if (f.classId === 'spear' || f.classId === 'archer') {
        rig.weaponPivot.position.z = -12 * t;
        rig.weaponPivot.rotation.y = 0;
      } else {
        rig.weaponPivot.rotation.y = halfArc * dir * t;
        rig.weaponPivot.position.z = -4 * t;
      }
    } else if (atk.phase === 'active') {
      const t = Math.min(1, atk.timer / Math.max(1, atk.activeMs));
      if (f.classId === 'spear') {
        rig.weaponPivot.position.z = Math.sin(t * Math.PI) * 30;
      } else if (atk.arcRad >= Math.PI * 1.9) {
        rig.weaponPivot.rotation.y = (-Math.PI + t * Math.PI * 2.2) * dir;
      } else if (f.classId !== 'archer') {
        rig.weaponPivot.rotation.y = (halfArc - t * halfArc * 2.2) * dir;
        rig.weaponPivot.position.z = 6;
      }
    } else {
      const t = Math.min(1, atk.timer / Math.max(1, atk.recoveryMs));
      rig.weaponPivot.rotation.y *= 1 - t * 0.25;
      rig.weaponPivot.position.z *= 1 - t * 0.25;
    }
  }

  rig.parryArc.visible = f.parryWindowTimer > 0;
  rig.hyperRing.visible = f.attack !== null && f.attack.hyperArmor;
  if (rig.hyperRing.visible) {
    const hs = 1 + Math.sin(nowSec * 14) * 0.1;
    rig.hyperRing.scale.set(hs, hs, 1);
  }
  rig.kimChungDome.visible = f.invulnerableTimer > 0;
  if (rig.kimChungDome.visible) {
    rig.kimChungDome.rotation.y = nowSec * 2;
  }
}
