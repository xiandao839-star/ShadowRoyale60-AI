import * as THREE from 'three';
import { CLASS_CONFIGS, RARITY_CONFIGS } from './constants';
import { Fighter, FighterClassId } from './types';

export interface FighterRig3D {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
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
  elemAuraMat: THREE.MeshBasicMaterial;
  goldMat: THREE.MeshStandardMaterial;
  weaponGroups: Partial<Record<FighterClassId, THREE.Group>>;
  displayedWeaponClass: FighterClassId | null;
  baseColor: number;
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

const RUNE_TEX = createRuneRingTexture();

// Elemental glow colors per weapon class (Fire, Ice, Lightning, Blood/Poison, Wind)
const ELEMENTAL_GLOW: Record<FighterClassId, number> = {
  sword: 0x38bdf8,      // Băng / Lôi Kiếm (Cyan-Ice)
  assassin: 0xc026d3,   // Huyết / Độc Chủy (Neon Violet)
  greatsword: 0xff5500, // Hỏa Diễm Trọng Đao (Molten Flame)
  spear: 0xfacc15,      // Lôi Long Trường Thương (Golden Lightning)
  archer: 0x10b981,     // Phong Linh Trường Cung (Emerald Wind)
  tangmen: 0xf43f5e,    // Độc Hoa Thiết Phiến (Crimson Poison)
};

// Custom Sharp Tapered Blade Geometry (NO flat boxes!)
function createSharpBladeGeometry(width: number, length: number, thickness: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(width * 0.5, length * 0.14);
  shape.lineTo(width * 0.42, length * 0.82);
  shape.lineTo(0, length);
  shape.lineTo(-width * 0.42, length * 0.82);
  shape.lineTo(-width * 0.5, length * 0.14);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.35,
    bevelSize: width * 0.08,
    bevelSegments: 1,
  });
  geo.rotateX(Math.PI / 2); // Point forward along +Z!
  return geo;
}

