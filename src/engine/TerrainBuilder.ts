import * as THREE from 'three';
import { Water } from 'three/examples/jsm/objects/Water.js';
import { MAP_SIZE } from '../game/constants';
import { BridgeRect, Bush, Campfire, Obstacle, RiverSegment, WaterPool } from '../game/types';
import { assetManager, ENV_MODEL_PATHS } from './AssetManager';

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

// 6 Iconic Wuxia Landmark Zones
export const LANDMARK_ZONES = [
  { name: 'Quảng Trường Thiên Đàn', x: 8000, y: 8000, r: 1900 },
  { name: 'Tuyết Sơn Kiếm Đỉnh', x: 12400, y: 2600, r: 2100 },
  { name: 'Thôn Trấn Tuyết Bắc', x: 3600, y: 2800, r: 2300 },
  { name: 'Rừng Trúc Sương Mù', x: 4200, y: 11800, r: 2400 },
  { name: 'Sa Mạc Cổ Thành', x: 13000, y: 11400, r: 2400 },
  { name: 'Hồ Sen Cầu Đá', x: 8000, y: 5200, r: 1600 },
];

// Winding River Spine across the Map (West -> East)
const RIVER_WAYPOINTS: Array<[number, number]> = [
  [0, 6800],
  [2600, 6350],
  [5200, 5650],
  [8000, 5150],
  [10800, 5850],
  [13400, 6500],
  [16000, 7100],
];

function distToSegment(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): { dist: number; nx: number; ny: number } {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const lenSq = vx * vx + vy * vy || 1;
  const t = Math.max(0, Math.min(1, ((px - x1) * vx + (py - y1) * vy) / lenSq));
  const cx = x1 + vx * t;
  const cy = y1 + vy * t;
  const dx = px - cx;
  const dy = py - cy;
  const dist = Math.hypot(dx, dy);
  return { dist, nx: dist > 0.001 ? dx / dist : 0, ny: dist > 0.001 ? dy / dist : 1 };
}

export function isPointOnBridge(x: number, y: number, bridges: BridgeRect[], pad = 16): boolean {
  for (const b of bridges) {
    const dx = x - b.x;
    const dy = y - b.y;
    const cos = Math.cos(-b.rotY);
    const sin = Math.sin(-b.rotY);
    const lx = dx * cos - dy * sin;
    const ly = dx * sin + dy * cos;
    if (Math.abs(lx) <= b.halfW + pad && Math.abs(ly) <= b.halfH + pad) {
      return true;
    }
  }
  return false;
}

export function resolveRiverCollision(
  x: number,
  y: number,
  radius: number,
  riverSegments: RiverSegment[],
  bridges: BridgeRect[]
): { blocked: boolean; pushX: number; pushY: number } {
  if (isPointOnBridge(x, y, bridges, 22)) {
    return { blocked: false, pushX: 0, pushY: 0 };
  }
  for (const seg of riverSegments) {
    const res = distToSegment(x, y, seg.x1, seg.y1, seg.x2, seg.y2);
    const limit = seg.halfWidth + radius;
    if (res.dist < limit) {
      const push = limit - res.dist + 4;
      return { blocked: true, pushX: res.nx * push, pushY: res.ny * push };
    }
  }
  return { blocked: false, pushX: 0, pushY: 0 };
}

export function getLocationName(x: number, y: number, bridges: BridgeRect[]): string {
  for (const b of bridges) {
    if (Math.hypot(x - b.x, y - b.y) < 340) return `trên ${b.name}`;
  }
  for (const z of LANDMARK_ZONES) {
    if (Math.hypot(x - z.x, y - z.y) < z.r) return `khu ${z.name}`;
  }
  if (y < 4200) return 'vùng Tuyết Sơn phía Bắc';
  if (x > 11600) return 'vùng Sa Mạc Cổ Thành';
  return 'Rừng Trúc Giang Hồ';
}

// Smooth Multi-Octave Value Noise for organic terrain relief & 2048px PBR textures
function hash2(ix: number, iy: number): number {
  const n = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function vNoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x: number, y: number, octaves = 4): number {
  let v = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    v += vNoise(x * freq, y * freq) * amp;
    freq *= 2.02;
    amp *= 0.5;
  }
  return v;
}

