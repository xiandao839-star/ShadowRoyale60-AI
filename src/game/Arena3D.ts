import * as THREE from 'three';
import {
  BOT_COUNT,
  BOT_NAMES,
  CLASS_CONFIGS,
  CLASS_LIST,
  DASH_COOLDOWN_MS,
  DASH_DURATION_MS,
  DASH_STAMINA_COST,
  ESCAPE_COOLDOWN_MS,
  FIGHTER_RADIUS,
  HEAL_AMOUNT,
  HEAL_DURATION_MS,
  MAP_SIZE,
  PARRY_COOLDOWN_MS,
  PARRY_WINDOW_MS,
  RARITY_CONFIGS,
  STAGGER_KNOCKUP_MS,
  STAGGER_LIGHT_MS,
  STAGGER_PARRY_MS,
  ULTIMATE_CONFIGS,
  ULTIMATE_LIST,
} from './constants';
import {
  AttackKind,
  Bush,
  CameraMode,
  Campfire,
  ExplosiveTrap,
  Fighter,
  HudSnapshot,
  LootChest,
  Obstacle,
  Projectile,
  RarityId,
  SkillScrollDrop,
  SkySwordFX,
  WaterPool,
} from './types';
import { AIActions, updateBotAI } from './ai';
import { soundFX } from './sound';
import { createFighterRig3D, FighterRig3D, updateFighterRig3D } from './models3d';

interface FloatingText2D {
  x: number;
  y: number;
  z: number;
  vy: number;
  msg: string;
  color: string;
  fontSize: number;
  life: number;
  maxLife: number;
}

interface Spark3D {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

interface Slash3D {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

interface Ring3D {
  mesh: THREE.Mesh;
  maxRadius: number;
  life: number;
  maxLife: number;
}

interface Lightning3D {
  line: THREE.Line;
  life: number;
  maxLife: number;
}

function wrapAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export class Arena3DEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sunLight: THREE.DirectionalLight;
  private overlayCanvas: HTMLCanvasElement;
  private overlayCtx: CanvasRenderingContext2D;

  private worldGroup = new THREE.Group();
  private fxGroup = new THREE.Group();
  private stormWallMesh!: THREE.Mesh;
  private stormTargetRing!: THREE.Mesh;

  // Entity arrays
  private fighters: Fighter[] = [];
  private fighterRigs: Map<number, FighterRig3D> = new Map();
  private chestMeshes: Map<number, THREE.Group> = new Map();
  private scrollMeshes: Map<number, THREE.Group> = new Map();
  private projMeshes: Map<number, THREE.Mesh> = new Map();
  private trapMeshes: Map<number, THREE.Mesh> = new Map();
  private skySwordMeshes: Map<SkySwordFX, THREE.Mesh> = new Map();
  private campfireMeshes: THREE.Mesh[] = [];

  private obstacles: Obstacle[] = [];
  private bushes: Bush[] = [];
  private waterPools: WaterPool[] = [];
  private campfires: Campfire[] = [];
  private chests: LootChest[] = [];
  private scrolls: SkillScrollDrop[] = [];
  private projectiles: Projectile[] = [];
  private traps: ExplosiveTrap[] = [];
  private skySwords: SkySwordFX[] = [];
  private slashes3D: Slash3D[] = [];
  private rings3D: Ring3D[] = [];
  private sparks3D: Spark3D[] = [];
  private lightnings3D: Lightning3D[] = [];
  private floatingTexts: FloatingText2D[] = [];
  private killFeed: HudSnapshot['killFeed'] = [];
  private killFeedSeq = 1;
  private entitySeq = 1;

  // Storm state (50s phases -> 4-5 min match)
  private stormCenterX = MAP_SIZE / 2;
  private stormCenterY = MAP_SIZE / 2;
  private stormTargetCenterX = MAP_SIZE / 2;
  private stormTargetCenterY = MAP_SIZE / 2;
  private stormRadius = 2450;
  private stormTargetRadius = 1750;
  private stormPhase = 1;
  private stormTimer = 0;
  private matchTimeSec = 0;

  // Camera & Wide MOBA Zoom + Look-Ahead + Shake
  public cameraMode: CameraMode = 'auto';
  public speedMultiplier: 1 | 2 | 4 = 1;
  private focusedBotId: number | null = null;
  private autoCamSwitchTimer = 0;
  private camX = MAP_SIZE / 2;
  private camZ = MAP_SIZE / 2;
  private lookAheadX = 0;
  private lookAheadZ = 0;
  private currentZoom: number;
  private targetZoom: number;
  private shakeTimer = 0;
  private shakeIntensity = 0;
  private playerBotId: number | null = null;

  // Input state
  private keysDown: Set<string> = new Set();
  private joyX = 0;
  private joyY = 0;
  private mouseWorldX = MAP_SIZE / 2;
  private mouseWorldZ = MAP_SIZE / 2;
  private raycaster = new THREE.Raycaster();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private projVec = new THREE.Vector3();

  // Loop & HUD
  private rafId = 0;
  private lastFrameTime = 0;
  private hudEmitTimer = 0;
  private onHudUpdate: (snap: HudSnapshot) => void;
  private winnerSnapshot: HudSnapshot['winner'] = null;
  private destroyed = false;

  // Reusable geometries for dynamic VFX
  private sparkGeo = new THREE.BoxGeometry(3.2, 3.2, 3.2);
  private arrowGeo = new THREE.BoxGeometry(2.6, 2.6, 26);
  private shurikenGeo = new THREE.OctahedronGeometry(5.5, 0);
  private skySwordGeo = new THREE.ConeGeometry(4.5, 42, 6);

  constructor(container: HTMLElement, onHudUpdate: (snap: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;

    // Wide MOBA default zoom: 0.55 on mobile, 0.70 on PC!
    const isMobile = window.innerWidth < 920;
    this.currentZoom = isMobile ? 0.55 : 0.7;
    this.targetZoom = this.currentZoom;

    // 1. HiDPI Retina Three.js WebGLRenderer
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.domElement.style.position = 'fixed';
    this.renderer.domElement.style.inset = '0';
    this.renderer.domElement.style.width = '100vw';
    this.renderer.domElement.style.height = '100vh';
    this.container.appendChild(this.renderer.domElement);

    // 2. HiDPI 2D Overlay Canvas (razor-sharp overhead HP bars, names, PARRY! text)
    this.overlayCanvas = document.createElement('canvas');
    this.overlayCanvas.style.position = 'fixed';
    this.overlayCanvas.style.inset = '0';
    this.overlayCanvas.style.width = '100vw';
    this.overlayCanvas.style.height = '100vh';
    this.overlayCanvas.style.pointerEvents = 'none';
    this.overlayCanvas.style.zIndex = '10';
    this.container.appendChild(this.overlayCanvas);
    this.overlayCtx = this.overlayCanvas.getContext('2d')!;
    this.resizeOverlay();

    // 3. Scene with Bright Golden-Hour Daylight Atmosphere
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x2b4159);
    this.scene.fog = new THREE.FogExp2(0x2b4159, 0.00024);

    // 4. Perspective Camera (55-degree MOBA Top-Down)
    this.camera = new THREE.PerspectiveCamera(
      44,
      window.innerWidth / window.innerHeight,
      20,
      4800
    );

    // 5. Daylight / Golden-Hour Lighting + Real Shadows
    const hemiLight = new THREE.HemisphereLight(0xf0f7ff, 0x7c684e, 1.28);
    this.scene.add(hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 1.95);
    this.sunLight.position.set(MAP_SIZE / 2 + 420, 760, MAP_SIZE / 2 + 320);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.near = 100;
    this.sunLight.shadow.camera.far = 2200;
    const d = 950;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.scene.add(this.worldGroup);
    this.scene.add(this.fxGroup);

    // 6. Build Ground Plane & 3D Storm Wall
    this.buildBrightGround();
    this.buildStormWall();

    // 7. Attach Input Listeners
    this.bindEvents();

    // 8. Start Match & Animation Loop
    this.resetMatch();
    this.lastFrameTime = performance.now();
    this.loop(this.lastFrameTime);
  }

  private resizeOverlay(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.overlayCanvas.width = Math.round(w * dpr);
    this.overlayCanvas.height = Math.round(h * dpr);
    this.overlayCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public handleResize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.resizeOverlay();
  }

