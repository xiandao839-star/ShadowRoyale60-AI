import * as THREE from 'three';
import type { Water } from 'three/examples/jsm/objects/Water.js';
import { assetManager, ENV_MODEL_PATHS } from '../engine/AssetManager';
import {
  buildLootDropMesh3D,
  createFighterRig3D,
  FighterRig3D,
  resetFrameCloneBudget,
  updateFighterRig3D,
} from '../engine/CharacterFactory';
import {
  buildDetailedGroundMesh,
  getLocationName,
  LANDMARK_ZONES,
  populateWorldArchitecture3D,
  resolveRiverCollision,
} from '../engine/TerrainBuilder';
import { VFXManager } from '../engine/VFXManager';
import { NebulaVfxEngine } from './nebulaFx';
import { autoDebug } from './autoDebug';
import {
  BOT_COUNT,
  CLASS_CONFIGS,
  CLASS_LIST,
  DASH_COOLDOWN_MS,
  DASH_DURATION_MS,
  DASH_SPEED,
  DASH_STAMINA_COST,
  ESCAPE_COOLDOWN_MS,
  FIGHTER_RADIUS,
  generateRealGamerNames,
  HEAL_AMOUNT,
  HEAL_DURATION_MS,
  MAP_SIZE,
  PARRY_COOLDOWN_MS,
  PARRY_MISS_STUMBLE_MS,
  PARRY_WINDOW_MS,
  RARITY_CONFIGS,
  STAGGER_KNOCKUP_MS,
  STAGGER_LIGHT_MS,
  STAGGER_PARRY_MS,
  ULTIMATE_CONFIGS,
  ULTIMATE_LIST,
  UNARMED_CONFIG,
  WEAPON_SWAP_COOLDOWN_MS,
} from './constants';
import {
  AttackKind,
  BridgeRect,
  Bush,
  CameraMode,
  ExplosiveTrap,
  Fighter,
  FighterClassId,
  HudSnapshot,
  LootChest,
  LootDrop,
  Obstacle,
  Projectile,
  RarityId,
  RiverSegment,
  SkillScrollDrop,
  SkySwordFX,
  StormZone,
  WaterPool,
} from './types';
import {
  AIActions,
  COMBO_BREAKER_DASH_DIST,
  evaluateComboBreaker,
  MIN_SOLO_SEPARATION_PX,
  resetComboBreakerState,
  updateBotAI,
} from './CombatAI';
import { soundFX } from './sound';
import { tiktokCaster } from './caster';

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

interface Afterimage3D {
  mesh: THREE.Object3D;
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
  private vfx: VFXManager;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sunLight: THREE.DirectionalLight;
  private heroFillLight: THREE.PointLight;
  private overlayCanvas: HTMLCanvasElement;
  private overlayCtx: CanvasRenderingContext2D;

  private worldGroup = new THREE.Group();
  private fxGroup = new THREE.Group();
  private stormWallMeshes: THREE.Mesh[] = [];
  private stormTargetRing!: THREE.Mesh;

  // Entity arrays
  private fighters: Fighter[] = [];
  private fighterRigs: Map<number, FighterRig3D> = new Map();
  private chestMeshes: Map<number, THREE.Group> = new Map();
  private lootDropMeshes: Map<number, THREE.Group> = new Map();
  private scrollMeshes: Map<number, THREE.Group> = new Map();
  private projMeshes: Map<number, THREE.Object3D> = new Map();
  private trapMeshes: Map<number, THREE.Mesh> = new Map();
  private skySwordMeshes: Map<SkySwordFX, THREE.Mesh> = new Map();
  private campfireMeshes: THREE.Mesh[] = [];
  private bannerMeshes: THREE.Mesh[] = [];
  private fireflyMeshes: THREE.Mesh[] = [];
  private waterMeshes: Water[] = [];

  private obstacles: Obstacle[] = [];
  private bushes: Bush[] = [];
  private waterPools: WaterPool[] = [];
  private bridges: BridgeRect[] = [];
  private riverSegments: RiverSegment[] = [];
  private chests: LootChest[] = [];
  private lootDrops: LootDrop[] = [];
  private scrolls: SkillScrollDrop[] = [];
  private projectiles: Projectile[] = [];
  private traps: ExplosiveTrap[] = [];
  private skySwords: SkySwordFX[] = [];
  private slashes3D: Slash3D[] = [];
  private rings3D: Ring3D[] = [];
  private sparks3D: Spark3D[] = [];
  private lightnings3D: Lightning3D[] = [];
  private afterimages3D: Afterimage3D[] = [];
  private floatingTexts: FloatingText2D[] = [];
  private killFeed: HudSnapshot['killFeed'] = [];
  private killFeedSeq = 1;
  private entitySeq = 1;

  // Eccentric Random Multi-Zone Storm State (16,000x16,000px Map)
  private stormZones: StormZone[] = [];
  private finalStormX = MAP_SIZE / 2;
  private finalStormY = MAP_SIZE / 2;
  private stormPhase = 1;
  private stormTimer = 0;
  private matchTimeSec = 0;
  private ambientCasterTimer = 0;

  // Camera & Wide MOBA Zoom + Free Pan (ZERO Camera Shake!)
  public cameraMode: CameraMode = 'free';
  public speedMultiplier: 1 | 2 | 4 = 1;
  private focusedBotId: number | null = null;
  private autoCamSwitchTimer = 0;
  private camX = MAP_SIZE / 2;
  private camZ = MAP_SIZE / 2;
  private lookAheadX = 0;
  private lookAheadZ = 0;
  private currentZoom: number;
  private targetZoom: number;
  private playerBotId: number | null = null;

  // Free Drag / Touch Pan state
  private isDraggingCam = false;
  private dragPointerId: number | null = null;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private dragMoved = 0;

  // Input state
  private keysDown: Set<string> = new Set();
  private joyX = 0;
  private joyY = 0;
  private mouseWorldX = MAP_SIZE / 2;
  private mouseWorldZ = MAP_SIZE / 2;
  private raycaster = new THREE.Raycaster();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private projVec = new THREE.Vector3();

  // Loop, Hit-Stop (35ms Parry Impact) & HUD
  private rafId = 0;
  private lastFrameTime = 0;
  private hitStopTimer = 0;
  private cameraShakeTimer = 0;
  private ultDarkenTimer = 0;
  private daySkyColor = new THREE.Color(0x87ceeb);
  private ultSkyColor = new THREE.Color(0x1e293b);
  private hudEmitTimer = 0;
  private onHudUpdate: (snap: HudSnapshot) => void;
  private winnerSnapshot: HudSnapshot['winner'] = null;
  private destroyed = false;
  private nebulaFx: NebulaVfxEngine;
  private unsubDegrade: () => void;
  private weatherPoints!: THREE.Points;
  private weatherMat!: THREE.PointsMaterial;
  private weatherPositions!: Float32Array;
  private weatherRippleTimer = 0;

  // Reusable geometries for dynamic VFX
  private sparkGeo = new THREE.BoxGeometry(3.4, 3.4, 3.4);
  private skySwordGeo = new THREE.ConeGeometry(5.0, 46, 6);

  constructor(container: HTMLElement, onHudUpdate: (snap: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;

    // Wide MOBA default zoom: 0.55 on mobile, 0.70 on PC!
    const isMobile = window.innerWidth < 920;
    this.currentZoom = isMobile ? 0.55 : 0.7;
    this.targetZoom = this.currentZoom;

    // 1. Mobile-Optimized Sharp Three.js WebGLRenderer (capped at 1.5x DPR)
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;
    this.renderer.domElement.style.position = 'fixed';
    this.renderer.domElement.style.inset = '0';
    this.renderer.domElement.style.width = '100vw';
    this.renderer.domElement.style.height = '100vh';
    this.renderer.domElement.style.touchAction = 'none';
    this.container.appendChild(this.renderer.domElement);

    // 2. HiDPI 2D Overlay Canvas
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

    // 3. Cinematic Wuxia Daylight Sky & Horizon Depth Mist (FogExp2)
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9bd0f5);
    this.scene.fog = new THREE.FogExp2(0xd8eefc, 0.000045);

    // 4. Perspective Camera (46-degree Heroic Wuxia View)
    this.camera = new THREE.PerspectiveCamera(
      44,
      window.innerWidth / window.innerHeight,
      20,
      7200
    );

    // 5. Cinematic Wuxia Daylight Lighting (2048px PCFShadowMap + Sky/Earth Hemisphere)
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.35);
    this.scene.add(ambientLight);

    const hemiLight = new THREE.HemisphereLight(0xb8d8f8, 0x6b5b45, 0.72);
    this.scene.add(hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 1.42);
    this.sunLight.position.set(MAP_SIZE / 2 + 540, 880, MAP_SIZE / 2 + 420);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.near = 100;
    this.sunLight.shadow.camera.far = 2800;
    const d = 1150;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Subtle warm accent rim light following camera focus
    this.heroFillLight = new THREE.PointLight(0xffe0a3, 180, 680, 1.5);
    this.heroFillLight.position.set(MAP_SIZE / 2, 180, MAP_SIZE / 2);
    this.scene.add(this.heroFillLight);

    this.scene.add(this.worldGroup);
    this.scene.add(this.fxGroup);

    // 5B. Stage 5 Modular VFXManager (UnrealBloomPass strength=0.42, radius=0.28, threshold=0.90 + OutputPass)
    this.vfx = new VFXManager(this.renderer, this.scene, this.camera, this.fxGroup, dpr);
    this.nebulaFx = new NebulaVfxEngine(this.scene);
    assetManager.preloadAll();

    autoDebug.install();
    this.unsubDegrade = autoDebug.onDegrade(() => {
      this.renderer.shadowMap.enabled = false;
      this.renderer.setPixelRatio(1.0);
      this.vfx.setSize(window.innerWidth, window.innerHeight, 1.0);
    });

    // 6. Build Ground Plane, 3D Weather & 3 Multi-Zone Storm Walls
    this.buildBrightGround();
    this.buildStormWall();
    this.buildWeather3D();

    // 7. Attach Input Listeners
    this.bindEvents();