/**
 * Generates seamless 1024x1024 organic PBR Diffuse + Normal + Roughness maps
 * (ZERO checkerboard, ZERO dots, natural earth/rock/sand micro-relief!)
 */
function createOrganicPBRTextures(maxAnisotropy: number): {
  diffuse: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
} {
  const size = 512;
  const diffC = document.createElement('canvas');
  diffC.width = size;
  diffC.height = size;
  const dCtx = diffC.getContext('2d')!;
  const dImg = dCtx.createImageData(size, size);

  const roughC = document.createElement('canvas');
  roughC.width = size;
  roughC.height = size;
  const rCtx = roughC.getContext('2d')!;
  const rImg = rCtx.createImageData(size, size);

  const heightBuf = new Float32Array(size * size);

  // Seamless periodic organic noise via sin/cos toroidal wrap
  for (let y = 0; y < size; y++) {
    const ny = y / size;
    const ay = ny * Math.PI * 2;
    for (let x = 0; x < size; x++) {
      const nx = x / size;
      const ax = nx * Math.PI * 2;
      const n1 = fbm(Math.cos(ax) * 2.2 + 4.1, Math.sin(ay) * 2.2 + 7.3, 4);
      const n2 = fbm(Math.sin(ax) * 5.0 + 11.7, Math.cos(ay) * 5.0 + 3.2, 3);
      const h = n1 * 0.65 + n2 * 0.35;
      heightBuf[y * size + x] = h;

      const shade = Math.round(205 + (h - 0.5) * 65);
      const rough = Math.round(185 + (0.5 - h) * 70);
      const idx = (y * size + x) * 4;

      dImg.data[idx] = shade;
      dImg.data[idx + 1] = shade;
      dImg.data[idx + 2] = Math.min(255, shade + 4);
      dImg.data[idx + 3] = 255;

      rImg.data[idx] = rough;
      rImg.data[idx + 1] = rough;
      rImg.data[idx + 2] = rough;
      rImg.data[idx + 3] = 255;
    }
  }
  dCtx.putImageData(dImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  // Tangent-space Sobel normal map
  const normC = document.createElement('canvas');
  normC.width = size;
  normC.height = size;
  const nCtx = normC.getContext('2d')!;
  const nImg = nCtx.createImageData(size, size);
  const sample = (x: number, y: number) => heightBuf[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (sample(x + 1, y) - sample(x - 1, y)) * 3.2;
      const dy = (sample(x, y + 1) - sample(x, y - 1)) * 3.2;
      const idx = (y * size + x) * 4;
      nImg.data[idx] = Math.max(0, Math.min(255, Math.round((-dx * 0.5 + 0.5) * 255)));
      nImg.data[idx + 1] = Math.max(0, Math.min(255, Math.round((-dy * 0.5 + 0.5) * 255)));
      nImg.data[idx + 2] = 235;
      nImg.data[idx + 3] = 255;
    }
  }
  nCtx.putImageData(nImg, 0, 0);

  const setup = (c: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(42, 42);
    tex.anisotropy = Math.min(8, maxAnisotropy);
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  return {
    diffuse: setup(diffC, true),
    normal: setup(normC, false),
    roughness: setup(roughC, false),
  };
}

/**
 * Stage 3: 3D Relief Terrain Mesh (180x180 segments) with Multi-Octave Noise,
 * Perimeter Mountains, Sunken Riverbed, Flat Central Bagua Arena, and 3 Natural Climate Biomes!
 */
export function buildDetailedGroundMesh(maxAnisotropy = 4): THREE.Mesh {
  const segs = 180;
  const terrainGeo = new THREE.PlaneGeometry(MAP_SIZE, MAP_SIZE, segs, segs);
  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);

  const colSnow = new THREE.Color('#dcebf2');
  const colGrass = new THREE.Color('#5a7a42');
  const colLush = new THREE.Color('#476b36');
  const colDesert = new THREE.Color('#d6a868');
  const colSandShadow = new THREE.Color('#b8894c');
  const colRock = new THREE.Color('#5e646e');
  const colRiverBed = new THREE.Color('#1c4e59');
  const tmpColor = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const lx = posAttr.getX(i);
    const ly = posAttr.getY(i);
    const wx = lx + MAP_SIZE / 2;
    const wz = MAP_SIZE / 2 - ly;

    const edgeDist = Math.min(wx, wz, MAP_SIZE - wx, MAP_SIZE - wz);
    const distCenter = Math.hypot(wx - MAP_SIZE / 2, wz - MAP_SIZE / 2);

    // Distance to winding river spine
    let minRiverDist = 99999;
    for (let s = 0; s < RIVER_WAYPOINTS.length - 1; s++) {
      const d = distToSegment(
        wx,
        wz,
        RIVER_WAYPOINTS[s][0],
        RIVER_WAYPOINTS[s][1],
        RIVER_WAYPOINTS[s + 1][0],
        RIVER_WAYPOINTS[s + 1][1]
      ).dist;
      if (d < minRiverDist) minRiverDist = d;
    }

    const n = fbm(wx * 0.00055, wz * 0.00055, 4);
    let h = 0;

    // 1. Dramatic perimeter mountains
    if (edgeDist < 1900) {
      const mFactor = (1900 - edgeDist) / 1900;
      h += mFactor * mFactor * (140 + n * 480);
    }

    // 2. Sunken winding riverbed
    if (minRiverDist < 260) {
      const rFactor = 1 - minRiverDist / 260;
      h -= rFactor * rFactor * 52;
    } else if (distCenter > 1850 && edgeDist >= 1900) {
      // Gentle natural terrain undulation outside central arena
      h += (n - 0.5) * 26;
    }

    // 3. Keep central Bagua Arena (radius 1800) smooth & flat for clean 1v1 combat
    if (distCenter < 1800) {
      h = 0;
    }

    posAttr.setZ(i, h);

    // 3-Biome natural vertex color transitions (Snow North, Lush Forest Center/SW, Golden Desert East)
    if (minRiverDist < 240) {
      tmpColor.copy(colRiverBed);
    } else if (wz < 4100 + (n - 0.5) * 900) {
      tmpColor.copy(colSnow).lerp(colRock, h > 80 ? 0.52 : n * 0.14);
    } else if (wx > 11300 + (n - 0.5) * 1000) {
      tmpColor.copy(colDesert).lerp(colSandShadow, Math.sin(wx * 0.008 + n * 4) * 0.15 + 0.15);
    } else {
      tmpColor.copy(colGrass).lerp(colLush, n * 0.65);
      if (h > 95) tmpColor.lerp(colRock, Math.min(0.75, (h - 95) / 220));
    }

    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }

  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const pbr = createOrganicPBRTextures(maxAnisotropy);
  const ground = new THREE.Mesh(
    terrainGeo,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: pbr.diffuse,
      normalMap: pbr.normal,
      normalScale: new THREE.Vector2(1.4, 1.4),
      roughnessMap: pbr.roughness,
      roughness: 0.9,
      metalness: 0.03,
    })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(MAP_SIZE / 2, 0, MAP_SIZE / 2);
  ground.receiveShadow = true;

  return ground;
}