// Shared reusable articulated geometries for crisp 60 FPS performance with 60 3D warriors
const GEO = {
  // Articulated Body Parts (Heroic V-taper MOBA proportions!)
  chest: new THREE.CylinderGeometry(9.5, 6.2, 14, 6),
  waist: new THREE.CylinderGeometry(6.4, 7.6, 5, 6),
  tasset: new THREE.BoxGeometry(11, 8, 2.2),
  legUpper: new THREE.BoxGeometry(4.2, 9, 4.6),
  legBoot: new THREE.BoxGeometry(4.6, 8, 6.2),
  armUpper: new THREE.BoxGeometry(3.6, 8.5, 3.8),
  armBracer: new THREE.BoxGeometry(4.1, 7.5, 4.2),
  pauldronSpike: new THREE.ConeGeometry(5.6, 11, 5),
  head: new THREE.OctahedronGeometry(6.2, 2),
  cape: new THREE.PlaneGeometry(16, 26, 2, 3),

  // Headgear
  hatCone: new THREE.ConeGeometry(16.5, 8.2, 12),
  helmCrest: new THREE.ConeGeometry(3.2, 12, 4),
  horn: new THREE.ConeGeometry(2.2, 9.5, 5),
  hairBun: new THREE.OctahedronGeometry(3.8, 1),

  // Ground VFX
  auraRing: new THREE.PlaneGeometry(54, 54),
  focusRing: new THREE.RingGeometry(28, 32, 28),
  telegraphCone: new THREE.CircleGeometry(1, 18, -Math.PI * 0.38, Math.PI * 0.76),
  parryArc: new THREE.TorusGeometry(28, 2.6, 8, 22, Math.PI * 0.78),
  hyperRing: new THREE.TorusGeometry(26, 2.4, 8, 24),
  kimChungDome: new THREE.SphereGeometry(32, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.65),

  // Sharp Sculpted Oversized Elemental Weapons!
  swordBlade: createSharpBladeGeometry(5.2, 52, 1.4),
  swordCore: createSharpBladeGeometry(2.4, 48, 2.0),
  swordGuard: new THREE.BoxGeometry(16, 3.2, 3.6),
  daggerBlade: createSharpBladeGeometry(3.8, 30, 1.2),
  greatswordBlade: createSharpBladeGeometry(11.5, 64, 2.2),
  greatswordCore: createSharpBladeGeometry(5.2, 58, 3.0),
  spearShaft: new THREE.CylinderGeometry(1.5, 1.8, 78, 6),
  spearTip: createSharpBladeGeometry(6.4, 22, 1.8),
  bowArc: new THREE.TorusGeometry(20, 2.0, 6, 18, Math.PI * 0.96),
  fanBlade: new THREE.CylinderGeometry(20, 2.5, 2.0, 9, 1, false, -0.78, 1.56),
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
  const cfg = CLASS_CONFIGS[classId];
  const elemColor = ELEMENTAL_GLOW[classId];

  const root = new THREE.Group();
  root.scale.setScalar(2.05); // 1.8x Bold Heroic MOBA Scale!
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: cfg.color,
    roughness: 0.42,
    metalness: 0.32,
  });

  const darkUnderMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.68,
    metalness: 0.25,
  });

  const armorMat = new THREE.MeshStandardMaterial({
    color: RARITY_CONFIGS.common.color,
    roughness: 0.26,
    metalness: 0.78,
  });

  const weaponMat = new THREE.MeshStandardMaterial({
    color: RARITY_CONFIGS.common.color,
    emissive: elemColor,
    emissiveIntensity: 0.9,
    roughness: 0.16,
    metalness: 0.88,
  });

  const elemAuraMat = new THREE.MeshBasicMaterial({
    color: elemColor,
    transparent: true,
    opacity: 0.95,
  });

  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xfde68a,
    roughness: 0.58,
  });

  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xb45309,
    emissiveIntensity: 0.35,
    roughness: 0.22,
    metalness: 0.9,
  });

  // === 1. ARTICULATED LEGS (HIP PIVOT -> THIGH + ARMORED BOOT) ===
  const buildLeg = (side: -1 | 1): THREE.Group => {
    const hip = new THREE.Group();
    hip.position.set(side * 4.4, 15, 0);

    const thigh = new THREE.Mesh(GEO.legUpper, darkUnderMat);
    thigh.position.y = -4.5;
    thigh.castShadow = true;
    hip.add(thigh);

    const boot = new THREE.Mesh(GEO.legBoot, armorMat);
    boot.position.set(0, -11.5, 0.8);
    boot.castShadow = true;
    addOutline(boot, 1.13);
    hip.add(boot);

    bodyGroup.add(hip);
    return hip;
  };
  const legL = buildLeg(-1);
  const legR = buildLeg(1);

  // === 2. SCULPTED V-TAPER ARMORED TORSO & WAIST TASSETS ===
  const waist = new THREE.Mesh(GEO.waist, darkUnderMat);
  waist.position.y = 17;
  bodyGroup.add(waist);

  const belt = new THREE.Mesh(new THREE.BoxGeometry(14, 3, 10), goldMat);
  belt.position.y = 16.5;
  bodyGroup.add(belt);

  const frontTasset = new THREE.Mesh(GEO.tasset, bodyMat);
  frontTasset.position.set(0, 12.5, 5.2);
  frontTasset.rotation.x = -0.18;
  bodyGroup.add(frontTasset);

  const chest = new THREE.Mesh(GEO.chest, bodyMat);
  chest.position.y = 25.5;
  chest.scale.set(1.12, 1, 0.78);
  chest.castShadow = true;
  addOutline(chest, 1.11);
  bodyGroup.add(chest);

  const crestCore = new THREE.Mesh(new THREE.OctahedronGeometry(2.6, 0), elemAuraMat);
  crestCore.position.set(0, 26.5, 7.2);
  bodyGroup.add(crestCore);

  // === 3. SHARP SPIKED SHOULDER PAULDRONS ===
  const pauldronScale = classId === 'greatsword' ? 1.4 : 1.0;
  const pauldronL = new THREE.Mesh(GEO.pauldronSpike, armorMat);
  pauldronL.position.set(-11.5 * pauldronScale, 31.5, 0);
  pauldronL.rotation.z = 0.82;
  pauldronL.scale.setScalar(pauldronScale);
  pauldronL.castShadow = true;
  addOutline(pauldronL, 1.14);
  bodyGroup.add(pauldronL);

  const pauldronR = new THREE.Mesh(GEO.pauldronSpike, armorMat);
  pauldronR.position.set(11.5 * pauldronScale, 31.5, 0);
  pauldronR.rotation.z = -0.82;
  pauldronR.scale.setScalar(pauldronScale);
  pauldronR.castShadow = true;
  addOutline(pauldronR, 1.14);
  bodyGroup.add(pauldronR);

  // === 4. FLOWING DYNAMIC CAPE & CLASS SCARF ===
  const capeColor = classId === 'sword' ? 0xe0f2fe : cfg.cloakColor;
  const capeMat = new THREE.MeshStandardMaterial({
    color: capeColor,
    emissive: cfg.cloakColor,
    emissiveIntensity: 0.14,
    roughness: 0.65,
    side: THREE.DoubleSide,
  });
  const capeMesh = new THREE.Mesh(GEO.cape, capeMat);
  capeMesh.position.set(0, 19, -9.5);
  capeMesh.rotation.x = 0.34;
  capeMesh.castShadow = true;
  bodyGroup.add(capeMesh);

  // === 5. ARTICULATED ARMS (LEFT OFF-HAND & RIGHT WEAPON ARM) ===
  const armL = new THREE.Group();
  armL.position.set(-10.2, 30, 0);
  const armLUpper = new THREE.Mesh(GEO.armUpper, darkUnderMat);
  armLUpper.position.y = -4;
  armL.add(armLUpper);
  const armLBracer = new THREE.Mesh(GEO.armBracer, armorMat);
  armLBracer.position.set(0, -10.5, 1.5);
  armLBracer.rotation.x = -0.3;
  armL.add(armLBracer);
  bodyGroup.add(armL);

  const armR = new THREE.Group();
  armR.position.set(10.2, 30, 0);
  const armRUpper = new THREE.Mesh(GEO.armUpper, darkUnderMat);
  armRUpper.position.y = -4;
  armR.add(armRUpper);
  const armRBracer = new THREE.Mesh(GEO.armBracer, armorMat);
  armRBracer.position.set(0, -10.5, 2.2);
  armRBracer.rotation.x = -0.5;
  armR.add(armRBracer);
  bodyGroup.add(armR);

  // === 6. HEROIC HEAD & UNIQUE WUXIA SILHOUETTE HEADGEAR ===
  const head = new THREE.Mesh(GEO.head, classId === 'assassin' ? darkUnderMat : skinMat);
  head.position.set(0, 38, 0);
  head.castShadow = true;
  bodyGroup.add(head);

  const redPlumeMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0x991b1b,
    emissiveIntensity: 0.35,
    roughness: 0.55,
  });

  if (classId === 'sword') {
    // Kiếm Khách: Nón lá trúc rộng vành + dải lụa trắng-xanh!
    const bambooMat = new THREE.MeshStandardMaterial({ color: 0xd9b878, roughness: 0.72 });
    const hat = new THREE.Mesh(GEO.hatCone, bambooMat);
    hat.scale.set(1.16, 1.0, 1.16);
    hat.position.set(0, 44.8, 0);
    hat.castShadow = true;
    addOutline(hat, 1.07);
    bodyGroup.add(hat);
    const hatBand = new THREE.Mesh(new THREE.TorusGeometry(8.5, 0.9, 6, 16), elemAuraMat);
    hatBand.rotation.x = Math.PI / 2;
    hatBand.position.set(0, 42.5, 0);
    bodyGroup.add(hatBand);
  } else if (classId === 'spear') {
    // Thương Thủ: Mũ trụ võ tướng + chùm lông đuôi trĩ đỏ rực vút cao!
    const helm = new THREE.Mesh(GEO.head, goldMat);
    helm.position.set(0, 38.6, 0);
    helm.scale.setScalar(1.14);
    addOutline(helm, 1.1);
    bodyGroup.add(helm);
    const plumeBase = new THREE.Mesh(new THREE.ConeGeometry(3.2, 16, 6), redPlumeMat);
    plumeBase.position.set(0, 50, -3.5);
    plumeBase.rotation.x = -0.55;
    bodyGroup.add(plumeBase);
    const plumeTail = new THREE.Mesh(new THREE.ConeGeometry(2.2, 14, 6), redPlumeMat);
    plumeTail.position.set(0, 48, -10.5);
    plumeTail.rotation.x = -1.15;
    bodyGroup.add(plumeTail);
  } else if (classId === 'greatsword') {
    // Đại Đao Trọng Giáp: Mũ chiến thần sừng trâu khổng lồ!
    const helm = new THREE.Mesh(GEO.head, armorMat);
    helm.position.set(0, 38.5, 0);
    helm.scale.setScalar(1.22);
    addOutline(helm, 1.1);
    bodyGroup.add(helm);
    const crest = new THREE.Mesh(GEO.helmCrest, elemAuraMat);
    crest.position.set(0, 48, -1);
    bodyGroup.add(crest);
    const hornL = new THREE.Mesh(GEO.horn, goldMat);
    hornL.position.set(-9.5, 45.5, 2.5);
    hornL.rotation.z = 0.78;
    hornL.scale.setScalar(1.45);
    bodyGroup.add(hornL);
    const hornR = new THREE.Mesh(GEO.horn, goldMat);
    hornR.position.set(9.5, 45.5, 2.5);
    hornR.rotation.z = -0.78;
    hornR.scale.setScalar(1.45);
    bodyGroup.add(hornR);
  } else if (classId === 'assassin') {
    // Sát Thủ: Khăn bịt mặt hắc y + khăn choàng cổ đỏ dài phấp phới sau lưng!
    const hood = new THREE.Mesh(GEO.head, darkUnderMat);
    hood.position.set(0, 38.5, -1);
    hood.scale.set(1.18, 1.15, 1.2);
    bodyGroup.add(hood);
    const mask = new THREE.Mesh(new THREE.BoxGeometry(9.2, 4.2, 4.2), darkUnderMat);
    mask.position.set(0, 36.2, 4.6);
    bodyGroup.add(mask);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(8, 1.8, 2), elemAuraMat);
    visor.position.set(0, 38.6, 6.2);
    bodyGroup.add(visor);
    const redScarf = new THREE.Mesh(new THREE.BoxGeometry(6, 20, 1.5), redPlumeMat);
    redScarf.position.set(0, 26, -9.2);
    redScarf.rotation.x = 0.55;
    bodyGroup.add(redScarf);
  } else if (classId === 'archer') {
    // Thần Tiễn: Áo choàng thợ săn có mũ trùm đầu + ống tên!
    const hood = new THREE.Mesh(GEO.head, capeMat);
    hood.position.set(0, 38.5, -1.2);
    hood.scale.set(1.18, 1.12, 1.22);
    bodyGroup.add(hood);
    const quiver = new THREE.Mesh(
      new THREE.CylinderGeometry(3.0, 2.4, 20, 6),
      new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.8 })
    );
    quiver.position.set(5.5, 25, -9.5);
    quiver.rotation.z = -0.35;
    bodyGroup.add(quiver);
  } else {
    // Đường Môn: Y phục công tử + mũ quan & trâm ngọc phát sáng!
    const hair = new THREE.Mesh(GEO.head, darkUnderMat);
    hair.position.set(0, 39, -0.8);
    hair.scale.setScalar(1.06);
    bodyGroup.add(hair);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 4.4, 5.5, 6), goldMat);
    crown.position.set(0, 44.5, -0.6);
    bodyGroup.add(crown);
    const jadePin = new THREE.Mesh(new THREE.OctahedronGeometry(2.8, 0), elemAuraMat);
    jadePin.position.set(0, 47.2, 1.5);
    bodyGroup.add(jadePin);
  }

  // === 7. DYNAMIC DUAL-WEAPON PIVOT (Starts hidden when Unarmed / Tay Trắng!) ===
  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0, 22, 2);
  weaponPivot.visible = false;
  bodyGroup.add(weaponPivot);
  const weaponGlowMeshes: THREE.Mesh[] = [];
  const weaponGroups: Partial<Record<FighterClassId, THREE.Group>> = {};

  // === 8. GROUND RUNE AURA, FOCUS RING, TELEGRAPH CONE & COMBAT SHIELDS ===
  const auraRing = new THREE.Mesh(
    GEO.auraRing,
    new THREE.MeshBasicMaterial({
      map: RUNE_TEX,
      color: elemColor,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  auraRing.rotation.x = -Math.PI / 2;
  auraRing.position.y = 0.9;
  root.add(auraRing);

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
  focusRing.position.y = 1.25;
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
  telegraphMesh.position.y = 1.35;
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
  parryArc.rotation.z = -Math.PI * 0.38;
  parryArc.position.y = 22;
  parryArc.visible = false;
  bodyGroup.add(parryArc);

  const hyperRing = new THREE.Mesh(
    GEO.hyperRing,
    new THREE.MeshBasicMaterial({
      color: 0xff5500,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
    })
  );
  hyperRing.rotation.x = Math.PI / 2;
  hyperRing.position.y = 18;
  hyperRing.visible = false;
  bodyGroup.add(hyperRing);

  const kimChungDome = new THREE.Mesh(
    GEO.kimChungDome,
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.4,
      wireframe: true,
    })
  );
  kimChungDome.position.y = 6;
  kimChungDome.visible = false;
  root.add(kimChungDome);

  return {
    root,
    bodyGroup,
    legL,
    legR,
    armL,
    armR,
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
    elemAuraMat,
    goldMat,
    weaponGroups,
    displayedWeaponClass: null,
    baseColor: cfg.color,
  };
}

