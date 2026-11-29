import * as THREE from 'three';
import { CLASS_CONFIGS, RARITY_CONFIGS } from './constants';
import { getCachedCharacterGLB } from './glbAssets';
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
  spineBone: THREE.Object3D | null;
  rightArmBone: THREE.Object3D | null;
  handSlotR: THREE.Object3D | null;
  capeMesh: THREE.Mesh | null;
  armorMat: THREE.MeshStandardMaterial;
  bodyTintMats: THREE.MeshStandardMaterial[];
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
  shadowDisc: new THREE.PlaneGeometry(82, 82),
  auraRing: new THREE.PlaneGeometry(98, 98),
  focusRing: new THREE.RingGeometry(50, 58, 32),
  telegraphCone: new THREE.CircleGeometry(1, 18, -Math.PI * 0.38, Math.PI * 0.76),
  parryArc: new THREE.TorusGeometry(48, 4.2, 8, 24, Math.PI * 0.9),
  hyperRing: new THREE.TorusGeometry(46, 3.8, 8, 24),
  kimChungDome: new THREE.SphereGeometry(58, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.65),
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
 * Oversized, detailed Wuxia weapons scaled for Mixamo hand bone space (~100cm/m)
 */
function buildHandWeaponMesh(wClass: FighterClassId): THREE.Group {
  const grp = new THREE.Group();
  const color = ELEMENTAL_GLOW[wClass];
  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    emissive: color,
    emissiveIntensity: 0.85,
    metalness: 0.88,
    roughness: 0.16,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    metalness: 0.9,
    roughness: 0.22,
  });
  const glowMat = new THREE.MeshBasicMaterial({ color });
  const redMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

  // Mixamo hand bone is in centimeter-scale (parent scaled 0.01 inside GLB -> 100 units = 1m)
  if (wClass === 'sword' || wClass === 'assassin') {
    const len = wClass === 'sword' ? 125 : 85;
    const guard = new THREE.Mesh(new THREE.BoxGeometry(28, 6, 9), goldMat);
    guard.position.set(0, 12, 0);
    grp.add(guard);
    const blade = new THREE.Mesh(new THREE.ConeGeometry(7.5, len, 4), bladeMat);
    blade.position.set(0, 14 + len * 0.5, 0);
    grp.add(blade);
    const tassel = new THREE.Mesh(new THREE.ConeGeometry(4.5, 20, 5), redMat);
    tassel.rotation.x = Math.PI;
    tassel.position.set(0, -14, 0);
    grp.add(tassel);
  } else if (wClass === 'greatsword') {
    const guard = new THREE.Mesh(new THREE.BoxGeometry(40, 8, 12), goldMat);
    guard.position.set(0, 14, 0);
    grp.add(guard);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(22, 165, 6), bladeMat);
    blade.position.set(0, 96, 0);
    grp.add(blade);
    for (let t = 0; t < 4; t++) {
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(6, 16, 4), glowMat);
      tooth.rotation.z = -Math.PI / 2;
      tooth.position.set(14, 45 + t * 32, 0);
      grp.add(tooth);
    }
  } else if (wClass === 'spear' || wClass === 'monk') {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 4.2, 235, 6), goldMat);
    shaft.position.set(0, 92, 0);
    grp.add(shaft);
    if (wClass === 'spear') {
      const tip = new THREE.Mesh(new THREE.ConeGeometry(10, 44, 4), bladeMat);
      tip.position.set(0, 222, 0);
      grp.add(tip);
      const tassel = new THREE.Mesh(new THREE.ConeGeometry(9, 26, 6), redMat);
      tassel.rotation.x = Math.PI;
      tassel.position.set(0, 192, 0);
      grp.add(tassel);
    } else {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(17, 3.2, 6, 12), glowMat);
      ring.position.set(0, 212, 0);
      grp.add(ring);
    }
  } else if (wClass === 'archer') {
    const bow = new THREE.Mesh(new THREE.TorusGeometry(62, 4.5, 6, 16, Math.PI), bladeMat);
    bow.rotation.z = -Math.PI / 2;
    bow.position.set(0, 10, 22);
    grp.add(bow);
    const str = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 122, 4), glowMat);
    str.position.set(0, 10, 22);
    grp.add(str);
  } else {
    const fan = new THREE.Mesh(
      new THREE.CylinderGeometry(58, 6, 4, 9, 1, false, -0.85, 1.7),
      glowMat
    );
    fan.rotation.x = Math.PI / 2;
    fan.position.set(0, 32, 14);
    grp.add(fan);
  }

  grp.rotation.x = Math.PI * 0.46;
  return grp;
}

