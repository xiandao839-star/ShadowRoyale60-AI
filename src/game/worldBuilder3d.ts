import * as THREE from 'three';
import { Water } from 'three/examples/jsm/objects/Water.js';
import { MAP_SIZE } from './constants';
import { ENV_MODEL_PATHS, loadGLB, loadPropGLB } from './glbAssets';
import { BridgeRect, Bush, Campfire, Obstacle, RiverSegment, WaterPool } from './types';

export interface ChestSpot {
  x: number;
  y: number;
  rarityBias: 'high' | 'mid' | 'normal';
}

export interface BuiltWorldRefs {
  campfireMeshes: THREE.Mesh[];
  bannerMeshes: THREE.Mesh[];
  fireflyMeshes: THREE.Mesh[];
  waters: Water[];
  obstacles: Obstacle[];
  bushes: Bush[];
  waterPools: WaterPool[];
  campfires: Campfire[];
  bridges: BridgeRect[];
  riverSegments: RiverSegment[];
  chestSpots: ChestSpot[];
}

// 6 Iconic Landmark Zones on the 16,000 x 16,000px Map
export const LANDMARK_ZONES = [
  { name: 'Quảng Trường Thiên Đàn', x: 8000, y: 8000, r: 1900 },
  { name: 'Đỉnh Kiếm Các', x: 12400, y: 3100, r: 2100 },
  { name: 'Thôn Trấn Cổ Mái Ngói', x: 3600, y: 3200, r: 2300 },
  { name: 'Rừng Trúc Sương Mù', x: 12400, y: 12200, r: 2400 },
  { name: 'Doanh Trại Quân Nhu', x: 3800, y: 12200, r: 2200 },
  { name: 'Hồ Sen Cầu Đá', x: 8000, y: 5200, r: 1600 },
];

// Winding River Spine across the 16,000px Map (West -> East)
const RIVER_WAYPOINTS: Array<[number, number]> = [
  [0, 6800],
  [2600, 6350],
  [5200, 5650],
  [8000, 5150],
  [10800, 5850],
  [13400, 6500],
  [16000, 7100],
];

function pointToSegmentDistSq(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): { distSq: number; closestX: number; closestY: number } {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  let t = lenSq > 0 ? ((px - x1) * dx + (py - y1) * dy) / lenSq : 0;
  t = Math.max(0, Math.min(1, t));
  const cx = x1 + t * dx;
  const cy = y1 + t * dy;
  return { distSq: (px - cx) ** 2 + (py - cy) ** 2, closestX: cx, closestY: cy };
}

export function isPointOnBridge(x: number, y: number, bridges: BridgeRect[]): BridgeRect | null {
  for (const b of bridges) {
    const dx = x - b.x;
    const dy = y - b.y;
    const cos = Math.cos(-b.rotY);
    const sin = Math.sin(-b.rotY);
    const lx = dx * cos - dy * sin;
    const ly = dx * sin + dy * cos;
    if (Math.abs(lx) <= b.halfW + 18 && Math.abs(ly) <= b.halfH + 18) {
      return b;
    }
  }
  return null;
}

/**
 * Checks if (x, y) is inside deep impassable river water (returns push-out vector if blocked).
 */
export function resolveRiverCollision(
  x: number,
  y: number,
  radius: number,
  segments: RiverSegment[],
  bridges: BridgeRect[]
): { blocked: boolean; pushX: number; pushY: number } {
  if (isPointOnBridge(x, y, bridges)) {
    return { blocked: false, pushX: 0, pushY: 0 };
  }

  for (const seg of segments) {
    const res = pointToSegmentDistSq(x, y, seg.x1, seg.y1, seg.x2, seg.y2);
    const minDist = seg.halfWidth + radius;
    if (res.distSq < minDist * minDist) {
      const dist = Math.sqrt(res.distSq) || 1;
      const push = minDist - dist + 2;
      return {
        blocked: true,
        pushX: ((x - res.closestX) / dist) * push,
        pushY: ((y - res.closestY) / dist) * push,
      };
    }
  }
  return { blocked: false, pushX: 0, pushY: 0 };
}

export function getLocationName(x: number, y: number, bridges: BridgeRect[]): string {
  const onBr = isPointOnBridge(x, y, bridges);
  if (onBr) return `trên ${onBr.name}`;

  for (const z of LANDMARK_ZONES) {
    if (Math.hypot(x - z.x, y - z.y) <= z.r) {
      if (z.name === 'Đỉnh Kiếm Các') return 'trên Đỉnh Kiếm Các';
      if (z.name === 'Quảng Trường Thiên Đàn') return 'giữa Quảng Trường Thiên Đàn';
      if (z.name === 'Thôn Trấn Cổ Mái Ngói') return 'trong Thôn Trấn Cổ';
      if (z.name === 'Rừng Trúc Sương Mù') return 'trong Rừng Trúc Sương Mù';
      if (z.name === 'Doanh Trại Quân Nhu') return 'tại Doanh Trại Quân Nhu';
      return `bên ${z.name}`;
    }
  }
  return 'giữa vùng thảo nguyên';
}

export function getNearestBridge(x: number, y: number, bridges: BridgeRect[]): BridgeRect | null {
  let best: BridgeRect | null = null;
  let bestD2 = Infinity;
  for (const b of bridges) {
    const d2 = (b.x - x) ** 2 + (b.y - y) ** 2;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = b;
    }
  }
  return best;
}

/**
 * Bright Daylight Procedural Textures: Warm Lacquered Wood, Red Clay Roof Tiles, Sunlit Stone
 */
function createWoodTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#9c5a2c';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#6b3818';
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

function createRedRoofTileTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#b9382c';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#7f1d1d';
  ctx.lineWidth = 3;
  for (let y = 0; y < 128; y += 16) {
    for (let x = 0; x < 128; x += 16) {
      ctx.beginPath();
      ctx.arc(x + 8, y + 8, 8, 0, Math.PI);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

function createSunlitStoneTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#b6b0a3';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#78716c';
  ctx.lineWidth = 2;
  for (let y = 0; y < 128; y += 32) {
    const off = (y / 32) % 2 === 0 ? 0 : 16;
    for (let x = -16; x < 128; x += 32) {
      ctx.strokeRect(x + off, y, 32, 32);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * Organic Natural Meadow Micro-Detail Texture (ZERO checkered squares!)
 */
function createSeamlessTileTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const s = 1024;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#477a3e';
  ctx.fillRect(0, 0, s, s);

  // Soft organic grass & soil noise patches (no grid lines!)
  for (let i = 0; i < 1400; i++) {
    const x = (i * 317 + 53) % s;
    const y = (i * 613 + 97) % s;
    ctx.fillStyle =
      i % 3 === 0
        ? 'rgba(104, 168, 76, 0.24)'
        : i % 3 === 1
        ? 'rgba(42, 82, 36, 0.22)'
        : 'rgba(130, 118, 74, 0.14)';
    ctx.beginPath();
    ctx.arc(x, y, 10 + (i % 24), 0, Math.PI * 2);
    ctx.fill();
  }

  // Tiny wildflowers
  const flCols = ['#fde047', '#f472b6', '#ffffff', '#fb923c'];
  for (let i = 0; i < 180; i++) {
    const x = (i * 499 + 19) % s;
    const y = (i * 827 + 71) % s;
    ctx.fillStyle = flCols[i % flCols.length];
    ctx.beginPath();
    ctx.arc(x, y, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 3-Biome Blended 16,000 x 16,000px Terrain:
 * 1) Tuyết Sơn Phương Bắc (North / Northwest Icy Snowfield)
 * 2) Sa Mạc Cổ Thành (East / Southeast Golden Dunes)
 * 3) Thảo Nguyên & Rừng Trúc Mưa Rơi (West / Center Meadow + 3D Bagua Arena)
 */
export function buildDetailedGroundMesh(maxAnisotropy: number): THREE.Mesh {
  const texSize = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = texSize;
  canvas.height = texSize;
  const ctx = canvas.getContext('2d')!;
  const scale = texSize / MAP_SIZE;
  const cx = texSize / 2;
  const cy = texSize / 2;

  ctx.clearRect(0, 0, texSize, texSize);

  // BIOME 1: TUYẾT SƠN PHƯƠNG BẮC (North / Northwest Blended Snowfield)
  const snowGrad = ctx.createRadialGradient(
    4200 * scale,
    2800 * scale,
    900 * scale,
    5200 * scale,
    3400 * scale,
    6600 * scale
  );
  snowGrad.addColorStop(0, 'rgba(232, 245, 255, 0.96)');
  snowGrad.addColorStop(0.58, 'rgba(196, 224, 242, 0.88)');
  snowGrad.addColorStop(1, 'rgba(196, 224, 242, 0)');
  ctx.fillStyle = snowGrad;
  ctx.fillRect(0, 0, texSize, texSize);

  // BIOME 2: SA MẠC CỔ THÀNH (East / Southeast Blended Golden Sand Dunes)
  const desertGrad = ctx.createRadialGradient(
    12600 * scale,
    11800 * scale,
    1000 * scale,
    12200 * scale,
    11200 * scale,
    6900 * scale
  );
  desertGrad.addColorStop(0, 'rgba(226, 186, 108, 0.95)');
  desertGrad.addColorStop(0.6, 'rgba(198, 152, 78, 0.85)');
  desertGrad.addColorStop(1, 'rgba(198, 152, 78, 0)');
  ctx.fillStyle = desertGrad;
  ctx.fillRect(0, 0, texSize, texSize);

  // Subtle wavy sand dune lines in Eastern Desert
  ctx.strokeStyle = 'rgba(164, 118, 48, 0.32)';
  ctx.lineWidth = 4;
  for (let i = 0; i < 24; i++) {
    const sy = (7800 + i * 320) * scale;
    ctx.beginPath();
    ctx.moveTo(8600 * scale, sy);
    ctx.quadraticCurveTo(12200 * scale, sy - 26, 15800 * scale, sy + 18);
    ctx.stroke();
  }

  // ZONE 1: Thôn Trấn Cổ Mái Ngói (Warm Ancient Sandstone)
  ctx.fillStyle = 'rgba(184, 159, 120, 0.58)';
  ctx.beginPath();
  ctx.arc(3600 * scale, 3200 * scale, 2100 * scale, 0, Math.PI * 2);
  ctx.fill();

  // ZONE 2: Đỉnh Kiếm Các (NE Ancient Grey Mountain Terrace)
  const mtGrad = ctx.createRadialGradient(
    12400 * scale,
    3100 * scale,
    400 * scale,
    12400 * scale,
    3100 * scale,
    2400 * scale
  );
  mtGrad.addColorStop(0, '#6e7378');
  mtGrad.addColorStop(0.55, '#555a60');
  mtGrad.addColorStop(1, 'rgba(61, 107, 53, 0)');
  ctx.fillStyle = mtGrad;
  ctx.beginPath();
  ctx.arc(12400 * scale, 3100 * scale, 2400 * scale, 0, Math.PI * 2);
  ctx.fill();

  // ZONE 3: Rừng Trúc Sương Mù (SE Deep Emerald Bamboo Forest)
  const bamGrad = ctx.createRadialGradient(
    12400 * scale,
    12200 * scale,
    300 * scale,
    12400 * scale,
    12200 * scale,
    2600 * scale
  );
  bamGrad.addColorStop(0, '#2c5e3a');
  bamGrad.addColorStop(0.7, '#356840');
  bamGrad.addColorStop(1, 'rgba(61, 107, 53, 0)');
  ctx.fillStyle = bamGrad;
  ctx.beginPath();
  ctx.arc(12400 * scale, 12200 * scale, 2600 * scale, 0, Math.PI * 2);
  ctx.fill();

  // ZONE 4: Doanh Trại Quân Nhu (SW Warm Muted Dirt #7c5e42)
  ctx.fillStyle = '#7c5e42';
  ctx.beginPath();
  ctx.arc(3800 * scale, 12200 * scale, 2000 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#5c432c';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Warm Dirt Roads connecting all 6 zones (#7c5e42)
  ctx.strokeStyle = 'rgba(124, 94, 66, 0.88)';
  ctx.lineWidth = 24;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(3600 * scale, 3200 * scale);
  ctx.lineTo(8000 * scale, 8000 * scale);
  ctx.lineTo(12400 * scale, 12200 * scale);
  ctx.moveTo(12400 * scale, 3100 * scale);
  ctx.lineTo(8000 * scale, 8000 * scale);
  ctx.lineTo(3800 * scale, 12200 * scale);
  ctx.stroke();

  // ZONE 5: Winding River (Sông Lớn & Hồ Sen)
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Warm muted dirt riverbanks (#7c5e42)
  ctx.strokeStyle = '#7c5e42';
  ctx.lineWidth = 540 * scale;
  ctx.beginPath();
  RIVER_WAYPOINTS.forEach(([wx, wy], i) => {
    if (i === 0) ctx.moveTo(wx * scale, wy * scale);
    else ctx.lineTo(wx * scale, wy * scale);
  });
  ctx.stroke();

  // Bright turquoise water
  ctx.strokeStyle = '#14b8d4';
  ctx.lineWidth = 420 * scale;
  ctx.stroke();

  // Sunlit water sparkle center
  ctx.strokeStyle = '#7dd3fc';
  ctx.lineWidth = 210 * scale;
  ctx.stroke();

  // Lotus Pond widening at Hồ Sen (8000, 5150)
  ctx.fillStyle = '#14b8d4';
  ctx.beginPath();
  ctx.ellipse(8000 * scale, 5150 * scale, 620 * scale, 360 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const lx = (8000 + Math.cos(a) * (240 + (i % 3) * 95)) * scale;
    const ly = (5150 + Math.sin(a) * (130 + (i % 3) * 55)) * scale;
    ctx.fillStyle = '#4ade80';
    ctx.beginPath();
    ctx.arc(lx, ly, 6, 0, Math.PI * 2);
    ctx.fill();
    if (i % 3 === 0) {
      ctx.fillStyle = '#f472b6';
      ctx.beginPath();
      ctx.arc(lx, ly, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ZONE 6: Quảng Trường Thiên Đàn (Ancient Grey Stone Paving #6e7378)
  ctx.fillStyle = '#6e7378';
  ctx.beginPath();
  ctx.arc(cx, cy, 1850 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 1180 * scale, 0, Math.PI * 2);
  ctx.stroke();

  // Muted Yin-Yang emblem in center
  const yyR = 320 * scale;
  ctx.fillStyle = '#cbd5e1';
  ctx.beginPath();
  ctx.arc(cx, cy, yyR, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#475569';
  ctx.beginPath();
  ctx.arc(cx, cy, yyR, -Math.PI / 2, Math.PI / 2);
  ctx.fill();
  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.arc(cx, cy - yyR * 0.45, yyR * 0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0ea5e9';
  ctx.beginPath();
  ctx.arc(cx, cy + yyR * 0.45, yyR * 0.16, 0, Math.PI * 2);
  ctx.fill();

  // Wildflowers across sunlit meadows
  const flCols = ['#fde047', '#f472b6', '#ffffff', '#fb923c'];
  for (let i = 0; i < 1100; i++) {
    const fx = (i * 613 + 71) % texSize;
    const fy = (i * 977 + 131) % texSize;
    ctx.fillStyle = flCols[i % flCols.length];
    ctx.beginPath();
    ctx.arc(fx, fy, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Bump map for sunlit stone/grass texture
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 512;
  bumpCanvas.height = 512;
  const bctx = bumpCanvas.getContext('2d')!;
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 512, 512);
  bctx.strokeStyle = '#555555';
  bctx.lineWidth = 2;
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
  bumpTex.repeat.set(42, 42);

  const diffTex = new THREE.CanvasTexture(canvas);
  diffTex.anisotropy = Math.min(8, maxAnisotropy);
  diffTex.colorSpace = THREE.SRGBColorSpace;

  // 3D Multi-Octave Value Noise Heightfield (Perimeter Mountains + Sunken Riverbed + Flat Combat Zones!)
  const hash2 = (ix: number, iz: number) => {
    const s = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
    return s - Math.floor(s);
  };
  const vNoise = (x: number, z: number) => {
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    const fx = x - ix;
    const fz = z - iz;
    const ux = fx * fx * (3 - 2 * fx);
    const uz = fz * fz * (3 - 2 * fz);
    const a = hash2(ix, iz);
    const b = hash2(ix + 1, iz);
    const c = hash2(ix, iz + 1);
    const d = hash2(ix + 1, iz + 1);
    return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
  };
  const fbm = (x: number, z: number) =>
    vNoise(x, z) * 0.55 + vNoise(x * 2.03, z * 2.03) * 0.3 + vNoise(x * 4.11, z * 4.11) * 0.15;

  const terrainGeo = new THREE.PlaneGeometry(MAP_SIZE, MAP_SIZE, 160, 160);
  const posAttr = terrainGeo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  const cMoss = new THREE.Color('#4d7c46');
  const cSnow = new THREE.Color('#e2eef3');
  const cSand = new THREE.Color('#d8b47c');
  const cRock = new THREE.Color('#64748b');
  const tmpCol = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const wx = posAttr.getX(i) + MAP_SIZE / 2;
    const wz = -posAttr.getY(i) + MAP_SIZE / 2;

    // 1. Perimeter Mountain Ridges (outside radius 6600 from center, never blocking combat zones!)
    const distFromCenter = Math.hypot(wx - MAP_SIZE / 2, wz - MAP_SIZE / 2);
    const edgeFactor = Math.max(0, Math.min(1, (distFromCenter - 6700) / 1400));
    const nVal = fbm(wx * 0.00055, wz * 0.00055);
    let elev = edgeFactor * edgeFactor * (140 + nVal * 260);

    // 2. Gentle Desert Dune Ripples in far SE corner (outside combat paths)
    const sandDist = Math.hypot(wx - 12600, wz - 11800);
    const sandW = Math.max(0, Math.min(1, 1 - (sandDist - 1200) / 5600));
    if (sandW > 0.35 && distFromCenter > 2600) {
      elev += Math.sin(wx * 0.004 + wz * 0.0025) * 10 * sandW * Math.min(1, (distFromCenter - 2600) / 1500);
    }

    // 3. Carve Sunken Riverbed along RIVER_WAYPOINTS (except around Central Arena)
    let minRiverDist = Infinity;
    for (let r = 0; r < RIVER_WAYPOINTS.length - 1; r++) {
      const [x1, y1] = RIVER_WAYPOINTS[r];
      const [x2, y2] = RIVER_WAYPOINTS[r + 1];
      const l2 = (x2 - x1) ** 2 + (y2 - y1) ** 2;
      const t = l2 > 0 ? Math.max(0, Math.min(1, ((wx - x1) * (x2 - x1) + (wz - y1) * (y2 - y1)) / l2)) : 0;
      const d = Math.hypot(wx - (x1 + t * (x2 - x1)), wz - (y1 + t * (y2 - y1)));
      if (d < minRiverDist) minRiverDist = d;
    }
    if (minRiverDist < 235 && distFromCenter > 1800) {
      const riverDepth = (1 - minRiverDist / 235) * 34;
      elev -= riverDepth;
    }

    // Keep Central Arena & main fighting grounds flat at y = 0
    if (distFromCenter < 2200) elev = 0;
    posAttr.setZ(i, elev); // Z becomes world +Y after rotateX(-PI/2)

    // Biome Vertex Color Blending
    const snowDist = Math.hypot(wx - 4200, wz - 2800);
    const snowW = Math.max(0, Math.min(1, 1 - (snowDist - 1200) / 5200));

    tmpCol.copy(cMoss);
    if (snowW > 0) tmpCol.lerp(cSnow, snowW * snowW * (3 - 2 * snowW));
    if (sandW > 0) tmpCol.lerp(cSand, sandW * sandW * (3 - 2 * sandW));
    if (elev > 90 && snowW < 0.3) tmpCol.lerp(cRock, Math.min(0.75, (elev - 90) / 180));

    colors[i * 3] = tmpCol.r;
    colors[i * 3 + 1] = tmpCol.g;
    colors[i * 3 + 2] = tmpCol.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  // Procedural PBR Micro-Detail, Tangent-Space NormalMap & RoughnessMap (generated once!)
  const pSize = 512;
  const hCanvas = document.createElement('canvas');
  hCanvas.width = pSize;
  hCanvas.height = pSize;
  const hctx = hCanvas.getContext('2d')!;
  hctx.fillStyle = '#c8c8c8';
  hctx.fillRect(0, 0, pSize, pSize);
  for (let i = 0; i < 3600; i++) {
    const dx = (i * 197 + 29) % pSize;
    const dy = (i * 353 + 71) % pSize;
    hctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.3)' : 'rgba(55,55,55,0.26)';
    hctx.beginPath();
    hctx.arc(dx, dy, 2 + (i % 5), 0, Math.PI * 2);
    hctx.fill();
  }
  hctx.strokeStyle = 'rgba(85,85,85,0.24)';
  hctx.lineWidth = 2;
  for (let y = 16; y < pSize; y += 32) {
    hctx.beginPath();
    hctx.moveTo(0, y);
    hctx.bezierCurveTo(170, y - 10, 340, y + 10, pSize, y);
    hctx.stroke();
  }

  // Compute real RGB Tangent-Space NormalMap from height canvas
  const hData = hctx.getImageData(0, 0, pSize, pSize).data;
  const nCanvas = document.createElement('canvas');
  nCanvas.width = pSize;
  nCanvas.height = pSize;
  const nctx = nCanvas.getContext('2d')!;
  const nImg = nctx.createImageData(pSize, pSize);
  const nd = nImg.data;
  const sampleH = (x: number, y: number) => hData[(((y + pSize) % pSize) * pSize + ((x + pSize) % pSize)) * 4] / 255;
  for (let y = 0; y < pSize; y++) {
    for (let x = 0; x < pSize; x++) {
      const dx = (sampleH(x + 1, y) - sampleH(x - 1, y)) * 2.4;
      const dy = (sampleH(x, y + 1) - sampleH(x, y - 1)) * 2.4;
      const idx = (y * pSize + x) * 4;
      nd[idx] = Math.round((-dx * 0.5 + 0.5) * 255);
      nd[idx + 1] = Math.round((-dy * 0.5 + 0.5) * 255);
      nd[idx + 2] = 240;
      nd[idx + 3] = 255;
    }
  }
  nctx.putImageData(nImg, 0, 0);

  const detailTex = new THREE.CanvasTexture(hCanvas);
  detailTex.wrapS = THREE.RepeatWrapping;
  detailTex.wrapT = THREE.RepeatWrapping;
  detailTex.repeat.set(34, 34);
  detailTex.anisotropy = Math.min(8, maxAnisotropy);

  const normalTex = new THREE.CanvasTexture(nCanvas);
  normalTex.wrapS = THREE.RepeatWrapping;
  normalTex.wrapT = THREE.RepeatWrapping;
  normalTex.repeat.set(34, 34);

  const ground = new THREE.Mesh(
    terrainGeo,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: detailTex,
      normalMap: normalTex,
      normalScale: new THREE.Vector2(1.8, 1.8),
      roughnessMap: detailTex,
      roughness: 0.88,
      metalness: 0.04,
    })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(MAP_SIZE / 2, 0, MAP_SIZE / 2);
  ground.receiveShadow = true;

  // River, roads & landmark overlay layer on top of textured 3D terrain
  const overlayMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(MAP_SIZE, MAP_SIZE),
    new THREE.MeshStandardMaterial({
      map: diffTex,
      normalMap: normalTex,
      normalScale: new THREE.Vector2(1.1, 1.1),
      transparent: true,
      opacity: 0.72,
      roughness: 0.86,
      metalness: 0.03,
      depthWrite: false,
    })
  );
  overlayMesh.position.z = 0.28;
  overlayMesh.receiveShadow = true;
  ground.add(overlayMesh);

  void bumpTex;
  void createSeamlessTileTexture;
  return ground;
}

/**
 * Populates the 16,000 x 16,000px Bright Daylight World:
 * - 4 Stone & Timber Bridges crossing the physical impassable River
 * - 24 Open-Door Ancient Tile-Roof Houses (each with an interior chest spot!)
 * - Tiered 3D Mountains + Đỉnh Kiếm Các with stone staircase & high-tier chests
 * - Bamboo Forest, Pine/Sakura Trees, Military Camps & 60 Stealth Bushes
 */
export function populateWorldArchitecture3D(worldGroup: THREE.Group): BuiltWorldRefs {
  const obstacles: Obstacle[] = [];
  const bushes: Bush[] = [];
  const waterPools: WaterPool[] = [];
  const campfires: Campfire[] = [];
  const campfireMeshes: THREE.Mesh[] = [];
  const bannerMeshes: THREE.Mesh[] = [];
  const fireflyMeshes: THREE.Mesh[] = [];
  const bridges: BridgeRect[] = [];
  const riverSegments: RiverSegment[] = [];
  const chestSpots: ChestSpot[] = [];
  const waters: Water[] = [];

  let obsSeq = 1;
  let bushSeq = 1;

  // Build physical impassable River Segments from RIVER_WAYPOINTS
  for (let i = 0; i < RIVER_WAYPOINTS.length - 1; i++) {
    const [x1, y1] = RIVER_WAYPOINTS[i];
    const [x2, y2] = RIVER_WAYPOINTS[i + 1];
    riverSegments.push({ x1, y1, x2, y2, halfWidth: 205 });
  }

  const woodTex = createWoodTexture();
  const roofTex = createRedRoofTileTexture();
  const stoneTex = createSunlitStoneTexture();

  // === MULTI-TIERED 3D IVORY-GREY GRANITE BAGUA ARENA (#d6d3cb) & REAL REFLECTIVE WATER (Water.js) ===
  const arenaGroup = new THREE.Group();
  arenaGroup.position.set(MAP_SIZE / 2, 0, MAP_SIZE / 2);
  worldGroup.add(arenaGroup);

  const pbrLoader = new THREE.TextureLoader();
  const waterNorm = pbrLoader.load('/textures/waternormals.jpg');
  waterNorm.wrapS = THREE.RepeatWrapping;
  waterNorm.wrapT = THREE.RepeatWrapping;

  // Carved Ivory-Grey Granite Slab Texture (#d6d3cb) with subtle concentric Bagua rings
  const granC = document.createElement('canvas');
  granC.width = 512;
  granC.height = 512;
  const gctx = granC.getContext('2d')!;
  gctx.fillStyle = '#d6d3cb';
  gctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 900; i++) {
    const gx = (i * 211 + 17) % 512;
    const gy = (i * 389 + 43) % 512;
    gctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(120,115,105,0.12)';
    gctx.fillRect(gx, gy, 5, 5);
  }
  gctx.strokeStyle = 'rgba(130, 126, 118, 0.38)';
  gctx.lineWidth = 2.5;
  for (const r of [90, 145, 195, 240]) {
    gctx.beginPath();
    gctx.arc(256, 256, r, 0, Math.PI * 2);
    gctx.stroke();
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    gctx.beginPath();
    gctx.moveTo(256 + Math.cos(a) * 90, 256 + Math.sin(a) * 90);
    gctx.lineTo(256 + Math.cos(a) * 245, 256 + Math.sin(a) * 245);
    gctx.stroke();
  }
  const graniteTex = new THREE.CanvasTexture(granC);
  graniteTex.colorSpace = THREE.SRGBColorSpace;

  const arenaStoneMat = new THREE.MeshStandardMaterial({
    map: graniteTex,
    bumpMap: graniteTex,
    bumpScale: 3.5,
    color: 0xd6d3cb,
    roughness: 0.82,
    metalness: 0.08,
  });
  const stepMat = new THREE.MeshStandardMaterial({
    color: 0xbcb8ae,
    roughness: 0.88,
    metalness: 0.04,
  });

  // Tier 1: Outer Stepped Base (radius 1380)
  const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(1380, 1440, 8, 8), stepMat);
  tier1.position.y = 4;
  tier1.receiveShadow = true;
  arenaGroup.add(tier1);

  // Tier 2: Main Carved Bagua Arena Deck (radius 1160)
  const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(1160, 1210, 8, 8), arenaStoneMat);
  tier2.position.y = 10;
  tier2.receiveShadow = true;
  arenaGroup.add(tier2);

  // Glowing Cyan Bagua Ring
  const baguaRing = new THREE.Mesh(
    new THREE.RingGeometry(540, 580, 32),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    })
  );
  baguaRing.rotation.x = -Math.PI / 2;
  baguaRing.position.y = 14.5;
  arenaGroup.add(baguaRing);

  // Center Jade Lotus Pond — Real Reflective Animated Water (three/examples/jsm/objects/Water.js)
  const pondRim = new THREE.Mesh(new THREE.TorusGeometry(275, 18, 8, 28), stepMat);
  pondRim.rotation.x = Math.PI / 2;
  pondRim.position.y = 14;
  arenaGroup.add(pondRim);

  const sunDir = new THREE.Vector3(0.55, 0.85, 0.42).normalize();
  const pondWater = new Water(new THREE.CircleGeometry(268, 28), {
    textureWidth: 256,
    textureHeight: 256,
    waterNormals: waterNorm,
    sunDirection: sunDir,
    sunColor: 0xfff0d4,
    waterColor: 0x14b8a6,
    distortionScale: 3.2,
    fog: false,
  });
  pondWater.rotation.x = -Math.PI / 2;
  pondWater.position.y = 14.4;
  arenaGroup.add(pondWater);
  waters.push(pondWater);

  // Reflective Real Water Plane over Hồ Sen & Sunken River Basin (8000, 5150)
  const lotusLakeWater = new Water(new THREE.CircleGeometry(1120, 32), {
    textureWidth: 256,
    textureHeight: 256,
    waterNormals: waterNorm,
    sunDirection: sunDir,
    sunColor: 0xfff0d4,
    waterColor: 0x0e7490,
    distortionScale: 3.6,
    fog: false,
  });
  lotusLakeWater.rotation.x = -Math.PI / 2;
  lotusLakeWater.position.set(8000, 0.65, 5150);
  worldGroup.add(lotusLakeWater);
  waters.push(lotusLakeWater);

  // 3D Lotus Pads & Pink Blossoms in Center Pond
  const padMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.65 });
  const blossomMat = new THREE.MeshStandardMaterial({
    color: 0xf472b6,
    emissive: 0xbe185d,
    emissiveIntensity: 0.25,
  });
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const r = 75 + (i % 3) * 62;
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(24, 24, 2, 10), padMat);
    pad.position.set(Math.cos(a) * r, 15.2, Math.sin(a) * r);
    arenaGroup.add(pad);
    if (i % 3 === 0) {
      const flower = new THREE.Mesh(new THREE.OctahedronGeometry(11, 1), blossomMat);
      flower.position.set(Math.cos(a) * r, 21, Math.sin(a) * r);
      arenaGroup.add(flower);
    }
  }

  // 8 Glowing Blue Pedestals around the Bagua Perimeter + GLB Pillars & Torches!
  const pedGlowMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
  });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const px = Math.cos(a) * 960;
    const pz = Math.sin(a) * 960;

    const ped = new THREE.Mesh(new THREE.CylinderGeometry(78, 92, 10, 12), stepMat);
    ped.position.set(px, 16, pz);
    ped.receiveShadow = true;
    arenaGroup.add(ped);

    const pedRing = new THREE.Mesh(new THREE.RingGeometry(64, 78, 20), pedGlowMat);
    pedRing.rotation.x = -Math.PI / 2;
    pedRing.position.set(px, 21.5, pz);
    arenaGroup.add(pedRing);

    const outerX = Math.cos(a) * 1090;
    const outerZ = Math.sin(a) * 1090;
    void loadPropGLB('/models/pillar.glb').then((p) => {
      if (!p) return;
      p.scale.setScalar(38);
      p.position.set(outerX, 12, outerZ);
      arenaGroup.add(p);
    });
    void loadPropGLB('/models/torch_lit.glb').then((t) => {
      if (!t) return;
      t.scale.setScalar(36);
      t.position.set(px, 21, pz);
      arenaGroup.add(t);
    });
  }

  // Soft Alpha Sprite Fog drifting around Mountain Perimeter (ZERO blocky polygon clouds!)
  const mistCanvas = document.createElement('canvas');
  mistCanvas.width = 128;
  mistCanvas.height = 128;
  const mctx = mistCanvas.getContext('2d')!;
  const mgrad = mctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  mgrad.addColorStop(0, 'rgba(241, 245, 249, 0.42)');
  mgrad.addColorStop(0.5, 'rgba(226, 232, 240, 0.16)');
  mgrad.addColorStop(1, 'rgba(226, 232, 240, 0)');
  mctx.fillStyle = mgrad;
  mctx.fillRect(0, 0, 128, 128);
  const mistMat = new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(mistCanvas),
    transparent: true,
    depthWrite: false,
  });
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const r = 1460 + (i % 3) * 180;
    const mist = new THREE.Sprite(mistMat);
    mist.scale.set(520 + (i % 4) * 90, 220, 1);
    mist.position.set(Math.cos(a) * r, 55 + (i % 3) * 28, Math.sin(a) * r);
    arenaGroup.add(mist);
  }

  const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.72 });
  const redRoofMat = new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.45 });
  const stoneMat = new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.82 });
  const cliffMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.9 });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    roughness: 0.25,
    metalness: 0.82,
  });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.9 });
  const pineMat = new THREE.MeshStandardMaterial({ color: 0x1e6b43, roughness: 0.78 });
  const pineLightMat = new THREE.MeshStandardMaterial({ color: 0x2f8f57, roughness: 0.75 });
  const sakuraMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.65 });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 1.4,
  });
  const bannerMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    side: THREE.DoubleSide,
  });
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });

  // === 1. 4 PHYSICAL STONE & WOODEN BRIDGES ACROSS THE RIVER ===
  const bridgeSpecs: Array<{ x: number; y: number; rotY: number; name: string; stone: boolean }> = [
    { x: 2600, y: 6350, rotY: 0.18, name: 'Cầu Gỗ Tây Trấn', stone: false },
    { x: 5600, y: 5560, rotY: 0.16, name: 'Cầu Đá Thanh Long', stone: true },
    { x: 8000, y: 5150, rotY: 0.0, name: 'Cầu Đá Hồ Sen', stone: true },
    { x: 11800, y: 6100, rotY: -0.22, name: 'Cầu Gỗ Đông Sơn', stone: false },
  ];
  for (const b of bridgeSpecs) {
    bridges.push({
      x: b.x,
      y: b.y,
      halfW: 115,
      halfH: 295,
      rotY: b.rotY,
      name: b.name,
    });

    const grp = new THREE.Group();
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(220, 12, 580),
      b.stone ? stoneMat : woodMat
    );
    deck.position.y = 8;
    deck.receiveShadow = true;
    deck.castShadow = true;
    grp.add(deck);

    for (const xOff of [-104, 104]) {
      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(10, 20, 580),
        b.stone ? stoneMat : woodMat
      );
      rail.position.set(xOff, 22, 0);
      grp.add(rail);
      for (const zOff of [-260, 0, 260]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(14, 38, 14), b.stone ? stoneMat : woodMat);
        post.position.set(xOff, 28, zOff);
        grp.add(post);
        const lamp = new THREE.Mesh(new THREE.OctahedronGeometry(7, 0), lanternMat);
        lamp.position.set(xOff, 52, zOff);
        grp.add(lamp);
      }
    }
    grp.position.set(b.x, 0, b.y);
    grp.rotation.y = b.rotY;
    worldGroup.add(grp);

    // Put a strategic chest right on each bridge approach!
    chestSpots.push({ x: b.x, y: b.y, rarityBias: 'mid' });
  }

  // === 2. OPEN-DOOR ANCIENT TILE-ROOF HOUSES (Bots walk inside to loot chests!) ===
  const buildOpenDoorHouse = (x: number, y: number, rotY: number, rarityBias: 'high' | 'mid' | 'normal') => {
    const grp = new THREE.Group();

    // Raised stone floor
    const floor = new THREE.Mesh(new THREE.BoxGeometry(210, 6, 180), stoneMat);
    floor.position.y = 3;
    floor.receiveShadow = true;
    grp.add(floor);

    // 3 Solid Walls (Back, Left, Right) — FRONT (+Z) is OPEN DOORWAY so Bots walk right in!
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(200, 68, 14), woodMat);
    backWall.position.set(0, 36, -82);
    backWall.castShadow = true;
    grp.add(backWall);

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(14, 68, 170), woodMat);
    leftWall.position.set(-93, 36, 0);
    leftWall.castShadow = true;
    grp.add(leftWall);

    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(14, 68, 170), woodMat);
    rightWall.position.set(93, 36, 0);
    rightWall.castShadow = true;
    grp.add(rightWall);

    // Curved Red-Tile Roof raised high enough so camera sees doorway clearly
    const roof = new THREE.Mesh(new THREE.ConeGeometry(168, 52, 4), redRoofMat);
    roof.position.y = 96;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    grp.add(roof);

    const ridge = new THREE.Mesh(new THREE.BoxGeometry(120, 8, 10), goldMat);
    ridge.position.y = 122;
    grp.add(ridge);

    // Two Red Lanterns flanking open front door
    for (const lx of [-68, 68]) {
      const l = new THREE.Mesh(new THREE.OctahedronGeometry(7, 0), lanternMat);
      l.position.set(lx, 62, 86);
      grp.add(l);
    }

    grp.position.set(x, 0, y);
    grp.rotation.y = rotY;
    worldGroup.add(grp);

    // Place wall collision circles ONLY on the 3 solid walls (leaving doorway completely walkable!)
    const cos = Math.cos(rotY);
    const sin = Math.sin(rotY);
    const addLocalObs = (lx: number, lz: number, r: number) => {
      const wx = x + lx * cos + lz * sin;
      const wz = y - lx * sin + lz * cos;
      obstacles.push({ id: obsSeq++, x: wx, y: wz, radius: r, kind: 'house' });
    };
    addLocalObs(0, -86, 46);
    addLocalObs(-96, -20, 42);
    addLocalObs(96, -20, 42);

    // Guaranteed Loot Chest INSIDE the house!
    chestSpots.push({ x, y, rarityBias });
  };

  // Thôn Trấn Cổ Mái Ngói (NW: 12 Open-Door Houses)
  const villageCoords: Array<[number, number, number]> = [
    [2500, 2100, 0.2], [3200, 2000, 0], [4100, 2150, -0.3], [4900, 2500, -0.5],
    [2300, 3100, 1.4], [3400, 3100, 0.1], [4400, 3250, -0.2], [5200, 3550, -1.2],
    [2600, 4150, 0.4], [3550, 4250, 0], [4500, 4200, -0.3], [3100, 4900, 0.2],
  ];
  for (const [hx, hy, rot] of villageCoords) {
    buildOpenDoorHouse(hx, hy, rot, 'mid');
  }

  // Scattered Outpost Houses around Quảng Trường & Military Camps (12 more Houses)
  const outpostHouses: Array<[number, number, number]> = [
    [6600, 7200, 0.6], [9400, 7200, -0.6], [6600, 9200, 2.5], [9400, 9200, -2.5],
    [2900, 11400, 0.3], [4600, 11400, -0.3], [2900, 13000, 2.8], [4600, 13000, -2.8],
    [11400, 11200, 0.4], [13400, 11200, -0.4], [8000, 12800, Math.PI], [8000, 2400, 0],
  ];
  for (const [hx, hy, rot] of outpostHouses) {
    buildOpenDoorHouse(hx, hy, rot, 'mid');
  }

  // === 3. TIERED 3D MOUNTAINS & ĐỈNH KIẾM CÁC (SWORD PEAK) ===
  const buildMountainMass = (x: number, y: number, radius: number, height: number) => {
    obstacles.push({ id: obsSeq++, x, y, radius, kind: 'mountain' });
    const grp = new THREE.Group();
    // 3-tier sculpted jagged rock mountain
    const t1 = new THREE.Mesh(new THREE.ConeGeometry(radius * 1.15, height, 7), cliffMat);
    t1.position.y = height * 0.5;
    t1.castShadow = true;
    t1.receiveShadow = true;
    grp.add(t1);

    const t2 = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.72, height * 0.85, 6), stoneMat);
    t2.position.set(radius * 0.28, height * 0.42, -radius * 0.2);
    t2.castShadow = true;
    grp.add(t2);

    // Mountain Pine perched on slope
    const pine = new THREE.Mesh(new THREE.ConeGeometry(34, 65, 6), pineMat);
    pine.position.set(-radius * 0.35, height * 0.52, radius * 0.25);
    grp.add(pine);

    grp.position.set(x, 0, y);
    worldGroup.add(grp);
  };

  // Ring of rocky cliffs framing Đỉnh Kiếm Các (NE: 12400, 3100) with open South-West Staircase!
  const mtRingAngles = [0, 0.7, 1.4, 2.1, 3.6, 4.4, 5.2];
  for (const a of mtRingAngles) {
    buildMountainMass(
      12400 + Math.cos(a) * 1150,
      3100 + Math.sin(a) * 1150,
      230,
      280 + (Math.abs(Math.sin(a * 3)) * 120)
    );
  }
  // Stone Staircase leading up to Đỉnh Kiếm Các
  const stairGrp = new THREE.Group();
  for (let s = 0; s < 8; s++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(220, 10, 60), stoneMat);
    step.position.set(0, 5 + s * 3, -s * 58);
    step.receiveShadow = true;
    stairGrp.add(step);
  }
  stairGrp.position.set(11650, 0, 3850);
  stairGrp.rotation.y = -Math.PI * 0.25;
  worldGroup.add(stairGrp);

  // Summit Pavilion on Đỉnh Kiếm Các + 6 High-Tier Gold/Red Chests!
  const summitRoof = new THREE.Mesh(new THREE.ConeGeometry(165, 62, 6), redRoofMat);
  summitRoof.position.set(12400, 128, 3100);
  summitRoof.castShadow = true;
  worldGroup.add(summitRoof);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    const col = new THREE.Mesh(new THREE.BoxGeometry(16, 100, 16), woodMat);
    col.position.set(12400 + Math.cos(a) * 105, 50, 3100 + Math.sin(a) * 105);
    worldGroup.add(col);
    chestSpots.push({
      x: 12400 + Math.cos(a) * 260,
      y: 3100 + Math.sin(a) * 260,
      rarityBias: 'high',
    });
  }

  // Additional strategic Mountain Ridges across the 16k map (blocking sightlines & arrows!)
  const extraMountains: Array<[number, number, number, number]> = [
    [6200, 3100, 180, 230],
    [9600, 2900, 195, 250],
    [14200, 9200, 220, 270],
    [1900, 9200, 210, 260],
    [8200, 14200, 220, 270],
    [10400, 9600, 155, 210],
    [5600, 9800, 155, 210],
  ];
  for (const [mx, my, mr, mh] of extraMountains) {
    buildMountainMass(mx, my, mr, mh);
  }

  // === 4. CENTRAL QUẢNG TRƯỜNG THIÊN ĐÀN PILLARS, BANNERS & CAMPFIRES ===
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const px = 8000 + Math.cos(a) * 1320;
    const py = 8000 + Math.sin(a) * 1320;
    obstacles.push({ id: obsSeq++, x: px, y: py, radius: 42, kind: 'pillar' });

    const pillar = new THREE.Mesh(new THREE.BoxGeometry(58, 125, 58), stoneMat);
    pillar.position.set(px, 62, py);
    pillar.castShadow = true;
    worldGroup.add(pillar);

    const cap = new THREE.Mesh(new THREE.ConeGeometry(48, 28, 4), redRoofMat);
    cap.position.set(px, 138, py);
    cap.rotation.y = Math.PI / 4;
    worldGroup.add(cap);

    // War Banner
    const bx = 8000 + Math.cos(a + 0.16) * 1450;
    const by = 8000 + Math.sin(a + 0.16) * 1450;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(3, 3.5, 110, 6), woodMat);
    pole.position.set(bx, 55, by);
    worldGroup.add(pole);
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(28, 56), bannerMat);
    cloth.position.set(bx + 14, 78, by);
    worldGroup.add(cloth);
    bannerMeshes.push(cloth);

    // Brazier Flame
    const fx = 8000 + Math.cos(a - 0.14) * 1120;
    const fy = 8000 + Math.sin(a - 0.14) * 1120;
    campfires.push({ x: fx, y: fy, phase: i });
    const flame = new THREE.Mesh(new THREE.ConeGeometry(12, 32, 6), flameMat);
    flame.position.set(fx, 24, fy);
    worldGroup.add(flame);
    campfireMeshes.push(flame);
  }

  // === 5. LAYERED 3D PINE, BAMBOO & SAKURA TREES (65 Trees across the 16k realm) ===
  for (let i = 0; i < 65; i++) {
    const tx = 650 + ((i * 1973 + 431) % (MAP_SIZE - 1300));
    const ty = 650 + ((i * 3191 + 719) % (MAP_SIZE - 1300));
    if (Math.hypot(tx - 8000, ty - 8000) < 1650) continue;
    if (resolveRiverCollision(tx, ty, 80, riverSegments, bridges).blocked) continue;

    obstacles.push({ id: obsSeq++, x: tx, y: ty, radius: 24, kind: 'pillar' });
    const grp = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(5, 11, 60, 6), trunkMat);
    trunk.position.y = 30;
    trunk.castShadow = true;
    grp.add(trunk);

    const isSakura = i % 4 === 0;
    const cMat = isSakura ? sakuraMat : i % 2 === 0 ? pineMat : pineLightMat;
    for (let t = 0; t < 3; t++) {
      const layer = new THREE.Mesh(new THREE.ConeGeometry(46 - t * 11, 20, 7), cMat);
      layer.position.y = 54 + t * 18;
      layer.castShadow = true;
      grp.add(layer);
    }
    grp.position.set(tx, 0, ty);
    worldGroup.add(grp);
  }

  // === 6. 64 SCULPTED FOLIAGE STEALTH BUSHES ===
  for (let i = 0; i < 64; i++) {
    const bx = 550 + ((i * 2347 + 613) % (MAP_SIZE - 1100));
    const by = 550 + ((i * 3719 + 881) % (MAP_SIZE - 1100));
    if (resolveRiverCollision(bx, by, 70, riverSegments, bridges).blocked) continue;
    const radius = 58 + (i % 3) * 10;
    bushes.push({ id: bushSeq++, x: bx, y: by, radius });

    const grp = new THREE.Group();
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2;
      const frond = new THREE.Mesh(
        new THREE.ConeGeometry(radius * 0.34, radius * 0.92, 4),
        k % 2 === 0 ? pineLightMat : pineMat
      );
      frond.position.set(Math.cos(a) * radius * 0.35, 13, Math.sin(a) * radius * 0.35);
      frond.rotation.z = -Math.cos(a) * 0.55;
      frond.rotation.x = Math.sin(a) * 0.55;
      grp.add(frond);
    }
    grp.position.set(bx, 0, by);
    worldGroup.add(grp);
  }

  // === 7. FLOATING SUNLIT BLOSSOM PETALS / BUTTERFLIES ===
  const petalGeo = new THREE.OctahedronGeometry(3.5, 0);
  const petalMats = [
    new THREE.MeshBasicMaterial({ color: 0xf472b6 }),
    new THREE.MeshBasicMaterial({ color: 0xfde047 }),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
  ];
  for (let i = 0; i < 55; i++) {
    const ff = new THREE.Mesh(petalGeo, petalMats[i % petalMats.length]);
    ff.position.set(
      1200 + ((i * 2671) % (MAP_SIZE - 2400)),
      30 + (i % 5) * 10,
      1200 + ((i * 4127) % (MAP_SIZE - 2400))
    );
    worldGroup.add(ff);
    fireflyMeshes.push(ff);
  }

  // === 8. REAL 3D .GLB ENVIRONMENT PROPS VIA THREE.InstancedMesh (High FPS: 400+ GLB Objects in ~10 Draw Calls!) ===
  populateGLBEnvironmentInstanced(worldGroup, riverSegments, bridges);

  return {
    campfireMeshes,
    bannerMeshes,
    fireflyMeshes,
    waters,
    obstacles,
    bushes,
    waterPools,
    campfires,
    bridges,
    riverSegments,
    chestSpots,
  };
}