  /**
   * Bright Golden-Hour 4-Biome Ground Texture (2048x2048 procedural canvas -> crisp 3D floor)
   */
  private buildBrightGround(): void {
    const texSize = 2048;
    const canvas = document.createElement('canvas');
    canvas.width = texSize;
    canvas.height = texSize;
    const ctx = canvas.getContext('2d')!;
    const scale = texSize / MAP_SIZE;
    const cx = texSize / 2;
    const cy = texSize / 2;

    // Bright sunlit grassland/meadow earth base
    ctx.fillStyle = '#4c6642';
    ctx.fillRect(0, 0, texSize, texSize);

    // Subtle natural terrain texture variation
    for (let i = 0; i < 600; i++) {
      const rx = ((i * 397) % texSize);
      const ry = ((i * 751) % texSize);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(92, 128, 72, 0.25)' : 'rgba(60, 82, 52, 0.25)';
      ctx.beginPath();
      ctx.arc(rx, ry, 18 + (i % 34), 0, Math.PI * 2);
      ctx.fill();
    }

    // BIOME 2: Lush Bamboo & Pine Forest (NW & SE)
    const drawForestPatch = (x: number, y: number, r: number) => {
      const grad = ctx.createRadialGradient(x, y, r * 0.1, x, y, r);
      grad.addColorStop(0, '#2d5a3c');
      grad.addColorStop(0.7, '#386b45');
      grad.addColorStop(1, 'rgba(76, 102, 66, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    };
    drawForestPatch(cx - 1050 * scale, cy - 1050 * scale, 1020 * scale);
    drawForestPatch(cx + 1050 * scale, cy + 1050 * scale, 1020 * scale);

    // BIOME 3: Shallow Turquoise River Bed (NE & SW)
    const streamCoords: Array<[number, number, number, number]> = [
      [MAP_SIZE / 2 + 880, MAP_SIZE / 2 - 880, 270, 145],
      [MAP_SIZE / 2 + 1180, MAP_SIZE / 2 - 640, 250, 135],
      [MAP_SIZE / 2 + 1440, MAP_SIZE / 2 - 360, 225, 125],
      [MAP_SIZE / 2 - 880, MAP_SIZE / 2 + 880, 270, 145],
      [MAP_SIZE / 2 - 1180, MAP_SIZE / 2 + 620, 250, 135],
      [MAP_SIZE / 2 - 1440, MAP_SIZE / 2 + 320, 215, 125],
    ];
    for (const [wx, wy, rx, ry] of streamCoords) {
      // Sandy bank
      ctx.fillStyle = '#9b8b6b';
      ctx.beginPath();
      ctx.ellipse(wx * scale, wy * scale, (rx + 28) * scale, (ry + 28) * scale, 0, 0, Math.PI * 2);
      ctx.fill();
      // Crystal turquoise water
      ctx.fillStyle = '#2890b8';
      ctx.beginPath();
      ctx.ellipse(wx * scale, wy * scale, rx * scale, ry * scale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4cb8dc';
      ctx.beginPath();
      ctx.ellipse((wx - 10) * scale, (wy - 8) * scale, rx * 0.72 * scale, ry * 0.68 * scale, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // BIOME 4: 4 Warm Terracotta Treasure Camps
    const camps: Array<[number, number]> = [
      [MAP_SIZE / 2, MAP_SIZE / 2 - 1350],
      [MAP_SIZE / 2, MAP_SIZE / 2 + 1350],
      [MAP_SIZE / 2 - 1350, MAP_SIZE / 2],
      [MAP_SIZE / 2 + 1350, MAP_SIZE / 2],
    ];
    for (const [campX, campY] of camps) {
      ctx.fillStyle = '#8b5a3c';
      ctx.beginPath();
      ctx.arc(campX * scale, campY * scale, 275 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    // BIOME 1: Central Ancient Sunlit Sandstone Arena + Golden Bagua (Bát Quái)
    ctx.fillStyle = '#9ca39a';
    ctx.beginPath();
    ctx.arc(cx, cy, 780 * scale, 0, Math.PI * 2);
    ctx.fill();

    // Flagstone lines inside central arena
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, 775 * scale, 0, Math.PI * 2);
    ctx.clip();
    ctx.strokeStyle = 'rgba(71, 85, 105, 0.45)';
    ctx.lineWidth = 2;
    const tileStep = 64;
    for (let x = cx - 420; x <= cx + 420; x += tileStep) {
      ctx.beginPath();
      ctx.moveTo(x, cy - 420);
      ctx.lineTo(x, cy + 420);
      ctx.stroke();
    }
    for (let y = cy - 420; y <= cy + 420; y += tileStep) {
      ctx.beginPath();
      ctx.moveTo(cx - 420, y);
      ctx.lineTo(cx + 420, y);
      ctx.stroke();
    }
    ctx.restore();

    // Arena Outer Rim & Golden Bagua Octagon
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(cx, cy, 780 * scale, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, 530 * scale, 0, Math.PI * 2);
    ctx.stroke();

    // Yin-Yang Center Emblem
    const yyR = 135 * scale;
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
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, yyR, 0, Math.PI * 2);
    ctx.stroke();

    const texture = new THREE.CanvasTexture(canvas);
    texture.anisotropy = this.renderer.capabilities.getMaxAnisotropy();

    const groundGeo = new THREE.PlaneGeometry(MAP_SIZE, MAP_SIZE);
    const groundMat = new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.88,
      metalness: 0.05,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(MAP_SIZE / 2, 0, MAP_SIZE / 2);
    ground.receiveShadow = true;
    this.scene.add(ground);
  }

  /**
   * Towering Translucent 3D Energy Storm Wall (Vòng Bo Tường Năng Lượng Dựng Đứng)
   */
  private buildStormWall(): void {
    const wallGeo = new THREE.CylinderGeometry(1, 1, 210, 72, 1, true);
    const wallMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.stormWallMesh = new THREE.Mesh(wallGeo, wallMat);
    this.stormWallMesh.position.set(MAP_SIZE / 2, 105, MAP_SIZE / 2);
    this.scene.add(this.stormWallMesh);

    const targetGeo = new THREE.RingGeometry(0.992, 1.0, 64);
    const targetMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
    });
    this.stormTargetRing = new THREE.Mesh(targetGeo, targetMat);
    this.stormTargetRing.rotation.x = -Math.PI / 2;
    this.stormTargetRing.position.set(MAP_SIZE / 2, 2, MAP_SIZE / 2);
    this.scene.add(this.stormTargetRing);
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.addEventListener('pointermove', this.onPointerMove);
    this.renderer.domElement.addEventListener('contextmenu', this.onContextMenu);
    this.renderer.domElement.addEventListener('wheel', this.onWheel, { passive: true });
  }

  private onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private onWheel = (e: WheelEvent): void => {
    this.adjustZoom(e.deltaY > 0 ? -0.08 : 0.08);
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    this.keysDown.add(code);

    if (this.cameraMode !== 'player' || this.playerBotId === null) return;
    const player = this.fighters.find((f) => f.id === this.playerBotId && f.alive);
    if (!player) return;

    if (code === 'KeyQ') this.triggerEscape(player);
    else if (code === 'KeyU') this.triggerUltimate(player, player.facing);
    else if (code === 'Space') this.triggerDash(player, player.facing);
    else if (code === 'KeyE' || code === 'ShiftLeft' || code === 'ShiftRight') {
      this.triggerParry(player);
    } else if (code === 'KeyF') this.startAttack(player, 'special', player.facing);
    else if (code === 'KeyJ') this.startAttack(player, 'light', player.facing);
    else if (code === 'KeyK') this.startAttack(player, 'heavy', player.facing);
    else if (code === 'KeyR') this.startHeal(player);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keysDown.delete(e.code);
  };

  private raycastGround(clientX: number, clientY: number): THREE.Vector3 | null {
    const ndcX = (clientX / window.innerWidth) * 2 - 1;
    const ndcY = -(clientY / window.innerHeight) * 2 + 1;
    this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    const hit = new THREE.Vector3();
    return this.raycaster.ray.intersectPlane(this.groundPlane, hit);
  }

  private onPointerMove = (e: PointerEvent): void => {
    if (e.pointerType === 'touch') return;
    const pt = this.raycastGround(e.clientX, e.clientY);
    if (pt) {
      this.mouseWorldX = pt.x;
      this.mouseWorldZ = pt.z;
    }
  };

  private onPointerDown = (e: PointerEvent): void => {
    const pt = this.raycastGround(e.clientX, e.clientY);
    if (!pt) return;

    if (this.cameraMode === 'player' && this.playerBotId !== null) {
      if (e.pointerType !== 'touch') {
        const player = this.fighters.find((f) => f.id === this.playerBotId && f.alive);
        if (player) {
          const angle = Math.atan2(pt.z - player.y, pt.x - player.x);
          player.facing = angle;
          this.startAttack(player, e.button === 2 ? 'heavy' : 'light', angle);
        }
      }
      return;
    }

    // Spectator click: select nearest 3D warrior within 75px
    let closest: Fighter | null = null;
    let bestD2 = 75 * 75;
    for (const f of this.fighters) {
      if (!f.alive) continue;
      const d2 = (f.x - pt.x) ** 2 + (f.y - pt.z) ** 2;
      if (d2 < bestD2) {
        bestD2 = d2;
        closest = f;
      }
    }
    if (closest) {
      this.focusedBotId = closest.id;
      this.cameraMode = 'follow';
      this.emitHud();
    }
  };

  // === RESET & BUILD 3D WORLD ===
  public resetMatch(): void {
    // Clear dynamic groups
    while (this.worldGroup.children.length > 0) {
      this.worldGroup.remove(this.worldGroup.children[0]);
    }
    while (this.fxGroup.children.length > 0) {
      this.fxGroup.remove(this.fxGroup.children[0]);
    }

    this.fighters = [];
    this.fighterRigs.clear();
    this.chestMeshes.clear();
    this.scrollMeshes.clear();
    this.projMeshes.clear();
    this.trapMeshes.clear();
    this.skySwordMeshes.clear();
    this.campfireMeshes = [];

    this.obstacles = [];
    this.bushes = [];
    this.waterPools = [];
    this.campfires = [];
    this.chests = [];
    this.scrolls = [];
    this.projectiles = [];
    this.traps = [];
    this.skySwords = [];
    this.slashes3D = [];
    this.rings3D = [];
    this.sparks3D = [];
    this.lightnings3D = [];
    this.floatingTexts = [];
    this.killFeed = [];
    this.winnerSnapshot = null;
    this.matchTimeSec = 0;

    const offsetAngle = Math.random() * Math.PI * 2;
    this.stormCenterX = MAP_SIZE / 2 + Math.cos(offsetAngle) * 420;
    this.stormCenterY = MAP_SIZE / 2 + Math.sin(offsetAngle) * 420;
    this.stormTargetCenterX = MAP_SIZE / 2 + Math.cos(offsetAngle + 0.9) * 260;
    this.stormTargetCenterY = MAP_SIZE / 2 + Math.sin(offsetAngle + 0.9) * 260;
    this.stormRadius = 2450;
    this.stormTargetRadius = 1750;
    this.stormPhase = 1;
    this.stormTimer = 0;

    this.playerBotId = null;
    this.cameraMode = 'auto';
    this.autoCamSwitchTimer = 0;
    this.joyX = 0;
    this.joyY = 0;

    const cx = MAP_SIZE / 2;
    const cy = MAP_SIZE / 2;

    // 1. Water pools (for ripple physics)
    const streamCoords: Array<[number, number, number, number, number]> = [
      [cx + 880, cy - 880, 270, 145, -0.5],
      [cx + 1180, cy - 640, 250, 135, -0.3],
      [cx + 1440, cy - 360, 225, 125, 0.2],
      [cx - 880, cy + 880, 270, 145, -0.5],
      [cx - 1180, cy + 620, 250, 135, -0.2],
      [cx - 1440, cy + 320, 215, 125, 0.3],
    ];
    for (const [wx, wy, rx, ry, ang] of streamCoords) {
      this.waterPools.push({ x: wx, y: wy, rx, ry, angle: ang });
    }

    // 2. Central Arena 3D Stone Pillars & 4 Golden Martial God Statues
    let obsId = 1;
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.6 });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.3,
      metalness: 0.75,
    });

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const px = cx + Math.cos(a) * 530;
      const py = cy + Math.sin(a) * 530;
      this.obstacles.push({ id: obsId++, x: px, y: py, radius: 36, kind: 'pillar' });

      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(28, 34, 96, 10), pillarMat);
      pillar.position.set(px, 48, py);
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      this.worldGroup.add(pillar);

      const cap = new THREE.Mesh(new THREE.CylinderGeometry(36, 32, 10, 10), goldMat);
      cap.position.set(px, 98, py);
      this.worldGroup.add(cap);