    // 8. Start Match, Pre-compile Shaders & Animation Loop
    this.resetMatch();
    this.renderer.compile(this.scene, this.camera);
    this.lastFrameTime = performance.now();
    this.loop(this.lastFrameTime);
  }

  private buildWeather3D(): void {
    const count = 420;
    this.weatherPositions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      this.weatherPositions[i * 3] = (Math.random() - 0.5) * 1800;
      this.weatherPositions[i * 3 + 1] = Math.random() * 520;
      this.weatherPositions[i * 3 + 2] = (Math.random() - 0.5) * 1800;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.weatherPositions, 3));
    this.weatherMat = new THREE.PointsMaterial({
      color: 0xe0f2fe,
      size: 6,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.weatherPoints = new THREE.Points(geo, this.weatherMat);
    this.weatherPoints.frustumCulled = false;
    this.scene.add(this.weatherPoints);
  }

  private updateWeather3D(dtSec: number, nowSec: number): void {
    // Detect current camera biome: Snow (North/NW), Desert (East/SE), Rain (Center/West)
    const isSnow = this.camZ < 6400 && this.camX < 9400;
    const isDesert = this.camX > 9200 && this.camZ > 6400;

    if (isSnow) {
      this.weatherMat.color.setHex(0xf0f9ff);
      this.weatherMat.size = 7.5;
      this.weatherMat.opacity = 0.85;
    } else if (isDesert) {
      this.weatherMat.color.setHex(0xf5d08a);
      this.weatherMat.size = 6.2;
      this.weatherMat.opacity = 0.52;
    } else {
      this.weatherMat.color.setHex(0xbae6fd);
      this.weatherMat.size = 5.2;
      this.weatherMat.opacity = 0.65;
    }

    const pos = this.weatherPositions;
    const count = pos.length / 3;
    const vx = isDesert ? -460 : isSnow ? Math.sin(nowSec * 0.8) * 55 : -135;
    const vy = isDesert ? -45 : isSnow ? -95 : -540;
    const vz = isDesert ? 120 : isSnow ? 30 : 90;

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      pos[i3] += vx * dtSec;
      pos[i3 + 1] += vy * dtSec;
      pos[i3 + 2] += vz * dtSec;

      if (pos[i3 + 1] < 0) pos[i3 + 1] += 520;
      if (pos[i3] < -900) pos[i3] += 1800;
      else if (pos[i3] > 900) pos[i3] -= 1800;
      if (pos[i3 + 2] < -900) pos[i3 + 2] += 1800;
      else if (pos[i3 + 2] > 900) pos[i3 + 2] -= 1800;
    }

    this.weatherPoints.position.set(this.camX, 0, this.camZ);
    (this.weatherPoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;

    // Ground rain ripples in Rain/Meadow biome
    if (!isSnow && !isDesert) {
      this.weatherRippleTimer += dtSec;
      if (this.weatherRippleTimer >= 0.28) {
        this.weatherRippleTimer = 0;
        const rx = this.camX + (Math.random() - 0.5) * 1100;
        const rz = this.camZ + (Math.random() - 0.5) * 900;
        this.spawnRing3D(rx, rz, 28, 0xbae6fd, 320);
      }
    }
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
    this.vfx.setSize(w, h, Math.min(dpr, 1.5));
    this.resizeOverlay();
  }

  private buildBrightGround(): void {
    const ground = buildDetailedGroundMesh(this.renderer.capabilities.getMaxAnisotropy());
    this.scene.add(ground);
  }

  /**
   * 3 Towering Translucent 3D Energy Storm Walls (supports 3 split Safe Zones in Phases 1-2!)
   */
  private buildStormWall(): void {
    const wallGeo = new THREE.CylinderGeometry(1, 1, 260, 72, 1, true);
    for (let i = 0; i < 3; i++) {
      const wallMat = new THREE.MeshBasicMaterial({
        color: i === 0 ? 0xef4444 : i === 1 ? 0xf97316 : 0xec4899,
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(wallGeo, wallMat);
      mesh.position.set(MAP_SIZE / 2, 130, MAP_SIZE / 2);
      this.scene.add(mesh);
      this.stormWallMeshes.push(mesh);
    }

    const targetGeo = new THREE.RingGeometry(0.992, 1.0, 64);
    const targetMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
    });
    this.stormTargetRing = new THREE.Mesh(targetGeo, targetMat);
    this.stormTargetRing.rotation.x = -Math.PI / 2;
    this.stormTargetRing.position.set(MAP_SIZE / 2, 2.5, MAP_SIZE / 2);
    this.scene.add(this.stormTargetRing);
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.addEventListener('pointermove', this.onPointerMove);
    this.renderer.domElement.addEventListener('pointerup', this.onPointerUp);
    this.renderer.domElement.addEventListener('pointercancel', this.onPointerUp);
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
    } else if (code === 'Tab' || code === 'Digit1' || code === 'Digit2') {
      e.preventDefault();
      this.swapWeapon(player, false, player.facing);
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

  private onPointerDown = (e: PointerEvent): void => {
    if (this.cameraMode === 'player' && this.playerBotId !== null) {
      const pt = this.raycastGround(e.clientX, e.clientY);
      if (pt && e.pointerType !== 'touch') {
        const player = this.fighters.find((f) => f.id === this.playerBotId && f.alive);
        if (player) {
          const angle = Math.atan2(pt.z - player.y, pt.x - player.x);
          player.facing = angle;
          this.startAttack(player, e.button === 2 ? 'heavy' : 'light', angle);
        }
      }
      return;
    }

    this.isDraggingCam = true;
    this.dragPointerId = e.pointerId;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.dragMoved = 0;
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (this.cameraMode === 'player' && e.pointerType !== 'touch') {
      const pt = this.raycastGround(e.clientX, e.clientY);
      if (pt) {
        this.mouseWorldX = pt.x;
        this.mouseWorldZ = pt.z;
      }
      return;
    }

    if (!this.isDraggingCam || e.pointerId !== this.dragPointerId) return;

    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.dragMoved += Math.hypot(dx, dy);

    // Any drag immediately unlocks Auto Cam / Follow and returns 100% Free Pan!
    if (this.dragMoved > 6) {
      if (this.cameraMode !== 'free' || this.focusedBotId !== null) {
        this.cameraMode = 'free';
        this.focusedBotId = null;
        this.emitHud();
      }
      const panScale = 1.35 / Math.max(0.28, this.currentZoom);
      this.camX = clamp(this.camX - dx * panScale, 0, MAP_SIZE);
      this.camZ = clamp(this.camZ - dy * panScale, 0, MAP_SIZE);
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.isDraggingCam || e.pointerId !== this.dragPointerId) return;
    this.isDraggingCam = false;
    this.dragPointerId = null;

    // Short tap without drag -> click-to-follow nearest warrior
    if (this.dragMoved <= 10 && this.cameraMode !== 'player') {
      const pt = this.raycastGround(e.clientX, e.clientY);
      if (!pt) return;
      let closest: Fighter | null = null;
      let bestD2 = 90 * 90;
      for (const f of this.fighters) {
        if (!f.alive) continue;
        const d2 = (f.x - pt.x) ** 2 + (f.y - pt.z) ** 2;
        if (d2 < bestD2) {
          bestD2 = d2;
          closest = f;
        }
      }
      if (closest) {
        const changed = this.focusedBotId !== closest.id;
        this.focusedBotId = closest.id;
        this.cameraMode = 'follow';
        if (changed) this.announceCameraFocus(closest);
        this.emitHud();
      }
    }
  };

  // === RESET & BUILD 16,000x16,000 3D WORLD ===
  public resetMatch(): void {
    while (this.worldGroup.children.length > 0) {
      this.worldGroup.remove(this.worldGroup.children[0]);
    }
    while (this.fxGroup.children.length > 0) {
      this.fxGroup.remove(this.fxGroup.children[0]);
    }

    this.fighters = [];
    this.fighterRigs.clear();
    this.chestMeshes.clear();
    this.lootDropMeshes.clear();
    this.scrollMeshes.clear();
    this.projMeshes.clear();
    this.trapMeshes.clear();
    this.skySwordMeshes.clear();

    this.chests = [];
    this.lootDrops = [];
    this.scrolls = [];
    this.projectiles = [];
    this.traps = [];
    this.skySwords = [];
    this.slashes3D = [];
    this.rings3D = [];
    this.sparks3D = [];
    this.lightnings3D = [];
    this.afterimages3D = [];
    this.floatingTexts = [];
    this.killFeed = [];
    this.winnerSnapshot = null;
    this.matchTimeSec = 0;
    this.ambientCasterTimer = 0;
    this.hitStopTimer = 0;
    this.cameraShakeTimer = 0;
    this.ultDarkenTimer = 0;
    this.vfx.clear();
    resetComboBreakerState();

    // 1. Build 16,000x16,000 Bright Daylight Terrain (River, 4 Bridges, 24 Open Houses, Mountains!)
    const built = populateWorldArchitecture3D(this.worldGroup);
    this.obstacles = built.obstacles;
    this.bushes = built.bushes;
    this.waterPools = built.waterPools;
    this.bridges = built.bridges;
    this.riverSegments = built.riverSegments;
    this.campfireMeshes = built.campfireMeshes;
    this.bannerMeshes = built.bannerMeshes;
    this.fireflyMeshes = built.fireflyMeshes;
    this.waterMeshes = built.waters;

    // 2. ECCENTRIC RANDOM MULTI-ZONE STORM (Bo #1 = 8000px covering whole map, Final >= 3500px off-center!)
    const finalCandidates = [
      ...this.bridges.map((b) => ({ x: b.x, y: b.y })),
      ...LANDMARK_ZONES.filter((z) => Math.hypot(z.x - MAP_SIZE / 2, z.y - MAP_SIZE / 2) >= 3500).map(
        (z) => ({
          x: z.x + (Math.random() - 0.5) * 700,
          y: z.y + (Math.random() - 0.5) * 700,
        })
      ),
    ].filter((c) => Math.hypot(c.x - MAP_SIZE / 2, c.y - MAP_SIZE / 2) >= 3500);
    const pickedFinal =
      finalCandidates[Math.floor(Math.random() * finalCandidates.length)] ?? {
        x: 3600,
        y: 3200,
      };
    this.finalStormX = clamp(pickedFinal.x, 1800, MAP_SIZE - 1800);
    this.finalStormY = clamp(pickedFinal.y, 1800, MAP_SIZE - 1800);

    // Bo #1 starts with 8000px radius covering the ENTIRE 16,000x16,000 map for the first 60 seconds!
    this.stormZones = [
      {
        id: 1,
        x: MAP_SIZE / 2,
        y: MAP_SIZE / 2,
        radius: 8000,
        targetX: MAP_SIZE / 2,
        targetY: MAP_SIZE / 2,
        targetRadius: 8000,
      },
    ];
    this.stormPhase = 1;
    this.stormTimer = 0;

    this.playerBotId = null;
    this.cameraMode = 'free'; // Default: 100% Free Pan & Zoom!
    this.focusedBotId = null;
    this.autoCamSwitchTimer = 0;
    this.joyX = 0;
    this.joyY = 0;

    // 3. Spawn 215+ Loot Chests (Inside 24 Houses, on Đỉnh Kiếm Các, on Bridges & across 16k map!)
    let chestId = 1;
    for (const spot of built.chestSpots) {
      const rRoll = Math.random();
      const rarity: RarityId =
        spot.rarityBias === 'high'
          ? rRoll < 0.45
            ? 'mythic'
            : 'legendary'
          : spot.rarityBias === 'mid'
          ? rRoll < 0.22
            ? 'legendary'
            : rRoll < 0.65
            ? 'epic'
            : 'rare'
          : 'rare';
      const lootKind: LootChest['lootKind'] =
        Math.random() < 0.62 ? 'weapon' : Math.random() < 0.8 ? 'armor' : 'scroll';
      this.spawnChest(chestId++, spot.x, spot.y, rarity, lootKind);
    }

    // 180 more chests distributed on walkable land across all 16,000x16,000px
    for (let i = 0; i < 180; i++) {
      let x = 600 + Math.random() * (MAP_SIZE - 1200);
      let y = 600 + Math.random() * (MAP_SIZE - 1200);
      if (resolveRiverCollision(x, y, 60, this.riverSegments, this.bridges).blocked) {
        y = y < 6000 ? 4400 : 7600;
      }
      const roll = Math.random();
      const rarity: RarityId =
        roll < 0.08
          ? 'mythic'
          : roll < 0.24
          ? 'legendary'
          : roll < 0.54
          ? 'epic'
          : roll < 0.82
          ? 'rare'
          : 'common';
      const lootRoll = Math.random();
      const lootKind: LootChest['lootKind'] =
        lootRoll < 0.52
          ? 'weapon'
          : lootRoll < 0.72
          ? 'armor'
          : lootRoll < 0.82
          ? 'scroll'
          : lootRoll < 0.9
          ? 'boots'
          : lootRoll < 0.96
          ? 'gem'
          : 'potion';
      this.spawnChest(chestId++, x, y, rarity, lootKind);
    }

    // 28 Glowing Skill Scrolls directly across the 16k realm
    for (let i = 0; i < 28; i++) {
      const x = 1200 + Math.random() * (MAP_SIZE - 2400);
      let y = 1200 + Math.random() * (MAP_SIZE - 2400);
      if (resolveRiverCollision(x, y, 60, this.riverSegments, this.bridges).blocked) {
        y = 8000;
      }
      this.spawnScroll(x, y, ULTIMATE_LIST[i % ULTIMATE_LIST.length]);
    }

    // 4. Spawn 60 Warriors via GOLDEN ANGLE SPIRAL across FULL 7500px radius (>1200px apart!) — ALL UNARMED!
    const goldenAngle = 2.399963229728653;
    const gamerNames = generateRealGamerNames(BOT_COUNT);
    for (let i = 0; i < BOT_COUNT; i++) {
      const classId = CLASS_LIST[i % CLASS_LIST.length];
      const cfg = CLASS_CONFIGS[classId];
      const theta = i * goldenAngle + (Math.random() - 0.5) * 0.08;
      const rad = Math.sqrt((i + 0.5) / BOT_COUNT) * 7500;
      let sx = clamp(MAP_SIZE / 2 + Math.cos(theta) * rad, 420, MAP_SIZE - 420);
      let sy = clamp(MAP_SIZE / 2 + Math.sin(theta) * rad, 420, MAP_SIZE - 420);

      if (resolveRiverCollision(sx, sy, 85, this.riverSegments, this.bridges).blocked) {
        sy = sy < 6000 ? 4500 : 7500;
      }
      for (const obs of this.obstacles) {
        const d = Math.hypot(sx - obs.x, sy - obs.y);
        if (d < obs.radius + FIGHTER_RADIUS + 28) {
          const a = Math.atan2(sy - obs.y, sx - obs.x);
          sx = obs.x + Math.cos(a) * (obs.radius + FIGHTER_RADIUS + 32);
          sy = obs.y + Math.sin(a) * (obs.radius + FIGHTER_RADIUS + 32);
        }
      }

      const fighter: Fighter = {
        id: i + 1,
        name: gamerNames[i],
        classId,
        x: sx,
        y: sy,
        vx: 0,
        vy: 0,
        facing: Math.random() * Math.PI * 2,
        radius: FIGHTER_RADIUS,
        hp: cfg.maxHp,
        maxHp: cfg.maxHp,
        armor: 0,
        maxArmor: RARITY_CONFIGS.common.armorBonus,
        stamina: cfg.maxStamina,
        maxStamina: cfg.maxStamina,
        weapons: [null, null],
        activeWeaponIdx: 0,
        weaponSwapCooldown: 0,
        weaponRarity: 'common',
        armorRarity: 'common',
        potions: 1,
        alive: true,
        kills: 0,
        parries: 0,
        damageDealt: 0,
        locationName: getLocationName(sx, sy, this.bridges),

        ultimateId: null,
        ultimateCooldown: 0,
        invulnerableTimer: 0,
        poisonSlowTimer: 0,
        speedBoots: false,
        passiveGem: false,

        attack: null,
        comboStep: 0,
        comboResetTimer: 0,
        parryWindowTimer: 0,
        parryTriggeredHit: false,
        parryCooldown: 0,
        dodgeChain: 0,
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
        aiIntention: 'Cắm đầu chạy tìm rương',
        aiTargetId: null,
        aiStrafeDir: Math.random() < 0.5 ? -1 : 1,
        aiDecisionTimer: Math.random() * 200,
        aiSkillLevel: 0.68 + Math.random() * 0.3,
        aiWanderAngle: Math.random() * Math.PI * 2,
        aiAggroTimer: 0,
        lastEnemyId: null,
        lastEnemyX: sx,
        lastEnemyY: sy,
        aggroMemoryTimer: 0,
        inDuelWith: null,
        isDueling: false,
        noDamageTimer: 0,
        combatIdleTimer: 0,
        counterStrikeTimer: 0,
        staminaRetreatTimer: 0,
        getPosition() {
          return { x: this.x, y: this.y };
        },
      };
      this.fighters.push(fighter);

      const rig = createFighterRig3D(classId);
      rig.root.position.set(sx, 0, sy);
      this.worldGroup.add(rig.root);
      this.fighterRigs.set(fighter.id, rig);
    }

    // Start Free Camera overlooking a populated area
    this.focusedBotId = null;
    this.camX = this.fighters[0]?.x ?? MAP_SIZE / 2;
    this.camZ = this.fighters[0]?.y ?? MAP_SIZE / 2;

    tiktokCaster.reset();
    tiktokCaster.trigger('match_start', {}, true);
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

    // Real 3D Treasure Chest GLB (/models/env/chest.glb from Sketchfab — zero primitive BoxGeometry!)
    void assetManager.loadGLB(ENV_MODEL_PATHS.chest).then((asset) => {
      if (!asset || !grp.parent) return;
      const cloned = asset.scene.clone(true);
      const rawH = Math.max(asset.size.y, 0.1);
      const sc = 36 / rawH;
      cloned.scale.setScalar(sc);
      cloned.position.y = -asset.bounds.min.y * sc;
      grp.add(cloned);
    });

    // Glowing Ground Ring & Loot Beam for high visibility across the map!
    const baseRing = new THREE.Mesh(
      new THREE.RingGeometry(22, 30, 20),
      new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    baseRing.rotation.x = -Math.PI / 2;
    baseRing.position.y = 1.6;
    grp.add(baseRing);

    if (rarity === 'epic' || rarity === 'legendary' || rarity === 'mythic') {
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(8, 16, rarity === 'epic' ? 140 : 250, 12, 1, true),
        new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: rarity === 'mythic' ? 0.38 : rarity === 'legendary' ? 0.3 : 0.2,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      pillar.position.y = rarity === 'epic' ? 75 : 130;
      grp.add(pillar);
    }

    grp.position.set(x, 0, y);
    this.worldGroup.add(grp);
    this.chestMeshes.set(id, grp);
  }

  private spawnLootDrop(
    x: number,
    y: number,
    kind: LootDrop['kind'],
    rarity: RarityId,
    weaponClass?: FighterClassId,
    ultimateId?: LootDrop['ultimateId'],
    spawnLockMs = 350
  ): void {
    const id = this.entitySeq++;
    const rCfg = RARITY_CONFIGS[rarity];
    let label = rCfg.name;
    let color = rCfg.color;
    if (kind === 'weapon' && weaponClass) {
      label = `[${CLASS_CONFIGS[weaponClass].weaponName} ${rCfg.name}]`;
    } else if (kind === 'armor') {
      label = `[Giáp ${rCfg.name}]`;
    } else if (kind === 'scroll' && ultimateId) {
      const u = ULTIMATE_CONFIGS[ultimateId];
      label = `[Bí Kíp: ${u.shortName}]`;
      color = u.color;
    } else if (kind === 'potion') {
      label = `[Bình Máu]`;
      color = 0x34d399;
    } else if (kind === 'boots') {
      label = `[Giày Tốc]`;
      color = 0x38bdf8;
    } else if (kind === 'gem') {
      label = `[Ngọc Nội Tại]`;
      color = 0xf472b6;
    }

    const drop: LootDrop = {
      id,
      x,
      y,
      kind,
      rarity,
      weaponClass,
      ultimateId,
      label,
      picked: false,
      magnetTargetId: null,
      spawnLockTimer: spawnLockMs,
      pulsePhase: Math.random() * Math.PI * 2,
    };
    this.lootDrops.push(drop);

    const mesh = buildLootDropMesh3D(kind, color, weaponClass);
    mesh.position.set(x, 0, y);
    this.worldGroup.add(mesh);
    this.lootDropMeshes.set(id, mesh);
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
    this.targetZoom = clamp(this.targetZoom + delta, 0.28, 1.55);
    this.emitHud();
  }

  public setZoomAbsolute(z: number): void {
    this.targetZoom = clamp(z, 0.28, 1.55);
  }

  public setCameraMode(mode: CameraMode): void {
    if (mode === 'player') {
      if (this.playerBotId !== null) {
        const oldP = this.fighters.find((f) => f.id === this.playerBotId);
        if (oldP) oldP.isPlayer = false;
      }
      let target =
        this.fighters.find((f) => f.id === this.focusedBotId && f.alive) ??
        this.getViewportCenterFighter() ??
        this.fighters.find((f) => f.alive);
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
      if (mode === 'free') {
        this.focusedBotId = null;
      }
    }
    this.emitHud();
  }

  public setVirtualJoystick(dx: number, dy: number): void {
    this.joyX = dx;
    this.joyY = dy;
  }

  public playerAction(
    action: 'light' | 'heavy' | 'special' | 'parry' | 'dash' | 'escape' | 'heal' | 'ultimate' | 'swap'
  ): void {
    if (this.cameraMode !== 'player' || this.playerBotId === null) return;
    const player = this.fighters.find((f) => f.id === this.playerBotId && f.alive);
    if (!player) return;

    let aimAngle = player.facing;
    let nearestD2 = 460 * 460;
    for (const f of this.fighters) {
      if (!f.alive || f.id === player.id) continue;
      const d2 = (f.x - player.x) ** 2 + (f.y - player.y) ** 2;
      if (d2 < nearestD2) {
        nearestD2 = d2;
        aimAngle = Math.atan2(f.y - player.y, f.x - player.x);
      }
    }

    if (action === 'swap') this.swapWeapon(player, true, aimAngle);
    else if (action === 'escape') this.triggerEscape(player);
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

  /**
   * Returns the alive fighter closest to the center of the current camera viewport (for Free Camera commentary!)
   */
  private getViewportCenterFighter(): Fighter | null {
    let best: Fighter | null = null;
    let bestD2 = Infinity;
    for (let i = 0; i < this.fighters.length; i++) {
      const f = this.fighters[i];
      if (!f.alive) continue;
      const d2 = (f.x - this.camX) ** 2 + (f.y - this.camZ) ** 2;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = f;
      }
    }
    return best;
  }

  private isFocusedCombat(aId: number | null, bId: number | null = null): boolean {
    if (this.focusedBotId !== null) {
      return aId === this.focusedBotId || (bId !== null && bId === this.focusedBotId);
    }
    // In Free Camera mode: lock commentary to whoever is closest to the viewport center!
    const centerBot = this.getViewportCenterFighter();
    if (!centerBot) return false;
    return aId === centerBot.id || (bId !== null && bId === centerBot.id);
  }

  private announceCameraFocus(target: Fighter): void {
    tiktokCaster.interruptAndTrigger('switch_focus', {
      name: target.name,
      className: CLASS_CONFIGS[target.classId].name,
      location: target.locationName,
    });
  }

  public focusNextBot(): void {
    const alive = this.fighters.filter((f) => f.alive);
    if (alive.length === 0) return;
    if (this.cameraMode === 'player') this.setCameraMode('follow');
    else this.cameraMode = 'follow';
    const idx = alive.findIndex((f) => f.id === this.focusedBotId);
    const next = alive[(idx + 1) % alive.length];
    this.focusedBotId = next.id;
    this.announceCameraFocus(next);
    this.emitHud();
  }

  public focusBotById(id: number): void {
    const target = this.fighters.find((f) => f.id === id && f.alive);
    if (!target) return;
    const changed = this.focusedBotId !== target.id;
    if (this.cameraMode === 'player') this.setCameraMode('follow');
    else this.cameraMode = 'follow';
    this.focusedBotId = target.id;
    if (changed) this.announceCameraFocus(target);
    this.emitHud();
  }

  public jumpCameraToWorld(wx: number, wy: number): void {
    if (this.cameraMode === 'free') {
      this.camX = clamp(wx, 0, MAP_SIZE);
      this.camZ = clamp(wy, 0, MAP_SIZE);
      const near = this.getViewportCenterFighter();
      if (near) {
        tiktokCaster.interruptAndTrigger('ambient_action', {
          name: near.name,
          location: near.locationName,
          intention: near.aiIntention,
        });
      }
      this.emitHud();
      return;
    }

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
      const changed = this.focusedBotId !== closest.id;
      this.focusedBotId = closest.id;
      if (this.cameraMode !== 'player') this.cameraMode = 'follow';
      if (changed) this.announceCameraFocus(closest);
      this.emitHud();
    }
  }

  // === 3D VFX SPAWNERS ===
  private spawnAfterimages3D(f: Fighter, evadeAngle: number): void {
    const activeSlot = f.weapons[f.activeWeaponIdx];
    const wClass = activeSlot ? activeSlot.classId : f.classId;
    const color = CLASS_CONFIGS[wClass].color;
    const afterGeo = new THREE.CapsuleGeometry(14, 42, 4, 8);

    for (let k = 1; k <= 3; k++) {
      const mesh = new THREE.Mesh(
        afterGeo,
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.62 - k * 0.14,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      mesh.position.set(
        f.x - Math.cos(evadeAngle) * (k * 34),
        40,
        f.y - Math.sin(evadeAngle) * (k * 34)
      );
      mesh.renderOrder = 22;
      this.fxGroup.add(mesh);
      this.afterimages3D.push({
        mesh,
        life: 240 + k * 75,
        maxLife: 240 + k * 75,
      });
    }
  }
  private spawnRing3D(x: number, y: number, maxRadius: number, color: number, life = 340): void {
    const outer = new THREE.Mesh(
      new THREE.RingGeometry(0.68, 1, 28),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    outer.rotation.x = -Math.PI / 2;
    outer.position.set(x, 3, y);
    outer.scale.setScalar(16);
    this.fxGroup.add(outer);
    this.rings3D.push({ mesh: outer, maxRadius: maxRadius * 1.45, life, maxLife: life });

    const inner = new THREE.Mesh(
      new THREE.RingGeometry(0.82, 1, 24),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    inner.rotation.x = -Math.PI / 2;
    inner.position.set(x, 3.8, y);
    inner.scale.setScalar(10);
    this.fxGroup.add(inner);
    this.rings3D.push({ mesh: inner, maxRadius: maxRadius * 1.05, life: life * 0.8, maxLife: life * 0.8 });
  }

  private spawnSlash3D(
    x: number,
    y: number,
    angle: number,
    arcRad: number,
    range: number,
    color: number
  ): void {
    // Blazing 3D Crescent Sword-Qi (emissiveIntensity: 2.5 + AdditiveBlending — NEVER faint!)
    const bigRange = Math.max(195, range * 1.75);
    const outerMesh = new THREE.Mesh(
      new THREE.RingGeometry(bigRange * 0.28, bigRange * 1.15, 28, 1, -arcRad / 2, arcRad),
      new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 2.5,
        transparent: true,
        opacity: 0.98,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    outerMesh.rotation.x = -Math.PI / 2;
    outerMesh.rotation.z = -angle;
    outerMesh.position.set(x, 38, y);
    outerMesh.renderOrder = 25;
    this.fxGroup.add(outerMesh);
    this.slashes3D.push({ mesh: outerMesh, life: 290, maxLife: 290 });

    const innerMesh = new THREE.Mesh(
      new THREE.RingGeometry(bigRange * 0.68, bigRange * 1.02, 24, 1, -arcRad * 0.44, arcRad * 0.88),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xffffff,
        emissiveIntensity: 2.5,
        transparent: true,
        opacity: 0.98,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    innerMesh.rotation.x = -Math.PI / 2;
    innerMesh.rotation.z = -angle;
    innerMesh.position.set(x, 46, y);
    innerMesh.renderOrder = 25;
    this.fxGroup.add(innerMesh);
    this.slashes3D.push({ mesh: innerMesh, life: 210, maxLife: 210 });

    // Custom 3D Curved Ribbon Weapon Trail (emissiveIntensity: 2.5 sweeping through 3D air!)
    const segs = 14;
    const ribbonPos: number[] = [];
    const ribbonIdx: number[] = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const a = angle - arcRad * 0.55 + t * arcRad * 1.1;
      const rIn = bigRange * 0.45;
      const rOut = bigRange * 1.1;
      const lift = Math.sin(t * Math.PI) * 38;
      ribbonPos.push(
        x + Math.cos(a) * rIn,
        36 + lift * 0.4,
        y + Math.sin(a) * rIn,
        x + Math.cos(a) * rOut,
        52 + lift,
        y + Math.sin(a) * rOut
      );
      if (i < segs) {
        const b = i * 2;
        ribbonIdx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }
    const ribbonGeo = new THREE.BufferGeometry();
    ribbonGeo.setAttribute('position', new THREE.Float32BufferAttribute(ribbonPos, 3));
    ribbonGeo.setIndex(ribbonIdx);
    const ribbonMesh = new THREE.Mesh(
      ribbonGeo,
      new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 2.5,
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    ribbonMesh.renderOrder = 26;
    this.fxGroup.add(ribbonMesh);
    this.slashes3D.push({ mesh: ribbonMesh, life: 260, maxLife: 260 });

    // Shockwave Ring expanding across ground on every slash!
    this.spawnRing3D(x + Math.cos(angle) * (bigRange * 0.5), y + Math.sin(angle) * (bigRange * 0.5), 78, color, 260);

    // Vệt cháy đen nứt toác dưới mặt đất (Ground Scorch Crack)!
    const scorch = new THREE.Mesh(
      new THREE.RingGeometry(bigRange * 0.55, bigRange * 0.82, 18, 1, -arcRad * 0.38, arcRad * 0.76),
      new THREE.MeshBasicMaterial({
        color: 0x0f172a,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    scorch.rotation.x = -Math.PI / 2;
    scorch.rotation.z = -angle;
    scorch.position.set(x, 2.2, y);
    this.fxGroup.add(scorch);
    this.slashes3D.push({ mesh: scorch, life: 420, maxLife: 420 });

    // Glowing Molten Lava Fissure (vết nứt dung nham phát sáng rực lửa!)
    const lavaCrack = new THREE.Mesh(
      new THREE.RingGeometry(bigRange * 0.62, bigRange * 0.74, 18, 1, -arcRad * 0.34, arcRad * 0.68),
      new THREE.MeshBasicMaterial({
        color: 0xff5500,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    lavaCrack.rotation.x = -Math.PI / 2;
    lavaCrack.rotation.z = -angle;
    lavaCrack.position.set(x, 2.8, y);
    lavaCrack.renderOrder = 22;
    this.fxGroup.add(lavaCrack);
    this.slashes3D.push({ mesh: lavaCrack, life: 460, maxLife: 460 });

    const sparkMat = new THREE.MeshBasicMaterial({ color });
    for (let i = 0; i < 12; i++) {
      const a = angle + (Math.random() - 0.5) * arcRad;
      const r = bigRange * (0.65 + Math.random() * 0.35);
      const sp = new THREE.Mesh(this.sparkGeo, sparkMat);
      sp.position.set(x + Math.cos(a) * r, 26, y + Math.sin(a) * r);
      this.fxGroup.add(sp);
      this.sparks3D.push({
        mesh: sp,
        vx: Math.cos(a) * 165,
        vy: 100 + Math.random() * 125,
        vz: Math.sin(a) * 165,
        life: 280,
        maxLife: 280,
      });
    }
  }

  private spawnParrySparks3D(x: number, y: number): void {
    const goldMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const hotMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const emberMat = new THREE.MeshBasicMaterial({ color: 0xff6b00 });
    for (let i = 0; i < 42; i++) {
      const mat = i % 3 === 0 ? hotMat : i % 3 === 1 ? goldMat : emberMat;
      const mesh = new THREE.Mesh(this.sparkGeo, mat);
      mesh.position.set(x, 26, y);
      const a = Math.random() * Math.PI * 2;
      const spd = 150 + Math.random() * 340;
      this.fxGroup.add(mesh);
      this.sparks3D.push({
        mesh,
        vx: Math.cos(a) * spd,
        vy: 150 + Math.random() * 250,
        vz: Math.sin(a) * spd,
        life: 360 + Math.random() * 240,
        maxLife: 600,
      });
    }
  }

  private spawnFloatingText(
    x: number,
    z: number,
    msg: string,
    color: string,
    fontSize = 12,
    durationMs = 520
  ): void {
    const recent = this.floatingTexts.filter(
      (ft) => Math.hypot(ft.x - x, ft.z - z) < 55 && ft.life > ft.maxLife * 0.5
    );
    if (recent.length >= 2) return;
    if (this.floatingTexts.length > 36) this.floatingTexts.shift();
    const sideDir = recent.length % 2 === 0 ? -1 : 1;
    const sideOffset = sideDir * (30 + Math.random() * 18);
    this.floatingTexts.push({
      x: x + sideOffset,
      y: 48 + recent.length * 12,
      z,
      vy: 34,
      msg,
      color,
      fontSize: Math.max(7, Math.round(fontSize * 0.65)),
      life: durationMs,
      maxLife: durationMs,
    });
  }

  private isNearCamera(x: number, y: number): boolean {
    return Math.hypot(x - this.camX, y - this.camZ) < 1200 / Math.max(0.35, this.currentZoom);
  }

  // === COMBAT ACTIONS (DUAL-WEAPON SWAP & UNARMED SUPPORT) ===
  private swapWeapon = (f: Fighter, triggerSlash = false, angle?: number): void => {
    if (!f.alive || f.weaponSwapCooldown > 0) return;
    const prevSlot = f.weapons[f.activeWeaponIdx];
    const otherIdx: 0 | 1 = f.activeWeaponIdx === 0 ? 1 : 0;
    const otherSlot = f.weapons[otherIdx];
    if (!otherSlot) return;

    f.activeWeaponIdx = otherIdx;
    f.weaponRarity = otherSlot.rarity;
    f.weaponSwapCooldown = WEAPON_SWAP_COOLDOWN_MS;
    const wCfg = CLASS_CONFIGS[otherSlot.classId];
    const prevName = prevSlot ? CLASS_CONFIGS[prevSlot.classId].weaponName : 'Tay Trắng';

    if (this.isNearCamera(f.x, f.y)) {
      this.spawnRing3D(f.x, f.y, 84, wCfg.color, 260);
      this.spawnFloatingText(f.x, f.y, `ĐỔI: ${wCfg.weaponName}!`, wCfg.accentHex, 13, 520);
      soundFX.playDash();
    }
    if (this.isFocusedCombat(f.id)) {
      tiktokCaster.trigger('weapon_swap', {
        name: f.name,
        weaponName: wCfg.weaponName,
        prevWeaponName: prevName,
        location: f.locationName,
      });
    }
    if (triggerSlash && !f.attack && f.staggerTimer <= 0) {
      this.startAttack(f, 'light', angle ?? f.facing);
    }
  };

  private spawnPrismaticParryBurst(x: number, y: number): void {
    const rainbow = [0xfef08a, 0x38bdf8, 0xf43f5e, 0xc026d3, 0x10b981];
    rainbow.forEach((col, idx) => {
      this.spawnRing3D(x, y, 88 + idx * 20, col, 280 + idx * 45);
    });
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(18, 28, 240, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    pillar.position.set(x, 120, y);
    this.fxGroup.add(pillar);
    this.afterimages3D.push({ mesh: pillar, life: 340, maxLife: 340 });
  }

  private startAttack = (f: Fighter, kind: AttackKind, angle: number): void => {
    if (!f.alive || f.staggerTimer > 0 || f.dashTimer > 0 || f.attack !== null) return;
    const activeSlot = f.weapons[f.activeWeaponIdx];
    const weaponClassId: FighterClassId | 'unarmed' = activeSlot ? activeSlot.classId : 'unarmed';
    const cfg = activeSlot ? CLASS_CONFIGS[activeSlot.classId] : CLASS_CONFIGS[f.classId];
    if (kind === 'special' && (f.specialCooldown > 0 || !activeSlot)) kind = 'heavy';

    f.healTimer = 0;
    f.facing = angle;

    const rarityMult = activeSlot ? RARITY_CONFIGS[activeSlot.rarity].damageMult : 1.0;
    let startup = activeSlot ? cfg.lightStartup : UNARMED_CONFIG.startupMs;
    let active = activeSlot ? cfg.lightActive : UNARMED_CONFIG.activeMs;
    let recovery = activeSlot ? cfg.lightRecovery : UNARMED_CONFIG.recoveryMs;
    let damage = (activeSlot ? cfg.lightDamage : UNARMED_CONFIG.lightDamage) * rarityMult;
    let range = activeSlot ? cfg.range : UNARMED_CONFIG.range;
    let arcRad = activeSlot ? cfg.arcRad : UNARMED_CONFIG.arcRad;
    let hyperArmor = false;
    let knockUp = false;
    let pierceArmor = weaponClassId === 'spear' || weaponClassId === 'archer';

    if (kind === 'light') {
      f.comboStep = (f.comboStep % 8) + 1; // Rapid 6-8 hit combo chains!
      f.comboResetTimer = 1550;
      if ((f.comboStep === 4 || f.comboStep === 8) && !cfg.isRanged) {
        damage *= 1.38;
        knockUp = true;
      }
    } else if (kind === 'heavy') {
      startup = activeSlot ? cfg.heavyStartup : UNARMED_CONFIG.startupMs * 1.4;
      active = activeSlot ? cfg.heavyActive : UNARMED_CONFIG.activeMs * 1.2;
      recovery = activeSlot ? cfg.heavyRecovery : UNARMED_CONFIG.recoveryMs * 1.3;
      damage = (activeSlot ? cfg.heavyDamage : UNARMED_CONFIG.heavyDamage) * rarityMult;
      range = range * 1.1;
      hyperArmor = Boolean(activeSlot && cfg.hyperArmorOnHeavy);
      knockUp = weaponClassId === 'sword' || weaponClassId === 'greatsword';
      pierceArmor = weaponClassId === 'spear' || weaponClassId === 'greatsword' || weaponClassId === 'archer';
      f.comboStep = Math.min(8, f.comboStep + 1);
      f.comboResetTimer = 1550;
    } else if (kind === 'special' && activeSlot) {
      startup = cfg.specialStartup;
      active = cfg.specialActive;
      recovery = cfg.specialRecovery;
      damage = cfg.specialDamage * rarityMult;
      f.specialCooldown = cfg.specialCooldown;

      if (weaponClassId === 'greatsword') {
        arcRad = Math.PI * 2;
        range = cfg.range * 1.3;
        hyperArmor = true;
        knockUp = true;
      } else if (weaponClassId === 'spear') {
        range = cfg.range * 1.36;
        pierceArmor = true;
      } else if (weaponClassId === 'sword' || weaponClassId === 'assassin') {
        f.vx = Math.cos(angle) * 460;
        f.vy = Math.sin(angle) * 460;
        knockUp = weaponClassId === 'sword';
        if (weaponClassId === 'assassin' && this.isNearCamera(f.x, f.y)) {
          this.spawnAfterimages3D(f, angle);
        }
      } else if (weaponClassId === 'tangmen') {
        const trapId = this.entitySeq++;
        this.traps.push({
          id: trapId,
          ownerId: f.id,
          x: f.x,
          y: f.y,
          radius: 64,
          damage: Math.round(damage),
          life: 12000,
          armedTimer: 320,
        });
        const tMesh = new THREE.Mesh(
          new THREE.CylinderGeometry(18, 22, 6, 12),
          new THREE.MeshBasicMaterial({ color: 0xa855f7, transparent: true, opacity: 0.78 })
        );
        tMesh.position.set(f.x, 3, f.y);
        this.fxGroup.add(tMesh);
        this.trapMeshes.set(trapId, tMesh);

        f.dashTimer = DASH_DURATION_MS;
        f.dashVx = -Math.cos(angle) * 660;
        f.dashVy = -Math.sin(angle) * 660;
        if (this.isNearCamera(f.x, f.y)) {
          this.spawnRing3D(f.x, f.y, 85, 0xa855f7, 380);
          this.spawnRing3D(f.x, f.y, 65, 0x22c55e, 340);
          this.spawnFloatingText(f.x, f.y, 'BẪY KHÓI ĐỘC!', '#c084fc', 13);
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
      weaponClassId,
    };

    if (!activeSlot || !cfg.isRanged) {
      f.vx = Math.cos(angle) * 95;
      f.vy = Math.sin(angle) * 95;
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
      this.spawnFloatingText(f.x, f.y, `★ ${ult.name}`, ult.hex, 14, 720);
      soundFX.playParry();
      this.cameraShakeTimer = 320;
      this.ultDarkenTimer = 950;

      // Cột Sáng Thiên Địa & Pháp Trận Bát Quái Khổng Lồ (240px) xoay rực rỡ trên mặt đất!
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(22, 48, 460, 16, 1, true),
        new THREE.MeshBasicMaterial({
          color: ult.color,
          transparent: true,
          opacity: 0.78,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      pillar.position.set(f.x, 230, f.y);
      this.fxGroup.add(pillar);
      this.slashes3D.push({ mesh: pillar, life: 480, maxLife: 480 });

      const formation = new THREE.Mesh(
        new THREE.RingGeometry(150, 240, 8),
        new THREE.MeshBasicMaterial({
          color: ult.color,
          transparent: true,
          opacity: 0.94,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      formation.rotation.x = -Math.PI / 2;
      formation.position.set(f.x, 4.5, f.y);
      formation.userData.spinZ = 2.6;
      this.fxGroup.add(formation);
      this.slashes3D.push({ mesh: formation, life: 720, maxLife: 720 });

      const innerFormation = new THREE.Mesh(
        new THREE.RingGeometry(75, 130, 6),
        new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.88,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      innerFormation.rotation.x = -Math.PI / 2;
      innerFormation.position.set(f.x, 5.2, f.y);
      innerFormation.userData.spinZ = -3.8;
      this.fxGroup.add(innerFormation);
      this.slashes3D.push({ mesh: innerFormation, life: 680, maxLife: 680 });
    }
    if (this.isFocusedCombat(f.id)) {
      this.hitStopTimer = 30; // 30ms Hit-stop cực kỳ uy lực!
      tiktokCaster.trigger('ultimate', { name: f.name, ult: ult.name, location: f.locationName });
    }
    this.spawnRing3D(f.x, f.y, 185, ult.color, 420);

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
          new THREE.LineBasicMaterial({ color: 0xd946ef, linewidth: 3 })
        );
        this.fxGroup.add(line);
        this.lightnings3D.push({ line, life: 420, maxLife: 420 });

        // Jagged Sky Lightning Bolt striking down from clouds (y=420 -> y=12)!
        const skyPts = [
          new THREE.Vector3(t.x + (Math.random() - 0.5) * 40, 420, t.y + (Math.random() - 0.5) * 40),
          new THREE.Vector3(t.x + (Math.random() - 0.5) * 55, 290, t.y + (Math.random() - 0.5) * 55),
          new THREE.Vector3(t.x + (Math.random() - 0.5) * 45, 160, t.y + (Math.random() - 0.5) * 45),
          new THREE.Vector3(t.x, 14, t.y),
        ];
        const skyBolt = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(skyPts),
          new THREE.LineBasicMaterial({ color: 0xf0abfc })
        );
        this.fxGroup.add(skyBolt);
        this.lightnings3D.push({ line: skyBolt, life: 460, maxLife: 460 });
        this.spawnRing3D(t.x, t.y, 92, 0xc026d3, 360);
        this.spawnAfterimages3D(f, angle);
        prevX = t.x;
        prevY = t.y;
        this.applyDirectDamage(f, t, 120, true, true);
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
      const rainbow = [0xf43f5e, 0xf97316, 0xfacc15, 0x10b981, 0x38bdf8, 0xa855f7];
      for (let i = 0; i < 14; i++) {
        const spread = -0.66 + (i / 13) * 1.32;
        this.spawnProjectile(
          f,
          angle + spread,
          840,
          76,
          rainbow[i % rainbow.length],
          'ult_arrow',
          true,
          false
        );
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

    const projGroup = new THREE.Group();
    if (kind === 'shuriken') {
      // Quạt Ám Khí phát quang xoay tít + viền ánh sáng
      const fanBlade = new THREE.Mesh(
        new THREE.CylinderGeometry(11, 2, 1.5, 8, 1, false, -0.9, 1.8),
        new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })
      );
      projGroup.add(fanBlade);
      const glowHalo = new THREE.Mesh(
        new THREE.RingGeometry(8, 13, 14),
        new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.75,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      glowHalo.rotation.x = Math.PI / 2;
      projGroup.add(glowHalo);
    } else {
      // Mũi tên ánh sáng kéo theo đuôi sao chổi rực rỡ (Comet Arrow)!
      const tip = new THREE.Mesh(
        new THREE.ConeGeometry(3.2, 12, 5),
        new THREE.MeshBasicMaterial({ color: 0xffffff })
      );
      tip.rotation.x = Math.PI / 2;
      tip.position.z = 12;
      projGroup.add(tip);

      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(1.1, 1.1, 22, 6),
        new THREE.MeshBasicMaterial({ color })
      );
      shaft.rotation.x = Math.PI / 2;
      projGroup.add(shaft);

      const cometTail = new THREE.Mesh(
        new THREE.ConeGeometry(6.2, 52, 8),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      cometTail.rotation.x = -Math.PI / 2;
      cometTail.position.z = -24;
      projGroup.add(cometTail);
    }

    projGroup.position.set(px, 30, py);
    projGroup.rotation.y = Math.PI / 2 - angle;
    projGroup.traverse((c) => {
      c.renderOrder = 26;
    });
    this.fxGroup.add(projGroup);
    this.projMeshes.set(id, projGroup);
    if (this.isNearCamera(px, py)) {
      this.nebulaFx.emitWeaponBurst(owner.classId, px, py, angle, kind === 'ult_arrow');
    }
  }

  private triggerParry = (f: Fighter): void => {
    if (
      !f.alive ||
      f.staggerTimer > 0 ||
      f.parryCooldown > 0 ||
      f.parryWindowTimer > 0 ||
      f.attack !== null
    ) {
      return;
    }
    f.healTimer = 0;
    f.parryWindowTimer = PARRY_WINDOW_MS;
    f.parryTriggeredHit = false;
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
    f.dashVx = Math.cos(angle) * DASH_SPEED;
    f.dashVy = Math.sin(angle) * DASH_SPEED;
    if (this.isNearCamera(f.x, f.y)) {
      this.spawnAfterimages3D(f, angle);
      soundFX.playDash();
    }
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

    const frameStart = performance.now();
    const delta = Math.min(now - this.lastFrameTime, 50);
    this.lastFrameTime = now;

    if (this.hitStopTimer > 0) {
      // 40ms Dramatic Hit-Stop freeze on Perfect Parry / Reflect!
      this.hitStopTimer = Math.max(0, this.hitStopTimer - delta);
    } else {
      const steps = this.speedMultiplier;
      const stepMs = (delta * this.speedMultiplier) / steps;
      for (let s = 0; s < steps; s++) {
        this.stepSimulation(stepMs);
      }
    }

    this.updateCamera(delta);
    this.update3DVisuals(delta, now * 0.001);
    this.vfx.render();
    this.render2DOverlay();

    autoDebug.recordFrame(
      performance.now() - frameStart,
      this.renderer.info.render.calls,
      'sim+mixers+render'
    );

    this.hudEmitTimer += delta;
    if (this.hudEmitTimer >= 100) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }
  };

  private stepSimulation(dtMs: number): void {
    const dtSec = dtMs / 1000;
    this.matchTimeSec += dtSec;

    // 1. BATTLE ROYALE STORM: 0:00 - 1:00 Bo #1 covers 100% map (8000px, NO SHRINK!); shrinks after 60s!
    if (this.matchTimeSec >= 60) {
      if (this.stormPhase === 1 && this.stormZones[0] && this.stormZones[0].targetRadius > 4500) {
        this.stormZones[0].targetX = this.finalStormX;
        this.stormZones[0].targetY = this.finalStormY;
        this.stormZones[0].targetRadius = 4500;
        tiktokCaster.trigger('storm', { phase: 1 });
      }
      this.stormTimer += dtSec;
      if (this.stormTimer >= 60 && this.stormPhase < 5) {
        this.stormTimer = 0;
        this.stormPhase++;
        if (this.stormPhase === 2) {
          const z1x = 3400 + Math.random() * 2400;
          const z1y = 3000 + Math.random() * 2200;
          const z2x = 10400 + Math.random() * 2600;
          const z2y = 3000 + Math.random() * 2200;
          this.stormZones = [
            {
              id: 1,
              x: this.stormZones[0]?.x ?? MAP_SIZE / 2,
              y: this.stormZones[0]?.y ?? MAP_SIZE / 2,
              radius: this.stormZones[0]?.radius ?? 4500,
              targetX: this.finalStormX,
              targetY: this.finalStormY,
              targetRadius: 3100,
            },
            { id: 2, x: z1x, y: z1y, radius: 3400, targetX: z1x, targetY: z1y, targetRadius: 2400 },
            { id: 3, x: z2x, y: z2y, radius: 3400, targetX: z2x, targetY: z2y, targetRadius: 2400 },
          ];
        } else if (this.stormPhase === 3) {
          for (const z of this.stormZones) {
            z.targetX = this.finalStormX;
            z.targetY = this.finalStormY;
            z.targetRadius = 1850;
          }
        } else if (this.stormPhase === 4) {
          const lead = this.stormZones[0];
          this.stormZones = [
            {
              id: 1,
              x: lead ? lead.x : this.finalStormX,
              y: lead ? lead.y : this.finalStormY,
              radius: lead ? Math.max(lead.radius, 1800) : 1850,
              targetX: this.finalStormX,
              targetY: this.finalStormY,
              targetRadius: 850,
            },
          ];
        } else if (this.stormPhase === 5 && this.stormZones[0]) {
          this.stormZones[0].targetX = this.finalStormX;
          this.stormZones[0].targetY = this.finalStormY;
          this.stormZones[0].targetRadius = 240;
        }
        tiktokCaster.trigger('storm', { phase: this.stormPhase });
      }

      for (const z of this.stormZones) {
        if (z.radius > z.targetRadius) {
          z.radius = Math.max(z.targetRadius, z.radius - 42 * dtSec);
        }
        z.x += (z.targetX - z.x) * 0.2 * dtSec;
        z.y += (z.targetY - z.y) * 0.2 * dtSec;
      }
    }

    // 1B. Continuous Context-Aware Narration every ~4.6s (tracks focusedBot OR Free Camera viewport center!)
    this.ambientCasterTimer += dtMs;
    if (this.ambientCasterTimer >= 4600) {
      this.ambientCasterTimer = 0;
      const foc =
        this.cameraMode === 'free'
          ? this.getViewportCenterFighter()
          : this.fighters.find((f) => f.id === this.focusedBotId && f.alive) ??
            this.getViewportCenterFighter();
      if (foc) {
        const opp = foc.aiTargetId
          ? this.fighters.find((o) => o.id === foc.aiTargetId && o.alive)
          : null;
        if (!foc.weapons[0] && !foc.weapons[1] && !opp) {
          tiktokCaster.trigger('loot_unarmed', {
            name: foc.name,
            location: foc.locationName,
          });
        } else {
          tiktokCaster.trigger('ambient_action', {
            fighterId: foc.id,
            opponentId: opp?.id,
            name: foc.name,
            opponent: opp?.name,
            location: foc.locationName,
            intention: foc.aiIntention,
            hpRatio: foc.hp / foc.maxHp,
            oppHpRatio: opp ? opp.hp / opp.maxHp : 1,
          });
        }
      }
    }

    // 2. Player Movement & 1v1 Duel Lock Sync (max 550px, auto-unlock after 4s no damage!)
    let currentAliveCount = 0;
    for (const f of this.fighters) {
      if (f.alive) currentAliveCount++;
    }
    const freeForAll = this.stormPhase >= 5 && currentAliveCount < 5;
    for (const f of this.fighters) {
      if (!f.alive) continue;
      if (freeForAll) {
        f.inDuelWith = null;
        f.isDueling = false;
        f.noDamageTimer = 0;
      } else if (f.inDuelWith !== null) {
        f.noDamageTimer += dtMs;
        const partner = this.fighters.find((p) => p.id === f.inDuelWith && p.alive);
        const dist = partner ? Math.hypot(f.x - partner.x, f.y - partner.y) : Infinity;
        if (!partner || partner.inDuelWith !== f.id || dist > 550 || f.noDamageTimer >= 4000) {
          if (partner && partner.inDuelWith === f.id) {
            partner.inDuelWith = null;
            partner.isDueling = false;
            partner.noDamageTimer = 0;
          }
          f.inDuelWith = null;
          f.isDueling = false;
          f.noDamageTimer = 0;
        } else {
          f.isDueling = true;
        }
      } else {
        f.isDueling = false;
        f.noDamageTimer = 0;
      }
    }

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
      lootDrops: this.lootDrops,
      scrolls: this.scrolls,
      projectiles: this.projectiles,
      bushes: this.bushes,
      stormZones: this.stormZones,
      bridges: this.bridges,
      matchTimeSec: this.matchTimeSec,
      stormPhase: this.stormPhase,
      aliveCount: currentAliveCount,
    };
    const aiActions: AIActions = {
      startAttack: this.startAttack,
      triggerParry: this.triggerParry,
      triggerDash: this.triggerDash,
      triggerEscape: this.triggerEscape,
      startHeal: this.startHeal,
      triggerUltimate: this.triggerUltimate,
      swapWeapon: this.swapWeapon,
      onBushChase: (bot) => {
        if (this.isFocusedCombat(bot.id)) {
          tiktokCaster.trigger('bush_chase', { name: bot.name, location: bot.locationName });
        }
      },
    };

    let aliveCount = 0;
    let lastAlive: Fighter | null = null;

    for (let i = 0; i < this.fighters.length; i++) {
      const f = this.fighters[i];
      if (!f.alive) continue;
      aliveCount++;
      lastAlive = f;

      if (f.parryWindowTimer > 0) {
        f.parryWindowTimer = Math.max(0, f.parryWindowTimer - dtMs);
        if (f.parryWindowTimer === 0 && !f.parryTriggeredHit) {
          f.parryCooldown = PARRY_COOLDOWN_MS;
          f.staggerTimer = Math.max(f.staggerTimer, PARRY_MISS_STUMBLE_MS);
          f.dodgeChain = 0;
          if (this.isNearCamera(f.x, f.y)) {
            this.spawnFloatingText(f.x, f.y, 'Hụt nhịp!', '#94a3b8', 11, 450);
          }
        }
      }
      if (f.parryCooldown > 0) f.parryCooldown = Math.max(0, f.parryCooldown - dtMs);
      if (f.staggerTimer > 0) f.staggerTimer = Math.max(0, f.staggerTimer - dtMs);
      if (f.dashCooldown > 0) f.dashCooldown = Math.max(0, f.dashCooldown - dtMs);
      if (f.specialCooldown > 0) f.specialCooldown = Math.max(0, f.specialCooldown - dtMs);
      if (f.escapeCooldown > 0) f.escapeCooldown = Math.max(0, f.escapeCooldown - dtMs);
      if (f.ultimateCooldown > 0) f.ultimateCooldown = Math.max(0, f.ultimateCooldown - dtMs);
      if (f.weaponSwapCooldown > 0) f.weaponSwapCooldown = Math.max(0, f.weaponSwapCooldown - dtMs);
      if (f.invulnerableTimer > 0) f.invulnerableTimer = Math.max(0, f.invulnerableTimer - dtMs);
      if (f.poisonSlowTimer > 0) f.poisonSlowTimer = Math.max(0, f.poisonSlowTimer - dtMs);
      if (f.hitFlashTimer > 0) f.hitFlashTimer = Math.max(0, f.hitFlashTimer - dtMs);
      if (f.parryFlashTimer > 0) f.parryFlashTimer = Math.max(0, f.parryFlashTimer - dtMs);
      if (f.aggroMemoryTimer > 0) f.aggroMemoryTimer = Math.max(0, f.aggroMemoryTimer - dtMs);
      if (f.comboResetTimer > 0) {
        f.comboResetTimer -= dtMs;
        if (f.comboResetTimer <= 0) f.comboStep = 0;
      }

      f.lastActionIntensity = Math.max(0, f.lastActionIntensity - dtSec * 12);
      if (f.dashTimer <= 0 && !f.attack) {
        f.stamina = Math.min(f.maxStamina, f.stamina + 30 * dtSec);
      }

      // Multi-Zone Storm Safety: safe if inside ANY active storm zone!
      let insideSafe = false;
      for (let zIdx = 0; zIdx < this.stormZones.length; zIdx++) {
        const z = this.stormZones[zIdx];
        if (Math.hypot(f.x - z.x, f.y - z.y) <= z.radius) {
          insideSafe = true;
          break;
        }
      }
      f.corroded = !insideSafe;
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
        f.walkPhase += dtSec * 16;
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

      f.x = clamp(f.x, 48, MAP_SIZE - 48);
      f.y = clamp(f.y, 48, MAP_SIZE - 48);

      // Wall Sliding along River Banks (guides bot smoothly toward bridges instead of stalling!)
      const riverHit = resolveRiverCollision(f.x, f.y, f.radius, this.riverSegments, this.bridges);
      if (riverHit.blocked) {
        f.x += riverHit.pushX;
        f.y += riverHit.pushY;
        const pLen = Math.hypot(riverHit.pushX, riverHit.pushY);
        if (pLen > 0.001) {
          const nx = riverHit.pushX / pLen;
          const ny = riverHit.pushY / pLen;
          const dot = f.vx * nx + f.vy * ny;
          if (dot < 0) {
            const slideVx = f.vx - dot * nx;
            const slideVy = f.vy - dot * ny;
            f.x += slideVx * dtSec * 0.85;
            f.y += slideVy * dtSec * 0.85;
          }
        }
      }

      // Smooth Wall Sliding around Obstacles (House Walls, Mountains, Pillars, Trees)
      for (const obs of this.obstacles) {
        const dx = f.x - obs.x;
        const dy = f.y - obs.y;
        const minDist = f.radius + obs.radius;
        const d2 = dx * dx + dy * dy;
        if (d2 < minDist * minDist && d2 > 0.001) {
          const d = Math.sqrt(d2);
          const nx = dx / d;
          const ny = dy / d;
          const push = minDist - d;
          f.x += nx * push;
          f.y += ny * push;
          const dot = f.vx * nx + f.vy * ny;
          if (dot < 0) {
            const slideVx = f.vx - dot * nx;
            const slideVy = f.vy - dot * ny;
            f.x += slideVx * dtSec * 0.65;
            f.y += slideVy * dtSec * 0.65;
          }
        }
      }

      // Update live terrain zone name for HUD & AI Caster
      f.locationName = getLocationName(f.x, f.y, this.bridges);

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
          if (this.isFocusedCombat(f.id)) {
            tiktokCaster.trigger('loot_epic', { name: f.name, item: `Bí Kíp ${ultCfg.name}` });
          }
        }
      }

      if (f.attack) this.updateFighterAttack(f, dtMs);
    }

    this.updateLootDrops(dtMs);
    this.updateProjectiles(dtMs);
    this.updateTraps(dtMs);
    this.updateSkySwords(dtMs);

    // Fighter separation — minimum 140px spacing so solo fighters NEVER stack or clip together!
    for (let i = 0; i < this.fighters.length; i++) {
      const a = this.fighters[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < this.fighters.length; j++) {
        const b = this.fighters[j];
        if (!b.alive) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const minDist = Math.max(MIN_SOLO_SEPARATION_PX, a.radius + b.radius);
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
      tiktokCaster.trigger('winner', { name: lastAlive.name, count: lastAlive.kills }, true);
      this.emitHud();
    }
  }

  private handlePlayerMove(player: Fighter): void {
    const cfg = CLASS_CONFIGS[player.classId];
    const moveSpd =
      cfg.moveSpeed * (player.poisonSlowTimer > 0 ? 0.65 : 1) * (player.speedBoots ? 1.18 : 1);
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

  private updateLootDrops(dtMs: number): void {
    const dtSec = dtMs / 1000;
    for (let i = 0; i < this.lootDrops.length; i++) {
      const drop = this.lootDrops[i];
      if (drop.picked) continue;
      if (drop.spawnLockTimer > 0) {
        drop.spawnLockTimer = Math.max(0, drop.spawnLockTimer - dtMs);
        continue;
      }

      // Magnet pull toward nearest alive fighter within 125px!
      let target: Fighter | null = null;
      let bestD2 = 125 * 125;
      for (let j = 0; j < this.fighters.length; j++) {
        const f = this.fighters[j];
        if (!f.alive) continue;
        const d2 = (f.x - drop.x) ** 2 + (f.y - drop.y) ** 2;
        if (d2 < bestD2) {
          bestD2 = d2;
          target = f;
        }
      }

      if (target) {
        drop.magnetTargetId = target.id;
        const ang = Math.atan2(target.y - drop.y, target.x - drop.x);
        const pullSpd = 680 * dtSec;
        drop.x += Math.cos(ang) * pullSpd;
        drop.y += Math.sin(ang) * pullSpd;
        const mesh = this.lootDropMeshes.get(drop.id);
        if (mesh) mesh.position.set(drop.x, 0, drop.y);

        if (bestD2 < 42 * 42) {
          this.collectLootDrop(target, drop);
        }
      }
    }
  }

  private collectLootDrop(f: Fighter, drop: LootDrop): void {
    drop.picked = true;
    const mesh = this.lootDropMeshes.get(drop.id);
    if (mesh) {
      this.worldGroup.remove(mesh);
      this.lootDropMeshes.delete(drop.id);
    }

    const rCfg = RARITY_CONFIGS[drop.rarity];
    if (drop.kind === 'weapon' && drop.weaponClass) {
      if (!f.weapons[0]) {
        f.weapons[0] = { classId: drop.weaponClass, rarity: drop.rarity };
        f.activeWeaponIdx = 0;
        f.weaponRarity = drop.rarity;
      } else if (!f.weapons[1]) {
        f.weapons[1] = { classId: drop.weaponClass, rarity: drop.rarity };
      } else {
        const t0 = RARITY_CONFIGS[f.weapons[0].rarity].tier;
        const t1 = RARITY_CONFIGS[f.weapons[1].rarity].tier;
        const idx: 0 | 1 = t0 <= t1 ? 0 : 1;
        if (rCfg.tier > Math.min(t0, t1)) {
          f.weapons[idx] = { classId: drop.weaponClass, rarity: drop.rarity };
          if (f.activeWeaponIdx === idx) f.weaponRarity = drop.rarity;
        }
      }
    } else if (drop.kind === 'armor') {
      if (rCfg.tier >= RARITY_CONFIGS[f.armorRarity].tier || f.armor === 0) {
        f.armorRarity = drop.rarity;
        f.maxArmor = rCfg.armorBonus;
        f.armor = rCfg.armorBonus;
      }
    } else if (drop.kind === 'scroll' && drop.ultimateId) {
      f.ultimateId = drop.ultimateId;
      f.ultimateCooldown = 0;
    } else if (drop.kind === 'potion') {
      f.potions = Math.min(3, f.potions + 1);
    } else if (drop.kind === 'boots') {
      f.speedBoots = true;
    } else if (drop.kind === 'gem') {
      f.passiveGem = true;
    }

    if (this.isNearCamera(f.x, f.y)) {
      this.spawnRing3D(f.x, f.y, 58, rCfg.color, 260);
      this.spawnFloatingText(f.x, f.y, `+ ${drop.label}`, rCfg.hex, 13, 550);
      soundFX.playDash();
    }
    if (this.isFocusedCombat(f.id) && (drop.rarity === 'legendary' || drop.rarity === 'mythic' || drop.kind === 'scroll')) {
      tiktokCaster.trigger('loot_epic', { name: f.name, item: drop.label, location: f.locationName });
    }
  }

  private openChest(f: Fighter, chest: LootChest): void {
    chest.opened = true;
    const mesh = this.chestMeshes.get(chest.id);
    if (mesh) mesh.visible = false;

    // Pop out a bonus glowing 3D LootDrop nearby so the ground has visible spinning items!
    const popAng = Math.random() * Math.PI * 2;
    const px = clamp(chest.x + Math.cos(popAng) * 75, 100, MAP_SIZE - 100);
    const py = clamp(chest.y + Math.sin(popAng) * 75, 100, MAP_SIZE - 100);
    if (Math.random() < 0.65) {
      const bonusKind: LootDrop['kind'] =
        chest.lootKind === 'weapon' ? 'armor' : chest.lootKind === 'armor' ? 'potion' : 'weapon';
      const bonusWep = bonusKind === 'weapon' ? CLASS_LIST[Math.floor(Math.random() * CLASS_LIST.length)] : undefined;
      this.spawnLootDrop(px, py, bonusKind, chest.rarity, bonusWep, undefined, 450);
    }

    const rCfg = RARITY_CONFIGS[chest.rarity];
    if (chest.lootKind === 'scroll') {
      const ultId = ULTIMATE_LIST[Math.floor(Math.random() * ULTIMATE_LIST.length)];
      f.ultimateId = ultId;
      f.ultimateCooldown = 0;
      const uCfg = ULTIMATE_CONFIGS[ultId];
      if (this.isNearCamera(f.x, f.y)) {
        this.spawnFloatingText(f.x, f.y, `Bí Kíp: ${uCfg.shortName}`, uCfg.hex, 12, 550);
      }
      if (this.isFocusedCombat(f.id)) {
        tiktokCaster.trigger('loot_epic', { name: f.name, item: `Bí Kíp ${uCfg.name}` });
      }
    } else if (chest.lootKind === 'boots') {
      f.speedBoots = true;
      if (this.isNearCamera(f.x, f.y)) {
        this.spawnFloatingText(f.x, f.y, 'Giày Tốc +18%', '#38bdf8', 11, 500);
      }
    } else if (chest.lootKind === 'gem') {
      f.passiveGem = true;
      if (this.isNearCamera(f.x, f.y)) {
        this.spawnFloatingText(f.x, f.y, 'Ngọc Nội Tại +15%', '#f472b6', 11, 500);
      }
    } else if (chest.lootKind === 'weapon') {
      // Pick weapon class: first slot prefers hero's native class; second slot prefers complementary (ranged <-> melee)!
      let wClass: FighterClassId;
      if (!f.weapons[0]) {
        wClass = f.classId;
        f.weapons[0] = { classId: wClass, rarity: chest.rarity };
        f.activeWeaponIdx = 0;
        f.weaponRarity = chest.rarity;
      } else if (!f.weapons[1]) {
        const slot0Ranged = CLASS_CONFIGS[f.weapons[0].classId].isRanged;
        const pool = CLASS_LIST.filter((c) => CLASS_CONFIGS[c].isRanged !== slot0Ranged);
        wClass = pool[Math.floor(Math.random() * pool.length)];
        f.weapons[1] = { classId: wClass, rarity: chest.rarity };
      } else {
        // Upgrade whichever slot has lower tier!
        const t0 = RARITY_CONFIGS[f.weapons[0].rarity].tier;
        const t1 = RARITY_CONFIGS[f.weapons[1].rarity].tier;
        const upgradeIdx: 0 | 1 = t0 <= t1 ? 0 : 1;
        const curTier = Math.min(t0, t1);
        if (rCfg.tier > curTier) {
          wClass = f.weapons[upgradeIdx]!.classId;
          f.weapons[upgradeIdx] = { classId: wClass, rarity: chest.rarity };
          if (f.activeWeaponIdx === upgradeIdx) f.weaponRarity = chest.rarity;
        } else {
          return;
        }
      }

      const wName = CLASS_CONFIGS[wClass].weaponName;
      if (this.isNearCamera(f.x, f.y)) {
        this.spawnFloatingText(f.x, f.y, `${wName} ${rCfg.name}`, rCfg.hex, 12, 540);
      }
      if (this.isFocusedCombat(f.id) && (chest.rarity === 'legendary' || chest.rarity === 'mythic')) {
        tiktokCaster.trigger('loot_epic', {
          name: f.name,
          item: `${wName} ${rCfg.name}`,
          location: f.locationName,
        });
      }
    } else if (chest.lootKind === 'armor') {
      if (rCfg.tier >= RARITY_CONFIGS[f.armorRarity].tier || f.armor === 0) {
        f.armorRarity = chest.rarity;
        f.maxArmor = rCfg.armorBonus;
        f.armor = rCfg.armorBonus;
        if (this.isNearCamera(f.x, f.y)) {
          this.spawnFloatingText(f.x, f.y, `Giáp ${rCfg.name}`, rCfg.hex, 11, 500);
        }
        if (this.isFocusedCombat(f.id) && (chest.rarity === 'legendary' || chest.rarity === 'mythic')) {
          tiktokCaster.trigger('loot_epic', {
            name: f.name,
            item: `Giáp ${rCfg.name}`,
            location: f.locationName,
          });
        }
      }
    } else {
      f.potions = Math.min(3, f.potions + 1);
      if (this.isNearCamera(f.x, f.y)) {
        this.spawnFloatingText(f.x, f.y, '+1 Bình Máu', '#34d399', 11, 500);
      }
    }
  }

  private updateFighterAttack(attacker: Fighter, dtMs: number): void {
    const atk = attacker.attack;
    if (!atk) return;
    atk.timer += dtMs;
    const wClass = atk.weaponClassId;
    const isRanged = wClass === 'archer' || wClass === 'tangmen';

    if (atk.phase === 'startup') {
      if (atk.timer >= atk.startupMs) {
        atk.phase = 'active';
        atk.timer = 0;
        if (isRanged) {
          if (wClass === 'archer') {
            const rainbow = [0x10b981, 0x38bdf8, 0xfacc15, 0xf43f5e, 0xa855f7];
            if (atk.kind === 'special') {
              for (let k = -2; k <= 2; k++) {
                this.spawnProjectile(
                  attacker,
                  atk.angle + k * 0.15,
                  790,
                  atk.damage,
                  rainbow[k + 2],
                  'arrow',
                  true,
                  false
                );
              }
            } else {
              this.spawnProjectile(
                attacker,
                atk.angle,
                atk.kind === 'heavy' ? 880 : 740,
                atk.damage,
                atk.kind === 'heavy' ? 0x10b981 : 0x38bdf8,
                'arrow',
                atk.kind === 'heavy',
                false
              );
            }
          } else if (wClass === 'tangmen') {
            for (let k = -1; k <= 1; k++) {
              this.spawnProjectile(
                attacker,
                atk.angle + k * 0.18,
                700,
                atk.damage,
                k === 0 ? 0xa855f7 : 0x22c55e,
                'shuriken',
                false,
                true
              );
            }
          }
          return;
        }

        // ANIME / TIÊN HIỆP CLASS-SPECIFIC MULTI-LAYER + THREE-NEBULA VFX!
        if (this.isNearCamera(attacker.x, attacker.y)) {
          this.nebulaFx.emitWeaponBurst(
            wClass === 'unarmed' ? attacker.classId : wClass,
            attacker.x,
            attacker.y,
            atk.angle,
            atk.kind !== 'light'
          );
          if (wClass === 'sword') {
            // Fiery Gold-Red Dual Crescent Sword-Qi!
            this.spawnSlash3D(attacker.x, attacker.y, atk.angle, atk.arcRad, atk.range, 0xff3b00);
            this.spawnSlash3D(attacker.x, attacker.y, atk.angle, atk.arcRad * 0.85, atk.range * 0.88, 0xfde047);
          } else if (wClass === 'assassin') {
            // Neon Purple Lightning Web + Slash!
            this.spawnSlash3D(attacker.x, attacker.y, atk.angle, atk.arcRad, atk.range, 0xc026d3);
            const endX = attacker.x + Math.cos(atk.angle) * atk.range;
            const endY = attacker.y + Math.sin(atk.angle) * atk.range;
            const pts = [
              new THREE.Vector3(attacker.x, 24, attacker.y),
              new THREE.Vector3((attacker.x + endX) / 2 + (Math.random() - 0.5) * 28, 30, (attacker.y + endY) / 2),
              new THREE.Vector3(endX, 24, endY),
            ];
            const line = new THREE.Line(
              new THREE.BufferGeometry().setFromPoints(pts),
              new THREE.LineBasicMaterial({ color: 0xe879f9 })
            );
            this.fxGroup.add(line);
            this.lightnings3D.push({ line, life: 220, maxLife: 220 });
          } else if (wClass === 'greatsword') {
            // Molten Lava Aura + Erupting Fire Pillar!
            this.spawnSlash3D(attacker.x, attacker.y, atk.angle, atk.arcRad, atk.range, 0xff4500);
            if (atk.kind !== 'light') {
              const fx = attacker.x + Math.cos(atk.angle) * (atk.range * 0.72);
              const fy = attacker.y + Math.sin(atk.angle) * (atk.range * 0.72);
              this.spawnRing3D(fx, fy, 92, 0xff4500, 340);
              this.spawnRing3D(fx, fy, 62, 0xfacc15, 280);
            }
          } else if (wClass === 'spear') {
            // Swirling 3D Ice-Dragon Spiral Thrust + Erupting 3D Ice Spikes Cluster!
            this.spawnSlash3D(attacker.x, attacker.y, atk.angle, atk.arcRad, atk.range, 0x0ea5e9);
            const tipX = attacker.x + Math.cos(atk.angle) * atk.range;
            const tipY = attacker.y + Math.sin(atk.angle) * atk.range;
            this.spawnRing3D(tipX, tipY, 72, 0x67e8f9, 300);

            // 3D Ice-Dragon Spiral Torus Rings along the thrust path
            const spiralMat = new THREE.MeshBasicMaterial({
              color: 0x38bdf8,
              transparent: true,
              opacity: 0.9,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            });
            for (let s = 1; s <= 3; s++) {
              const frac = s / 3.4;
              const rx = attacker.x + Math.cos(atk.angle) * (atk.range * frac);
              const ry = attacker.y + Math.sin(atk.angle) * (atk.range * frac);
              const spiral = new THREE.Mesh(
                new THREE.TorusGeometry(14 + s * 6, 2.6, 6, 16),
                spiralMat
              );
              spiral.position.set(rx, 30, ry);
              spiral.rotation.y = -atk.angle + Math.PI / 2;
              spiral.userData.spinZ = 8.0 * (s % 2 === 0 ? 1 : -1);
              this.fxGroup.add(spiral);
              this.slashes3D.push({ mesh: spiral, life: 300, maxLife: 300 });
            }

            // Cluster of 5 Erupting 3D Ice Spikes bursting from the ground!
            const iceMat = new THREE.MeshBasicMaterial({
              color: 0x67e8f9,
              transparent: true,
              opacity: 0.92,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            });
            for (let k = 0; k < 5; k++) {
              const a = (k / 5) * Math.PI * 2 + atk.angle;
              const dist = k === 0 ? 0 : 22 + (k % 2) * 14;
              const h = k === 0 ? 64 : 38 + (k % 3) * 10;
              const spike = new THREE.Mesh(new THREE.ConeGeometry(8.5, h, 5), iceMat);
              spike.position.set(tipX + Math.cos(a) * dist, h * 0.45, tipY + Math.sin(a) * dist);
              spike.rotation.z = k === 0 ? 0 : -Math.cos(a) * 0.25;
              spike.rotation.x = k === 0 ? 0 : Math.sin(a) * 0.25;
              this.fxGroup.add(spike);
              this.slashes3D.push({ mesh: spike, life: 420, maxLife: 420 });
            }
          } else if (wClass === 'monk') {
            // Cột sét vàng Hàng Ma Thiết Trượng!
            this.spawnSlash3D(attacker.x, attacker.y, atk.angle, atk.arcRad, atk.range, 0xfacc15);
            const sx = attacker.x + Math.cos(atk.angle) * (atk.range * 0.75);
            const sy = attacker.y + Math.sin(atk.angle) * (atk.range * 0.75);
            this.spawnRing3D(sx, sy, 88, 0xfacc15, 320);
            if (atk.kind !== 'light') {
              const bolt = new THREE.Mesh(
                new THREE.CylinderGeometry(8, 18, 220, 10, 1, true),
                new THREE.MeshBasicMaterial({
                  color: 0xfacc15,
                  transparent: true,
                  opacity: 0.78,
                  side: THREE.DoubleSide,
                  blending: THREE.AdditiveBlending,
                  depthWrite: false,
                })
              );
              bolt.position.set(sx, 110, sy);
              this.fxGroup.add(bolt);
              this.slashes3D.push({ mesh: bolt, life: 280, maxLife: 280 });
            }
          } else {
            // Unarmed Martial Fist Aura
            this.spawnSlash3D(attacker.x, attacker.y, atk.angle, atk.arcRad, atk.range, 0xf8fafc);
          }
        }
      }
      return;
    }

    if (atk.phase === 'active') {
      if (!isRanged) {
        const hitRange = Math.max(175, atk.range + FIGHTER_RADIUS);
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
            target.stamina = Math.min(target.maxStamina, target.stamina + 20);
            target.dashCooldown = 0;
            target.counterStrikeTimer = 700;
            if (this.isNearCamera(target.x, target.y)) {
              this.spawnAfterimages3D(target, target.facing);
              this.spawnRing3D(target.x, target.y, 75, 0xfacc15, 240);
              this.spawnFloatingText(target.x, target.y, 'NÉ CHUẨN!', '#facc15', 12);
            }
            continue;
          }

          const isSimultaneousClash =
            target.attack !== null &&
            target.attack.phase === 'active' &&
            target.attack.weaponClassId !== 'archer' &&
            target.attack.weaponClassId !== 'tangmen' &&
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
    // PERFECT TIMING = INSTANT 0s COOLDOWN RESET!
    defender.parryWindowTimer = 0;
    defender.parryTriggeredHit = true;
    defender.parryCooldown = 0;
    defender.parries++;
    defender.dodgeChain++;
    defender.parryFlashTimer = 260;
    defender.stamina = Math.min(defender.maxStamina, defender.stamina + 48);
    defender.hp = Math.min(defender.maxHp, defender.hp + 75);
    defender.lastActionIntensity += 105;
    attacker.lastActionIntensity += 105;

    attacker.attack = null;
    attacker.staggerTimer = STAGGER_PARRY_MS;
    attacker.comboStep = 0;

    const pushAngle = Math.atan2(attacker.y - defender.y, attacker.x - defender.x);
    attacker.x += Math.cos(pushAngle) * 24;
    attacker.y += Math.sin(pushAngle) * 24;

    const midX = (defender.x + attacker.x) * 0.5;
    const midY = (defender.y + attacker.y) * 0.5;

    if (this.isNearCamera(midX, midY)) {
      this.spawnPrismaticParryBurst(midX, midY);
      this.spawnParrySparks3D(midX, midY);
      this.nebulaFx.emitParryBurst(midX, midY);
      this.spawnAfterimages3D(defender, pushAngle + Math.PI * 0.5);
      const popLabel = defender.dodgeChain >= 2 ? `NÉ CHUẨN x${defender.dodgeChain}!` : 'PARRY!';
      this.spawnFloatingText(midX, midY, popLabel, '#facc15', 14, 520);
      soundFX.playParry();
    }

    if (this.isFocusedCombat(defender.id, attacker.id)) {
      this.hitStopTimer = 35; // 40ms dramatic Hit-Stop on focused Parry!
      if (defender.hp / defender.maxHp < 0.25) {
        tiktokCaster.trigger('clutch_parry', { name: defender.name });
      } else if (defender.dodgeChain >= 2) {
        tiktokCaster.trigger('multi_dodge', {
          name: defender.name,
          count: defender.dodgeChain,
        });
      }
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
        this.spawnFloatingText(target.x, target.y, 'KIM CHUNG!', '#fbbf24', 12, 480);
      }
      if (attacker && attacker.alive && attacker.id !== target.id) {
        attacker.hp -= Math.round(rawDmg * 0.7);
        attacker.hitFlashTimer = 140;
        if (attacker.hp <= 0) this.handleFighterDeath(attacker, target, false);
      }
      return;
    }

    const gemMult = attacker?.passiveGem ? 1.15 : 1;
    const pierce = pierceArmor ? 0.5 : 0.1;
    let remainingDmg = rawDmg * gemMult;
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
      target.noDamageTimer = 0;
      attacker.noDamageTimer = 0;
      // Refresh 4-second Combat Aggro Memory on both combatants when hit!
      target.lastEnemyId = attacker.id;
      target.lastEnemyX = attacker.x;
      target.lastEnemyY = attacker.y;
      target.aggroMemoryTimer = 4000;
      attacker.lastEnemyId = target.id;
      attacker.lastEnemyX = target.x;
      attacker.lastEnemyY = target.y;
      attacker.aggroMemoryTimer = 4000;

      attacker.damageDealt += finalDmg;
      attacker.lastActionIntensity += heavy ? 40 : 20;
      if (attacker.corroded || attacker.passiveGem || attacker.hp < attacker.maxHp) {
        const leech = (heavy ? 24 : 12) + (attacker.passiveGem ? 10 : 0);
        attacker.hp = Math.min(attacker.maxHp, attacker.hp + leech);
      }
    }
    target.lastActionIntensity += 24;

    if (this.isNearCamera(target.x, target.y)) {
      this.spawnFloatingText(
        target.x + (Math.random() - 0.5) * 14,
        target.y,
        `-${finalDmg}`,
        heavy ? '#fb7185' : '#f8fafc',
        heavy ? 13 : 11,
        460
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
      const breaker = evaluateComboBreaker(target, performance.now(), attacker.x, attacker.y);
      if (breaker.triggered) {
        // Stage 6 Anti-Stunlock & Combo Breaker: 1.2s ccImmunity + automatic 220px Escape Dash!
        target.x = clamp(
          target.x + Math.cos(breaker.escapeAngle) * COMBO_BREAKER_DASH_DIST,
          80,
          MAP_SIZE - 80
        );
        target.y = clamp(
          target.y + Math.sin(breaker.escapeAngle) * COMBO_BREAKER_DASH_DIST,
          80,
          MAP_SIZE - 80
        );
        if (this.isNearCamera(target.x, target.y)) {
          this.spawnAfterimages3D(target, breaker.escapeAngle);
          this.vfx.spawnShockwave(target.x, target.y, 110, 0xfacc15, 340);
          this.spawnFloatingText(target.x, target.y, 'PHÁ VÂY!', '#facc15', 14, 620);
        }
        return;
      }

      target.attack = null;
      const staggerMs = atk.knockUp ? Math.min(STAGGER_KNOCKUP_MS, 240) : STAGGER_LIGHT_MS;
      target.staggerTimer = Math.max(target.staggerTimer, staggerMs);
      const knockAngle = Math.atan2(target.y - attacker.y, target.x - attacker.x);
      target.x += Math.cos(knockAngle) * (atk.knockUp ? 22 : 9);
      target.y += Math.sin(knockAngle) * (atk.knockUp ? 22 : 9);
    } else if (this.isNearCamera(target.x, target.y)) {
      this.spawnFloatingText(target.x, target.y, 'BÁ THỂ!', '#f97316', 11, 460);
    }
  }

  private handleFighterDeath(victim: Fighter, killer: Fighter | null, viaStorm: boolean): void {
    victim.alive = false;
    victim.hp = 0;
    victim.attack = null;
    if (victim.inDuelWith !== null) {
      const duelPartner = this.fighters.find((f) => f.id === victim.inDuelWith);
      if (duelPartner && duelPartner.inDuelWith === victim.id) {
        duelPartner.inDuelWith = null;
        duelPartner.isDueling = false;
      }
      victim.inDuelWith = null;
      victim.isDueling = false;
    }

    if (victim.ultimateId || Math.random() < 0.45) {
      this.spawnScroll(
        victim.x,
        victim.y,
        victim.ultimateId ?? ULTIMATE_LIST[Math.floor(Math.random() * ULTIMATE_LIST.length)]
      );
    }

    // Drop 1-2 large glowing 3D LootDrop items on the ground!
    const dropWeapon = victim.weapons[victim.activeWeaponIdx];
    const dropRarity: RarityId = dropWeapon ? dropWeapon.rarity : victim.weaponRarity;
    this.spawnLootDrop(
      victim.x + (Math.random() - 0.5) * 44,
      victim.y + (Math.random() - 0.5) * 44,
      'weapon',
      dropRarity,
      dropWeapon ? dropWeapon.classId : victim.classId,
      undefined,
      450
    );
    const extraKind: 'armor' | 'potion' =
      RARITY_CONFIGS[victim.armorRarity].tier >= 2 || Math.random() < 0.55 ? 'armor' : 'potion';
    this.spawnLootDrop(
      victim.x + (Math.random() - 0.5) * 52,
      victim.y + (Math.random() - 0.5) * 52,
      extraKind,
      extraKind === 'armor' ? victim.armorRarity : 'rare',
      undefined,
      undefined,
      450
    );

    if (killer && killer.id !== victim.id) {
      killer.kills++;
      killer.hp = Math.min(killer.maxHp, killer.hp + killer.maxHp * 0.25);
      killer.stamina = killer.maxStamina;
      killer.lastActionIntensity += 70;
      if (RARITY_CONFIGS[victim.weaponRarity].tier > RARITY_CONFIGS[killer.weaponRarity].tier) {
        killer.weaponRarity = victim.weaponRarity;
      }
      if (victim.potions > 0) killer.potions = Math.min(3, killer.potions + 1);
      if (victim.speedBoots) killer.speedBoots = true;
      if (victim.passiveGem) killer.passiveGem = true;

      // Camera-Locked kill commentary: only when the followed character scores a kill!
      if (killer.id === this.focusedBotId) {
        if (killer.kills >= 3) {
          tiktokCaster.trigger('kill_streak', {
            killer: killer.name,
            count: killer.kills,
            location: killer.locationName,
          });
        } else {
          tiktokCaster.trigger('kill_ambush', {
            killer: killer.name,
            victim: victim.name,
            location: killer.locationName,
          });
        }
      }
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
      if (killer && killer.alive) {
        this.focusedBotId = killer.id;
        tiktokCaster.interruptAndTrigger('followed_killed', {
          killer: killer.name,
          victim: victim.name,
          location: killer.locationName,
        });
      } else {
        const nextAlive = this.fighters.find((f) => f.alive);
        this.focusedBotId = nextAlive ? nextAlive.id : null;
        if (nextAlive) {
          tiktokCaster.interruptAndTrigger('followed_killed', {
            killer: nextAlive.name,
            victim: victim.name,
            location: victim.locationName,
          });
        }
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

        // PROJECTILE PARRY REFLECTION = INSTANT 0s COOLDOWN RESET!
        if (target.parryWindowTimer > 0) {
          target.parryWindowTimer = 0;
          target.parryTriggeredHit = true;
          target.parryCooldown = 0; // Reset 0s!
          target.parries++;
          target.dodgeChain++;
          target.parryFlashTimer = 260;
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
            mesh.traverse((c) => {
              if (c instanceof THREE.Mesh && c.material instanceof THREE.MeshBasicMaterial) {
                c.material.color.setHex(0xfacc15);
              }
            });
            mesh.rotation.y = Math.PI / 2 - p.angle;
          }
          if (this.isNearCamera(target.x, target.y)) {
            this.spawnParrySparks3D(target.x, target.y);
            this.spawnAfterimages3D(target, p.angle);
            this.spawnFloatingText(target.x, target.y, 'PHẢN ĐẠN!', '#facc15', 13, 500);
            soundFX.playParry();
          }
          if (this.isFocusedCombat(target.id)) {
            this.hitStopTimer = 35;
            tiktokCaster.trigger('parry_reflect', { name: target.name });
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
    if (this.cameraMode === 'free') {
      targetFighter = undefined;
    } else if (this.cameraMode === 'player' && this.playerBotId !== null) {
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

    // 46-Degree Heroic Camera Angle (atan2(435, 420) ≈ 46.0° — full view of faces, armor, weapons & terrain!)
    const camHeight = 435 / this.currentZoom;
    const camBackZ = 420 / this.currentZoom;

    let shakeX = 0;
    let shakeZ = 0;
    if (this.cameraShakeTimer > 0) {
      this.cameraShakeTimer = Math.max(0, this.cameraShakeTimer - dtMs);
      const amp = (this.cameraShakeTimer / 320) * 14;
      shakeX = (Math.random() - 0.5) * amp;
      shakeZ = (Math.random() - 0.5) * amp;
    }

    this.camera.position.set(this.camX + shakeX, camHeight, this.camZ + camBackZ + shakeZ);
    this.camera.lookAt(this.camX + shakeX * 0.4, 36, this.camZ + shakeZ * 0.4);

    this.sunLight.position.set(this.camX + 420, 760, this.camZ + 320);
    this.sunLight.target.position.set(this.camX, 0, this.camZ);
    this.heroFillLight.position.set(this.camX, 165, this.camZ + 60);
  }

  private update3DVisuals(dtMs: number, nowSec: number): void {
    resetFrameCloneBudget();
    this.nebulaFx.update(dtMs / 1000);
    this.vfx.update(dtMs);

    // 1. Update 60 Rigged 3D GLB Warriors (60Hz for 16 nearest, 4-group staggered for distant!)
    const animDtSec = Math.min(dtMs / 1000, 0.05);
    this.updateWeather3D(animDtSec, nowSec);

    // Animate Real Reflective Water Waves (Water.js)
    for (const w of this.waterMeshes) {
      if (w.material?.uniforms?.['time']) {
        w.material.uniforms['time'].value += animDtSec * 0.7;
      }
    }

    // Brief Dramatic Sky Darkening during Ultimates (Vạn Kiếm Quy Tông / Lôi Đình)
    if (this.ultDarkenTimer > 0) {
      this.ultDarkenTimer = Math.max(0, this.ultDarkenTimer - dtMs);
      const t = Math.min(1, this.ultDarkenTimer / 450);
      if (this.scene.background instanceof THREE.Color) {
        this.scene.background.copy(this.daySkyColor).lerp(this.ultSkyColor, t * 0.65);
      }
      this.sunLight.intensity = 1.42 - t * 0.52;
    } else if (this.sunLight.intensity < 1.41) {
      this.sunLight.intensity = 1.42;
      if (this.scene.background instanceof THREE.Color) {
        this.scene.background.copy(this.daySkyColor);
      }
    }

    // Identify 16 nearest alive fighters for 60Hz AnimationMixer updates
    const distPairs: Array<{ f: Fighter; dist: number }> = [];
    for (const f of this.fighters) {
      if (!f.alive) continue;
      distPairs.push({ f, dist: Math.hypot(f.x - this.camX, f.y - this.camZ) });
    }
    distPairs.sort((a, b) => a.dist - b.dist);
    const highPriorityIds = new Set<number>();
    for (let i = 0; i < Math.min(16, distPairs.length); i++) {
      highPriorityIds.add(distPairs[i].f.id);
    }

    for (const f of this.fighters) {
      const rig = this.fighterRigs.get(f.id);
      if (rig) {
        const distToCam = Math.hypot(f.x - this.camX, f.y - this.camZ);
        updateFighterRig3D(
          rig,
          f,
          f.id === this.focusedBotId,
          nowSec,
          animDtSec,
          distToCam,
          highPriorityIds.has(f.id)
        );
      }
    }

    // 2. Rotate Floating Skill Scrolls & 3D Loot Drops
    for (const sc of this.scrolls) {
      if (sc.picked) continue;
      const m = this.scrollMeshes.get(sc.id);
      if (m) {
        m.rotation.y = nowSec * 2.2 + sc.pulsePhase;
        m.position.y = Math.sin(nowSec * 3.5 + sc.pulsePhase) * 4;
      }
    }
    for (const ld of this.lootDrops) {
      if (ld.picked) continue;
      const m = this.lootDropMeshes.get(ld.id);
      if (m) {
        m.rotation.y = nowSec * 2.6 + ld.pulsePhase;
        m.position.y = Math.sin(nowSec * 3.8 + ld.pulsePhase) * 5;
      }
    }

    // 3. Flicker 3D Campfires, Flutter War Banners & Float Bamboo Fireflies
    for (let i = 0; i < this.campfireMeshes.length; i++) {
      const fl = this.campfireMeshes[i];
      const s = 0.88 + Math.sin(nowSec * 12 + i * 2) * 0.22;
      fl.scale.set(s, 0.9 + Math.cos(nowSec * 15 + i) * 0.25, s);
    }
    for (let i = 0; i < this.bannerMeshes.length; i++) {
      this.bannerMeshes[i].rotation.y = Math.sin(nowSec * 3.2 + i) * 0.32;
    }
    for (let i = 0; i < this.fireflyMeshes.length; i++) {
      const ff = this.fireflyMeshes[i];
      ff.position.y = 26 + Math.sin(nowSec * 2.4 + i * 1.7) * 14;
    }

    // 4. Update Multi-Zone 3D Energy Storm Walls (up to 3 simultaneous Safe Zones!)
    for (let i = 0; i < this.stormWallMeshes.length; i++) {
      const wall = this.stormWallMeshes[i];
      const z = this.stormZones[i];
      if (z) {
        wall.visible = true;
        wall.position.set(z.x, 130, z.y);
        wall.scale.set(z.radius, 1, z.radius);
      } else {
        wall.visible = false;
      }
    }
    const leadZ = this.stormZones[0];
    if (leadZ) {
      this.stormTargetRing.position.set(leadZ.targetX, 2.5, leadZ.targetY);
      this.stormTargetRing.scale.set(leadZ.targetRadius, leadZ.targetRadius, 1);
    }

    // 5. Update 3D Slashes, Lava Cracks, Ice Spikes & Rotating Bagua Formations
    for (let i = this.slashes3D.length - 1; i >= 0; i--) {
      const s = this.slashes3D[i];
      s.life -= dtMs;
      if (s.life <= 0) {
        this.fxGroup.remove(s.mesh);
        this.slashes3D.splice(i, 1);
      } else {
        if (s.mesh.userData.spinZ) {
          s.mesh.rotation.z += s.mesh.userData.spinZ * animDtSec;
        }
        (s.mesh.material as THREE.MeshBasicMaterial).opacity = (s.life / s.maxLife) * 0.9;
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

    // 8B. Update Translucent 2.5D Sprite & 3D Afterimage Clones (Parry / Dodge Echoes)
    for (let i = this.afterimages3D.length - 1; i >= 0; i--) {
      const af = this.afterimages3D[i];
      af.life -= dtMs;
      if (af.life <= 0) {
        this.fxGroup.remove(af.mesh);
        if (af.mesh instanceof THREE.Sprite || af.mesh instanceof THREE.Mesh) {
          (af.mesh.material as THREE.Material).dispose();
        }
        this.afterimages3D.splice(i, 1);
      } else {
        const ratio = af.life / af.maxLife;
        if (af.mesh instanceof THREE.Sprite) {
          af.mesh.material.opacity = ratio * 0.58;
        } else if (af.mesh instanceof THREE.Mesh) {
          (af.mesh.material as THREE.MeshBasicMaterial).opacity = ratio * 0.52;
          af.mesh.scale.setScalar(1.0 + (1 - ratio) * 0.25);
        }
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
   * Retina HiDPI 2D Overlay: Sleek, compact overhead HP bars, gamer names & 0.5s PARRY! popups
   */
  private render2DOverlay(): void {
    const ctx = this.overlayCtx;
    const w = window.innerWidth;
    const h = window.innerHeight;
    ctx.clearRect(0, 0, w, h);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';

    for (const f of this.fighters) {
      if (!f.alive) continue;
      this.projVec.set(f.x, 62, f.y).project(this.camera);
      if (this.projVec.z > 1) continue;

      const sx = (this.projVec.x * 0.5 + 0.5) * w;
      const sy = (-this.projVec.y * 0.5 + 0.5) * h;
      if (sx < -50 || sx > w + 50 || sy < -50 || sy > h + 50) continue;

      ctx.globalAlpha = f.stealthAlpha;
      const barW = 34;
      const bx = Math.round(sx - barW / 2);
      const by = Math.round(sy - 6);

      // Compact thin HP/Armor/Stamina bar
      ctx.fillStyle = 'rgba(2, 6, 23, 0.78)';
      ctx.fillRect(bx - 1, by - 1, barW + 2, 5.5);

      const hpRatio = Math.max(0, f.hp / f.maxHp);
      ctx.fillStyle = f.isPlayer ? '#38bdf8' : hpRatio < 0.3 ? '#ef4444' : '#10b981';
      ctx.fillRect(bx, by, barW * hpRatio, 3.5);

      if (f.armor > 0) {
        ctx.fillStyle = '#60a5fa';
        ctx.fillRect(bx, by - 1.5, barW * Math.min(1, f.armor / Math.max(1, f.maxArmor)), 1.5);
      }

      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(bx, by + 4, barW * Math.max(0, f.stamina / f.maxStamina), 1.5);

      // Sleek gamer nickname label
      const isFocused = f.id === this.focusedBotId;
      const ultTag = f.ultimateId ? '★' : '';
      const label = f.kills > 0 ? `${ultTag}${f.name} [${f.kills}]` : `${ultTag}${f.name}`;
      ctx.font = '600 10px ui-sans-serif, system-ui, sans-serif';
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = 'rgba(2, 6, 23, 0.88)';
      ctx.strokeText(label, sx, by - 2);
      ctx.fillStyle = f.isPlayer ? '#38bdf8' : isFocused ? '#fde047' : '#f1f5f9';
      ctx.fillText(label, sx, by - 2);
    }

    // Crisp [Item Name] labels above nearby 3D LootDrops
    ctx.globalAlpha = 1;
    ctx.textBaseline = 'bottom';
    for (const ld of this.lootDrops) {
      if (ld.picked) continue;
      if (Math.hypot(ld.x - this.camX, ld.y - this.camZ) > 1400) continue;
      this.projVec.set(ld.x, 42, ld.y).project(this.camera);
      if (this.projVec.z > 1) continue;
      const sx = (this.projVec.x * 0.5 + 0.5) * w;
      const sy = (-this.projVec.y * 0.5 + 0.5) * h;
      if (sx < -60 || sx > w + 60 || sy < -40 || sy > h + 40) continue;

      const tag = ld.label.replace(/^\[+|\]+$/g, '');
      ctx.font = '700 10px ui-sans-serif, system-ui, sans-serif';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(2, 6, 23, 0.92)';
      ctx.strokeText(tag, sx, sy);
      ctx.fillStyle = RARITY_CONFIGS[ld.rarity].hex;
      ctx.fillText(tag, sx, sy);
    }

    // Crisp 0.5s Floating Combat Texts (never covers character)
    ctx.textBaseline = 'middle';
    for (const ft of this.floatingTexts) {
      this.projVec.set(ft.x, ft.y, ft.z).project(this.camera);
      if (this.projVec.z > 1) continue;
      const sx = (this.projVec.x * 0.5 + 0.5) * w;
      const sy = (-this.projVec.y * 0.5 + 0.5) * h;

      ctx.globalAlpha = Math.min(1, (ft.life / ft.maxLife) * 1.5);
      ctx.font = `800 ${ft.fontSize}px ui-sans-serif, system-ui, sans-serif`;
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(2, 6, 23, 0.9)';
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

    const foc =
      (this.focusedBotId !== null
        ? this.fighters.find((f) => f.id === this.focusedBotId)
        : this.getViewportCenterFighter()) ?? null;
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
          weapons: [foc.weapons[0], foc.weapons[1]] as [
            Fighter['weapons'][0],
            Fighter['weapons'][1]
          ],
          activeWeaponIdx: foc.activeWeaponIdx,
          weaponRarity: foc.weaponRarity,
          armorRarity: foc.armorRarity,
          potions: foc.potions,
          kills: foc.kills,
          parries: foc.parries,
          aiIntention: foc.aiIntention,
          locationName: foc.locationName,
          isPlayer: foc.isPlayer,
          staggered: foc.staggerTimer > 0,
          inBush: foc.inBush,
          corroded: foc.corroded,
          speedBoots: foc.speedBoots,
          passiveGem: foc.passiveGem,
          dodgeChain: foc.dodgeChain,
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

    const leadZone = this.stormZones[0] ?? {
      x: MAP_SIZE / 2,
      y: MAP_SIZE / 2,
      radius: 4000,
      targetX: this.finalStormX,
      targetY: this.finalStormY,
      targetRadius: 2000,
    };

    this.onHudUpdate({
      aliveCount,
      totalCount: BOT_COUNT,
      stormRadius: Math.round(leadZone.radius),
      stormTargetRadius: Math.round(leadZone.targetRadius),
      stormCenterX: leadZone.x / MAP_SIZE,
      stormCenterY: leadZone.y / MAP_SIZE,
      stormTargetCenterX: leadZone.targetX / MAP_SIZE,
      stormTargetCenterY: leadZone.targetY / MAP_SIZE,
      stormZones: this.stormZones.map((z) => ({
        x: z.x / MAP_SIZE,
        y: z.y / MAP_SIZE,
        radius: z.radius,
        targetX: z.targetX / MAP_SIZE,
        targetY: z.targetY / MAP_SIZE,
        targetRadius: z.targetRadius,
      })),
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
    this.renderer.domElement.removeEventListener('pointerup', this.onPointerUp);
    this.renderer.domElement.removeEventListener('pointercancel', this.onPointerUp);
    this.renderer.domElement.removeEventListener('contextmenu', this.onContextMenu);
    this.renderer.domElement.removeEventListener('wheel', this.onWheel);
    this.unsubDegrade();
    this.nebulaFx.destroy();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode) {
      this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
    }
    if (this.overlayCanvas.parentNode) {
      this.overlayCanvas.parentNode.removeChild(this.overlayCanvas);
    }
  }
}
