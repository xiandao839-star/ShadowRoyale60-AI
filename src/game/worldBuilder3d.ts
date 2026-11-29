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
 * Procedural Canvas Textures for Wood, Roof Tiles, and Carved Stone
 */
function createWoodTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#7c4a26';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#532e15';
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
  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#1e293b';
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

function createStoneTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#475569';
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
 * Bright, Textured 8000x8000px 4-Zone Ground Texture
 */
export function buildDetailedGroundMesh(
  maxAnisotropy: number
): THREE.Mesh {
  const texSize = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = texSize;
  canvas.height = texSize;
  const ctx = canvas.getContext('2d')!;
  const scale = texSize / MAP_SIZE;
  const cx = texSize / 2;
  const cy = texSize / 2;

  // Bright sunlit meadow grass base
  ctx.fillStyle = '#4f6b44';
  ctx.fillRect(0, 0, texSize, texSize);

  // Organic grass/earth patches
  for (let i = 0; i < 900; i++) {
    const rx = (i * 419) % texSize;
    const ry = (i * 823) % texSize;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(98, 134, 76, 0.24)' : 'rgba(60, 86, 52, 0.24)';
    ctx.beginPath();
    ctx.arc(rx, ry, 16 + (i % 30), 0, Math.PI * 2);
    ctx.fill();
  }

  // ZONE 1: Cổ Trấn (NW Ancient Town Cobblestone Plaza)
  ctx.fillStyle = '#7c766b';
  ctx.beginPath();
  ctx.arc(cx - 2100 * scale, cy - 1900 * scale, 1450 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(51, 65, 85, 0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // ZONE 2: Rừng Trúc Sương Mù (SE & E Lush Emerald Forest)
  const drawForest = (x: number, y: number, r: number) => {
    const grad = ctx.createRadialGradient(x, y, r * 0.1, x, y, r);
    grad.addColorStop(0, '#27593a');
    grad.addColorStop(0.75, '#356d46');
    grad.addColorStop(1, 'rgba(79, 107, 68, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };
  drawForest(cx + 2150 * scale, cy + 1950 * scale, 1850 * scale);
  drawForest(cx - 1950 * scale, cy + 2150 * scale, 1350 * scale);

  // ZONE 3: Winding Crystal River (NE to SW)
  const riverPts: Array<[number, number, number, number]> = [
    [MAP_SIZE / 2 + 1650, MAP_SIZE / 2 - 1650, 440, 210],
    [MAP_SIZE / 2 + 2250, MAP_SIZE / 2 - 1150, 420, 195],
    [MAP_SIZE / 2 + 2800, MAP_SIZE / 2 - 600, 390, 185],
    [MAP_SIZE / 2 - 1650, MAP_SIZE / 2 + 1650, 440, 210],
    [MAP_SIZE / 2 - 2250, MAP_SIZE / 2 + 1150, 420, 195],
    [MAP_SIZE / 2 - 2800, MAP_SIZE / 2 + 600, 390, 185],
  ];
  for (const [wx, wy, rx, ry] of riverPts) {
    ctx.fillStyle = '#a39171';
    ctx.beginPath();
    ctx.ellipse(wx * scale, wy * scale, (rx + 42) * scale, (ry + 42) * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#258cb8';
    ctx.beginPath();
    ctx.ellipse(wx * scale, wy * scale, rx * scale, ry * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#56c2e6';
    ctx.beginPath();
    ctx.ellipse((wx - 15) * scale, (wy - 12) * scale, rx * 0.7 * scale, ry * 0.65 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // ZONE 4: 4 Treasure Camps (Warm Terracotta Earth)
  const camps: Array<[number, number]> = [
    [MAP_SIZE / 2, MAP_SIZE / 2 - 2750],
    [MAP_SIZE / 2, MAP_SIZE / 2 + 2750],
    [MAP_SIZE / 2 - 2750, MAP_SIZE / 2],
    [MAP_SIZE / 2 + 2750, MAP_SIZE / 2],
  ];
  for (const [campX, campY] of camps) {
    ctx.fillStyle = '#8f5d3e';
    ctx.beginPath();
    ctx.arc(campX * scale, campY * scale, 460 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  // Dirt roads connecting 4 camps to Center Bagua Arena
  ctx.strokeStyle = 'rgba(155, 134, 102, 0.55)';
  ctx.lineWidth = 24;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 2750 * scale);
  ctx.lineTo(cx, cy + 2750 * scale);
  ctx.moveTo(cx - 2750 * scale, cy);
  ctx.lineTo(cx + 2750 * scale, cy);
  ctx.stroke();

  // CENTER: Đấu Trường Bát Quái (Carved Ancient Sandstone Arena)
  ctx.fillStyle = '#a3a99f';
  ctx.beginPath();
  ctx.arc(cx, cy, 1180 * scale, 0, Math.PI * 2);
  ctx.fill();

  // Flagstone carving lines inside central arena
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 1170 * scale, 0, Math.PI * 2);
  ctx.clip();
  ctx.strokeStyle = 'rgba(71, 85, 105, 0.45)';
  ctx.lineWidth = 1.5;
  for (let x = cx - 320; x <= cx + 320; x += 36) {
    ctx.beginPath();
    ctx.moveTo(x, cy - 320);
    ctx.lineTo(x, cy + 320);
    ctx.stroke();
  }
  for (let y = cy - 320; y <= cy + 320; y += 36) {
    ctx.beginPath();
    ctx.moveTo(cx - 320, y);
    ctx.lineTo(cx + 320, y);
    ctx.stroke();
  }
  ctx.restore();

  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, 1180 * scale, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 780 * scale, 0, Math.PI * 2);
  ctx.stroke();

  // Center Bagua Yin-Yang Emblem
  const yyR = 240 * scale;
  ctx.fillStyle = '#cbd5e1';
  ctx.beginPath();
  ctx.arc(cx, cy, yyR, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.arc(cx, cy, yyR, -Math.PI / 2, Math.PI / 2);
  ctx.fill();
  ctx.fillStyle = '#cbd5e1';
  ctx.beginPath();
  ctx.arc(cx, cy - yyR / 2, yyR / 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.arc(cx, cy + yyR / 2, yyR / 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.arc(cx, cy - yyR / 2, yyR * 0.14, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.arc(cx, cy + yyR / 2, yyR * 0.14, 0, Math.PI * 2);
  ctx.fill();

  // Wildflowers scattered across meadow grass
  const flowerColors = ['#fef08a', '#f9a8d4', '#e0f2fe', '#fdba74'];
  for (let i = 0; i < 420; i++) {
    const fx = (i * 547) % texSize;
    const fy = (i * 911) % texSize;
    ctx.fillStyle = flowerColors[i % flowerColors.length];
    ctx.beginPath();
    ctx.arc(fx, fy, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = maxAnisotropy;

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(MAP_SIZE, MAP_SIZE),
    new THREE.MeshStandardMaterial({
      map: texture,
      bumpMap: texture,
      bumpScale: 2.2,
      roughness: 0.86,
      metalness: 0.06,
    })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(MAP_SIZE / 2, 0, MAP_SIZE / 2);
  ground.receiveShadow = true;
  return ground;
}

/**
 * Populate the 8000x8000 3D World with Cổ Trấn Houses + Lanterns + Bridges,
 * Misty Bamboo Forest + Fireflies, Bagua Arena + Fluttering Flags, and Treasure Camps!
 */
export function populateWorldArchitecture3D(worldGroup: THREE.Group): BuiltWorldRefs {
  const cx = MAP_SIZE / 2;
  const cy = MAP_SIZE / 2;

  const obstacles: Obstacle[] = [];
  const bushes: Bush[] = [];
  const waterPools: WaterPool[] = [];
  const campfires: Campfire[] = [];
  const campfireMeshes: THREE.Mesh[] = [];
  const bannerMeshes: THREE.Mesh[] = [];
  const fireflyMeshes: THREE.Mesh[] = [];

  const woodTex = createWoodTexture();
  const roofTex = createRoofTileTexture();
  const stoneTex = createStoneTexture();

  const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.8 });
  const roofMat = new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.65 });
  const stoneMat = new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.65 });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.3,
    metalness: 0.78,
  });
  const lanternMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const flagMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.6,
    side: THREE.DoubleSide,
  });

  let obsId = 1;

  // 1. River Pools & 3D Arched Stone Bridges (Cầu Đá bắc qua sông)
  const riverPts: Array<[number, number, number, number]> = [
    [cx + 1650, cy - 1650, 440, 210],
    [cx + 2250, cy - 1150, 420, 195],
    [cx + 2800, cy - 600, 390, 185],
    [cx - 1650, cy + 1650, 440, 210],
    [cx - 2250, cy + 1150, 420, 195],
    [cx - 2800, cy + 600, 390, 185],
  ];
  for (let idx = 0; idx < riverPts.length; idx++) {
    const [wx, wy, rx, ry] = riverPts[idx];
    waterPools.push({ x: wx, y: wy, rx, ry, angle: 0 });
    // Build a 3D Arched Stone Bridge across middle river pools!
    if (idx === 1 || idx === 4) {
      const bridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(110, 10, 260), stoneMat);
      bridgeDeck.position.set(wx, 6, wy);
      bridgeDeck.rotation.y = 0.6;
      bridgeDeck.receiveShadow = true;
      worldGroup.add(bridgeDeck);

      const railL = new THREE.Mesh(new THREE.BoxGeometry(8, 22, 260), stoneMat);
      railL.position.set(wx - 48, 16, wy - 20);
      railL.rotation.y = 0.6;
      worldGroup.add(railL);
    }
  }

  // 2. ĐẤU TRƯỜNG BÁT QUÁI: 8 Stone Pillars + 4 Statues + 8 Fluttering War Banners (Cờ chiến)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const px = cx + Math.cos(a) * 780;
    const py = cy + Math.sin(a) * 780;
    obstacles.push({ id: obsId++, x: px, y: py, radius: 40, kind: 'pillar' });

    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(30, 38, 108, 10), stoneMat);
    pillar.position.set(px, 54, py);
    pillar.castShadow = true;
    pillar.receiveShadow = true;
    worldGroup.add(pillar);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(40, 34, 12, 10), goldMat);
    cap.position.set(px, 112, py);
    worldGroup.add(cap);

    if (i % 2 === 0) {
      const statue = new THREE.Mesh(new THREE.OctahedronGeometry(22, 1), goldMat);
      statue.position.set(px, 140, py);
      statue.castShadow = true;
      worldGroup.add(statue);
    }

    // Tall War Flag Pole + Fluttering Crimson Banner outside ring
    const fx = cx + Math.cos(a) * 1160;
    const fy = cy + Math.sin(a) * 1160;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 4.5, 130, 6), woodMat);
    pole.position.set(fx, 65, fy);
    pole.castShadow = true;
    worldGroup.add(pole);

    const banner = new THREE.Mesh(new THREE.PlaneGeometry(42, 60), flagMat);
    banner.position.set(fx + 22, 95, fy);
    banner.castShadow = true;
    worldGroup.add(banner);
    bannerMeshes.push(banner);
  }

  // 3. CỔ TRẤN (Ancient Town NW): 12 Wooden Houses with Tiled Roofs & Glowing Red Lanterns!
  for (let i = 0; i < 12; i++) {
    const col = i % 4;
    const row = Math.floor(i / 4);
    const hx = cx - 2850 + col * 480 + (row % 2) * 120;
    const hy = cy - 2550 + row * 520;
    obstacles.push({ id: obsId++, x: hx, y: hy, radius: 74, kind: 'house' });

    // Wooden House Walls
    const walls = new THREE.Mesh(new THREE.BoxGeometry(125, 68, 100), woodMat);
    walls.position.set(hx, 34, hy);
    walls.castShadow = true;
    walls.receiveShadow = true;
    worldGroup.add(walls);

    // Tiled Pagoda-style Pitched Roof
    const roof = new THREE.Mesh(new THREE.ConeGeometry(96, 48, 4), roofMat);
    roof.position.set(hx, 92, hy);
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    worldGroup.add(roof);

    // 2 Glowing Red Lanterns hanging on front eaves!
    const l1 = new THREE.Mesh(new THREE.SphereGeometry(7, 8, 8), lanternMat);
    l1.position.set(hx - 48, 56, hy + 56);
    worldGroup.add(l1);
    const l2 = new THREE.Mesh(new THREE.SphereGeometry(7, 8, 8), lanternMat);
    l2.position.set(hx + 48, 56, hy + 56);
    worldGroup.add(l2);
  }

  // 4. DOANH TRẠI KHO BÁU (4 Camps): War Tents, Wooden Crates, Campfires
  const campCenters: Array<[number, number]> = [
    [cx, cy - 2750],
    [cx, cy + 2750],
    [cx - 2750, cy],
    [cx + 2750, cy],
  ];
  const tentMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.72 });

  for (const [campX, campY] of campCenters) {
    const tentOffsets: Array<[number, number]> = [
      [-180, -110],
      [180, 110],
      [-170, 130],
    ];
    for (const [ox, oy] of tentOffsets) {
      const tx = campX + ox;
      const ty = campY + oy;
      obstacles.push({ id: obsId++, x: tx, y: ty, radius: 52, kind: 'tent' });
      const tent = new THREE.Mesh(new THREE.ConeGeometry(56, 80, 6), tentMat);
      tent.position.set(tx, 40, ty);
      tent.castShadow = true;
      worldGroup.add(tent);
      const finial = new THREE.Mesh(new THREE.SphereGeometry(7, 8, 8), goldMat);
      finial.position.set(tx, 82, ty);
      worldGroup.add(finial);
    }

    // Wooden supply crates (Thùng gỗ)
    for (let c = 0; c < 4; c++) {
      const crate = new THREE.Mesh(new THREE.BoxGeometry(24, 24, 24), woodMat);
      crate.position.set(campX + (c - 1.5) * 40, 12, campY + 210);
      crate.castShadow = true;
      worldGroup.add(crate);
    }

    // Campfire
    campfires.push({ x: campX, y: campY, phase: Math.random() * Math.PI * 2 });
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(16, 32, 7),
      new THREE.MeshBasicMaterial({ color: 0xf97316 })
    );
    flame.position.set(campX, 16, campY);
    worldGroup.add(flame);
    campfireMeshes.push(flame);
  }

  // 5. RỪNG TRÚC SƯƠNG MÙ: Lush Stealth Bushes + Bamboo/Pine Trees + Glowing Fireflies (Đom đóm)
  const bushMat = new THREE.MeshStandardMaterial({
    color: 0x15803d,
    roughness: 0.85,
    transparent: true,
    opacity: 0.82,
  });
  let bushId = 1;
  for (let i = 0; i < 68; i++) {
    let bx: number;
    let by: number;
    if (i < 30) {
      bx = cx + 650 + Math.random() * 2900;
      by = cy + 650 + Math.random() * 2900;
    } else {
      bx = 420 + Math.random() * (MAP_SIZE - 840);
      by = 420 + Math.random() * (MAP_SIZE - 840);
    }
    if (Math.hypot(bx - cx, by - cy) < 550) continue;
    const r = 56 + Math.random() * 26;
    bushes.push({ id: bushId++, x: bx, y: by, radius: r });

    const bushMesh = new THREE.Mesh(new THREE.DodecahedronGeometry(r * 0.72, 1), bushMat);
    bushMesh.scale.set(1.2, 0.48, 1.2);
    bushMesh.position.set(bx, 13, by);
    bushMesh.receiveShadow = true;
    worldGroup.add(bushMesh);
  }

  // Glowing Golden-Green Fireflies in Bamboo Forest
  const fireflyMat = new THREE.MeshBasicMaterial({ color: 0xd9f99d });
  const fireflyGeo = new THREE.SphereGeometry(3.2, 6, 6);
  for (let i = 0; i < 36; i++) {
    const ff = new THREE.Mesh(fireflyGeo, fireflyMat);
    ff.position.set(
      cx + 800 + Math.random() * 2400,
      24 + Math.random() * 40,
      cy + 800 + Math.random() * 2400
    );
    worldGroup.add(ff);
    fireflyMeshes.push(ff);
  }

  // Bamboo Groves, Pine Trees & Boulders
  const bambooMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.65 });
  const pineMat = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.8 });
  const rockMat = new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.85 });

  for (let i = 0; i < 64; i++) {
    const rx = 400 + Math.random() * (MAP_SIZE - 800);
    const ry = 400 + Math.random() * (MAP_SIZE - 800);
    if (Math.hypot(rx - cx, ry - cy) < 950) continue;
    // Don't overlap Ancient Town core
    if (rx < cx - 1000 && ry < cy - 1000) continue;

    const inBamboo = rx > cx && ry > cy;
    const rad = 30 + Math.random() * 24;
    obstacles.push({
      id: obsId++,
      x: rx,
      y: ry,
      radius: rad,
      kind: inBamboo ? 'bamboo_cluster' : 'rock',
    });

    if (inBamboo) {
      // Cluster of 4 tall bamboo stalks + leafy canopy
      for (let b = 0; b < 4; b++) {
        const bx = rx + (b % 2 === 0 ? -10 : 10);
        const bz = ry + (b < 2 ? -10 : 10);
        const stalk = new THREE.Mesh(new THREE.CylinderGeometry(4, 5, 115, 6), bambooMat);
        stalk.position.set(bx, 57, bz);
        stalk.castShadow = true;
        worldGroup.add(stalk);
      }
      const canopy = new THREE.Mesh(new THREE.DodecahedronGeometry(rad * 1.15, 0), pineMat);
      canopy.scale.set(1.2, 0.55, 1.2);
      canopy.position.set(rx, 112, ry);
      canopy.castShadow = true;
      worldGroup.add(canopy);
    } else if (i % 2 === 0) {
      // Pine Tree
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(7, 10, 44, 6), woodMat);
      trunk.position.set(rx, 22, ry);
      trunk.castShadow = true;
      worldGroup.add(trunk);
      const t1 = new THREE.Mesh(new THREE.ConeGeometry(rad * 1.15, 64, 7), pineMat);
      t1.position.set(rx, 60, ry);
      t1.castShadow = true;
      worldGroup.add(t1);
      const t2 = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.82, 50, 7), pineMat);
      t2.position.set(rx, 94, ry);
      t2.castShadow = true;
      worldGroup.add(t2);
    } else {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rad, 0), rockMat);
      rock.scale.set(1, 0.72, 1);
      rock.position.set(rx, rad * 0.45, ry);
      rock.castShadow = true;
      rock.receiveShadow = true;
      worldGroup.add(rock);
    }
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