function attachHeroicArmorAndHeadgear(
  cloned: THREE.Group,
  classId: FighterClassId,
  armorMat: THREE.MeshStandardMaterial
): { capeMesh: THREE.Mesh | null } {
  const cfg = CLASS_CONFIGS[classId];
  const elemColor = ELEMENTAL_GLOW[classId];
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    metalness: 0.85,
    roughness: 0.25,
  });
  const glowMat = new THREE.MeshBasicMaterial({ color: elemColor });
  const redMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0x991b1b,
    emissiveIntensity: 0.35,
    roughness: 0.55,
  });

  // 1. Sculpted Metallic Pauldrons on Left & Right Shoulders
  const shL = cloned.getObjectByName('mixamorig:LeftShoulder') ?? cloned.getObjectByName('mixamorigLeftShoulder');
  const shR = cloned.getObjectByName('mixamorig:RightShoulder') ?? cloned.getObjectByName('mixamorigRightShoulder');
  const pScale = classId === 'greatsword' || classId === 'monk' ? 1.35 : 1.0;
  if (shL) {
    const pL = new THREE.Mesh(new THREE.ConeGeometry(13 * pScale, 24 * pScale, 5), armorMat);
    pL.position.set(0, 12, 0);
    pL.rotation.z = 0.65;
    shL.add(pL);
  }
  if (shR) {
    const pR = new THREE.Mesh(new THREE.ConeGeometry(13 * pScale, 24 * pScale, 5), armorMat);
    pR.position.set(0, 12, 0);
    pR.rotation.z = -0.65;
    shR.add(pR);
  }

  // 2. Flowing Heroic Cape on Spine2
  let capeMesh: THREE.Mesh | null = null;
  const spine2 = cloned.getObjectByName('mixamorig:Spine2') ?? cloned.getObjectByName('mixamorigSpine2');
  if (spine2) {
    const capeMat = new THREE.MeshStandardMaterial({
      color: classId === 'sword' ? 0xe0f2fe : cfg.cloakColor,
      emissive: cfg.cloakColor,
      emissiveIntensity: 0.16,
      roughness: 0.6,
      side: THREE.DoubleSide,
    });
    capeMesh = new THREE.Mesh(new THREE.PlaneGeometry(46, 98, 2, 3), capeMat);
    capeMesh.position.set(0, -34, -18);
    capeMesh.rotation.x = 0.28;
    spine2.add(capeMesh);
  }

  // 3. Unique Wuxia Headgear on Head Bone
  const head = cloned.getObjectByName('mixamorig:Head') ?? cloned.getObjectByName('mixamorigHead');
  if (head) {
    if (classId === 'sword' || classId === 'monk') {
      // Wide Bamboo Hat (Nón lá trúc rộng vành)
      const hat = new THREE.Mesh(
        new THREE.ConeGeometry(34, 15, 14),
        new THREE.MeshStandardMaterial({ color: 0xd4b475, roughness: 0.72 })
      );
      hat.position.set(0, 20, 0);
      head.add(hat);
      const band = new THREE.Mesh(new THREE.TorusGeometry(17, 1.8, 6, 16), glowMat);
      band.rotation.x = Math.PI / 2;
      band.position.set(0, 15, 0);
      head.add(band);
    } else if (classId === 'greatsword') {
      // Horned War God Helm (Mũ chiến thần sừng trâu)
      const hornL = new THREE.Mesh(new THREE.ConeGeometry(4.5, 22, 5), goldMat);
      hornL.position.set(-14, 18, 4);
      hornL.rotation.z = 0.75;
      head.add(hornL);
      const hornR = new THREE.Mesh(new THREE.ConeGeometry(4.5, 22, 5), goldMat);
      hornR.position.set(14, 18, 4);
      hornR.rotation.z = -0.75;
      head.add(hornR);
    } else if (classId === 'spear') {
      // Crimson General Plume (Chùm lông đuôi trĩ đỏ rực)
      const plume = new THREE.Mesh(new THREE.ConeGeometry(6, 36, 6), redMat);
      plume.position.set(0, 26, -8);
      plume.rotation.x = -0.65;
      head.add(plume);
    } else if (classId === 'assassin') {
      // Glowing Neon Visor + Crimson Scarf
      const visor = new THREE.Mesh(new THREE.BoxGeometry(16, 3.5, 4), glowMat);
      visor.position.set(0, 10, 12);
      head.add(visor);
    } else if (classId === 'tangmen') {
      // Noble Jade Crown
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(6, 8, 12, 6), goldMat);
      crown.position.set(0, 21, 0);
      head.add(crown);
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(5, 0), glowMat);
      gem.position.set(0, 27, 2);
      head.add(gem);
    }
  }

  return { capeMesh };
}