      // Every 2nd pillar gets a Golden Martial God Statue bust on top!
      if (i % 2 === 0) {
        const statue = new THREE.Mesh(new THREE.OctahedronGeometry(20, 1), goldMat);
        statue.position.set(px, 124, py);
        statue.castShadow = true;
        this.worldGroup.add(statue);
      }
    }

    // 3. 4 Treasure Camps: 3D War Tents, Palisade Logs, Campfires & High-Tier Chests
    const campCenters: Array<[number, number]> = [
      [cx, cy - 1350],
      [cx, cy + 1350],
      [cx - 1350, cy],
      [cx + 1350, cy],
    ];
    const tentMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.7 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 });

    let chestId = 1;
    for (const [campX, campY] of campCenters) {
      const tentOffsets: Array<[number, number]> = [
        [-125, -70],
        [125, 70],
      ];
      for (const [ox, oy] of tentOffsets) {
        const tx = campX + ox;
        const ty = campY + oy;
        this.obstacles.push({ id: obsId++, x: tx, y: ty, radius: 44, kind: 'tent' });

        const tent = new THREE.Mesh(new THREE.ConeGeometry(48, 72, 6), tentMat);
        tent.position.set(tx, 36, ty);
        tent.castShadow = true;
        tent.receiveShadow = true;
        this.worldGroup.add(tent);

        const finial = new THREE.Mesh(new THREE.SphereGeometry(7, 8, 8), goldMat);
        finial.position.set(tx, 74, ty);
        this.worldGroup.add(finial);
      }

      // 3D Campfire
      this.campfires.push({ x: campX, y: campY, phase: Math.random() * Math.PI * 2 });
      const flame = new THREE.Mesh(
        new THREE.ConeGeometry(14, 28, 7),
        new THREE.MeshBasicMaterial({ color: 0xf97316 })
      );
      flame.position.set(campX, 14, campY);
      this.worldGroup.add(flame);
      this.campfireMeshes.push(flame);

      // 3D Palisade Fence Posts
      for (let p = 0; p < 16; p++) {
        if (p % 4 === 0) continue;
        const a = (p / 16) * Math.PI * 2;
        const log = new THREE.Mesh(new THREE.CylinderGeometry(8, 9, 44, 6), woodMat);
        log.position.set(campX + Math.cos(a) * 260, 22, campY + Math.sin(a) * 260);
        log.castShadow = true;
        this.worldGroup.add(log);
      }

      // 4 High-Tier Chests per Camp
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + 0.4;
        const rarity: RarityId = k === 0 ? 'legendary' : k <= 2 ? 'epic' : 'rare';
        this.spawnChest(
          chestId++,
          campX + Math.cos(a) * 100,
          campY + Math.sin(a) * 100,
          rarity,
          k === 0 ? 'scroll' : k === 1 ? 'weapon' : k === 2 ? 'armor' : 'potion'
        );
      }
    }

    // 4. 3D Lush Stealth Bushes
    const bushMat = new THREE.MeshStandardMaterial({
      color: 0x15803d,
      roughness: 0.85,
      transparent: true,
      opacity: 0.82,
    });
    let bushId = 1;
    for (let i = 0; i < 46; i++) {
      let bx: number;
      let by: number;
      if (i < 16) {
        bx = 320 + Math.random() * 1350;
        by = 320 + Math.random() * 1350;
      } else if (i < 32) {
        bx = cx + 280 + Math.random() * 1350;
        by = cy + 280 + Math.random() * 1350;
      } else {
        bx = 260 + Math.random() * (MAP_SIZE - 520);
        by = 260 + Math.random() * (MAP_SIZE - 520);
      }
      if (Math.hypot(bx - cx, by - cy) < 280) continue;
      const r = 52 + Math.random() * 24;
      this.bushes.push({ id: bushId++, x: bx, y: by, radius: r });

      const bushMesh = new THREE.Mesh(new THREE.DodecahedronGeometry(r * 0.72, 1), bushMat);
      bushMesh.scale.set(1.2, 0.48, 1.2);
      bushMesh.position.set(bx, 12, by);
      bushMesh.receiveShadow = true;
      this.worldGroup.add(bushMesh);
    }

    // 5. 3D Pine Trees, Bamboo Stalks & Stylized Boulders
    const pineMat = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.8 });
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85 });
    for (let i = 0; i < 40; i++) {
      const rx = 240 + Math.random() * (MAP_SIZE - 480);
      const ry = 240 + Math.random() * (MAP_SIZE - 480);
      if (Math.hypot(rx - cx, ry - cy) < 380) continue;
      const inForest = (rx < cx && ry < cy) || (rx > cx && ry > cy);
      const rad = 28 + Math.random() * 24;
      this.obstacles.push({
        id: obsId++,
        x: rx,
        y: ry,
        radius: rad,
        kind: inForest ? 'bamboo_cluster' : 'rock',
      });

      if (inForest) {
        // 3D Multi-Tiered Pine Tree!
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(7, 10, 42, 6), woodMat);
        trunk.position.set(rx, 21, ry);
        trunk.castShadow = true;
        this.worldGroup.add(trunk);

        const tier1 = new THREE.Mesh(new THREE.ConeGeometry(rad * 1.15, 62, 7), pineMat);
        tier1.position.set(rx, 58, ry);
        tier1.castShadow = true;
        this.worldGroup.add(tier1);

        const tier2 = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.82, 48, 7), pineMat);
        tier2.position.set(rx, 90, ry);
        tier2.castShadow = true;
        this.worldGroup.add(tier2);
      } else {
        // 3D Stylized Rock Boulder
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rad, 0), rockMat);
        rock.scale.set(1, 0.72, 1);
        rock.position.set(rx, rad * 0.45, ry);
        rock.castShadow = true;
        rock.receiveShadow = true;
        this.worldGroup.add(rock);
      }
    }

    // 6. Scattered Loot Chests + 10 Skill Scrolls
    for (let i = 0; i < 52; i++) {
      const x = 260 + Math.random() * (MAP_SIZE - 520);
      const y = 260 + Math.random() * (MAP_SIZE - 520);
      const roll = Math.random();
      const rarity: RarityId =
        roll < 0.14 ? 'legendary' : roll < 0.42 ? 'epic' : roll < 0.78 ? 'rare' : 'common';
      const lootRoll = Math.random();
      this.spawnChest(
        chestId++,
        x,
        y,
        rarity,
        lootRoll < 0.18 ? 'scroll' : lootRoll < 0.52 ? 'weapon' : lootRoll < 0.8 ? 'armor' : 'potion'
      );
    }

    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const dist = 340 + Math.random() * 1100;
      this.spawnScroll(
        cx + Math.cos(a) * dist,
        cy + Math.sin(a) * dist,
        ULTIMATE_LIST[i % ULTIMATE_LIST.length]
      );
    }

    // 7. Spawn 60 3D Stylized Warriors (All 6 Classes!)
    for (let i = 0; i < BOT_COUNT; i++) {
      const classId = CLASS_LIST[i % CLASS_LIST.length];
      const cfg = CLASS_CONFIGS[classId];
      const angle = (i / BOT_COUNT) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const dist = 340 + Math.random() * 1460;
      let sx = clamp(cx + Math.cos(angle) * dist, 180, MAP_SIZE - 180);
      let sy = clamp(cy + Math.sin(angle) * dist, 180, MAP_SIZE - 180);

      for (const obs of this.obstacles) {
        const d = Math.hypot(sx - obs.x, sy - obs.y);
        if (d < obs.radius + FIGHTER_RADIUS + 14) {
          const a = Math.atan2(sy - obs.y, sx - obs.x);
          sx = obs.x + Math.cos(a) * (obs.radius + FIGHTER_RADIUS + 18);
          sy = obs.y + Math.sin(a) * (obs.radius + FIGHTER_RADIUS + 18);
        }
      }

      const fighter: Fighter = {
        id: i + 1,
        name: BOT_NAMES[i % BOT_NAMES.length],
        classId,
        x: sx,
        y: sy,
        vx: 0,
        vy: 0,
        facing: Math.random() * Math.PI * 2,
        radius: FIGHTER_RADIUS,
        hp: cfg.maxHp,
        maxHp: cfg.maxHp,
        armor: RARITY_CONFIGS.common.armorBonus,
        maxArmor: RARITY_CONFIGS.common.armorBonus,
        stamina: cfg.maxStamina,
        maxStamina: cfg.maxStamina,
        weaponRarity: 'common',
        armorRarity: 'common',
        potions: 1,
        alive: true,
        kills: 0,
        parries: 0,
        damageDealt: 0,

        ultimateId: null,
        ultimateCooldown: 0,
        invulnerableTimer: 0,
        poisonSlowTimer: 0,

        attack: null,
        comboStep: 0,
        comboResetTimer: 0,
        parryWindowTimer: 0,
        parryCooldown: 0,
        staggerTimer: 0,
        dashTimer: 0,
        dashVx: 0,
        dashVy: 0,
        dashCooldown: 0,
        specialCooldown: 0,
        escapeCooldown: 0,
        healTimer: 0,
        inBush: false,
        inWater: false,
        corroded: false,
        waterRippleTimer: 0,
        stealthAlpha: 1,
        hitFlashTimer: 0,
        parryFlashTimer: 0,
        lastActionIntensity: 0,
        lastAttackerId: null,
        walkPhase: Math.random() * 10,

        isPlayer: false,
        aiIntention: 'Tuần tra tìm địch',
        aiTargetId: null,
        aiStrafeDir: Math.random() < 0.5 ? -1 : 1,
        aiDecisionTimer: Math.random() * 200,
        aiSkillLevel: 0.65 + Math.random() * 0.33,
        aiWanderAngle: Math.random() * Math.PI * 2,
        aiAggroTimer: 0,
      };
      this.fighters.push(fighter);

      const rig = createFighterRig3D(classId);
      rig.root.position.set(sx, 0, sy);
      this.worldGroup.add(rig.root);
      this.fighterRigs.set(fighter.id, rig);
    }

    this.focusedBotId = this.fighters[0]?.id ?? null;
    this.camX = this.fighters[0]?.x ?? cx;
    this.camZ = this.fighters[0]?.y ?? cy;
    this.emitHud();
  }

  private spawnChest(
    id: number,
    x: number,
    y: number,
    rarity: RarityId,
    lootKind: LootChest['lootKind']
  ): void {
    const chest: LootChest = {
      id,
      x,
      y,
      rarity,
      opened: false,
      lootKind,
      pulsePhase: Math.random() * Math.PI * 2,
    };
    this.chests.push(chest);

    const col = lootKind === 'scroll' ? 0xfacc15 : RARITY_CONFIGS[rarity].color;
    const grp = new THREE.Group();
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(24, 16, 18),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5 })
    );
    box.position.y = 8;
    box.castShadow = true;
    grp.add(box);

    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(26, 4, 20),
      new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.6 })
    );
    trim.position.y = 14;
    grp.add(trim);

    grp.position.set(x, 0, y);
    this.worldGroup.add(grp);
    this.chestMeshes.set(id, grp);
  }

  private spawnScroll(x: number, y: number, ultimateId: SkillScrollDrop['ultimateId']): void {
    const id = this.entitySeq++;
    this.scrolls.push({ id, x, y, ultimateId, picked: false, pulsePhase: Math.random() * 6 });

    const uCfg = ULTIMATE_CONFIGS[ultimateId];
    const grp = new THREE.Group();
    const roll = new THREE.Mesh(
      new THREE.CylinderGeometry(5, 5, 22, 10),
      new THREE.MeshStandardMaterial({
        color: 0xfef3c7,
        emissive: uCfg.color,
        emissiveIntensity: 0.7,
      })
    );
    roll.rotation.z = Math.PI / 2;
    roll.position.y = 16;
    grp.add(roll);

    const halo = new THREE.Mesh(
      new THREE.RingGeometry(14, 18, 18),
      new THREE.MeshBasicMaterial({
        color: uCfg.color,
        transparent: true,
        opacity: 0.7,
        side: THREE.DoubleSide,
      })
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 1.5;
    grp.add(halo);

    grp.position.set(x, 0, y);
    this.worldGroup.add(grp);
    this.scrollMeshes.set(id, grp);
  }

  // === PUBLIC UI CONTROLS ===
  public adjustZoom(delta: number): void {
    this.targetZoom = clamp(this.targetZoom + delta, 0.38, 1.45);
    this.emitHud();
  }

  public setZoomAbsolute(z: number): void {
    this.targetZoom = clamp(z, 0.38, 1.45);
  }

  public setCameraMode(mode: CameraMode): void {
    if (mode === 'player') {
      if (this.playerBotId !== null) {
        const oldP = this.fighters.find((f) => f.id === this.playerBotId);
        if (oldP) oldP.isPlayer = false;
      }
      let target = this.fighters.find((f) => f.id === this.focusedBotId && f.alive);
      if (!target) target = this.fighters.find((f) => f.alive);
      if (target) {
        target.isPlayer = true;
        target.aiIntention = 'Người chơi điều khiển';
        this.playerBotId = target.id;
        this.focusedBotId = target.id;
        this.cameraMode = 'player';
        this.speedMultiplier = 1;
      }
    } else {
      if (this.playerBotId !== null) {
        const oldP = this.fighters.find((f) => f.id === this.playerBotId);
        if (oldP) oldP.isPlayer = false;
        this.playerBotId = null;
      }
      this.cameraMode = mode;
    }
    this.emitHud();
  }

  public setVirtualJoystick(dx: number, dy: number): void {
    this.joyX = dx;
    this.joyY = dy;
  }

  public playerAction(
    action: 'light' | 'heavy' | 'special' | 'parry' | 'dash' | 'escape' | 'heal' | 'ultimate'
  ): void {
    if (this.cameraMode !== 'player' || this.playerBotId === null) return;
    const player = this.fighters.find((f) => f.id === this.playerBotId && f.alive);
    if (!player) return;

    let aimAngle = player.facing;
    let nearestD2 = 420 * 420;
    for (const f of this.fighters) {
      if (!f.alive || f.id === player.id) continue;
      const d2 = (f.x - player.x) ** 2 + (f.y - player.y) ** 2;
      if (d2 < nearestD2) {
        nearestD2 = d2;
        aimAngle = Math.atan2(f.y - player.y, f.x - player.x);
      }
    }

    if (action === 'escape') this.triggerEscape(player);
    else if (action === 'parry') this.triggerParry(player);
    else if (action === 'dash') {
      const dashAng =
        Math.hypot(this.joyX, this.joyY) > 0.2
          ? Math.atan2(this.joyY, this.joyX)
          : player.facing;
      this.triggerDash(player, dashAng);
    } else if (action === 'heal') this.startHeal(player);
    else if (action === 'ultimate') this.triggerUltimate(player, aimAngle);
    else this.startAttack(player, action, aimAngle);
  }

  public setSpeed(mult: 1 | 2 | 4): void {
    this.speedMultiplier = this.cameraMode === 'player' ? 1 : mult;
    this.emitHud();
  }

  public focusNextBot(): void {
    const alive = this.fighters.filter((f) => f.alive);
    if (alive.length === 0) return;
    if (this.cameraMode === 'player') this.setCameraMode('follow');
    else this.cameraMode = 'follow';
    const idx = alive.findIndex((f) => f.id === this.focusedBotId);
    this.focusedBotId = alive[(idx + 1) % alive.length].id;
    this.emitHud();
  }

  public focusBotById(id: number): void {
    const target = this.fighters.find((f) => f.id === id && f.alive);
    if (!target) return;
    if (this.cameraMode === 'player') this.setCameraMode('follow');
    else this.cameraMode = 'follow';
    this.focusedBotId = target.id;
    this.emitHud();
  }

  public jumpCameraToWorld(wx: number, wy: number): void {
    let closest: Fighter | null = null;
    let bestD2 = Infinity;
    for (const f of this.fighters) {
      if (!f.alive) continue;
      const d2 = (f.x - wx) ** 2 + (f.y - wy) ** 2;
      if (d2 < bestD2) {
        bestD2 = d2;
        closest = f;
      }
    }
    if (closest) {
      this.focusedBotId = closest.id;
      if (this.cameraMode !== 'player') this.cameraMode = 'follow';
      this.emitHud();
    }
  }

  // === 3D VFX SPAWNERS ===
  private spawnRing3D(x: number, y: number, maxRadius: number, color: number, life = 300): void {
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(0.75, 1, 24),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
      })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 2.5, y);
    mesh.scale.setScalar(10);
    this.fxGroup.add(mesh);
    this.rings3D.push({ mesh, maxRadius, life, maxLife: life });
  }

  private spawnSlash3D(
    x: number,
    y: number,
    angle: number,
    arcRad: number,
    range: number,
    color: number
  ): void {
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(range * 0.55, range, 20, 1, -arcRad / 2, arcRad),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
      })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = -angle;
    mesh.position.set(x, 19, y);
    this.fxGroup.add(mesh);
    this.slashes3D.push({ mesh, life: 190, maxLife: 190 });
  }

  private spawnParrySparks3D(x: number, y: number): void {
    const mat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    for (let i = 0; i < 14; i++) {
      const mesh = new THREE.Mesh(this.sparkGeo, mat);
      mesh.position.set(x, 22, y);
      const a = Math.random() * Math.PI * 2;
      const spd = 140 + Math.random() * 240;
      this.fxGroup.add(mesh);
      this.sparks3D.push({
        mesh,
        vx: Math.cos(a) * spd,
        vy: 140 + Math.random() * 190,
        vz: Math.sin(a) * spd,
        life: 380 + Math.random() * 160,
        maxLife: 540,
      });
    }
  }

  private spawnFloatingText(x: number, z: number, msg: string, color: string, fontSize = 14): void {
    if (this.floatingTexts.length > 48) this.floatingTexts.shift();
    this.floatingTexts.push({
      x,
      y: 44,
      z,
      vy: 45,
      msg,
      color,
      fontSize,
      life: 820,
      maxLife: 820,
    });
  }

  private triggerShake(durationMs: number, intensity: number): void {
    this.shakeTimer = Math.max(this.shakeTimer, durationMs);
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
  }

  private isNearCamera(x: number, y: number): boolean {
    return Math.hypot(x - this.camX, y - this.camZ) < 1100 / Math.max(0.4, this.currentZoom);
  }

  // === COMBAT ACTIONS ===
  private startAttack = (f: Fighter, kind: AttackKind, angle: number): void => {
    if (!f.alive || f.staggerTimer > 0 || f.dashTimer > 0 || f.attack !== null) return;
    const cfg = CLASS_CONFIGS[f.classId];
    if (kind === 'special' && f.specialCooldown > 0) kind = 'heavy';

    f.healTimer = 0;
    f.facing = angle;

    const rarityMult = RARITY_CONFIGS[f.weaponRarity].damageMult;
    let startup = cfg.lightStartup;
    let active = cfg.lightActive;
    let recovery = cfg.lightRecovery;
    let damage = cfg.lightDamage * rarityMult;
    let range = cfg.range;
    let arcRad = cfg.arcRad;
    let hyperArmor = false;
    let knockUp = false;
    let pierceArmor = f.classId === 'spear' || f.classId === 'archer';

    if (kind === 'light') {
      f.comboStep = (f.comboStep % 4) + 1;
      f.comboResetTimer = 1450;
      if (f.comboStep === 4 && !cfg.isRanged) {
        damage *= 1.35;
        knockUp = true;
      }
    } else if (kind === 'heavy') {
      startup = cfg.heavyStartup;
      active = cfg.heavyActive;
      recovery = cfg.heavyRecovery;
      damage = cfg.heavyDamage * rarityMult;
      range = cfg.range * 1.08;
      hyperArmor = cfg.hyperArmorOnHeavy;
      knockUp = f.classId === 'sword';
      pierceArmor = f.classId === 'spear' || f.classId === 'greatsword' || f.classId === 'archer';
      f.comboStep = Math.min(4, f.comboStep + 1);
      f.comboResetTimer = 1450;
    } else if (kind === 'special') {
      startup = cfg.specialStartup;
      active = cfg.specialActive;
      recovery = cfg.specialRecovery;
      damage = cfg.specialDamage * rarityMult;
      f.specialCooldown = cfg.specialCooldown;

      if (f.classId === 'greatsword') {
        arcRad = Math.PI * 2;
        range = cfg.range * 1.25;
        hyperArmor = true;
      } else if (f.classId === 'spear') {
        range = cfg.range * 1.32;
        pierceArmor = true;
      } else if (f.classId === 'sword' || f.classId === 'assassin') {
        f.vx = Math.cos(angle) * 350;
        f.vy = Math.sin(angle) * 350;
        knockUp = f.classId === 'sword';
      } else if (f.classId === 'tangmen') {
        const trapId = this.entitySeq++;
        this.traps.push({
          id: trapId,
          ownerId: f.id,
          x: f.x,
          y: f.y,
          radius: 56,
          damage: Math.round(damage),
          life: 12000,
          armedTimer: 350,
        });
        const tMesh = new THREE.Mesh(
          new THREE.CylinderGeometry(16, 18, 4, 12),
          new THREE.MeshBasicMaterial({ color: 0xec4899, transparent: true, opacity: 0.75 })
        );
        tMesh.position.set(f.x, 2, f.y);
        this.fxGroup.add(tMesh);
        this.trapMeshes.set(trapId, tMesh);

        f.dashTimer = DASH_DURATION_MS;
        f.dashVx = -Math.cos(angle) * 480;
        f.dashVy = -Math.sin(angle) * 480;
        if (this.isNearCamera(f.x, f.y)) {
          this.spawnFloatingText(f.x, f.y, 'BẪY NỔ!', '#ec4899', 13);
          soundFX.playDash();
        }
        return;
      }
    }

    f.attack = {
      kind,
      phase: 'startup',
      timer: 0,
      startupMs: startup,
      activeMs: active,
      recoveryMs: recovery,
      angle,
      range,
      arcRad,
      damage: Math.round(damage),
      comboStep: f.comboStep,
      hyperArmor,
      hitIds: new Set<number>(),
      knockUp,
      pierceArmor,
      swingDir: f.comboStep % 2 === 0 ? -1 : 1,
      fired: false,
    };

    if (!cfg.isRanged) {
      f.vx = Math.cos(angle) * 65;
      f.vy = Math.sin(angle) * 65;
    } else {
      f.vx *= 0.35;
      f.vy *= 0.35;
    }

    if (this.isNearCamera(f.x, f.y)) soundFX.playSlash(kind !== 'light');
  };

  private triggerUltimate = (f: Fighter, angle: number): void => {
    if (!f.alive || !f.ultimateId || f.ultimateCooldown > 0 || f.staggerTimer > 0) return;
    const ult = ULTIMATE_CONFIGS[f.ultimateId];
    f.ultimateCooldown = ult.cooldownMs;
    f.healTimer = 0;
    f.facing = angle;
    f.lastActionIntensity += 130;

    if (this.isNearCamera(f.x, f.y)) {
      this.spawnFloatingText(f.x, f.y, `★ ${ult.name.toUpperCase()}!`, ult.hex, 19);
      soundFX.playParry();
      this.triggerShake(190, 14);
    }
    this.spawnRing3D(f.x, f.y, 145, ult.color, 360);

    if (f.ultimateId === 'van_kiem') {
      const tx = f.x + Math.cos(angle) * 180;
      const ty = f.y + Math.sin(angle) * 180;
      const swMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
      for (let i = 0; i < 14; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * 165;
        const sx = tx + Math.cos(a) * r;
        const sy = ty + Math.sin(a) * r;
        const sw: SkySwordFX = {
          x: sx,
          y: sy,
          ownerId: f.id,
          delay: 120 + i * 75,
          struck: false,
          life: 480,
          damage: 78,
        };
        this.skySwords.push(sw);
        const mesh = new THREE.Mesh(this.skySwordGeo, swMat);
        mesh.rotation.x = Math.PI; // Pointing downward!
        mesh.position.set(sx, 280, sy);
        mesh.visible = false;
        this.fxGroup.add(mesh);
        this.skySwordMeshes.set(sw, mesh);
      }
    } else if (f.ultimateId === 'loi_dinh') {
      const targets = this.fighters
        .filter((o) => o.alive && o.id !== f.id && Math.hypot(o.x - f.x, o.y - f.y) < 380)
        .sort((a, b) => Math.hypot(a.x - f.x, a.y - f.y) - Math.hypot(b.x - f.x, b.y - f.y))
        .slice(0, 5);

      let prevX = f.x;
      let prevY = f.y;
      for (const t of targets) {
        const pts = [
          new THREE.Vector3(prevX, 24, prevY),
          new THREE.Vector3((prevX + t.x) / 2 + (Math.random() - 0.5) * 35, 34, (prevY + t.y) / 2),
          new THREE.Vector3(t.x, 24, t.y),
        ];
        const line = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(pts),
          new THREE.LineBasicMaterial({ color: 0xfacc15, linewidth: 3 })
        );
        this.fxGroup.add(line);
        this.lightnings3D.push({ line, life: 360, maxLife: 360 });
        prevX = t.x;
        prevY = t.y;
        this.applyDirectDamage(f, t, 115, true, true);
      }
      if (targets.length > 0) {
        const last = targets[targets.length - 1];
        f.x = clamp(last.x - Math.cos(angle) * 32, 40, MAP_SIZE - 40);
        f.y = clamp(last.y - Math.sin(angle) * 32, 40, MAP_SIZE - 40);
      }
    } else if (f.ultimateId === 'kim_chung') {
      f.invulnerableTimer = 2500;
      f.stamina = f.maxStamina;
    } else if (f.ultimateId === 'bao_tien') {
      for (let i = 0; i < 12; i++) {
        const spread = -0.62 + (i / 11) * 1.24;
        this.spawnProjectile(f, angle + spread, 760, 72, 0x34d399, 'ult_arrow', true, false);
      }
    }
  };

  private spawnProjectile(
    owner: Fighter,
    angle: number,
    speed: number,
    damage: number,
    color: number,
    kind: Projectile['kind'],
    pierce: boolean,
    poison: boolean
  ): void {
    const id = this.entitySeq++;
    const px = owner.x + Math.cos(angle) * (owner.radius + 10);
    const py = owner.y + Math.sin(angle) * (owner.radius + 10);
    this.projectiles.push({
      id,
      ownerId: owner.id,
      x: px,
      y: py,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      angle,
      damage: Math.round(damage),
      color,
      kind,
      pierce,
      poison,
      life: 950,
      reflected: false,
      hitIds: new Set<number>(),
    });

    const mesh = new THREE.Mesh(
      kind === 'shuriken' ? this.shurikenGeo : this.arrowGeo,
      new THREE.MeshBasicMaterial({ color })
    );
    mesh.position.set(px, 20, py);
    mesh.rotation.y = Math.PI / 2 - angle;
    this.fxGroup.add(mesh);
    this.projMeshes.set(id, mesh);
  }

  private triggerParry = (f: Fighter): void => {
    if (!f.alive || f.staggerTimer > 0 || f.parryCooldown > 0 || f.attack !== null) return;
    f.healTimer = 0;
    f.parryWindowTimer = PARRY_WINDOW_MS;
    f.parryCooldown = PARRY_COOLDOWN_MS;
    f.vx = 0;
    f.vy = 0;
  };

  private triggerDash = (f: Fighter, angle: number): void => {
    if (!f.alive || f.staggerTimer > 0 || f.dashCooldown > 0 || f.stamina < DASH_STAMINA_COST) {
      return;
    }
    f.healTimer = 0;
    f.attack = null;
    f.stamina -= DASH_STAMINA_COST;
    f.dashTimer = DASH_DURATION_MS;
    f.dashCooldown = DASH_COOLDOWN_MS;
    f.facing = angle;
    f.dashVx = Math.cos(angle) * 590;
    f.dashVy = Math.sin(angle) * 590;
    if (this.isNearCamera(f.x, f.y)) soundFX.playDash();
  };

  private triggerEscape = (f: Fighter): void => {
    if (!f.alive || f.escapeCooldown > 0) return;
    f.staggerTimer = 0;
    f.attack = null;
    f.escapeCooldown = ESCAPE_COOLDOWN_MS;
    this.spawnRing3D(f.x, f.y, 125, 0x38bdf8, 280);
    if (this.isNearCamera(f.x, f.y)) {
      this.spawnFloatingText(f.x, f.y, 'THOÁT HIỂM!', '#38bdf8', 15);
      soundFX.playDash();
    }
    for (const other of this.fighters) {
      if (!other.alive || other.id === f.id) continue;
      if (Math.hypot(other.x - f.x, other.y - f.y) < 130) {
        const pushAngle = Math.atan2(other.y - f.y, other.x - f.x);
        other.x += Math.cos(pushAngle) * 52;
        other.y += Math.sin(pushAngle) * 52;
        other.staggerTimer = Math.max(other.staggerTimer, 360);
      }
    }
  };

  private startHeal = (f: Fighter): void => {
    if (!f.alive || f.potions <= 0 || f.healTimer > 0 || f.hp >= f.maxHp) return;
    if (f.corroded) {
      if (this.isNearCamera(f.x, f.y)) {
        this.spawnFloatingText(f.x, f.y, 'Bị Ăn Mòn!', '#f87171', 12);
      }
      return;
    }
    f.healTimer = HEAL_DURATION_MS;
  };

  // === MAIN RAF LOOP ===
  private loop = (now: number): void => {
    if (this.destroyed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const delta = Math.min(now - this.lastFrameTime, 50);
    this.lastFrameTime = now;

    const steps = this.speedMultiplier;
    const stepMs = (delta * this.speedMultiplier) / steps;
    for (let s = 0; s < steps; s++) {
      this.stepSimulation(stepMs);
    }

    this.updateCamera(delta);
    this.update3DVisuals(delta, now * 0.001);
    this.renderer.render(this.scene, this.camera);
    this.render2DOverlay();

    this.hudEmitTimer += delta;
    if (this.hudEmitTimer >= 100) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }
  };

  private stepSimulation(dtMs: number): void {
    const dtSec = dtMs / 1000;
    this.matchTimeSec += dtSec;

    // 1. Storm (50s phases)
    this.stormTimer += dtSec;
    if (this.stormTimer >= 50 && this.stormPhase < 5) {
      this.stormTimer = 0;
      this.stormPhase++;
      const targets = [1750, 1200, 740, 360, 130];
      this.stormTargetRadius = targets[this.stormPhase - 1] ?? 130;
      if (this.stormPhase >= 4) {
        this.stormTargetCenterX = MAP_SIZE / 2;
        this.stormTargetCenterY = MAP_SIZE / 2;
      } else {
        this.stormTargetCenterX = MAP_SIZE / 2 + (Math.random() - 0.5) * 380;
        this.stormTargetCenterY = MAP_SIZE / 2 + (Math.random() - 0.5) * 380;
      }
    }
    if (this.stormRadius > this.stormTargetRadius) {
      this.stormRadius = Math.max(this.stormTargetRadius, this.stormRadius - 18 * dtSec);
    }
    this.stormCenterX += (this.stormTargetCenterX - this.stormCenterX) * 0.16 * dtSec;
    this.stormCenterY += (this.stormTargetCenterY - this.stormCenterY) * 0.16 * dtSec;

    // 2. Player Movement
    if (this.cameraMode === 'player' && this.playerBotId !== null) {
      const player = this.fighters.find((f) => f.id === this.playerBotId && f.alive);
      if (player) this.handlePlayerMove(player);
      else {
        this.cameraMode = 'auto';
        this.playerBotId = null;
      }
    }

    const aiWorld = {
      fighters: this.fighters,
      chests: this.chests,
      scrolls: this.scrolls,
      projectiles: this.projectiles,
      bushes: this.bushes,
      stormCenterX: this.stormCenterX,
      stormCenterY: this.stormCenterY,
      stormRadius: this.stormRadius,
    };
    const aiActions: AIActions = {
      startAttack: this.startAttack,
      triggerParry: this.triggerParry,
      triggerDash: this.triggerDash,
      triggerEscape: this.triggerEscape,
      startHeal: this.startHeal,
      triggerUltimate: this.triggerUltimate,
    };

    let aliveCount = 0;
    let lastAlive: Fighter | null = null;

    for (let i = 0; i < this.fighters.length; i++) {
      const f = this.fighters[i];
      if (!f.alive) continue;
      aliveCount++;
      lastAlive = f;

      if (f.parryWindowTimer > 0) f.parryWindowTimer = Math.max(0, f.parryWindowTimer - dtMs);
      if (f.parryCooldown > 0) f.parryCooldown = Math.max(0, f.parryCooldown - dtMs);
      if (f.staggerTimer > 0) f.staggerTimer = Math.max(0, f.staggerTimer - dtMs);
      if (f.dashCooldown > 0) f.dashCooldown = Math.max(0, f.dashCooldown - dtMs);
      if (f.specialCooldown > 0) f.specialCooldown = Math.max(0, f.specialCooldown - dtMs);
      if (f.escapeCooldown > 0) f.escapeCooldown = Math.max(0, f.escapeCooldown - dtMs);
      if (f.ultimateCooldown > 0) f.ultimateCooldown = Math.max(0, f.ultimateCooldown - dtMs);
      if (f.invulnerableTimer > 0) f.invulnerableTimer = Math.max(0, f.invulnerableTimer - dtMs);
      if (f.poisonSlowTimer > 0) f.poisonSlowTimer = Math.max(0, f.poisonSlowTimer - dtMs);
      if (f.hitFlashTimer > 0) f.hitFlashTimer = Math.max(0, f.hitFlashTimer - dtMs);
      if (f.parryFlashTimer > 0) f.parryFlashTimer = Math.max(0, f.parryFlashTimer - dtMs);
      if (f.comboResetTimer > 0) {
        f.comboResetTimer -= dtMs;
        if (f.comboResetTimer <= 0) f.comboStep = 0;
      }

      f.lastActionIntensity = Math.max(0, f.lastActionIntensity - dtSec * 12);
      if (f.dashTimer <= 0 && !f.attack) {
        f.stamina = Math.min(f.maxStamina, f.stamina + 26 * dtSec);
      }

      const distCenter = Math.hypot(f.x - this.stormCenterX, f.y - this.stormCenterY);
      f.corroded = distCenter > this.stormRadius;
      if (f.corroded) {
        f.healTimer = 0;
        f.hp -= (14 + this.stormPhase * 8) * dtSec;
        if (f.hp <= 0) {
          this.handleFighterDeath(f, null, true);
          continue;
        }
      } else if (!f.attack && f.lastActionIntensity < 5 && f.hp < f.maxHp) {
        f.hp = Math.min(f.maxHp, f.hp + 7 * dtSec);
      }

      if (f.healTimer > 0) {
        f.healTimer -= dtMs;
        if (f.healTimer <= 0 && f.potions > 0 && !f.corroded) {
          f.potions--;
          const healed = Math.min(f.maxHp - f.hp, HEAL_AMOUNT);
          f.hp += healed;
          if (this.isNearCamera(f.x, f.y)) {
            this.spawnFloatingText(f.x, f.y, `+${Math.round(healed)} HP`, '#34d399', 13);
          }
        }
      }

      if (!f.isPlayer) updateBotAI(f, dtMs, aiWorld, aiActions);

      if (f.dashTimer > 0) {
        f.dashTimer = Math.max(0, f.dashTimer - dtMs);
        f.x += f.dashVx * dtSec;
        f.y += f.dashVy * dtSec;
        f.walkPhase += dtSec * 14;
      } else {
        f.x += f.vx * dtSec;
        f.y += f.vy * dtSec;
        const spd = Math.hypot(f.vx, f.vy);
        if (spd > 15) f.walkPhase += dtSec * (spd * 0.045);
        if (f.attack) {
          f.vx *= 0.86;
          f.vy *= 0.86;
        }
      }

      f.x = clamp(f.x, 36, MAP_SIZE - 36);
      f.y = clamp(f.y, 36, MAP_SIZE - 36);

      // Obstacles
      for (const obs of this.obstacles) {
        const dx = f.x - obs.x;
        const dy = f.y - obs.y;
        const minDist = f.radius + obs.radius;
        const d2 = dx * dx + dy * dy;
        if (d2 < minDist * minDist && d2 > 0.001) {
          const d = Math.sqrt(d2);
          const push = minDist - d;
          f.x += (dx / d) * push;
          f.y += (dy / d) * push;
        }
      }

      // Bushes
      let insideBush = false;
      for (const bush of this.bushes) {
        if ((f.x - bush.x) ** 2 + (f.y - bush.y) ** 2 < bush.radius * bush.radius) {
          insideBush = true;
          break;
        }
      }
      f.inBush = insideBush;
      const targetAlpha =
        insideBush && !f.attack
          ? CLASS_CONFIGS[f.classId].stealthInBush
            ? 0.28
            : 0.5
          : 1;
      f.stealthAlpha += (targetAlpha - f.stealthAlpha) * 0.16;

      // Water Ripples
      let inWater = false;
      for (const p of this.waterPools) {
        const nx = (f.x - p.x) / p.rx;
        const ny = (f.y - p.y) / p.ry;
        if (nx * nx + ny * ny <= 1) {
          inWater = true;
          break;
        }
      }
      f.inWater = inWater;
      if (inWater && Math.hypot(f.vx, f.vy) > 30) {
        f.waterRippleTimer -= dtMs;
        if (f.waterRippleTimer <= 0) {
          f.waterRippleTimer = 220;
          if (this.isNearCamera(f.x, f.y)) {
            this.spawnRing3D(f.x, f.y, 38, 0x7dd3fc, 380);
          }
        }
      }

      // Chests
      for (const chest of this.chests) {
        if (chest.opened) continue;
        if ((f.x - chest.x) ** 2 + (f.y - chest.y) ** 2 < 44 * 44) {
          this.openChest(f, chest);
        }
      }

      // Scrolls
      for (const sc of this.scrolls) {
        if (sc.picked) continue;
        if ((f.x - sc.x) ** 2 + (f.y - sc.y) ** 2 < 40 * 40) {
          sc.picked = true;
          const m = this.scrollMeshes.get(sc.id);
          if (m) m.visible = false;
          f.ultimateId = sc.ultimateId;
          f.ultimateCooldown = 0;
          const ultCfg = ULTIMATE_CONFIGS[sc.ultimateId];
          if (this.isNearCamera(f.x, f.y)) {
            this.spawnFloatingText(f.x, f.y, `Bí Kíp: ${ultCfg.shortName}!`, ultCfg.hex, 14);
          }
        }
      }

      if (f.attack) this.updateFighterAttack(f, dtMs);
    }

    this.updateProjectiles(dtMs);
    this.updateTraps(dtMs);
    this.updateSkySwords(dtMs);

    // Fighter separation
    for (let i = 0; i < this.fighters.length; i++) {
      const a = this.fighters[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < this.fighters.length; j++) {
        const b = this.fighters[j];
        if (!b.alive) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const minDist = a.radius + b.radius;
        const d2 = dx * dx + dy * dy;
        if (d2 < minDist * minDist && d2 > 0.01) {
          const d = Math.sqrt(d2);
          const overlap = (minDist - d) * 0.5;
          a.x -= (dx / d) * overlap;
          a.y -= (dy / d) * overlap;
          b.x += (dx / d) * overlap;
          b.y += (dy / d) * overlap;
        }
      }
    }

    if (aliveCount <= 1 && !this.winnerSnapshot && lastAlive) {
      this.winnerSnapshot = {
        id: lastAlive.id,
        name: lastAlive.name,
        classId: lastAlive.classId,
        kills: lastAlive.kills,
        parries: lastAlive.parries,
        damageDealt: Math.round(lastAlive.damageDealt),
      };
      this.focusedBotId = lastAlive.id;
      this.emitHud();
    }
  }

  private handlePlayerMove(player: Fighter): void {
    const cfg = CLASS_CONFIGS[player.classId];
    const moveSpd = cfg.moveSpeed * (player.poisonSlowTimer > 0 ? 0.65 : 1);
    if (player.staggerTimer > 0) {
      player.vx = 0;
      player.vy = 0;
      return;
    }

    let mx = this.joyX;
    let my = this.joyY;
    if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) my -= 1;
    if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) my += 1;
    if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) mx -= 1;
    if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) mx += 1;

    const len = Math.hypot(mx, my);
    if (len > 0.1) {
      const clamped = Math.min(1, len);
      mx = (mx / len) * clamped;
      my = (my / len) * clamped;
      if (!player.attack && player.dashTimer <= 0 && player.parryWindowTimer <= 0) {
        player.vx = mx * moveSpd;
        player.vy = my * moveSpd;
        if (Math.hypot(this.joyX, this.joyY) > 0.15) {
          player.facing = Math.atan2(my, mx);
        }
      }
    } else if (!player.attack && player.dashTimer <= 0) {
      player.vx = 0;
      player.vy = 0;
    }

    if (Math.hypot(this.joyX, this.joyY) <= 0.15 && !player.attack) {
      player.facing = Math.atan2(this.mouseWorldZ - player.y, this.mouseWorldX - player.x);
    }
  }

  private openChest(f: Fighter, chest: LootChest): void {
    chest.opened = true;
    const mesh = this.chestMeshes.get(chest.id);
    if (mesh) mesh.visible = false;

    const rCfg = RARITY_CONFIGS[chest.rarity];
    if (chest.lootKind === 'scroll') {
      const ultId = ULTIMATE_LIST[Math.floor(Math.random() * ULTIMATE_LIST.length)];
      f.ultimateId = ultId;
      f.ultimateCooldown = 0;
      const uCfg = ULTIMATE_CONFIGS[ultId];
      if (this.isNearCamera(f.x, f.y)) {
        this.spawnFloatingText(f.x, f.y, `Bí Kíp: ${uCfg.shortName}!`, uCfg.hex, 14);
      }
    } else if (chest.lootKind === 'weapon') {
      if (rCfg.tier > RARITY_CONFIGS[f.weaponRarity].tier) {
        f.weaponRarity = chest.rarity;
        if (this.isNearCamera(f.x, f.y)) {
          this.spawnFloatingText(f.x, f.y, `Vũ khí ${rCfg.name}!`, rCfg.hex, 13);
        }
      }
    } else if (chest.lootKind === 'armor') {
      if (rCfg.tier >= RARITY_CONFIGS[f.armorRarity].tier) {
        f.armorRarity = chest.rarity;
        f.maxArmor = rCfg.armorBonus;
        f.armor = rCfg.armorBonus;
        if (this.isNearCamera(f.x, f.y)) {
          this.spawnFloatingText(f.x, f.y, `Giáp ${rCfg.name}!`, rCfg.hex, 13);
        }
      }
    } else {
      f.potions = Math.min(3, f.potions + 1);
      if (this.isNearCamera(f.x, f.y)) {
        this.spawnFloatingText(f.x, f.y, '+1 Bình Máu', '#34d399', 13);
      }
    }
  }

  private updateFighterAttack(attacker: Fighter, dtMs: number): void {
    const atk = attacker.attack;
    if (!atk) return;
    atk.timer += dtMs;
    const cfg = CLASS_CONFIGS[attacker.classId];

    if (atk.phase === 'startup') {
      if (atk.timer >= atk.startupMs) {
        atk.phase = 'active';
        atk.timer = 0;
        if (cfg.isRanged) {
          if (attacker.classId === 'archer') {
            if (atk.kind === 'special') {
              for (let k = -2; k <= 2; k++) {
                this.spawnProjectile(
                  attacker,
                  atk.angle + k * 0.16,
                  690,
                  atk.damage,
                  0x84cc16,
                  'arrow',
                  true,
                  false
                );
              }
            } else {
              this.spawnProjectile(
                attacker,
                atk.angle,
                atk.kind === 'heavy' ? 780 : 650,
                atk.damage,
                0xbef264,
                'arrow',
                atk.kind === 'heavy',
                false
              );
            }
          } else if (attacker.classId === 'tangmen') {
            for (let k = -1; k <= 1; k++) {
              this.spawnProjectile(
                attacker,
                atk.angle + k * 0.18,
                610,
                atk.damage,
                0xec4899,
                'shuriken',
                false,
                true
              );
            }
          }
          return;
        }
        // 3D Slash Arc!
        if (this.isNearCamera(attacker.x, attacker.y)) {
          this.spawnSlash3D(
            attacker.x,
            attacker.y,
            atk.angle,
            atk.arcRad,
            atk.range,
            atk.hyperArmor ? 0xf59e0b : cfg.color
          );
        }
      }
      return;
    }

    if (atk.phase === 'active') {
      if (!cfg.isRanged) {
        const hitRange = atk.range + FIGHTER_RADIUS;
        const hitRangeSq = hitRange * hitRange;

        for (const target of this.fighters) {
          if (!target.alive || target.id === attacker.id || atk.hitIds.has(target.id)) continue;
          const dx = target.x - attacker.x;
          const dy = target.y - attacker.y;
          if (dx * dx + dy * dy > hitRangeSq) continue;

          if (atk.arcRad < Math.PI * 1.9) {
            const diff = Math.abs(wrapAngle(Math.atan2(dy, dx) - atk.angle));
            if (diff > atk.arcRad * 0.54) continue;
          }
          atk.hitIds.add(target.id);

          if (target.dashTimer > 0) {
            if (this.isNearCamera(target.x, target.y)) {
              this.spawnFloatingText(target.x, target.y, 'NÉ!', '#cbd5e1', 12);
            }
            continue;
          }

          const isSimultaneousClash =
            target.attack !== null &&
            target.attack.phase === 'active' &&
            !CLASS_CONFIGS[target.classId].isRanged &&
            !target.attack.hitIds.has(attacker.id);

          if (target.parryWindowTimer > 0 || isSimultaneousClash) {
            this.executeParry(target, attacker);
            return;
          }
          this.applyCombatHit(attacker, target);
        }
      }
      if (atk.timer >= atk.activeMs) {
        atk.phase = 'recovery';
        atk.timer = 0;
      }
      return;
    }

    if (atk.phase === 'recovery' && atk.timer >= atk.recoveryMs) {
      attacker.attack = null;
    }
  }

  private executeParry(defender: Fighter, attacker: Fighter): void {
    defender.parryWindowTimer = 0;
    defender.parryCooldown = 480;
    defender.parries++;
    defender.parryFlashTimer = 320;
    defender.stamina = Math.min(defender.maxStamina, defender.stamina + 45);
    defender.hp = Math.min(defender.maxHp, defender.hp + 70);
    defender.lastActionIntensity += 105;
    attacker.lastActionIntensity += 105;

    attacker.attack = null;
    attacker.staggerTimer = STAGGER_PARRY_MS;
    attacker.comboStep = 0;

    const pushAngle = Math.atan2(attacker.y - defender.y, attacker.x - defender.x);
    attacker.x += Math.cos(pushAngle) * 18;
    attacker.y += Math.sin(pushAngle) * 18;

    const midX = (defender.x + attacker.x) * 0.5;
    const midY = (defender.y + attacker.y) * 0.5;

    if (this.isNearCamera(midX, midY)) {
      this.spawnRing3D(midX, midY, 96, 0xfacc15, 300);
      this.spawnParrySparks3D(midX, midY);
      this.spawnFloatingText(midX, midY, 'PARRY!', '#facc15', 22);
      soundFX.playParry();
      this.triggerShake(130, 10);
    }
  }

  private applyDirectDamage(
    attacker: Fighter | null,
    target: Fighter,
    rawDmg: number,
    pierceArmor: boolean,
    heavy: boolean
  ): void {
    if (target.invulnerableTimer > 0) {
      if (this.isNearCamera(target.x, target.y)) {
        this.spawnFloatingText(target.x, target.y, 'KIM CHUNG PHẢN!', '#fbbf24', 13);
      }
      if (attacker && attacker.alive && attacker.id !== target.id) {
        attacker.hp -= Math.round(rawDmg * 0.7);
        attacker.hitFlashTimer = 140;
        if (attacker.hp <= 0) this.handleFighterDeath(attacker, target, false);
      }
      return;
    }

    const pierce = pierceArmor ? 0.5 : 0.1;
    let remainingDmg = rawDmg;
    if (target.armor > 0) {
      const absorbed = Math.min(target.armor, remainingDmg * (1 - pierce));
      target.armor -= absorbed;
      remainingDmg -= absorbed * 0.82;
    }

    const finalDmg = Math.max(6, Math.round(remainingDmg));
    target.hp -= finalDmg;
    target.hitFlashTimer = 140;
    target.healTimer = 0;

    if (attacker) {
      target.lastAttackerId = attacker.id;
      attacker.damageDealt += finalDmg;
      attacker.lastActionIntensity += heavy ? 40 : 20;
      if (attacker.corroded || attacker.hp < attacker.maxHp) {
        attacker.hp = Math.min(attacker.maxHp, attacker.hp + (heavy ? 24 : 12));
      }
    }
    target.lastActionIntensity += 24;

    if (this.isNearCamera(target.x, target.y)) {
      this.spawnFloatingText(
        target.x + (Math.random() - 0.5) * 18,
        target.y,
        `-${finalDmg}`,
        heavy ? '#fb7185' : '#f8fafc',
        heavy ? 16 : 13
      );
      soundFX.playHit(heavy);
    }

    if (target.hp <= 0) this.handleFighterDeath(target, attacker, false);
  }

  private applyCombatHit(attacker: Fighter, target: Fighter): void {
    const atk = attacker.attack;
    if (!atk) return;

    this.applyDirectDamage(attacker, target, atk.damage, Boolean(atk.pierceArmor), atk.kind !== 'light');
    if (!target.alive || target.invulnerableTimer > 0) return;

    const targetHasHyperArmor = target.attack !== null && target.attack.hyperArmor;
    if (!targetHasHyperArmor) {
      target.attack = null;
      const staggerMs = atk.knockUp ? STAGGER_KNOCKUP_MS : STAGGER_LIGHT_MS;
      target.staggerTimer = Math.max(target.staggerTimer, staggerMs);
      const knockAngle = Math.atan2(target.y - attacker.y, target.x - attacker.x);
      target.x += Math.cos(knockAngle) * (atk.knockUp ? 22 : 9);
      target.y += Math.sin(knockAngle) * (atk.knockUp ? 22 : 9);
    } else if (this.isNearCamera(target.x, target.y)) {
      this.spawnFloatingText(target.x, target.y, 'BÁ THỂ!', '#f97316', 13);
    }

    if (atk.kind !== 'light' && this.isNearCamera(target.x, target.y)) {
      this.triggerShake(85, 6);
    }
  }

  private handleFighterDeath(victim: Fighter, killer: Fighter | null, viaStorm: boolean): void {
    victim.alive = false;
    victim.hp = 0;
    victim.attack = null;

    if (victim.ultimateId || Math.random() < 0.45) {
      this.spawnScroll(
        victim.x,
        victim.y,
        victim.ultimateId ?? ULTIMATE_LIST[Math.floor(Math.random() * ULTIMATE_LIST.length)]
      );
    }

    if (killer && killer.id !== victim.id) {
      killer.kills++;
      killer.hp = Math.min(killer.maxHp, killer.hp + killer.maxHp * 0.25);
      killer.stamina = killer.maxStamina;
      killer.lastActionIntensity += 70;
      if (RARITY_CONFIGS[victim.weaponRarity].tier > RARITY_CONFIGS[killer.weaponRarity].tier) {
        killer.weaponRarity = victim.weaponRarity;
      }
      if (victim.potions > 0) killer.potions = Math.min(3, killer.potions + 1);
    }

    this.spawnRing3D(victim.x, victim.y, 68, 0xef4444, 320);
    if (this.isNearCamera(victim.x, victim.y)) soundFX.playKill();

    this.killFeed.unshift({
      id: this.killFeedSeq++,
      killerName: killer ? killer.name : 'Vòng Bo',
      killerClass: killer ? killer.classId : victim.classId,
      victimName: victim.name,
      victimClass: victim.classId,
      viaStorm,
      timestamp: Date.now(),
    });
    if (this.killFeed.length > 3) this.killFeed.pop();

    if (this.focusedBotId === victim.id) {
      if (killer && killer.alive) this.focusedBotId = killer.id;
      else {
        const nextAlive = this.fighters.find((f) => f.alive);
        this.focusedBotId = nextAlive ? nextAlive.id : null;
      }
    }
  }

  private updateProjectiles(dtMs: number): void {
    const dtSec = dtMs / 1000;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dtMs;
      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec;

      const mesh = this.projMeshes.get(p.id);
      if (mesh) {
        mesh.position.set(p.x, 20, p.y);
        if (p.kind === 'shuriken') mesh.rotation.y += 0.35;
      }

      const removeProj = () => {
        if (mesh) {
          this.fxGroup.remove(mesh);
          this.projMeshes.delete(p.id);
        }
        this.projectiles.splice(i, 1);
      };

      if (p.life <= 0 || p.x < 0 || p.x > MAP_SIZE || p.y < 0 || p.y > MAP_SIZE) {
        removeProj();
        continue;
      }

      let hitWall = false;
      for (const obs of this.obstacles) {
        if ((p.x - obs.x) ** 2 + (p.y - obs.y) ** 2 < obs.radius * obs.radius) {
          hitWall = true;
          break;
        }
      }
      if (hitWall) {
        removeProj();
        continue;
      }

      let consumed = false;
      for (const target of this.fighters) {
        if (!target.alive || target.id === p.ownerId || p.hitIds.has(target.id)) continue;
        const hitR = target.radius + 10;
        if ((target.x - p.x) ** 2 + (target.y - p.y) ** 2 > hitR * hitR) continue;

        if (target.dashTimer > 0) {
          p.hitIds.add(target.id);
          continue;
        }

        // PROJECTILE PARRY REFLECTION!
        if (target.parryWindowTimer > 0) {
          target.parryWindowTimer = 0;
          target.parryCooldown = 450;
          target.parries++;
          target.parryFlashTimer = 300;
          target.hp = Math.min(target.maxHp, target.hp + 55);
          target.lastActionIntensity += 95;

          p.vx = -p.vx * 1.45;
          p.vy = -p.vy * 1.45;
          p.angle = Math.atan2(p.vy, p.vx);
          p.ownerId = target.id;
          p.damage = Math.round(p.damage * 1.5);
          p.life = 900;
          p.hitIds.clear();
          if (mesh) {
            (mesh.material as THREE.MeshBasicMaterial).color.setHex(0xfacc15);
            mesh.rotation.y = Math.PI / 2 - p.angle;
          }
          if (this.isNearCamera(target.x, target.y)) {
            this.spawnParrySparks3D(target.x, target.y);
            this.spawnFloatingText(target.x, target.y, 'PARRY PHẢN ĐẠN!', '#facc15', 16);
            soundFX.playParry();
          }
          continue;
        }

        p.hitIds.add(target.id);
        const owner = this.fighters.find((f) => f.id === p.ownerId) ?? null;
        this.applyDirectDamage(owner, target, p.damage, p.pierce, false);
        if (p.poison) target.poisonSlowTimer = 2500;
        if (!p.pierce) {
          consumed = true;
          break;
        }
      }
      if (consumed) removeProj();
    }
  }

  private updateTraps(dtMs: number): void {
    for (let i = this.traps.length - 1; i >= 0; i--) {
      const tr = this.traps[i];
      tr.life -= dtMs;
      if (tr.armedTimer > 0) {
        tr.armedTimer -= dtMs;
        continue;
      }

      const removeTrap = () => {
        const m = this.trapMeshes.get(tr.id);
        if (m) {
          this.fxGroup.remove(m);
          this.trapMeshes.delete(tr.id);
        }
        this.traps.splice(i, 1);
      };

      if (tr.life <= 0) {
        removeTrap();
        continue;
      }

      let triggered = false;
      for (const f of this.fighters) {
        if (!f.alive || f.id === tr.ownerId) continue;
        if (Math.hypot(f.x - tr.x, f.y - tr.y) < tr.radius) {
          triggered = true;
          break;
        }
      }
      if (triggered) {
        const owner = this.fighters.find((f) => f.id === tr.ownerId) ?? null;
        this.spawnRing3D(tr.x, tr.y, tr.radius + 32, 0xec4899, 300);
        for (const f of this.fighters) {
          if (!f.alive || f.id === tr.ownerId) continue;
          if (Math.hypot(f.x - tr.x, f.y - tr.y) < tr.radius + 30) {
            this.applyDirectDamage(owner, f, tr.damage, false, true);
            f.poisonSlowTimer = 2500;
          }
        }
        if (this.isNearCamera(tr.x, tr.y)) soundFX.playHit(true);
        removeTrap();
      }
    }
  }

  private updateSkySwords(dtMs: number): void {
    for (let i = this.skySwords.length - 1; i >= 0; i--) {
      const sw = this.skySwords[i];
      const mesh = this.skySwordMeshes.get(sw);
      if (sw.delay > 0) {
        sw.delay -= dtMs;
        continue;
      }
      if (mesh) {
        mesh.visible = true;
        mesh.position.y = Math.max(16, mesh.position.y - dtMs * 1.15);
      }
      if (!sw.struck && (!mesh || mesh.position.y <= 22)) {
        sw.struck = true;
        const owner = this.fighters.find((f) => f.id === sw.ownerId) ?? null;
        this.spawnRing3D(sw.x, sw.y, 48, 0x38bdf8, 240);
        for (const f of this.fighters) {
          if (!f.alive || f.id === sw.ownerId) continue;
          if (Math.hypot(f.x - sw.x, f.y - sw.y) < 52) {
            this.applyDirectDamage(owner, f, sw.damage, true, false);
          }
        }
      }
      sw.life -= dtMs;
      if (sw.life <= 0) {
        if (mesh) {
          this.fxGroup.remove(mesh);
          this.skySwordMeshes.delete(sw);
        }
        this.skySwords.splice(i, 1);
      }
    }
  }

  // === 55-DEGREE WIDE MOBA CAMERA + LOOK-AHEAD ===
  private updateCamera(dtMs: number): void {
    this.currentZoom += (this.targetZoom - this.currentZoom) * 0.12;

    let targetFighter: Fighter | undefined;
    if (this.cameraMode === 'player' && this.playerBotId !== null) {
      targetFighter = this.fighters.find((f) => f.id === this.playerBotId && f.alive);
    } else if (this.cameraMode === 'follow' && this.focusedBotId !== null) {
      targetFighter = this.fighters.find((f) => f.id === this.focusedBotId && f.alive);
    } else {
      this.autoCamSwitchTimer -= dtMs;
      const current = this.fighters.find((f) => f.id === this.focusedBotId && f.alive);
      if (!current || this.autoCamSwitchTimer <= 0) {
        let bestBot: Fighter | null = null;
        let bestScore = -1;
        for (const f of this.fighters) {
          if (!f.alive) continue;
          let score = f.lastActionIntensity;
          if (f.aiTargetId !== null) score += 18;
          if (f.attack !== null) score += 20;
          if (f.staggerTimer > 0) score += 25;
          if (f.kills > 0) score += f.kills * 4;
          if (score > bestScore) {
            bestScore = score;
            bestBot = f;
          }
        }
        if (bestBot && (!current || bestScore > current.lastActionIntensity + 22)) {
          this.focusedBotId = bestBot.id;
          this.autoCamSwitchTimer = 4200;
        } else {
          this.autoCamSwitchTimer = 1400;
        }
      }
      targetFighter = this.fighters.find((f) => f.id === this.focusedBotId && f.alive);
    }

    if (targetFighter) {
      // Look-Ahead Camera in Player Mode: shifts view +95px in movement/aim direction!
      let wantAheadX = 0;
      let wantAheadZ = 0;
      if (this.cameraMode === 'player') {
        wantAheadX = Math.cos(targetFighter.facing) * 95;
        wantAheadZ = Math.sin(targetFighter.facing) * 95;
      }
      this.lookAheadX += (wantAheadX - this.lookAheadX) * 0.08;
      this.lookAheadZ += (wantAheadZ - this.lookAheadZ) * 0.08;

      const lerp = this.cameraMode === 'player' ? 0.14 : 0.055;
      this.camX += (targetFighter.x + this.lookAheadX - this.camX) * lerp;
      this.camZ += (targetFighter.y + this.lookAheadZ - this.camZ) * lerp;
    }

    // Camera Shake offset
    let shakeX = 0;
    let shakeZ = 0;
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dtMs);
      shakeX = (Math.random() - 0.5) * this.shakeIntensity;
      shakeZ = (Math.random() - 0.5) * this.shakeIntensity;
    }

    // 55-degree Stylized Top-Down MOBA elevation (wide view at zoom 0.55 mobile / 0.70 PC!)
    const camHeight = 520 / this.currentZoom;
    const camBackZ = 365 / this.currentZoom; // atan2(520, 365) = 54.9 degrees!

    this.camera.position.set(this.camX + shakeX, camHeight, this.camZ + camBackZ + shakeZ);
    this.camera.lookAt(this.camX + shakeX, 0, this.camZ + shakeZ);

    // Move directional shadow frustum to follow camera center for razor-sharp shadows everywhere!
    this.sunLight.position.set(this.camX + 420, 760, this.camZ + 320);
    this.sunLight.target.position.set(this.camX, 0, this.camZ);
  }

  private update3DVisuals(dtMs: number, nowSec: number): void {
    // 1. Update 60 3D Warrior Rigs
    for (const f of this.fighters) {
      const rig = this.fighterRigs.get(f.id);
      if (rig) updateFighterRig3D(rig, f, f.id === this.focusedBotId, nowSec);
    }

    // 2. Rotate Floating Skill Scrolls
    for (const sc of this.scrolls) {
      if (sc.picked) continue;
      const m = this.scrollMeshes.get(sc.id);
      if (m) {
        m.rotation.y = nowSec * 2.2 + sc.pulsePhase;
        m.position.y = Math.sin(nowSec * 3.5 + sc.pulsePhase) * 4;
      }
    }

    // 3. Flicker 3D Campfires
    for (let i = 0; i < this.campfireMeshes.length; i++) {
      const fl = this.campfireMeshes[i];
      const s = 0.88 + Math.sin(nowSec * 12 + i * 2) * 0.22;
      fl.scale.set(s, 0.9 + Math.cos(nowSec * 15 + i) * 0.25, s);
    }

    // 4. Update 3D Energy Storm Wall
    this.stormWallMesh.position.set(this.stormCenterX, 105, this.stormCenterY);
    this.stormWallMesh.scale.set(this.stormRadius, 1, this.stormRadius);
    this.stormTargetRing.position.set(this.stormTargetCenterX, 2, this.stormTargetCenterY);
    this.stormTargetRing.scale.set(this.stormTargetRadius, this.stormTargetRadius, 1);

    // 5. Update 3D Slashes
    for (let i = this.slashes3D.length - 1; i >= 0; i--) {
      const s = this.slashes3D[i];
      s.life -= dtMs;
      if (s.life <= 0) {
        this.fxGroup.remove(s.mesh);
        this.slashes3D.splice(i, 1);
      } else {
        (s.mesh.material as THREE.MeshBasicMaterial).opacity = (s.life / s.maxLife) * 0.85;
      }
    }

    // 6. Update 3D Rings
    for (let i = this.rings3D.length - 1; i >= 0; i--) {
      const r = this.rings3D[i];
      r.life -= dtMs;
      if (r.life <= 0) {
        this.fxGroup.remove(r.mesh);
        this.rings3D.splice(i, 1);
      } else {
        const t = 1 - r.life / r.maxLife;
        r.mesh.scale.setScalar(10 + (r.maxRadius - 10) * t);
        (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.85;
      }
    }

    // 7. Update 3D Parry Sparks
    const dtSec = dtMs / 1000;
    for (let i = this.sparks3D.length - 1; i >= 0; i--) {
      const sp = this.sparks3D[i];
      sp.life -= dtMs;
      if (sp.life <= 0) {
        this.fxGroup.remove(sp.mesh);
        this.sparks3D.splice(i, 1);
      } else {
        sp.vy -= 520 * dtSec;
        sp.mesh.position.x += sp.vx * dtSec;
        sp.mesh.position.y = Math.max(2, sp.mesh.position.y + sp.vy * dtSec);
        sp.mesh.position.z += sp.vz * dtSec;
        sp.mesh.scale.setScalar(sp.life / sp.maxLife);
      }
    }

    // 8. Update 3D Lightning Bolts
    for (let i = this.lightnings3D.length - 1; i >= 0; i--) {
      const l = this.lightnings3D[i];
      l.life -= dtMs;
      if (l.life <= 0) {
        this.fxGroup.remove(l.line);
        this.lightnings3D.splice(i, 1);
      }
    }

    // 9. Update Floating 2D Combat Texts
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dtMs;
      ft.y += ft.vy * dtSec;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }
  }

  /**
   * Retina HiDPI 2D Overlay: Projects 3D fighter heads onto screen for razor-sharp HP bars, names & PARRY!
   */
  private render2DOverlay(): void {
    const ctx = this.overlayCtx;
    const w = window.innerWidth;
    const h = window.innerHeight;
    ctx.clearRect(0, 0, w, h);

    // 1. Overhead HP / Armor / Stamina Bars + Names
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';

    for (const f of this.fighters) {
      if (!f.alive) continue;
      this.projVec.set(f.x, 48, f.y).project(this.camera);
      if (this.projVec.z > 1) continue;

      const sx = (this.projVec.x * 0.5 + 0.5) * w;
      const sy = (-this.projVec.y * 0.5 + 0.5) * h;
      if (sx < -50 || sx > w + 50 || sy < -50 || sy > h + 50) continue;

      ctx.globalAlpha = f.stealthAlpha;
      const barW = 42;
      const bx = Math.round(sx - barW / 2);
      const by = Math.round(sy - 8);

      // Bar BG
      ctx.fillStyle = 'rgba(2, 6, 23, 0.85)';
      ctx.fillRect(bx - 1, by - 1, barW + 2, 7);

      // HP Fill
      const hpRatio = Math.max(0, f.hp / f.maxHp);
      ctx.fillStyle = f.isPlayer ? '#38bdf8' : hpRatio < 0.3 ? '#ef4444' : '#10b981';
      ctx.fillRect(bx, by, barW * hpRatio, 4.5);

      // Armor bar on top edge
      if (f.armor > 0) {
        ctx.fillStyle = '#60a5fa';
        ctx.fillRect(bx, by - 2, barW * Math.min(1, f.armor / Math.max(1, f.maxArmor)), 2);
      }

      // Stamina thin line below
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(bx, by + 5.5, barW * Math.max(0, f.stamina / f.maxStamina), 2);

      // Name Label
      const isFocused = f.id === this.focusedBotId;
      const ultTag = f.ultimateId ? '★ ' : '';
      const label = f.kills > 0 ? `${ultTag}${f.name} [${f.kills}]` : `${ultTag}${f.name}`;
      ctx.font = '700 11px ui-sans-serif, system-ui, sans-serif';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(2, 6, 23, 0.92)';
      ctx.strokeText(label, sx, by - 3);
      ctx.fillStyle = f.isPlayer ? '#38bdf8' : isFocused ? '#fde047' : '#f8fafc';
      ctx.fillText(label, sx, by - 3);
    }

    // 2. Floating Damage / PARRY! / Ultimate Banners
    ctx.textBaseline = 'middle';
    for (const ft of this.floatingTexts) {
      this.projVec.set(ft.x, ft.y, ft.z).project(this.camera);
      if (this.projVec.z > 1) continue;
      const sx = (this.projVec.x * 0.5 + 0.5) * w;
      const sy = (-this.projVec.y * 0.5 + 0.5) * h;

      ctx.globalAlpha = Math.min(1, (ft.life / ft.maxLife) * 1.6);
      ctx.font = `900 ${ft.fontSize}px ui-sans-serif, system-ui, sans-serif`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(2, 6, 23, 0.95)';
      ctx.strokeText(ft.msg, sx, sy);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.msg, sx, sy);
    }

    ctx.globalAlpha = 1;
  }

  private emitHud(): void {
    let aliveCount = 0;
    const minimapDots: HudSnapshot['minimapDots'] = [];
    for (const f of this.fighters) {
      if (!f.alive) continue;
      aliveCount++;
      minimapDots.push({
        x: f.x / MAP_SIZE,
        y: f.y / MAP_SIZE,
        color: CLASS_CONFIGS[f.classId].hex,
        isFocused: f.id === this.focusedBotId,
        isPlayer: f.isPlayer,
      });
    }

    const topKills = [...this.fighters]
      .sort((a, b) => b.kills - a.kills || b.parries - a.parries)
      .slice(0, 6)
      .map((f) => ({
        id: f.id,
        name: f.name,
        classId: f.classId,
        kills: f.kills,
        parries: f.parries,
        alive: f.alive,
      }));

    const foc = this.fighters.find((f) => f.id === this.focusedBotId) ?? null;
    const focused = foc
      ? {
          id: foc.id,
          name: foc.name,
          classId: foc.classId,
          hp: Math.round(foc.hp),
          maxHp: foc.maxHp,
          armor: Math.round(foc.armor),
          maxArmor: foc.maxArmor,
          stamina: Math.round(foc.stamina),
          maxStamina: foc.maxStamina,
          weaponRarity: foc.weaponRarity,
          armorRarity: foc.armorRarity,
          potions: foc.potions,
          kills: foc.kills,
          parries: foc.parries,
          aiIntention: foc.aiIntention,
          isPlayer: foc.isPlayer,
          staggered: foc.staggerTimer > 0,
          inBush: foc.inBush,
          corroded: foc.corroded,
          ultimateId: foc.ultimateId,
          ultimateCd: Math.max(0, foc.ultimateCooldown / 1000),
          specialCd: Math.max(0, foc.specialCooldown / 1000),
          specialMaxCd: CLASS_CONFIGS[foc.classId].specialCooldown / 1000,
          escapeCd: Math.max(0, foc.escapeCooldown / 1000),
          escapeMaxCd: ESCAPE_COOLDOWN_MS / 1000,
          parryCd: Math.max(0, foc.parryCooldown / 1000),
          dashCd: Math.max(0, foc.dashCooldown / 1000),
          comboStep: foc.comboStep,
          alive: foc.alive,
        }
      : null;

    this.onHudUpdate({
      aliveCount,
      totalCount: BOT_COUNT,
      stormRadius: Math.round(this.stormRadius),
      stormTargetRadius: Math.round(this.stormTargetRadius),
      stormCenterX: this.stormCenterX / MAP_SIZE,
      stormCenterY: this.stormCenterY / MAP_SIZE,
      stormTargetCenterX: this.stormTargetCenterX / MAP_SIZE,
      stormTargetCenterY: this.stormTargetCenterY / MAP_SIZE,
      stormPhase: this.stormPhase,
      matchTimeSec: Math.floor(this.matchTimeSec),
      speedMultiplier: this.speedMultiplier,
      cameraMode: this.cameraMode,
      zoom: Number(this.targetZoom.toFixed(2)),
      topKills,
      killFeed: [...this.killFeed],
      focused,
      winner: this.winnerSnapshot,
      minimapDots,
    });
  }

  public destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.removeEventListener('pointermove', this.onPointerMove);
    this.renderer.domElement.removeEventListener('contextmenu', this.onContextMenu);
    this.renderer.domElement.removeEventListener('wheel', this.onWheel);
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode) {
      this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
    }
    if (this.overlayCanvas.parentNode) {
      this.overlayCanvas.parentNode.removeChild(this.overlayCanvas);
    }
  }
}