interface InstanceTransform {
  x: number;
  y: number;
  z: number;
  rotY: number;
  sx: number;
  sy: number;
  sz: number;
}

/**
 * Extracts all Mesh parts from a loaded GLB and renders them across dozens/hundreds
 * of world positions using THREE.InstancedMesh (1 draw call per mesh part -> 60-117 FPS!).
 */
function scatterGLBInstanced(
  worldGroup: THREE.Group,
  glbPath: string,
  transforms: InstanceTransform[],
  tintHex?: number
): void {
  if (transforms.length === 0) return;
  void loadGLB(glbPath).then((asset) => {
    if (!asset || !worldGroup.parent) return;

    const parts: Array<{ geo: THREE.BufferGeometry; mat: THREE.Material }> = [];
    asset.scene.updateMatrixWorld(true);
    asset.scene.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh && m.geometry) {
        const clonedGeo = m.geometry.clone();
        clonedGeo.applyMatrix4(m.matrixWorld);
        const baseMat = Array.isArray(m.material) ? m.material[0] : m.material;
        const mat = baseMat.clone();
        if (tintHex !== undefined && 'color' in mat && (mat as THREE.MeshStandardMaterial).color) {
          (mat as THREE.MeshStandardMaterial).color.multiply(new THREE.Color(tintHex));
        }
        parts.push({ geo: clonedGeo, mat });
      }
    });

    const dummy = new THREE.Object3D();
    for (const part of parts) {
      const inst = new THREE.InstancedMesh(part.geo, part.mat, transforms.length);
      inst.castShadow = true;
      inst.receiveShadow = true;
      for (let i = 0; i < transforms.length; i++) {
        const t = transforms[i];
        dummy.position.set(t.x, t.y, t.z);
        dummy.rotation.set(0, t.rotY, 0);
        dummy.scale.set(t.sx, t.sy, t.sz);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
      worldGroup.add(inst);
    }
  });
}

