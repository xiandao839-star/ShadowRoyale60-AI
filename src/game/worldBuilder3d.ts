import * as THREE from 'three';
import { MAP_SIZE } from './constants';
import { Bush, Campfire, Obstacle, WaterPool } from './types';

export interface BuiltWorldRefs {
  campfireMeshes: THREE.Mesh[];
  bannerMeshes: THREE.Mesh[];
  fireflyMeshes: THREE.Mesh[];
  obstacles: Obstacle[];
  bushes: Bush[];
  waterPools: WaterPool[];
  campfires: Campfire[];
}

/**
 * Procedural Dark Fantasy Textures: Lacquered Wood, Curved Slate Roof Tiles, Cracked Obsidian Stone
 */
function createWoodTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#4a1d17';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#290e0b';
  ctx.lineWidth = 2;
  for (let y = 0; y < 128; y += 16) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(128, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createRoofTileTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#17253b';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#38bdf8';
  ctx.globalAlpha = 0.25;
  ctx.lineWidth = 2;
  for (let y = 0; y < 128; y += 16) {
    for (let x = 0; x < 128; x += 16) {
      ctx.beginPath();
      ctx.arc(x + 8, y + 8, 8, 0, Math.PI);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

function createCrackedStoneTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#243145';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2.5;
  for (let y = 0; y < 128; y += 32) {
    const off = (y / 32) % 2 === 0 ? 0 : 16;
    for (let x = -16; x < 128; x += 32) {
      ctx.strokeRect(x + off, y, 32, 32);
    }
  }
  // Subtle golden moss/rune vein
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.28)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(42, 48);
  ctx.lineTo(28, 96);
  ctx.lineTo(60, 128);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * Moonlit Dark Fantasy 8000x8000px Ground with Carved Obsidian Flagstones,
 * Glowing Golden Bagua Runes (EmissiveMap for UnrealBloomPass!), and Luminescent Spirit River
 */
export function buildDetailedGroundMesh(maxAnisotropy: number): THREE.Mesh {
  const texSize = 2048;
  const diffCanvas = document.createElement('canvas');
  diffCanvas.width = texSize;
  diffCanvas.height = texSize;
  const ctx = diffCanvas.getContext('2d')!;

  const emisCanvas = document.createElement('canvas');
  emisCanvas.width = texSize;
  emisCanvas.height = texSize;
  const ectx = emisCanvas.getContext('2d')!;
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, texSize, texSize);

  const scale = texSize / MAP_SIZE;
  const cx = texSize / 2;
  const cy = texSize / 2;

  // 1. Deep Moonlit Blue-Black Slate & Forest Earth Base
  const bgGrad = ctx.createRadialGradient(cx, cy, 120, cx, cy, texSize * 0.72);
  bgGrad.addColorStop(0, '#182438');
  bgGrad.addColorStop(0.5, '#111b2b');
  bgGrad.addColorStop(1, '#0a111d');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, texSize, texSize);

  // Subtle carved slate tile grid across the entire realm
  ctx.strokeStyle = 'rgba(51, 75, 112, 0.22)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= texSize; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, texSize);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(texSize, i);
    ctx.stroke();
  }

  // Organic moonlit moss & slate variations
  for (let i = 0; i < 700; i++) {
    const rx = (i * 419) % texSize;
    const ry = (i * 823) % texSize;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(30, 58, 95, 0.22)' : 'rgba(15, 29, 48, 0.28)';
    ctx.beginPath();
    ctx.arc(rx, ry, 18 + (i % 34), 0, Math.PI * 2);
    ctx.fill();
  }

  // ZONE 1: Cổ Trấn Đêm Trăng (NW Ancient Moonlit Town Courtyard)
  ctx.fillStyle = '#1b263b';
  ctx.beginPath();
  ctx.arc(cx - 2100 * scale, cy - 1900 * scale, 1450 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.5)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // ZONE 2: Rừng Anh Đào & Tùng Cổ (SE & SW Deep Indigo-Jade Forest)
  const drawForest = (x: number, y: number, r: number, tint: string) => {
    const grad = ctx.createRadialGradient(x, y, r * 0.1, x, y, r);
    grad.addColorStop(0, tint);
    grad.addColorStop(0.75, '#0f242c');
    grad.addColorStop(1, 'rgba(17, 27, 43, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };
  drawForest(cx + 2150 * scale, cy + 1950 * scale, 1850 * scale, '#123338');
  drawForest(cx - 1950 * scale, cy + 2150 * scale, 1350 * scale, '#1f1d38');

  // ZONE 3: Luminescent Spirit River (Suối Phát Quang NE -> SW)
  const riverPts: Array<[number, number, number, number]> = [
    [MAP_SIZE / 2 + 1650, MAP_SIZE / 2 - 1650, 440, 210],
    [MAP_SIZE / 2 + 2250, MAP_SIZE / 2 - 1150, 420, 195],
    [MAP_SIZE / 2 + 2800, MAP_SIZE / 2 - 600, 390, 185],
    [MAP_SIZE / 2 - 1650, MAP_SIZE / 2 + 1650, 440, 210],
    [MAP_SIZE / 2 - 2250, MAP_SIZE / 2 + 1150, 420, 195],
    [MAP_SIZE / 2 - 2800, MAP_SIZE / 2 + 600, 390, 185],
  ];
  for (const [wx, wy, rx, ry] of riverPts) {
    // Dark stone river bank
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.ellipse(wx * scale, wy * scale, (rx + 46) * scale, (ry + 46) * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Glowing Spirit Water
    ctx.fillStyle = '#0c4a6e';
    ctx.beginPath();
    ctx.ellipse(wx * scale, wy * scale, rx * scale, ry * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#06b6d4';
    ctx.beginPath();
    ctx.ellipse((wx - 10) * scale, (wy - 8) * scale, rx * 0.72 * scale, ry * 0.62 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Emissive cyan glow on water core!
    const wGrad = ectx.createRadialGradient(
      wx * scale,
      wy * scale,
      10,
      wx * scale,
      wy * scale,
      rx * scale
    );
    wGrad.addColorStop(0, 'rgba(34, 211, 238, 0.85)');
    wGrad.addColorStop(0.65, 'rgba(6, 182, 212, 0.4)');
    wGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ectx.fillStyle = wGrad;
    ectx.beginPath();
    ectx.ellipse(wx * scale, wy * scale, rx * scale, ry * scale, 0, 0, Math.PI * 2);
    ectx.fill();
  }

  // ZONE 4: 4 Crimson-Gold Treasure Shrines (Doanh Trại Kho Báu)
  const camps: Array<[number, number]> = [
    [MAP_SIZE / 2, MAP_SIZE / 2 - 2750],
    [MAP_SIZE / 2, MAP_SIZE / 2 + 2750],
    [MAP_SIZE / 2 - 2750, MAP_SIZE / 2],
    [MAP_SIZE / 2 + 2750, MAP_SIZE / 2],
  ];
  for (const [campX, campY] of camps) {
    ctx.fillStyle = '#291a22';
    ctx.beginPath();
    ctx.arc(campX * scale, campY * scale, 460 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 4;
    ctx.stroke();

    ectx.strokeStyle = '#f59e0b';
    ectx.lineWidth = 4;
    ectx.beginPath();
    ectx.arc(campX * scale, campY * scale, 460 * scale, 0, Math.PI * 2);
    ectx.stroke();
  }

  // Carved Stone Imperial Roads with Golden Rune Strips connecting 4 Shrines to Bagua Center
  ctx.strokeStyle = 'rgba(38, 53, 79, 0.9)';
  ctx.lineWidth = 30;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 2750 * scale);
  ctx.lineTo(cx, cy + 2750 * scale);
  ctx.moveTo(cx - 2750 * scale, cy);
  ctx.lineTo(cx + 2750 * scale, cy);
  ctx.stroke();

  ectx.strokeStyle = 'rgba(245, 158, 11, 0.55)';
  ectx.lineWidth = 2.5;
  ectx.setLineDash([14, 18]);
  ectx.beginPath();
  ectx.moveTo(cx, cy - 2750 * scale);
  ectx.lineTo(cx, cy + 2750 * scale);
  ectx.moveTo(cx - 2750 * scale, cy);
  ectx.lineTo(cx + 2750 * scale, cy);
  ectx.stroke();
  ectx.setLineDash([]);

  // CENTER: Đấu Trường Bát Quái Đá Phiến Xanh Đen + Hoa Văn Vàng Kim Phát Sáng!
  ctx.fillStyle = '#162033';
  ctx.beginPath();
  ctx.arc(cx, cy, 1200 * scale, 0, Math.PI * 2);
  ctx.fill();

  // Concentric glowing golden rune rings (both diffuse & emissive!)
  const drawRuneRing = (rad: number, lw: number, color: string, dashed = false) => {
    for (const targetCtx of [ctx, ectx]) {
      targetCtx.strokeStyle = color;
      targetCtx.lineWidth = lw;
      if (dashed) targetCtx.setLineDash([18, 12]);
      targetCtx.beginPath();
      targetCtx.arc(cx, cy, rad * scale, 0, Math.PI * 2);
      targetCtx.stroke();
      targetCtx.setLineDash([]);
    }
  };
  drawRuneRing(1190, 6, '#f59e0b');
  drawRuneRing(1040, 3, '#fbbf24', true);
  drawRuneRing(780, 4.5, '#f59e0b');
  drawRuneRing(460, 2.5, '#38bdf8', true);

  // 8 Bagua Trigram Radial Lines glowing gold
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    for (const targetCtx of [ctx, ectx]) {
      targetCtx.strokeStyle = '#f59e0b';
      targetCtx.lineWidth = 3;
      targetCtx.beginPath();
      targetCtx.moveTo(cx + Math.cos(a) * 460 * scale, cy + Math.sin(a) * 460 * scale);
      targetCtx.lineTo(cx + Math.cos(a) * 1185 * scale, cy + Math.sin(a) * 1185 * scale);
      targetCtx.stroke();
    }
  }

  // Glowing Center Yin-Yang Seal
  const yyR = 250 * scale;
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(cx, cy, yyR, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(cx, cy, yyR, -Math.PI / 2, Math.PI / 2);
  ctx.fill();
  drawRuneRing(250, 4, '#fbbf24');

  // Glowing Yang (Gold) & Yin (Cyan) eyes
  for (const targetCtx of [ctx, ectx]) {
    targetCtx.fillStyle = '#fbbf24';
    targetCtx.beginPath();
    targetCtx.arc(cx, cy - yyR / 2, yyR * 0.16, 0, Math.PI * 2);
    targetCtx.fill();
    targetCtx.fillStyle = '#38bdf8';
    targetCtx.beginPath();
    targetCtx.arc(cx, cy + yyR / 2, yyR * 0.16, 0, Math.PI * 2);
    targetCtx.fill();
  }

  // Scattered Fallen Sakura Petals & Glowing Spirit Dust on the ground
  const petalColors = ['#f472b6', '#fbbf24', '#38bdf8', '#c084fc'];
  for (let i = 0; i < 950; i++) {
    const px = (i * 613 + 71) % texSize;
    const py = (i * 977 + 131) % texSize;
    ctx.fillStyle = petalColors[i % petalColors.length];
    ctx.beginPath();
    ctx.arc(px, py, 1.8 + (i % 2), 0, Math.PI * 2);
    ctx.fill();
    if (i % 5 === 0) {
      ectx.fillStyle = petalColors[i % petalColors.length];
      ectx.beginPath();
      ectx.arc(px, py, 1.6, 0, Math.PI * 2);
      ectx.fill();
    }
  }

  // Procedural Bump Map for Carved Flagstone Relief
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 512;
  bumpCanvas.height = 512;
  const bctx = bumpCanvas.getContext('2d')!;
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 512, 512);
  bctx.strokeStyle = '#353535';
  bctx.lineWidth = 3;
  for (let i = 0; i <= 512; i += 32) {
    bctx.beginPath();
    bctx.moveTo(i, 0);
    bctx.lineTo(i, 512);
    bctx.stroke();
    bctx.beginPath();
    bctx.moveTo(0, i);
    bctx.lineTo(512, i);
    bctx.stroke();
  }
  const bumpTex = new THREE.CanvasTexture(bumpCanvas);
  bumpTex.wrapS = THREE.RepeatWrapping;
  bumpTex.wrapT = THREE.RepeatWrapping;
  bumpTex.repeat.set(28, 28);

  const diffTex = new THREE.CanvasTexture(diffCanvas);
  diffTex.anisotropy = Math.min(8, maxAnisotropy);
  diffTex.colorSpace = THREE.SRGBColorSpace;

  const emisTex = new THREE.CanvasTexture(emisCanvas);
  emisTex.anisotropy = Math.min(8, maxAnisotropy);
  emisTex.colorSpace = THREE.SRGBColorSpace;

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(MAP_SIZE, MAP_SIZE),
    new THREE.MeshStandardMaterial({
      map: diffTex,
      emissive: 0xffffff,
      emissiveMap: emisTex,
      emissiveIntensity: 1.05,
      bumpMap: bumpTex,
      bumpScale: 2.6,
      roughness: 0.78,
      metalness: 0.18,
    })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(MAP_SIZE / 2, 0, MAP_SIZE / 2);
  ground.receiveShadow = true;
  return ground;
}

/**
 * Populates 8000x8000 Dark Fantasy World Architecture:
 * - Curved-Eave Pagoda Pavilions with Hanging Red Lanterns & PointLights
 * - Ruined Stone Fortress Battlements with Glowing Rune Tablets & Torch Braziers
 * - Arched Lacquered Wooden Bridges over the Luminescent Spirit River
 * - Multi-Tiered 3D Pine & Sakura Trees (ZERO plain spheres/cylinders!)
 * - Sculpted Leaf-Frond Stealth Bushes
 */
export function populateWorldArchitecture3D(worldGroup: THREE.Group): BuiltWorldRefs {
  const obstacles: Obstacle[] = [];
  const bushes: Bush[] = [];
  const waterPools: WaterPool[] = [];
  const campfires: Campfire[] = [];
  const campfireMeshes: THREE.Mesh[] = [];
  const bannerMeshes: THREE.Mesh[] = [];
  const fireflyMeshes: THREE.Mesh[] = [];

  const woodTex = createWoodTexture();
  const roofTex = createRoofTileTexture();
  const stoneTex = createCrackedStoneTexture();

  const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.72 });
  const roofMat = new THREE.MeshStandardMaterial({
    map: roofTex,
    roughness: 0.42,
    metalness: 0.35,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    map: stoneTex,
    roughness: 0.8,
    metalness: 0.15,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xd97706,
    emissiveIntensity: 0.45,
    roughness: 0.25,
    metalness: 0.85,
  });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x2a1d17, roughness: 0.9 });
  const pineMatDark = new THREE.MeshStandardMaterial({ color: 0x0f3b32, roughness: 0.8 });
  const pineMatBright = new THREE.MeshStandardMaterial({ color: 0x165b4c, roughness: 0.75 });
  const sakuraMat = new THREE.MeshStandardMaterial({
    color: 0xf472b6,
    emissive: 0xdb2777,
    emissiveIntensity: 0.38,
    roughness: 0.6,
  });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0xff3b30,
    emissive: 0xff2a1f,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });
  const flameOuterMat = new THREE.MeshBasicMaterial({ color: 0xff6b00 });
  const flameCoreMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const bannerMat = new THREE.MeshStandardMaterial({
    color: 0xbe123c,
    emissive: 0x881337,
    emissiveIntensity: 0.35,
    side: THREE.DoubleSide,
  });

  const cx = MAP_SIZE / 2;
  const cy = MAP_SIZE / 2;
  let obsSeq = 1;
  let bushSeq = 1;

  // Water pools (match luminescent river on ground texture)
  const riverData: Array<[number, number, number, number]> = [
    [cx + 1650, cy - 1650, 420, 195],
    [cx + 2250, cy - 1150, 400, 185],
    [cx + 2800, cy - 600, 370, 175],
    [cx - 1650, cy + 1650, 420, 195],
    [cx - 2250, cy + 1150, 400, 185],
    [cx - 2800, cy + 600, 370, 175],
  ];
  for (const [wx, wy, rx, ry] of riverData) {
    waterPools.push({ x: wx, y: wy, rx, ry, angle: 0 });
  }

  // Helper: Torch Brazier with animated multi-layer flame & optional real PointLight
  const spawnTorchBrazier = (x: number, y: number, addLight = false) => {
    campfires.push({ x, y, phase: Math.random() * 6 });
    const grp = new THREE.Group();
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(8, 12, 24, 6), stoneMat);
    stand.position.y = 12;
    stand.castShadow = true;
    grp.add(stand);

    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(14, 7, 8, 6), goldMat);
    bowl.position.y = 26;
    grp.add(bowl);

    const flame = new THREE.Mesh(new THREE.ConeGeometry(9.5, 28, 6), flameOuterMat);
    flame.position.y = 40;
    grp.add(flame);
    campfireMeshes.push(flame);

    const core = new THREE.Mesh(new THREE.ConeGeometry(5, 18, 5), flameCoreMat);
    core.position.y = 37;
    grp.add(core);
    campfireMeshes.push(core);

    if (addLight) {
      const pt = new THREE.PointLight(0xff7b29, 420, 480, 1.5);
      pt.position.y = 52;
      grp.add(pt);
    }

    grp.position.set(x, 0, y);
    worldGroup.add(grp);
  };

  // Helper: Curved-Eave Ancient Pagoda Pavilion (Đình Đài Mái Ngói Cong + Đèn Lồng Đỏ)
  const buildPagodaPavilion = (x: number, y: number, scaleMult = 1, withPointLight = false) => {
    obstacles.push({ id: obsSeq++, x, y, radius: 66 * scaleMult, kind: 'pillar' });
    const grp = new THREE.Group();

    // Octagonal Stepped Stone Base
    const base1 = new THREE.Mesh(new THREE.CylinderGeometry(68, 76, 12, 8), stoneMat);
    base1.position.y = 6;
    base1.receiveShadow = true;
    grp.add(base1);

    // 4 Crimson Lacquered Pillars
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
      const col = new THREE.Mesh(new THREE.BoxGeometry(10, 62, 10), woodMat);
      col.position.set(Math.cos(a) * 42, 42, Math.sin(a) * 42);
      col.castShadow = true;
      grp.add(col);
    }

    // Tier 1 Flared Curved Pagoda Roof (4-sided curved eaves)
    const roof1 = new THREE.Mesh(new THREE.ConeGeometry(88, 30, 4), roofMat);
    roof1.position.y = 84;
    roof1.rotation.y = Math.PI / 4;
    roof1.castShadow = true;
    grp.add(roof1);

    // Upturned Golden Eave Spikes at 4 Corners
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(4.5, 22, 4), goldMat);
      tip.position.set(Math.cos(a) * 62, 74, Math.sin(a) * 62);
      tip.rotation.z = -Math.cos(a) * 0.65;
      tip.rotation.x = Math.sin(a) * 0.65;
      grp.add(tip);

      // Hanging Glowing Red Lanterns under corners!
      const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(7.5, 1), lanternMat);
      lantern.scale.set(0.85, 1.3, 0.85);
      lantern.position.set(Math.cos(a) * 52, 58, Math.sin(a) * 52);
      grp.add(lantern);
    }

    // Tier 2 Upper Pagoda Roof + Golden Finial
    const roof2 = new THREE.Mesh(new THREE.ConeGeometry(54, 28, 4), roofMat);
    roof2.position.y = 110;
    roof2.rotation.y = Math.PI / 4;
    roof2.castShadow = true;
    grp.add(roof2);

    const finial = new THREE.Mesh(new THREE.OctahedronGeometry(7, 0), goldMat);
    finial.scale.set(0.7, 2.2, 0.7);
    finial.position.y = 132;
    grp.add(finial);

    if (withPointLight) {
      const pt = new THREE.PointLight(0xff4733, 380, 520, 1.5);
      pt.position.y = 60;
      grp.add(pt);
    }

    grp.scale.setScalar(scaleMult);
    grp.position.set(x, 0, y);
    worldGroup.add(grp);
  };

  // Helper: Ruined Fortress Stone Wall with Jagged Battlements & Glowing Rune Tablet
  const buildRuinedWall = (x: number, y: number, rotY: number) => {
    obstacles.push({ id: obsSeq++, x, y, radius: 48, kind: 'rock' });
    const grp = new THREE.Group();

    const mainWall = new THREE.Mesh(new THREE.BoxGeometry(92, 42, 24), stoneMat);
    mainWall.position.y = 21;
    mainWall.castShadow = true;
    mainWall.receiveShadow = true;
    grp.add(mainWall);

    // Jagged broken crenellations on top
    const b1 = new THREE.Mesh(new THREE.BoxGeometry(24, 18, 22), stoneMat);
    b1.position.set(-30, 48, 0);
    b1.rotation.z = 0.08;
    grp.add(b1);

    const b2 = new THREE.Mesh(new THREE.BoxGeometry(22, 12, 22), stoneMat);
    b2.position.set(24, 45, 0);
    b2.rotation.z = -0.14;
    grp.add(b2);

    // Glowing Golden Rune Emblem etched on wall center
    const rune = new THREE.Mesh(new THREE.BoxGeometry(16, 22, 26), goldMat);
    rune.position.set(0, 22, 0);
    grp.add(rune);

    grp.position.set(x, 0, y);
    grp.rotation.y = rotY;
    worldGroup.add(grp);
  };

  // Helper: Ornate Arched Wooden Bridge over Luminescent Spirit River
  const buildWoodenBridge = (x: number, y: number, rotY: number) => {
    const grp = new THREE.Group();
    // Arched bridge segments
    const deck = new THREE.Mesh(new THREE.BoxGeometry(210, 8, 78), woodMat);
    deck.position.y = 7;
    deck.receiveShadow = true;
    grp.add(deck);

    for (const zOff of [-36, 36]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(210, 14, 5), woodMat);
      rail.position.set(0, 19, zOff);
      grp.add(rail);
      for (const xOff of [-95, 95]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(8, 28, 8), woodMat);
        post.position.set(xOff, 22, zOff);
        grp.add(post);
        const lamp = new THREE.Mesh(new THREE.OctahedronGeometry(5.5, 0), lanternMat);
        lamp.position.set(xOff, 39, zOff);
        grp.add(lamp);
      }
    }
    grp.position.set(x, 0, y);
    grp.rotation.y = rotY;
    worldGroup.add(grp);
  };

  // Helper: Layered 3D Pine or Sakura Tree (Tán Lá Phân Tầng 3D - ZERO Spheres!)
  const buildLayeredTree = (x: number, y: number, isSakura: boolean, scaleMult = 1) => {
    obstacles.push({ id: obsSeq++, x, y, radius: 24 * scaleMult, kind: 'pillar' });
    const grp = new THREE.Group();

    // Sculpted leaning dark gnarled trunk
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(5, 11, 56, 6), trunkMat);
    trunk.position.y = 26;
    trunk.rotation.z = 0.08;
    trunk.castShadow = true;
    grp.add(trunk);

    // 4 Multi-Tiered Sculpted Foliage Layers (flat wide hexagonal pagoda-like tree canopies)
    const canopyMat = isSakura ? sakuraMat : pineMatBright;
    const canopyDark = isSakura ? sakuraMat : pineMatDark;
    const tiers: Array<[number, number, number, number, number]> = [
      [0, 50, 0, 44, 16],
      [10, 66, -6, 36, 15],
      [-8, 80, 6, 28, 14],
      [2, 92, 0, 18, 12],
    ];
    for (let t = 0; t < tiers.length; t++) {
      const [ox, oy, oz, rad, h] = tiers[t];
      const layer = new THREE.Mesh(
        new THREE.ConeGeometry(rad, h, 7),
        t % 2 === 0 ? canopyDark : canopyMat
      );
      layer.position.set(ox, oy, oz);
      layer.rotation.y = t * 0.7;
      layer.castShadow = true;
      grp.add(layer);
    }

    grp.scale.setScalar(scaleMult);
    grp.position.set(x, 0, y);
    worldGroup.add(grp);
  };

  // Helper: Sculpted Stealth Foliage Cluster (Tán Dương Xỉ / Lá Nhọn 3D - ZERO Sphere Bushes!)
  const buildStealthBush = (x: number, y: number, radius: number, isSakuraTint = false) => {
    bushes.push({ id: bushSeq++, x, y, radius });
    const grp = new THREE.Group();
    const leafMat = isSakuraTint ? sakuraMat : pineMatBright;
    const baseMat = pineMatDark;

    // 9 radiating angled pointed foliage fronds forming a lush stealth thicket
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2 + (k % 2) * 0.2;
      const frond = new THREE.Mesh(
        new THREE.ConeGeometry(radius * 0.32, radius * 0.95, 4),
        k % 3 === 0 ? leafMat : baseMat
      );
      frond.position.set(Math.cos(a) * radius * 0.36, 11 + (k % 3) * 3, Math.sin(a) * radius * 0.36);
      frond.rotation.z = -Math.cos(a) * 0.58;
      frond.rotation.x = Math.sin(a) * 0.58;
      frond.rotation.y = a;
      grp.add(frond);
    }

    // Center glowing spirit-bud flower
    const bud = new THREE.Mesh(
      new THREE.OctahedronGeometry(5, 0),
      isSakuraTint ? lanternMat : goldMat
    );
    bud.position.y = 16;
    grp.add(bud);

    grp.position.set(x, 0, y);
    worldGroup.add(grp);
  };

  // === 1. CENTRAL BAGUA ARENA: 8 Ruined Rune Walls + 8 Torch Braziers + 8 War Banners ===
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const px = cx + Math.cos(a) * 860;
    const py = cy + Math.sin(a) * 860;
    buildRuinedWall(px, py, -a + Math.PI / 2);

    // Torch Brazier right beside each arena gate (4 with real PointLights for dramatic glow!)
    const tx = cx + Math.cos(a + 0.14) * 760;
    const ty = cy + Math.sin(a + 0.14) * 760;
    spawnTorchBrazier(tx, ty, i % 2 === 0);

    // Fluttering Crimson War Banner
    const bx = cx + Math.cos(a - 0.12) * 1140;
    const by = cy + Math.sin(a - 0.12) * 1140;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 3, 95, 6), woodMat);
    pole.position.set(bx, 47, by);
    worldGroup.add(pole);

    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(24, 52), bannerMat);
    cloth.position.set(bx + 12, 66, by);
    worldGroup.add(cloth);
    bannerMeshes.push(cloth);
  }

  // === 2. CỔ TRẤN ĐÊM TRĂNG (NW Ancient Pagoda Town) ===
  const pagodaSpots: Array<[number, number, number, boolean]> = [
    [cx - 2500, cy - 2300, 1.15, true],
    [cx - 1700, cy - 2350, 1.0, false],
    [cx - 2550, cy - 1450, 1.05, true],
    [cx - 1600, cy - 1400, 0.95, false],
    [cx + 1850, cy - 2200, 1.05, true],
  ];
  for (const [px, py, sc, light] of pagodaSpots) {
    buildPagodaPavilion(px, py, sc, light);
  }

  // === 3. ARCHED WOODEN BRIDGES OVER LUMINESCENT SPIRIT RIVER ===
  buildWoodenBridge(cx + 1950, cy - 1400, Math.PI * 0.25);
  buildWoodenBridge(cx - 1950, cy + 1400, Math.PI * 0.25);

  // === 4. 4 TREASURE SHRINES (N, S, W, E) WITH PAGODA & TORCHES ===
  const camps: Array<[number, number]> = [
    [cx, cy - 2750],
    [cx, cy + 2750],
    [cx - 2750, cy],
    [cx + 2750, cy],
  ];
  for (const [campX, campY] of camps) {
    spawnTorchBrazier(campX, campY, true);
    buildPagodaPavilion(campX + 220, campY - 190, 0.9, false);
    buildRuinedWall(campX - 210, campY + 180, 0.7);
  }

  // === 5. LAYERED 3D PINE & SAKURA TREES ACROSS THE REALM ===
  for (let i = 0; i < 42; i++) {
    const a = (i / 42) * Math.PI * 2 + (i % 3) * 0.12;
    const dist = 1480 + ((i * 547) % 2100);
    const tx = cx + Math.cos(a) * dist;
    const ty = cy + Math.sin(a) * dist;
    if (tx < 360 || tx > MAP_SIZE - 360 || ty < 360 || ty > MAP_SIZE - 360) continue;
    const isSakura = i % 3 === 0;
    buildLayeredTree(tx, ty, isSakura, 0.95 + (i % 4) * 0.14);
  }

  // === 6. SCULPTED 3D FOLIAGE STEALTH BUSHES (44 Lush Thickets, ZERO Plain Spheres!) ===
  for (let i = 0; i < 44; i++) {
    const a = (i / 44) * Math.PI * 2 + 0.15;
    const dist = i < 10 ? 520 + (i % 3) * 170 : 1250 + ((i * 631) % 2350);
    const bx = cx + Math.cos(a) * dist;
    const by = cy + Math.sin(a) * dist;
    if (bx < 300 || bx > MAP_SIZE - 300 || by < 300 || by > MAP_SIZE - 300) continue;
    buildStealthBush(bx, by, 54 + (i % 3) * 8, i % 4 === 0);
  }

  // === 7. GLOWING FLOATING SPIRIT FIREFLIES / SAKURA PETALS ===
  const fireflyGeo = new THREE.OctahedronGeometry(3.2, 0);
  const fireflyMats = [
    new THREE.MeshBasicMaterial({ color: 0xfef08a }),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
    new THREE.MeshBasicMaterial({ color: 0xf472b6 }),
  ];
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const dist = 420 + ((i * 733) % 2800);
    const ff = new THREE.Mesh(fireflyGeo, fireflyMats[i % fireflyMats.length]);
    ff.position.set(cx + Math.cos(a) * dist, 28 + (i % 5) * 8, cy + Math.sin(a) * dist);
    worldGroup.add(ff);
    fireflyMeshes.push(ff);
  }

  return {
    campfireMeshes,
    bannerMeshes,
    fireflyMeshes,
    obstacles,
    bushes,
    waterPools,
    campfires,
  };
}