function buildWeaponGroup3D(
  wClass: FighterClassId,
  weaponMat: THREE.MeshStandardMaterial,
  elemAuraMat: THREE.MeshBasicMaterial,
  goldMat: THREE.MeshStandardMaterial
): THREE.Group {
  const grp = new THREE.Group();
  const tasselMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

  if (wClass === 'sword') {
    // Trường Kiếm: Lưỡi kiếm dài có rãnh huyết, chuôi vàng kim, dải lụa tua rua bay ở đuôi kiếm!
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 10, 6), goldMat);
    grip.rotation.x = Math.PI / 2;
    grip.position.set(11, 0, 2);
    grp.add(grip);
    const hilt = new THREE.Mesh(GEO.swordGuard, goldMat);
    hilt.position.set(11, 0, 8);
    grp.add(hilt);
    const blade = new THREE.Mesh(GEO.swordBlade, weaponMat);
    blade.position.set(11, 0, 9);
    blade.castShadow = true;
    addOutline(blade, 1.12);
    grp.add(blade);
    const bloodGroove = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 1.8, 38),
      new THREE.MeshBasicMaterial({ color: 0x991b1b })
    );
    bloodGroove.position.set(11, 0.7, 30);
    grp.add(bloodGroove);
    const core = new THREE.Mesh(GEO.swordCore, elemAuraMat);
    core.position.set(11, 0.3, 10);
    grp.add(core);
    // Dải lụa tua rua ở đuôi kiếm
    const tassel = new THREE.Mesh(new THREE.ConeGeometry(2.0, 12, 5), tasselMat);
    tassel.rotation.x = -Math.PI / 2 + 0.35;
    tassel.position.set(11, -1.5, -6);
    grp.add(tassel);
  } else if (wClass === 'assassin') {
    const bladeR = new THREE.Mesh(GEO.daggerBlade, weaponMat);
    bladeR.position.set(12, 0, 6);
    bladeR.rotation.y = 0.18;
    addOutline(bladeR, 1.14);
    grp.add(bladeR);
    const bladeL = new THREE.Mesh(GEO.daggerBlade, weaponMat);
    bladeL.position.set(-12, 0, 6);
    bladeL.rotation.y = -0.18;
    addOutline(bladeL, 1.14);
    grp.add(bladeL);
  } else if (wClass === 'greatsword') {
    // Trọng Đại Đao: Bản đao khổng lồ răng cưa rực lửa dung nham!
    const guard = new THREE.Mesh(new THREE.BoxGeometry(24, 5, 5.5), goldMat);
    guard.position.set(13, 2, 7);
    grp.add(guard);
    const blade = new THREE.Mesh(GEO.greatswordBlade, weaponMat);
    blade.position.set(13, 2, 8);
    blade.scale.set(1.15, 1.1, 1.12);
    blade.castShadow = true;
    addOutline(blade, 1.1);
    grp.add(blade);
    const lavaMat = new THREE.MeshBasicMaterial({ color: 0xff5500 });
    for (let t = 0; t < 4; t++) {
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(2.6, 7.5, 4), lavaMat);
      tooth.rotation.z = -Math.PI / 2;
      tooth.position.set(19.5, 2.5, 22 + t * 11);
      grp.add(tooth);
    }
    const flameCore = new THREE.Mesh(GEO.greatswordCore, lavaMat);
    flameCore.position.set(13, 2.6, 10);
    grp.add(flameCore);
  } else if (wClass === 'spear') {
    // Trường Thương: Cán thương dài 1.5x chiều cao người (~96), mũi bạc & chùm tua đỏ rực!
    const shaft = new THREE.Mesh(GEO.spearShaft, goldMat);
    shaft.rotation.x = Math.PI / 2;
    shaft.scale.set(1.1, 1.24, 1.1);
    shaft.position.set(12, 0, 18);
    grp.add(shaft);
    const tip = new THREE.Mesh(GEO.spearTip, weaponMat);
    tip.position.set(12, 0, 64);
    tip.scale.setScalar(1.22);
    addOutline(tip, 1.14);
    grp.add(tip);
    const redTassel = new THREE.Mesh(new THREE.ConeGeometry(4.2, 11, 7), tasselMat);
    redTassel.rotation.x = -Math.PI / 2;
    redTassel.position.set(12, 0, 59);
    grp.add(redTassel);
    const coil = new THREE.Mesh(new THREE.TorusGeometry(4.6, 1.1, 6, 12), elemAuraMat);
    coil.position.set(12, 0, 63);
    grp.add(coil);
  } else if (wClass === 'archer') {
    // Thần Cung: Cánh cung uốn cong phát sáng + dây cung năng lượng + mũi tên ánh sáng!
    const bow = new THREE.Mesh(GEO.bowArc, weaponMat);
    bow.rotation.x = Math.PI / 2;
    bow.rotation.z = -Math.PI * 0.48;
    bow.position.set(11, 3, 12);
    bow.scale.setScalar(1.15);
    addOutline(bow, 1.12);
    grp.add(bow);
    const bowString = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 44, 5), elemAuraMat);
    bowString.position.set(11, 3, 8);
    grp.add(bowString);
    const energyArrow = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 0.5, 38, 5), elemAuraMat);
    energyArrow.rotation.x = Math.PI / 2;
    energyArrow.position.set(11, 3, 22);
    grp.add(energyArrow);
  } else {
    // Quạt Ám Khí: Quạt sắt mở xòe nan quạt phát quang!
    const fan = new THREE.Mesh(GEO.fanBlade, weaponMat);
    fan.position.set(12, 1, 14);
    fan.rotation.y = Math.PI / 2;
    addOutline(fan, 1.12);
    grp.add(fan);
    for (let r = -2; r <= 2; r++) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.8, 21), elemAuraMat);
      rib.position.set(12, 1.6, 14);
      rib.rotation.y = r * 0.28;
      rib.translateZ(9);
      grp.add(rib);
    }
    const rim = new THREE.Mesh(new THREE.TorusGeometry(20, 1.3, 6, 12, 1.56), elemAuraMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(12, 1.5, 14);
    grp.add(rim);
  }
  return grp;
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

  // 1. Glowing Ground Rune Circle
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

  // 2. Tall Vertical Loot Beam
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

  // 3. Large Spinning 3D Item Model floating at y = 32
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
    blade.scale.setScalar(1.35);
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
 * Updates articulated multi-jointed 3D warrior animation every frame:
 * - Supports Unarmed (Tay Trắng) & Instant Dual-Weapon 3D Mesh Switching!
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

  // Dynamic 3D Dual-Weapon Switching (Unarmed vs Equipped Slot 1 / Slot 2)
  const activeSlot = f.weapons[f.activeWeaponIdx];
  const wantClass = activeSlot ? activeSlot.classId : null;
  if (rig.displayedWeaponClass !== wantClass) {
    if (rig.displayedWeaponClass && rig.weaponGroups[rig.displayedWeaponClass]) {
      rig.weaponGroups[rig.displayedWeaponClass]!.visible = false;
    }
    rig.displayedWeaponClass = wantClass;
    if (wantClass) {
      let wGrp = rig.weaponGroups[wantClass];
      if (!wGrp) {
        wGrp = buildWeaponGroup3D(wantClass, rig.weaponMat, rig.elemAuraMat, rig.goldMat);
        rig.weaponGroups[wantClass] = wGrp;
        rig.weaponPivot.add(wGrp);
      }
      wGrp.visible = true;
      rig.weaponPivot.visible = true;
      rig.elemAuraMat.color.setHex(ELEMENTAL_GLOW[wantClass]);
    } else {
      rig.weaponPivot.visible = false;
    }
  }

  // Dynamic leg striding & arm swinging while running!
  const speed = Math.hypot(f.vx, f.vy);
  const isMoving = speed > 18 || f.dashTimer > 0;
  const stride = isMoving ? Math.sin(f.walkPhase * 1.4) * 0.72 : 0;

  rig.legL.rotation.x = stride;
  rig.legR.rotation.x = -stride;
  rig.armL.rotation.x = -stride * 0.85;
  rig.bodyGroup.position.y = isMoving ? Math.abs(Math.sin(f.walkPhase * 1.4)) * 2.6 : Math.sin(nowSec * 3.5 + f.id) * 0.6;
  rig.bodyGroup.rotation.x = f.dashTimer > 0 ? 0.38 : isMoving ? 0.22 : 0;

  // Flowing Cape billows more dramatically when running or dashing
  rig.capeMesh.rotation.x =
    (f.dashTimer > 0 ? 0.85 : isMoving ? 0.56 : 0.32) + Math.sin(nowSec * 9 + f.id) * 0.12;

  // Rotating Rune Circle under feet
  rig.auraRing.rotation.z = nowSec * 1.2 + f.id;

  // Update Weapon & Armor Rarity Glow (5 tiers: White -> Blue -> Purple -> Gold -> Red!)
  const wCfg = RARITY_CONFIGS[activeSlot ? activeSlot.rarity : f.weaponRarity];
  const aCfg = RARITY_CONFIGS[f.armorRarity];
  const elemCol = ELEMENTAL_GLOW[wantClass ?? f.classId];
  rig.weaponMat.color.setHex(wCfg.color);
  rig.weaponMat.emissive.setHex(wCfg.tier >= 4 ? wCfg.color : elemCol);
  rig.weaponMat.emissiveIntensity = 0.65 + wCfg.tier * 0.28;
  rig.armorMat.color.setHex(aCfg.color);

  // Hit flash / Parry flash / Stagger visual
  if (f.hitFlashTimer > 0) {
    rig.bodyMat.color.setHex(0xffffff);
    rig.bodyMat.emissive.setHex(0xf43f5e);
    rig.bodyMat.emissiveIntensity = 1.2;
  } else if (f.parryFlashTimer > 0) {
    rig.bodyMat.color.setHex(0xfef08a);
    rig.bodyMat.emissive.setHex(0xfacc15);
    rig.bodyMat.emissiveIntensity = 1.4;
  } else if (f.staggerTimer > 0) {
    rig.bodyMat.color.setHex(0x94a3b8);
    rig.bodyMat.emissive.setHex(0x000000);
    rig.bodyMat.emissiveIntensity = 0;
  } else {
    rig.bodyMat.color.setHex(rig.baseColor);
    rig.bodyMat.emissive.setHex(0x000000);
    rig.bodyMat.emissiveIntensity = 0;
  }

  // Stealth transparency in bushes
  const alpha = f.stealthAlpha;
  rig.bodyMat.transparent = alpha < 0.98;
  rig.bodyMat.opacity = alpha;

  // Weapon Swing + Right Arm Animation + Parry Guard Pose + Ground Telegraph Cone!
  if (f.parryWindowTimer > 0) {
    // Parry stance: giơ ngang vũ khí chắn trước ngực + bùng nổ khiên ánh sáng vàng!
    rig.weaponPivot.rotation.y = Math.PI * 0.48;
    rig.weaponPivot.rotation.x = -0.35;
    rig.armR.rotation.x = -0.95;
    rig.telegraphMesh.visible = false;
  } else if (f.attack) {
    const atk = f.attack;
    if (atk.phase === 'startup') {
      const p = Math.min(1, atk.timer / Math.max(1, atk.startupMs));
      rig.weaponPivot.rotation.y = -atk.swingDir * (0.65 + p * 0.8);
      rig.weaponPivot.rotation.x = -0.35 * p;
      rig.armR.rotation.x = -0.95 * p;
      rig.telegraphMesh.visible = true;
      rig.telegraphMesh.rotation.z = Math.PI / 2 - atk.angle;
      const sc = Math.max(36, Math.min(atk.range, 160)) / 1.62;
      rig.telegraphMesh.scale.set(sc, sc, 1);
      (rig.telegraphMesh.material as THREE.MeshBasicMaterial).color.setHex(
        atk.hyperArmor ? 0xff5500 : 0xf43f5e
      );
      (rig.telegraphMesh.material as THREE.MeshBasicMaterial).opacity = 0.28 + p * 0.32;
    } else if (atk.phase === 'active') {
      const p = Math.min(1, atk.timer / Math.max(1, atk.activeMs));
      rig.weaponPivot.rotation.y = atk.swingDir * (-1.45 + p * 2.95);
      rig.weaponPivot.rotation.x = 0.22;
      rig.armR.rotation.x = -1.2 + p * 1.4;
      rig.telegraphMesh.visible = false;
    } else {
      rig.weaponPivot.rotation.y *= 0.8;
      rig.weaponPivot.rotation.x *= 0.8;
      rig.armR.rotation.x *= 0.8;
      rig.telegraphMesh.visible = false;
    }
  } else {
    rig.weaponPivot.rotation.y = Math.sin(nowSec * 3.2 + f.id) * 0.08;
    rig.weaponPivot.rotation.x = 0;
    rig.armR.rotation.x = stride * 0.65;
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
  rig.hyperRing.visible = f.attack !== null && f.attack.hyperArmor;
  rig.kimChungDome.visible = f.invulnerableTimer > 0;
  if (f.invulnerableTimer > 0) rig.kimChungDome.rotation.y = nowSec * 3.8;
}