function findClip(animations: THREE.AnimationClip[], names: string[]): THREE.AnimationClip | null {
  for (const name of names) {
    const found = animations.find((a) => a.name.toLowerCase() === name.toLowerCase());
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

  // 3. Tall Heroic Proportion Rigged 3D Human Holder (1.55x height, broad shoulders, long legs!)
  const modelHolder = new THREE.Group();
  modelHolder.scale.set(58, 66, 58);
  root.add(modelHolder);

  const armorMat = new THREE.MeshStandardMaterial({
    color: RARITY_CONFIGS.common.color,
    emissive: 0x000000,
    emissiveIntensity: 0.1,
    metalness: 0.72,
    roughness: 0.25,
  });

  const placeholderMesh = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.26, 1.15, 4, 8),
    new THREE.MeshStandardMaterial({
      color: CLASS_CONFIGS[classId].color,
      metalness: 0.65,
      roughness: 0.3,
    })
  );
  placeholderMesh.position.y = 0.92;
  modelHolder.add(placeholderMesh);

  const weaponPivot = new THREE.Group();

  // 4. Focus / Telegraph / LineTelegraph / Parry / HyperArmor / KimChung Rings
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
  parryArc.position.y = 58;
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
  hyperRing.position.y = 42;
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
    spineBone: null,
    rightArmBone: null,
    handSlotR: null,
    capeMesh: null,
    armorMat,
    bodyTintMats: [],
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
  clonesThisFrame++;

  const { cloned, animations } = res;
  rig.placeholderMesh.visible = false;

  // Apply metallic class tint to character body materials (cloned per fighter for live rarity glow!)
  const classCol = new THREE.Color(CLASS_CONFIGS[rig.classId].color);
  cloned.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && mesh.material) {
      const srcMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
      if (srcMat instanceof THREE.MeshStandardMaterial) {
        const mat = srcMat.clone();
        mat.metalness = 0.7;
        mat.roughness = 0.28;
        mat.color.lerp(classCol, 0.45);
        mesh.material = mat;
        rig.bodyTintMats.push(mat);
      }
    }
  });

  // Soldier.glb faces -Z natively, Xbot.glb faces +Z; align both cleanly forward
  if (rig.classId === 'greatsword' || rig.classId === 'archer' || rig.classId === 'monk') {
    cloned.rotation.y = Math.PI;
  }

  rig.modelHolder.add(cloned);

  // Attach Metallic Pauldrons, Cape & Wuxia Headgear onto Mixamo Skeleton Bones
  const { capeMesh } = attachHeroicArmorAndHeadgear(cloned, rig.classId, rig.armorMat);
  rig.capeMesh = capeMesh;

  rig.spineBone = cloned.getObjectByName('mixamorig:Spine2') ?? cloned.getObjectByName('mixamorigSpine2') ?? null;
  rig.rightArmBone = cloned.getObjectByName('mixamorig:RightArm') ?? cloned.getObjectByName('mixamorigRightArm') ?? null;
  const handR = cloned.getObjectByName('mixamorig:RightHand') ?? cloned.getObjectByName('mixamorigRightHand') ?? null;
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

  bind('idle', ['Idle', 'idle'], 1.0);
  bind('run', ['Run', 'run'], 1.3);
  bind('walk', ['Walk', 'walk'], 1.15);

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

  // Distance Culling (> 2500px): hide 3D mesh & skip mixer completely!
  if (distToCam > 2500) {
    rig.root.visible = false;
    return;
  }

  // Staggered GLB attachment (max 2 SkeletonUtils clones per frame)
  if (!rig.glbAttached && clonesThisFrame < 2) {
    tryAttachGLB(rig);
  }

  rig.root.visible = true;
  rig.root.position.set(f.x, 0, f.y);
  rig.modelHolder.rotation.y = Math.PI / 2 - f.facing;

  // Live Armor Rarity Metallic Color & Rim Glow Upgrade!
  const aCfg = RARITY_CONFIGS[f.armorRarity];
  rig.armorMat.color.setHex(aCfg.color);
  rig.armorMat.emissive.setHex(aCfg.tier >= 2 ? aCfg.color : 0x000000);
  rig.armorMat.emissiveIntensity = aCfg.tier >= 2 ? 0.18 + aCfg.tier * 0.12 : 0.05;

  for (const bm of rig.bodyTintMats) {
    if (f.hitFlashTimer > 0) {
      bm.emissive.setHex(0xf43f5e);
      bm.emissiveIntensity = 1.1;
    } else if (f.parryFlashTimer > 0) {
      bm.emissive.setHex(0xfacc15);
      bm.emissiveIntensity = 1.25;
    } else {
      bm.emissive.setHex(aCfg.tier >= 3 ? aCfg.color : 0x000000);
      bm.emissiveIntensity = aCfg.tier >= 3 ? 0.14 + (aCfg.tier - 2) * 0.12 : 0.04;
    }
  }

  // Dynamic Weapon Switching attached to mixamorig:RightHand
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

  // Mixamo AnimationMixer (60Hz in camera view, 4-group alternating offscreen)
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

  // Dynamic Cape Billow + Upper-Body Attack Swing / Parry Guard layered on Mixamo Bones!
  if (rig.capeMesh) {
    rig.capeMesh.rotation.x =
      (f.dashTimer > 0 ? 0.85 : speed > 18 ? 0.52 : 0.25) + Math.sin(nowSec * 8 + f.id) * 0.1;
  }
  if (rig.rightArmBone) {
    if (f.parryWindowTimer > 0) {
      rig.rightArmBone.rotation.x = -1.1;
      rig.rightArmBone.rotation.z = 0.65;
    } else if (f.attack) {
      const p =
        f.attack.phase === 'startup'
          ? Math.min(1, f.attack.timer / Math.max(1, f.attack.startupMs))
          : f.attack.phase === 'active'
          ? Math.min(1, f.attack.timer / Math.max(1, f.attack.activeMs))
          : 0;
      if (f.attack.phase === 'startup') {
        rig.rightArmBone.rotation.x = -1.4 * p;
      } else if (f.attack.phase === 'active') {
        rig.rightArmBone.rotation.x = -1.4 + p * 2.4;
      }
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