/**
 * Generates warm ancient carved limestone texture (#cfc8ba) with subtle Bagua rings (ZERO checkerboard!)
 */
function createWarmLimestoneBaguaTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(256, 256, 30, 256, 256, 256);
  grad.addColorStop(0, '#dbd4c6');
  grad.addColorStop(0.6, '#cfc8ba');
  grad.addColorStop(1, '#bfb7a6');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle carved Bagua rings & trigrams
  ctx.strokeStyle = 'rgba(110, 102, 88, 0.35)';
  ctx.lineWidth = 3;
  for (const r of [92, 148, 198, 242]) {
    ctx.beginPath();
    ctx.arc(256, 256, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(256 + Math.cos(a) * 92, 256 + Math.sin(a) * 92);
    ctx.lineTo(256 + Math.cos(a) * 242, 256 + Math.sin(a) * 242);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface InstanceSpec {
  x: number;
  y: number;
  z: number;
  rotY: number;
  targetHeight: number;
  stretchX?: number;
  stretchZ?: number;
}

/**
 * Loads a real .glb environment asset, normalizes it via Box3 to targetHeight,
 * and scatters all instances in a single THREE.InstancedMesh (high FPS, zero primitive trees/rocks!).
 */
function scatterGLBNormalized(
  worldGroup: THREE.Group,
  glbPath: string,
  specs: InstanceSpec[],
  tintHex?: number
): void {
  if (specs.length === 0) return;
  void assetManager.loadGLB(glbPath).then((asset) => {
    if (!asset || !worldGroup.parent) return;

    const rawH = Math.max(asset.size.y, 0.05);
    const rawMax = Math.max(asset.size.x, asset.size.y, asset.size.z, 0.05);
    const normDim = rawH < rawMax * 0.45 ? rawMax : rawH;
    const minY = asset.bounds.min.y;
    const centerX = (asset.bounds.min.x + asset.bounds.max.x) * 0.5;
    const centerZ = (asset.bounds.min.z + asset.bounds.max.z) * 0.5;

    const parts: Array<{ geo: THREE.BufferGeometry; mat: THREE.Material }> = [];
    asset.scene.updateMatrixWorld(true);
    asset.scene.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh && m.geometry) {
        const g = m.geometry.clone();
        g.applyMatrix4(m.matrixWorld);
        g.translate(-centerX, -minY, -centerZ);
        const baseMat = Array.isArray(m.material) ? m.material[0] : m.material;
        const mat = baseMat.clone();
        if (tintHex !== undefined && 'color' in mat && (mat as THREE.MeshStandardMaterial).color) {
          (mat as THREE.MeshStandardMaterial).color.multiply(new THREE.Color(tintHex));
        }
        parts.push({ geo: g, mat });
      }
    });

    const dummy = new THREE.Object3D();
    for (const part of parts) {
      const inst = new THREE.InstancedMesh(part.geo, part.mat, specs.length);
      inst.castShadow = true;
      inst.receiveShadow = true;
      for (let i = 0; i < specs.length; i++) {
        const s = specs[i];
        const unitScale = s.targetHeight / normDim;
        dummy.position.set(s.x, s.y, s.z);
        dummy.rotation.set(0, s.rotY, 0);
        dummy.scale.set(
          unitScale * (s.stretchX ?? 1),
          unitScale,
          unitScale * (s.stretchZ ?? 1)
        );
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
      worldGroup.add(inst);
    }
  });
}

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

  let bushSeq = 1;

  // 1. River segments
  for (let i = 0; i < RIVER_WAYPOINTS.length - 1; i++) {
    const [x1, y1] = RIVER_WAYPOINTS[i];
    const [x2, y2] = RIVER_WAYPOINTS[i + 1];
    riverSegments.push({ x1, y1, x2, y2, halfWidth: 200 });
  }

  // 2. Reflective Animated Water (Water.js) for Center Jade Lotus Pond + Fast Shimmering PBR River
  const texLoader = new THREE.TextureLoader();
  const waterNorm = texLoader.load('/assets3d/waternormals.jpg');
  waterNorm.wrapS = THREE.RepeatWrapping;
  waterNorm.wrapT = THREE.RepeatWrapping;
  const sunDir = new THREE.Vector3(0.58, 0.82, 0.42).normalize();

  // Central Bagua Arena (Warm Limestone #cfc8ba — ZERO checkerboard!)
  const arenaGroup = new THREE.Group();
  arenaGroup.position.set(MAP_SIZE / 2, 0, MAP_SIZE / 2);
  worldGroup.add(arenaGroup);

  const arenaTex = createWarmLimestoneBaguaTexture();
  const arenaMat = new THREE.MeshStandardMaterial({
    map: arenaTex,
    roughness: 0.84,
    metalness: 0.06,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xb5ac9b,
    roughness: 0.88,
    metalness: 0.05,
  });

  const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(1420, 1480, 7, 32), rimMat);
  tier1.position.y = 3.5;
  tier1.receiveShadow = true;
  arenaGroup.add(tier1);

  const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(1180, 1230, 8, 32), arenaMat);
  tier2.position.y = 9;
  tier2.receiveShadow = true;
  arenaGroup.add(tier2);

  // Carved 3D Relief Bagua Ring on Arena Deck
  const baguaRelief = new THREE.Mesh(new THREE.TorusGeometry(560, 12, 8, 48), rimMat);
  baguaRelief.rotation.x = Math.PI / 2;
  baguaRelief.position.y = 13.2;
  baguaRelief.receiveShadow = true;
  arenaGroup.add(baguaRelief);

  const pondRim = new THREE.Mesh(new THREE.TorusGeometry(272, 16, 8, 32), rimMat);
  pondRim.rotation.x = Math.PI / 2;
  pondRim.position.y = 13.5;
  arenaGroup.add(pondRim);

  // Single high-FPS Water.js reflection pass on Center Jade Lotus Pond
  const pondWater = new Water(new THREE.CircleGeometry(265, 32), {
    textureWidth: 256,
    textureHeight: 256,
    waterNormals: waterNorm,
    sunDirection: sunDir,
    sunColor: 0xfff0d4,
    waterColor: 0x14b8a6,
    distortionScale: 2.8,
    fog: false,
  });
  pondWater.rotation.x = -Math.PI / 2;
  pondWater.position.y = 14.2;
  arenaGroup.add(pondWater);
  waters.push(pondWater);
  waterPools.push({ x: MAP_SIZE / 2, y: MAP_SIZE / 2, rx: 265, ry: 265, angle: 0 });

  // Fast shimmering normal-mapped emerald-jade River Surface (0 extra reflection passes -> 100+ FPS!)
  const riverNorm = waterNorm.clone();
  riverNorm.needsUpdate = true;
  riverNorm.repeat.set(18, 3);
  const riverMat = new THREE.MeshStandardMaterial({
    color: 0x0e8c9e,
    emissive: 0x064e5e,
    emissiveIntensity: 0.22,
    normalMap: riverNorm,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughness: 0.14,
    metalness: 0.42,
  });
  for (let i = 0; i < RIVER_WAYPOINTS.length - 1; i++) {
    const [x1, y1] = RIVER_WAYPOINTS[i];
    const [x2, y2] = RIVER_WAYPOINTS[i + 1];
    const len = Math.hypot(x2 - x1, y2 - y1) + 180;
    const midX = (x1 + x2) * 0.5;
    const midY = (y1 + y2) * 0.5;
    const ang = Math.atan2(y2 - y1, x2 - x1);

    const riverStrip = new THREE.Mesh(new THREE.PlaneGeometry(len, 420), riverMat);
    riverStrip.rotation.x = -Math.PI / 2;
    riverStrip.rotation.z = -ang;
    riverStrip.position.set(midX, -8, midY);
    riverStrip.receiveShadow = true;
    worldGroup.add(riverStrip);
  }

  // 3. Three Large Stone Arch Bridges (stone_bridge.glb) spanning the winding River!
  const bridgeSpecs = [
    { x: 3850, y: 6010, rotY: 0.22, name: 'Cầu Đá Tây Giang' },
    { x: 8000, y: 5150, rotY: 0.0, name: 'Cầu Ngọc Hồ Sen' },
    { x: 12100, y: 6180, rotY: -0.24, name: 'Cầu Đá Đông Mạc' },
  ];

  const bridgeInstances: InstanceSpec[] = [];
  for (const b of bridgeSpecs) {
    bridges.push({
      x: b.x,
      y: b.y,
      halfW: 135,
      halfH: 310,
      rotY: b.rotY,
      name: b.name,
    });
    bridgeInstances.push({
      x: b.x,
      y: -6,
      z: b.y,
      rotY: b.rotY + Math.PI / 2,
      targetHeight: 155,
      stretchX: 2.3,
      stretchZ: 1.5,
    });
    chestSpots.push({ x: b.x, y: b.y, rarityBias: 'mid' });
  }
  scatterGLBNormalized(worldGroup, ENV_MODEL_PATHS.stoneBridge, bridgeInstances);

  const isInvalidSpot = (x: number, y: number, pad = 120) =>
    Math.hypot(x - 8000, y - 8000) < 1680 ||
    resolveRiverCollision(x, y, pad, riverSegments, bridges).blocked;

  // 4. NORTH SNOW BIOME: 110 Instanced Snow Pines (pine_snow.glb) + Snowy Boulders (rock.glb)
  const snowPines: InstanceSpec[] = [];
  for (let i = 0; i < 110; i++) {
    const x = 900 + ((i * 1973 + 311) % (MAP_SIZE - 1800));
    const z = 800 + ((i * 1123 + 227) % 3300);
    if (isInvalidSpot(x, z, 140)) continue;
    snowPines.push({
      x,
      y: 0,
      z,
      rotY: i * 1.13,
      targetHeight: 185 + (i % 4) * 38,
    });
  }
  scatterGLBNormalized(worldGroup, ENV_MODEL_PATHS.pineSnow, snowPines);

  // 5. CENTER & SW BAMBOO FOREST: 105 Instanced Bamboo Clusters (bamboo.glb) + Ancient Pagodas (pagoda.glb)
  const bamboos: InstanceSpec[] = [];
  for (let i = 0; i < 105; i++) {
    const x = 900 + ((i * 2111 + 541) % 10200);
    const z = 4500 + ((i * 3371 + 787) % 10400);
    if (isInvalidSpot(x, z, 150)) continue;
    bamboos.push({
      x,
      y: 0,
      z,
      rotY: i * 1.37,
      targetHeight: 210 + (i % 4) * 45,
    });
  }
  scatterGLBNormalized(worldGroup, ENV_MODEL_PATHS.bamboo, bamboos);

  const pagodas: InstanceSpec[] = [
    { x: 6250, y: 0, z: 6550, rotY: 0.4, targetHeight: 220 },
    { x: 9750, y: 0, z: 6550, rotY: -0.4, targetHeight: 220 },
    { x: 6250, y: 0, z: 9450, rotY: 2.7, targetHeight: 220 },
    { x: 9750, y: 0, z: 9450, rotY: -2.7, targetHeight: 220 },
    { x: 3400, y: 0, z: 2700, rotY: 0.2, targetHeight: 235 },
    { x: 4600, y: 0, z: 3400, rotY: -0.5, targetHeight: 235 },
    { x: 3900, y: 0, z: 11800, rotY: 0.3, targetHeight: 235 },
    { x: 8000, y: 0, z: 12800, rotY: Math.PI, targetHeight: 245 },
  ];
  for (const p of pagodas) {
    chestSpots.push({ x: p.x + 150, y: p.z + 150, rarityBias: 'high' });
  }
  scatterGLBNormalized(worldGroup, ENV_MODEL_PATHS.pagoda, pagodas);

  // 6. EAST GOLDEN DESERT: 18 Instanced Ancient Desert Ruins (desert_ruin.glb)
  const ruins: InstanceSpec[] = [];
  for (let i = 0; i < 18; i++) {
    const x = 11500 + ((i * 1193 + 241) % 3400);
    const z = 4600 + ((i * 2417 + 613) % 9800);
    if (isInvalidSpot(x, z, 180)) continue;
    ruins.push({
      x,
      y: 0,
      z,
      rotY: i * 0.95,
      targetHeight: 195 + (i % 3) * 45,
    });
    if (i % 2 === 0) chestSpots.push({ x: x + 140, y: z, rarityBias: 'high' });
  }
  scatterGLBNormalized(worldGroup, ENV_MODEL_PATHS.desertRuin, ruins, 0xfde68a);

  // 7. NATURAL ROCKS & BOULDERS ACROSS ALL 3 BIOMES (rock.glb via InstancedMesh!)
  const rocks: InstanceSpec[] = [];
  for (let i = 0; i < 120; i++) {
    const x = 850 + ((i * 2237 + 409) % (MAP_SIZE - 1700));
    const z = 850 + ((i * 3109 + 523) % (MAP_SIZE - 1700));
    if (isInvalidSpot(x, z, 115)) continue;
    rocks.push({
      x,
      y: 0,
      z,
      rotY: i * 1.4,
      targetHeight: 58 + (i % 4) * 24,
    });
  }
  scatterGLBNormalized(worldGroup, ENV_MODEL_PATHS.rock, rocks);

  // 8. Logical Stealth Bush Zones (aligned with bamboo/pine clusters)
  for (let i = 0; i < 56; i++) {
    const bx = 900 + ((i * 2347 + 613) % (MAP_SIZE - 1800));
    const by = 900 + ((i * 3719 + 881) % (MAP_SIZE - 1800));
    if (isInvalidSpot(bx, by, 100)) continue;
    bushes.push({ id: bushSeq++, x: bx, y: by, radius: 70 });
  }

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