function populateGLBEnvironmentInstanced(
  worldGroup: THREE.Group,
  riverSegments: RiverSegment[],
  bridges: BridgeRect[]
): void {
  const isBlocked = (x: number, y: number, pad = 110) =>
    Math.hypot(x - 8000, y - 8000) < 1680 ||
    resolveRiverCollision(x, y, pad, riverSegments, bridges).blocked;

  // 1. Large 3D Stone Arch Bridges (Bridge_Stone.glb) over all 4 River Crossings
  const bridgeTransforms: InstanceTransform[] = bridges.map((b) => ({
    x: b.x,
    y: 12,
    z: b.y,
    rotY: b.rotY + Math.PI / 2,
    sx: 255,
    sy: 135,
    sz: 145,
  }));
  scatterGLBInstanced(worldGroup, ENV_MODEL_PATHS.bridge, bridgeTransforms);

  // 2. North Snow Mountains (Mountain_Snow.glb) + 90 Instanced Snow Pines (PineTree_Snow.glb)
  const snowMountains: InstanceTransform[] = [];
  for (let i = 0; i < 18; i++) {
    const x = 900 + i * 840;
    const z = 550 + ((i * 577) % 1350);
    snowMountains.push({
      x,
      y: 0,
      z,
      rotY: (i * 1.17) % (Math.PI * 2),
      sx: 260 + (i % 3) * 75,
      sy: 290 + (i % 4) * 65,
      sz: 260 + (i % 3) * 75,
    });
  }
  scatterGLBInstanced(worldGroup, ENV_MODEL_PATHS.mountainSnow, snowMountains, 0xe8f4ff);

  const snowPines: InstanceTransform[] = [];
  for (let i = 0; i < 90; i++) {
    const x = 700 + ((i * 1823 + 317) % (MAP_SIZE - 1400));
    const z = 750 + ((i * 997 + 211) % 3400);
    if (isBlocked(x, z, 120)) continue;
    const sc = 82 + (i % 4) * 18;
    snowPines.push({ x, y: 0, z, rotY: i * 0.9, sx: sc, sy: sc * 1.15, sz: sc });
  }
  scatterGLBInstanced(worldGroup, ENV_MODEL_PATHS.pineSnow, snowPines, 0xdbeafe);

  // 3. Central & Southern Lush Forest Trees (Tree_Forest.glb) + Green Mountains (Mountain_Green.glb)
  const greenMountains: InstanceTransform[] = [];
  const perimeterSpots: Array<[number, number]> = [
    [950, 8800], [1100, 12500], [2600, 14900], [6400, 15100],
    [10400, 15000], [14600, 13800], [15000, 8500], [14800, 4200],
  ];
  for (let i = 0; i < perimeterSpots.length; i++) {
    const [x, z] = perimeterSpots[i];
    greenMountains.push({
      x,
      y: 0,
      z,
      rotY: i * 0.85,
      sx: 290 + (i % 3) * 60,
      sy: 280 + (i % 3) * 70,
      sz: 290 + (i % 3) * 60,
    });
  }
  scatterGLBInstanced(worldGroup, ENV_MODEL_PATHS.mountainGreen, greenMountains);

  const forestTrees: InstanceTransform[] = [];
  for (let i = 0; i < 110; i++) {
    const x = 800 + ((i * 2111 + 541) % 10800);
    const z = 4400 + ((i * 3371 + 787) % 10600);
    if (isBlocked(x, z, 130)) continue;
    const sc = 76 + (i % 4) * 16;
    forestTrees.push({ x, y: 0, z, rotY: i * 1.3, sx: sc, sy: sc, sz: sc });
  }
  scatterGLBInstanced(worldGroup, ENV_MODEL_PATHS.treeForest, forestTrees);

  // 4. East Golden Desert Ruins (Desert_Ruins.glb) + 70 Instanced Desert Boulders (Rock_Desert.glb)
  const desertRuins: InstanceTransform[] = [];
  for (let i = 0; i < 16; i++) {
    const x = 11700 + ((i * 1193 + 241) % 3400);
    const z = 4600 + ((i * 2417 + 613) % 9800);
    if (isBlocked(x, z, 150)) continue;
    const sc = 98 + (i % 3) * 24;
    desertRuins.push({ x, y: 0, z, rotY: i * 1.1, sx: sc, sy: sc, sz: sc });
  }
  scatterGLBInstanced(worldGroup, ENV_MODEL_PATHS.desertRuins, desertRuins, 0xfde68a);

  const desertRocks: InstanceTransform[] = [];
  for (let i = 0; i < 70; i++) {
    const x = 11500 + ((i * 1571 + 193) % 3900);
    const z = 4200 + ((i * 2903 + 419) % 10800);
    if (isBlocked(x, z, 110)) continue;
    const sc = 65 + (i % 5) * 18;
    desertRocks.push({ x, y: 0, z, rotY: i * 0.7, sx: sc, sy: sc * 0.85, sz: sc });
  }
  scatterGLBInstanced(worldGroup, ENV_MODEL_PATHS.rockDesert, desertRocks, 0xfcd34d);

  // 5. Mossy Boulders (Rock_Moss.glb) along Riverbanks & Center Forest
  const mossRocks: InstanceTransform[] = [];
  for (let i = 0; i < 80; i++) {
    const x = 800 + ((i * 1999 + 401) % 10600);
    const z = 4200 + ((i * 2749 + 523) % 10800);
    if (isBlocked(x, z, 100)) continue;
    const sc = 55 + (i % 4) * 16;
    mossRocks.push({ x, y: 0, z, rotY: i * 1.4, sx: sc, sy: sc * 0.9, sz: sc });
  }
  scatterGLBInstanced(worldGroup, ENV_MODEL_PATHS.rockMoss, mossRocks);

  // 6. Ancient Red-Roof Pavilions (Pagoda_House.glb) & Watchtowers (WatchTower.glb) around Arena & Village
  const pavilions: InstanceTransform[] = [
    { x: 6300, y: 0, z: 6500, rotY: 0.4, sx: 115, sy: 115, sz: 115 },
    { x: 9700, y: 0, z: 6500, rotY: -0.4, sx: 115, sy: 115, sz: 115 },
    { x: 6300, y: 0, z: 9500, rotY: 2.7, sx: 115, sy: 115, sz: 115 },
    { x: 9700, y: 0, z: 9500, rotY: -2.7, sx: 115, sy: 115, sz: 115 },
    { x: 3500, y: 0, z: 2600, rotY: 0.1, sx: 120, sy: 120, sz: 120 },
    { x: 4600, y: 0, z: 3600, rotY: -0.5, sx: 120, sy: 120, sz: 120 },
  ];
  scatterGLBInstanced(worldGroup, ENV_MODEL_PATHS.pagodaHouse, pavilions);

  const towers: InstanceTransform[] = [
    { x: 8000, y: 0, z: 6250, rotY: 0, sx: 110, sy: 125, sz: 110 },
    { x: 8000, y: 0, z: 9750, rotY: Math.PI, sx: 110, sy: 125, sz: 110 },
    { x: 12400, y: 0, z: 3600, rotY: 0.4, sx: 115, sy: 130, sz: 115 },
    { x: 3800, y: 0, z: 11800, rotY: -0.3, sx: 110, sy: 125, sz: 110 },
  ];
  scatterGLBInstanced(worldGroup, ENV_MODEL_PATHS.watchTower, towers);
}
