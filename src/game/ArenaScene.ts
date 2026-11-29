import Phaser from 'phaser';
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
  ImpactRing,
  KillFeedItem,
  LightningArcFX,
  LootChest,
  Obstacle,
  Projectile,
  RarityId,
  SkillScrollDrop,
  SkySwordFX,
  SlashEffect,
  WaterPool,
} from './types';
import { AIActions, updateBotAI } from './ai';
import { soundFX } from './sound';
import { drawWuxiaFighter } from './characterRenderer';

interface FloatingTextItem {
  text: Phaser.GameObjects.Text;
  vy: number;
  life: number;
  maxLife: number;
  active: boolean;
}

export class ArenaScene extends Phaser.Scene {
  private fighters: Fighter[] = [];
  private obstacles: Obstacle[] = [];
  private bushes: Bush[] = [];
  private waterPools: WaterPool[] = [];
  private campfires: Campfire[] = [];
  private chests: LootChest[] = [];
  private scrolls: SkillScrollDrop[] = [];
  private projectiles: Projectile[] = [];
  private traps: ExplosiveTrap[] = [];
  private skySwords: SkySwordFX[] = [];
  private lightningArcs: LightningArcFX[] = [];
  private slashes: SlashEffect[] = [];
  private rings: ImpactRing[] = [];
  private killFeed: KillFeedItem[] = [];
  private killFeedSeq = 1;
  private entitySeq = 1;

  // Graphics layers
  private bgTile!: Phaser.GameObjects.TileSprite;
  private bgGfx!: Phaser.GameObjects.Graphics;
  private worldGfx!: Phaser.GameObjects.Graphics;
  private fxGfx!: Phaser.GameObjects.Graphics;
  private stormGfx!: Phaser.GameObjects.Graphics;

  private nameLabels: Phaser.GameObjects.Text[] = [];
  private floatingPool: FloatingTextItem[] = [];

  // Storm state (50s per phase -> 4-5 minute tactical matches!)
  private stormCenterX = MAP_SIZE / 2;
  private stormCenterY = MAP_SIZE / 2;
  private stormTargetCenterX = MAP_SIZE / 2;
  private stormTargetCenterY = MAP_SIZE / 2;
  private stormRadius = 2450;
  private stormTargetRadius = 1750;
  private stormPhase = 1;
  private stormTimer = 0;
  private matchTimeSec = 0;

  // Camera & Zoom
  public cameraMode: CameraMode = 'auto';
  public speedMultiplier: 1 | 2 | 4 = 1;
  private focusedBotId: number | null = null;
  private autoCamSwitchTimer = 0;
  private camX = MAP_SIZE / 2;
  private camY = MAP_SIZE / 2;
  private currentZoom = 0.92;
  private targetZoom = 0.92;
  private playerBotId: number | null = null;

  private joyX = 0;
  private joyY = 0;

  private keys!: {
    W: Phaser.Input.Keyboard.Key;
    A: Phaser.Input.Keyboard.Key;
    S: Phaser.Input.Keyboard.Key;
    D: Phaser.Input.Keyboard.Key;
    UP: Phaser.Input.Keyboard.Key;
    DOWN: Phaser.Input.Keyboard.Key;
    LEFT: Phaser.Input.Keyboard.Key;
    RIGHT: Phaser.Input.Keyboard.Key;
    SPACE: Phaser.Input.Keyboard.Key;
    SHIFT: Phaser.Input.Keyboard.Key;
    E: Phaser.Input.Keyboard.Key;
    Q: Phaser.Input.Keyboard.Key;
    F: Phaser.Input.Keyboard.Key;
    R: Phaser.Input.Keyboard.Key;
    U: Phaser.Input.Keyboard.Key;
    J: Phaser.Input.Keyboard.Key;
    K: Phaser.Input.Keyboard.Key;
  };

  private onHudUpdate?: (snapshot: HudSnapshot) => void;
  private hudEmitTimer = 0;
  private winnerSnapshot: HudSnapshot['winner'] = null;

  constructor() {
    super({ key: 'ArenaScene' });
  }

  public setHudCallback(cb: (snapshot: HudSnapshot) => void): void {
    this.onHudUpdate = cb;
  }

  public create(): void {
    this.cameras.main.setBounds(0, 0, MAP_SIZE, MAP_SIZE);
    this.cameras.main.setBackgroundColor('#070b14');
    this.cameras.main.setViewport(0, 0, window.innerWidth, window.innerHeight);

    // Generate procedural offscreen canvas tile texture for rich stone/earth floor
    this.generateGroundTexture();
    this.bgTile = this.add
      .tileSprite(0, 0, MAP_SIZE, MAP_SIZE, 'ground_tile')
      .setOrigin(0, 0)
      .setDepth(-2);

    this.bgGfx = this.add.graphics().setDepth(0);
    this.worldGfx = this.add.graphics().setDepth(10);
    this.fxGfx = this.add.graphics().setDepth(20);
    this.stormGfx = this.add.graphics().setDepth(30);

    // Pre-allocate 60 name labels
    for (let i = 0; i < BOT_COUNT; i++) {
      const t = this.add
        .text(0, 0, '', {
          fontFamily: 'ui-sans-serif, system-ui, sans-serif',
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#f8fafc',
          stroke: '#020617',
          strokeThickness: 3,
        })
        .setOrigin(0.5, 1)
        .setDepth(25)
        .setVisible(false);
      this.nameLabels.push(t);
    }

    // Pre-allocate 64 floating combat text objects
    for (let i = 0; i < 64; i++) {
      const t = this.add
        .text(0, 0, '', {
          fontFamily: 'ui-sans-serif, system-ui, sans-serif',
          fontSize: '14px',
          fontStyle: '900',
          color: '#ffffff',
          stroke: '#020617',
          strokeThickness: 4,
        })
        .setOrigin(0.5, 0.5)
        .setDepth(35)
        .setVisible(false);
      this.floatingPool.push({
        text: t,
        vy: -42,
        life: 0,
        maxLife: 820,
        active: false,
      });
    }

    if (this.input.keyboard) {
      this.keys = {
        W: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W),
        A: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A),
        S: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S),
        D: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D),
        UP: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.UP),
        DOWN: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.DOWN),
        LEFT: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.LEFT),
        RIGHT: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.RIGHT),
        SPACE: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE),
        SHIFT: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT),
        E: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.E),
        Q: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.Q),
        F: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.F),
        R: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.R),
        U: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.U),
        J: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.J),
        K: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.K),
      };
    }

    this.input.mouse?.disableContextMenu();

    // Mouse wheel zoom support
    this.input.on(
      'wheel',
      (_pointer: Phaser.Input.Pointer, _objs: unknown, _dx: number, dy: number) => {
        this.adjustZoom(dy > 0 ? -0.1 : 0.1);
      }
    );

    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      const worldPt = this.cameras.main.getWorldPoint(pointer.x, pointer.y);

      if (this.cameraMode === 'player' && this.playerBotId !== null) {
        if (!pointer.wasTouch) {
          const player = this.fighters.find((f) => f.id === this.playerBotId && f.alive);
          if (player) {
            const angle = Math.atan2(worldPt.y - player.y, worldPt.x - player.x);
            player.facing = angle;
            if (pointer.rightButtonDown()) {
              this.startAttack(player, 'heavy', angle);
            } else {
              this.startAttack(player, 'light', angle);
            }
          }
        }
        return;
      }

      // Spectator click: select nearest bot
      let closest: Fighter | null = null;
      let bestD2 = 60 * 60;
      for (const f of this.fighters) {
        if (!f.alive) continue;
        const dx = f.x - worldPt.x;
        const dy = f.y - worldPt.y;
        const d2 = dx * dx + dy * dy;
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
    });

    // Ensure full viewport resize on Phaser scale events
    this.scale.on('resize', (gameSize: Phaser.Structs.Size) => {
      this.cameras.main.setViewport(0, 0, gameSize.width, gameSize.height);
    });

    this.resetMatch();
  }

  /**
   * Procedural Offscreen Canvas Ground Texture (stone flagstones + subtle moss speckles)
   */
  private generateGroundTexture(): void {
    if (this.textures.exists('ground_tile')) return;
    const canvasTex = this.textures.createCanvas('ground_tile', 256, 256);
    if (!canvasTex) return;
    const ctx = canvasTex.getContext();

    // Base rich dark martial earth
    ctx.fillStyle = '#0d1420';
    ctx.fillRect(0, 0, 256, 256);

    // Subtle stone flagstone tiles
    ctx.strokeStyle = 'rgba(30, 41, 59, 0.55)';
    ctx.lineWidth = 2;
    for (let y = 0; y < 256; y += 64) {
      const offset = (y / 64) % 2 === 0 ? 0 : 32;
      for (let x = -32; x < 256; x += 64) {
        ctx.fillStyle = (x + y) % 128 === 0 ? 'rgba(20, 30, 48, 0.45)' : 'rgba(15, 23, 42, 0.3)';
        ctx.fillRect(x + offset + 2, y + 2, 60, 60);
        ctx.strokeRect(x + offset, y, 64, 64);
      }
    }

    // Subtle natural moss & pebble speckles
    for (let i = 0; i < 65; i++) {
      const rx = (i * 73) % 256;
      const ry = (i * 139) % 256;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(16, 185, 129, 0.08)' : 'rgba(100, 116, 139, 0.09)';
      ctx.beginPath();
      ctx.arc(rx, ry, 1.5 + (i % 3), 0, Math.PI * 2);
      ctx.fill();
    }

    canvasTex.refresh();
  }

  public resetMatch(): void {
    this.fighters = [];
    this.obstacles = [];
    this.bushes = [];
    this.waterPools = [];
    this.campfires = [];
    this.chests = [];
    this.scrolls = [];
    this.projectiles = [];
    this.traps = [];
    this.skySwords = [];
    this.lightningArcs = [];
    this.slashes = [];
    this.rings = [];
    this.killFeed = [];
    this.winnerSnapshot = null;
    this.matchTimeSec = 0;

    // Storm Eye (50s per phase, ~4.5 minute tactical match!)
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

    for (const item of this.floatingPool) {
      item.active = false;
      item.text.setVisible(false);
    }

    const cx = MAP_SIZE / 2;
    const cy = MAP_SIZE / 2;

    // === BIOME 3: SUỐI ĐÁ CẠN (Shallow Streams in NE & SW) ===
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

    // === BIOME 1: ĐẤU TRƯỜNG ĐÁ CỔ (Center Arena Pillars) ===
    let obsId = 1;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      this.obstacles.push({
        id: obsId++,
        x: cx + Math.cos(a) * 530,
        y: cy + Math.sin(a) * 530,
        radius: 36,
        kind: 'pillar',
      });
    }

    // === BIOME 4: DOANH TRẠI RƯƠNG BÁU (4 Camps with Tents, Campfires & High-Tier Chests) ===
    const campCenters: Array<[number, number]> = [
      [cx, cy - 1350],
      [cx, cy + 1350],
      [cx - 1350, cy],
      [cx + 1350, cy],
    ];

    let chestId = 1;
    for (const [campX, campY] of campCenters) {
      this.obstacles.push({ id: obsId++, x: campX - 125, y: campY - 70, radius: 44, kind: 'tent' });
      this.obstacles.push({ id: obsId++, x: campX + 125, y: campY + 70, radius: 44, kind: 'tent' });
      this.campfires.push({ x: campX, y: campY, phase: Math.random() * Math.PI * 2 });

      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + 0.4;
        const rarity: RarityId = k === 0 ? 'legendary' : k <= 2 ? 'epic' : 'rare';
        this.chests.push({
          id: chestId++,
          x: campX + Math.cos(a) * 100,
          y: campY + Math.sin(a) * 100,
          rarity,
          opened: false,
          lootKind: k === 0 ? 'scroll' : k === 1 ? 'weapon' : k === 2 ? 'armor' : 'potion',
          pulsePhase: Math.random() * Math.PI * 2,
        });
      }
    }

    // Spawn 10 glowing Skill Scrolls directly at strategic map landmarks
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const dist = 340 + Math.random() * 1100;
      this.scrolls.push({
        id: this.entitySeq++,
        x: cx + Math.cos(a) * dist,
        y: cy + Math.sin(a) * dist,
        ultimateId: ULTIMATE_LIST[i % ULTIMATE_LIST.length],
        picked: false,
        pulsePhase: Math.random() * Math.PI * 2,
      });
    }

    // === BIOME 2: RỪNG TRÚC BỤI RẬM ===
    let bushId = 1;
    for (let i = 0; i < 48; i++) {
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
      this.bushes.push({ id: bushId++, x: bx, y: by, radius: 56 + Math.random() * 28 });
    }

    for (let i = 0; i < 36; i++) {
      const rx = 240 + Math.random() * (MAP_SIZE - 480);
      const ry = 240 + Math.random() * (MAP_SIZE - 480);
      if (Math.hypot(rx - cx, ry - cy) < 360) continue;
      const inBamboo = (rx < cx && ry < cy) || (rx > cx && ry > cy);
      this.obstacles.push({
        id: obsId++,
        x: rx,
        y: ry,
        radius: 28 + Math.random() * 28,
        kind: inBamboo ? 'bamboo_cluster' : 'rock',
      });
    }

    // Scattered Loot Chests (including Skill Scroll chests!)
    for (let i = 0; i < 56; i++) {
      const x = 260 + Math.random() * (MAP_SIZE - 520);
      const y = 260 + Math.random() * (MAP_SIZE - 520);
      const roll = Math.random();
      const rarity: RarityId =
        roll < 0.14 ? 'legendary' : roll < 0.42 ? 'epic' : roll < 0.78 ? 'rare' : 'common';
      const lootRoll = Math.random();
      this.chests.push({
        id: chestId++,
        x,
        y,
        rarity,
        opened: false,
        lootKind:
          lootRoll < 0.18
            ? 'scroll'
            : lootRoll < 0.52
            ? 'weapon'
            : lootRoll < 0.8
            ? 'armor'
            : 'potion',
        pulsePhase: Math.random() * Math.PI * 2,
      });
    }

    // === SPAWN 60 BOTS (All 6 Classes!) ===
    for (let i = 0; i < BOT_COUNT; i++) {
      const classId = CLASS_LIST[i % CLASS_LIST.length];
      const cfg = CLASS_CONFIGS[classId];
      const angle = (i / BOT_COUNT) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const dist = 340 + Math.random() * 1460;
      let sx = Phaser.Math.Clamp(cx + Math.cos(angle) * dist, 180, MAP_SIZE - 180);
      let sy = Phaser.Math.Clamp(cy + Math.sin(angle) * dist, 180, MAP_SIZE - 180);

      for (const obs of this.obstacles) {
        const d = Math.hypot(sx - obs.x, sy - obs.y);
        if (d < obs.radius + FIGHTER_RADIUS + 12) {
          const a = Math.atan2(sy - obs.y, sx - obs.x);
          sx = obs.x + Math.cos(a) * (obs.radius + FIGHTER_RADIUS + 16);
          sy = obs.y + Math.sin(a) * (obs.radius + FIGHTER_RADIUS + 16);
        }
      }

      this.fighters.push({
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
      });
    }

    this.focusedBotId = this.fighters[0]?.id ?? null;
    this.camX = this.fighters[0]?.x ?? cx;
    this.camY = this.fighters[0]?.y ?? cy;

    this.drawStaticBiomes25D();
    this.emitHud();
  }

  /**
   * 2.5D Rich Biome Rendering: Bagua Stone Arena, Bamboo Forest, Pebble Streams, Red-Earth Camps!
   */
  private drawStaticBiomes25D(): void {
    const g = this.bgGfx;
    g.clear();

    const cx = MAP_SIZE / 2;
    const cy = MAP_SIZE / 2;

    // 1. BIOME 2: RỪNG TRÚC BỤI RẬM (Natural Moss-Green Grass Patches)
    g.fillStyle(0x0b221a, 0.82);
    g.fillCircle(cx - 1050, cy - 1050, 980);
    g.fillCircle(cx + 1050, cy + 1050, 980);
    g.fillStyle(0x113326, 0.55);
    g.fillCircle(cx - 1050, cy - 1050, 680);
    g.fillCircle(cx + 1050, cy + 1050, 680);

    // 2. BIOME 3: SUỐI ĐÁ CẠN (Crystal Water + Underwater Pebbles Đá Cuội)
    for (const pool of this.waterPools) {
      g.fillStyle(0x1e293b, 0.78);
      g.fillEllipse(pool.x, pool.y, pool.rx * 2 + 28, pool.ry * 2 + 28);
      g.fillStyle(0x0c4a6e, 0.8);
      g.fillEllipse(pool.x, pool.y, pool.rx * 2, pool.ry * 2);
      g.fillStyle(0x0284c7, 0.38);
      g.fillEllipse(pool.x - 14, pool.y - 10, pool.rx * 1.48, pool.ry * 1.38);
      // Underwater pebbles (Đá cuội dưới đáy suối)
      for (let p = 0; p < 10; p++) {
        const px = pool.x + ((p * 53) % 160) - 80;
        const py = pool.y + ((p * 37) % 90) - 45;
        g.fillStyle(p % 2 === 0 ? 0x334155 : 0x475569, 0.65);
        g.fillEllipse(px, py, 10 + (p % 6), 7 + (p % 4));
      }
      // Stepping stones
      g.fillStyle(0x64748b, 0.9);
      g.fillCircle(pool.x - 45, pool.y + 10, 14);
      g.fillCircle(pool.x + 12, pool.y - 18, 12);
      g.fillCircle(pool.x + 65, pool.y + 8, 15);
    }

    // 3. BIOME 4: DOANH TRẠI RƯƠNG BÁU (Red-Ochre Earth + Wooden Palisade Fences)
    const campCenters: Array<[number, number]> = [
      [cx, cy - 1350],
      [cx, cy + 1350],
      [cx - 1350, cy],
      [cx + 1350, cy],
    ];
    for (const [campX, campY] of campCenters) {
      g.fillStyle(0x2a1812, 0.88);
      g.fillCircle(campX, campY, 270);
      g.fillStyle(0x3a2016, 0.55);
      g.fillCircle(campX, campY, 170);

      // Wooden Palisade Fence Posts around camp perimeter (with open gates)
      for (let p = 0; p < 24; p++) {
        if (p % 6 === 0) continue; // 4 open entrances
        const a = (p / 24) * Math.PI * 2;
        const fx = campX + Math.cos(a) * 260;
        const fy = campY + Math.sin(a) * 260;
        g.fillStyle(0x020617, 0.5);
        g.fillCircle(fx + 5, fy + 7, 9);
        g.fillStyle(0x78350f, 1);
        g.fillCircle(fx, fy, 9);
        g.lineStyle(1.5, 0xb45309, 0.9);
        g.strokeCircle(fx, fy, 9);
      }
    }

    // 4. BIOME 1: ĐẤU TRƯỜNG ĐÁ CỔ + HOA VĂN BÁT QUÁI (Central Ancient Arena)
    g.fillStyle(0x161f30, 0.96);
    g.fillCircle(cx, cy, 780);
    g.lineStyle(8, 0x334155, 0.95);
    g.strokeCircle(cx, cy, 780);
    g.lineStyle(3, 0xf59e0b, 0.42);
    g.strokeCircle(cx, cy, 530);

    // Ornate Octagonal Bát Quái (Bagua) Frame in Center
    g.lineStyle(3, 0xfbbf24, 0.5);
    g.beginPath();
    for (let i = 0; i <= 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const vx = cx + Math.cos(a) * 210;
      const vy = cy + Math.sin(a) * 210;
      if (i === 0) g.moveTo(vx, vy);
      else g.lineTo(vx, vy);
    }
    g.strokePath();

    // Yin-Yang Center Emblem
    g.fillStyle(0x1e293b, 0.95);
    g.fillCircle(cx, cy, 125);
    g.fillStyle(0x334155, 0.9);
    g.slice(cx, cy, 125, -Math.PI / 2, Math.PI / 2, false);
    g.fillPath();
    g.fillStyle(0x1e293b, 1);
    g.fillCircle(cx, cy - 62, 62);
    g.fillStyle(0x334155, 1);
    g.fillCircle(cx, cy + 62, 62);
    g.fillStyle(0xfbbf24, 0.65);
    g.fillCircle(cx, cy - 62, 16);
    g.fillStyle(0x38bdf8, 0.65);
    g.fillCircle(cx, cy + 62, 16);
    g.lineStyle(3, 0xfbbf24, 0.6);
    g.strokeCircle(cx, cy, 125);

    // 5. 2.5D EXTRUDED OBSTACLES (Long Shadow + Extruded Side Wall + Beveled Top)
    for (const obs of this.obstacles) {
      // Long 2.5D diagonal shadow
      g.fillStyle(0x020617, 0.58);
      g.fillEllipse(obs.x + 14, obs.y + 18, obs.radius * 2.15, obs.radius * 1.9);

      if (obs.kind === 'pillar') {
        // Extruded dark stone base wall
        g.fillStyle(0x1e293b, 1);
        g.fillRoundedRect(
          obs.x - obs.radius,
          obs.y - obs.radius + 10,
          obs.radius * 2,
          obs.radius * 2,
          10
        );
        // Top stone cap (shifted up for 2.5D height)
        g.fillStyle(0x334155, 1);
        g.fillRoundedRect(
          obs.x - obs.radius,
          obs.y - obs.radius - 4,
          obs.radius * 2,
          obs.radius * 1.9,
          10
        );
        g.lineStyle(2.5, 0xfbbf24, 0.5);
        g.strokeRoundedRect(
          obs.x - obs.radius + 3,
          obs.y - obs.radius - 1,
          obs.radius * 2 - 6,
          obs.radius * 1.9 - 6,
          8
        );
      } else if (obs.kind === 'tent') {
        // 2.5D War Tent (Octagonal pitched canvas roof + ridge)
        g.fillStyle(0x5c1f0e, 1);
        g.fillCircle(obs.x, obs.y + 8, obs.radius);
        g.fillStyle(0x9a3412, 1);
        g.fillCircle(obs.x, obs.y - 3, obs.radius * 0.96);
        g.lineStyle(2.5, 0xf59e0b, 0.8);
        g.strokeCircle(obs.x, obs.y - 3, obs.radius * 0.96);
        // Roof ribs
        for (let r = 0; r < 4; r++) {
          const a = (r / 4) * Math.PI;
          g.lineStyle(1.8, 0xfbbf24, 0.45);
          g.lineBetween(
            obs.x - Math.cos(a) * obs.radius * 0.9,
            obs.y - 3 - Math.sin(a) * obs.radius * 0.9,
            obs.x + Math.cos(a) * obs.radius * 0.9,
            obs.y - 3 + Math.sin(a) * obs.radius * 0.9
          );
        }
        g.fillStyle(0xfef08a, 1);
        g.fillCircle(obs.x, obs.y - 3, 6);
      } else if (obs.kind === 'bamboo_cluster') {
        // Extruded bamboo grove trunks + bright green top nodes
        g.fillStyle(0x052e16, 0.9);
        g.fillCircle(obs.x, obs.y + 6, obs.radius);
        const offsets = [
          [-12, -10, 9],
          [11, -8, 8],
          [0, 10, 9],
          [-10, 10, 7],
          [12, 8, 7],
        ];
        for (const [ox, oy, sr] of offsets) {
          g.fillStyle(0x065f46, 1);
          g.fillCircle(obs.x + ox, obs.y + oy + 4, sr);
          g.fillStyle(0x10b981, 1);
          g.fillCircle(obs.x + ox, obs.y + oy - 3, sr * 0.88);
          g.lineStyle(1.5, 0x6ee7b7, 0.7);
          g.strokeCircle(obs.x + ox, obs.y + oy - 3, sr * 0.88);
        }
      } else {
        // 2.5D Angular Boulder (Polygon rock with side face & highlight)
        g.fillStyle(0x1e293b, 1);
        g.fillCircle(obs.x, obs.y + 7, obs.radius);
        g.fillStyle(0x334155, 1);
        g.fillCircle(obs.x - 2, obs.y - 3, obs.radius * 0.9);
        g.fillStyle(0x475569, 0.65);
        g.fillCircle(obs.x - obs.radius * 0.28, obs.y - obs.radius * 0.32, obs.radius * 0.45);
      }
    }

    // World Border
    g.lineStyle(10, 0xef4444, 0.55);
    g.strokeRect(5, 5, MAP_SIZE - 10, MAP_SIZE - 10);
  }

  // === PUBLIC CONTROLS CALLED BY REACT UI ===
  public adjustZoom(delta: number): void {
    this.targetZoom = Phaser.Math.Clamp(this.targetZoom + delta, 0.55, 1.65);
    this.emitHud();
  }

  public setZoomAbsolute(z: number): void {
    this.targetZoom = Phaser.Math.Clamp(z, 0.55, 1.65);
  }

  public setCameraMode(mode: CameraMode): void {
    if (mode === 'player') {
      if (this.playerBotId !== null) {
        const oldP = this.fighters.find((f) => f.id === this.playerBotId);
        if (oldP) oldP.isPlayer = false;
      }
      let target = this.fighters.find((f) => f.id === this.focusedBotId && f.alive);
      if (!target) {
        target = this.fighters.find((f) => f.alive);
      }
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
    let nearestD2 = 380 * 380;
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

  // === COMBAT & ULTIMATE ACTIONS ===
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
        // Tangmen Special: Drop Explosive Trap & back-dash!
        this.traps.push({
          id: this.entitySeq++,
          ownerId: f.id,
          x: f.x,
          y: f.y,
          radius: 56,
          damage: Math.round(damage),
          life: 12000,
          armedTimer: 350,
        });
        f.dashTimer = DASH_DURATION_MS;
        f.dashVx = -Math.cos(angle) * 480;
        f.dashVy = -Math.sin(angle) * 480;
        if (this.isPointInView(f.x, f.y)) {
          this.spawnFloatingText(f.x, f.y - 26, 'BẪY NỔ!', '#ec4899', 13);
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

    if (this.isPointInView(f.x, f.y)) {
      soundFX.playSlash(kind !== 'light');
    }
  };

  private triggerUltimate = (f: Fighter, angle: number): void => {
    if (!f.alive || !f.ultimateId || f.ultimateCooldown > 0 || f.staggerTimer > 0) return;

    const ult = ULTIMATE_CONFIGS[f.ultimateId];
    f.ultimateCooldown = ult.cooldownMs;
    f.healTimer = 0;
    f.facing = angle;
    f.lastActionIntensity += 130;

    if (this.isPointInView(f.x, f.y)) {
      this.spawnFloatingText(f.x, f.y - 42, `★ ${ult.name.toUpperCase()}!`, ult.hex, 18);
      soundFX.playParry();
      if (Math.hypot(f.x - this.camX, f.y - this.camY) < 550) {
        this.cameras.main.shake(180, 0.0065);
      }
    }

    this.rings.push({
      x: f.x,
      y: f.y,
      radius: 16,
      maxRadius: 145,
      color: ult.color,
      life: 360,
      maxLife: 360,
      lineWidth: 5,
    });

    if (f.ultimateId === 'van_kiem') {
      // Vạn Kiếm Quy Tông: Rain 14 sky swords around target zone
      const tx = f.x + Math.cos(angle) * 180;
      const ty = f.y + Math.sin(angle) * 180;
      for (let i = 0; i < 14; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * 165;
        this.skySwords.push({
          x: tx + Math.cos(a) * r,
          y: ty + Math.sin(a) * r,
          ownerId: f.id,
          delay: 120 + i * 75,
          struck: false,
          life: 480,
          damage: 78,
        });
      }
    } else if (f.ultimateId === 'loi_dinh') {
      // Lôi Đình Trảm: Chain lightning slash across up to 5 nearby enemies
      const targets = this.fighters
        .filter((o) => o.alive && o.id !== f.id && Math.hypot(o.x - f.x, o.y - f.y) < 380)
        .sort((a, b) => Math.hypot(a.x - f.x, a.y - f.y) - Math.hypot(b.x - f.x, b.y - f.y))
        .slice(0, 5);

      let prevX = f.x;
      let prevY = f.y;
      for (const t of targets) {
        this.lightningArcs.push({
          x1: prevX,
          y1: prevY,
          x2: t.x,
          y2: t.y,
          life: 360,
          maxLife: 360,
        });
        prevX = t.x;
        prevY = t.y;
        this.applyDirectDamage(f, t, 115, true, true);
      }
      if (targets.length > 0) {
        const last = targets[targets.length - 1];
        f.x = Phaser.Math.Clamp(last.x - Math.cos(angle) * 32, 40, MAP_SIZE - 40);
        f.y = Phaser.Math.Clamp(last.y - Math.sin(angle) * 32, 40, MAP_SIZE - 40);
      }
    } else if (f.ultimateId === 'kim_chung') {
      // Hộ Thể Kim Chung: 2.5s Invulnerable Golden Bell + Reflects 70% damage!
      f.invulnerableTimer = 2500;
      f.stamina = f.maxStamina;
    } else if (f.ultimateId === 'bao_tien') {
      // Bão Tiễn Xuyên Tâm: 12 piercing emerald arrows in a wide fan!
      for (let i = 0; i < 12; i++) {
        const spread = -0.62 + (i / 11) * 1.24;
        const a = angle + spread;
        this.spawnProjectile(f, a, 760, 72, 0x34d399, 'ult_arrow', true, false);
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
    this.projectiles.push({
      id: this.entitySeq++,
      ownerId: owner.id,
      x: owner.x + Math.cos(angle) * (owner.radius + 10),
      y: owner.y + Math.sin(angle) * (owner.radius + 10),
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

    if (this.isPointInView(f.x, f.y)) soundFX.playDash();
  };

  private triggerEscape = (f: Fighter): void => {
    if (!f.alive || f.escapeCooldown > 0) return;
    f.staggerTimer = 0;
    f.attack = null;
    f.escapeCooldown = ESCAPE_COOLDOWN_MS;

    this.rings.push({
      x: f.x,
      y: f.y,
      radius: 16,
      maxRadius: 125,
      color: 0x38bdf8,
      life: 280,
      maxLife: 280,
      lineWidth: 4.5,
    });

    if (this.isPointInView(f.x, f.y)) {
      this.spawnFloatingText(f.x, f.y - 28, 'THOÁT HIỂM!', '#38bdf8', 15);
      soundFX.playDash();
    }

    for (const other of this.fighters) {
      if (!other.alive || other.id === f.id) continue;
      const d = Math.hypot(other.x - f.x, other.y - f.y);
      if (d < 130) {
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
      if (this.isPointInView(f.x, f.y)) {
        this.spawnFloatingText(f.x, f.y - 26, 'Bị Ăn Mòn!', '#f87171', 12);
      }
      return;
    }
    f.healTimer = HEAL_DURATION_MS;
  };

  // === MAIN UPDATE LOOP ===
  public update(_time: number, delta: number): void {
    const clampedDelta = Math.min(delta, 50);
    const totalSimMs = clampedDelta * this.speedMultiplier;

    const steps = this.speedMultiplier;
    const stepMs = totalSimMs / steps;

    for (let s = 0; s < steps; s++) {
      this.stepSimulation(stepMs);
    }

    this.updateCamera(clampedDelta);
    this.updateVisualEffects(clampedDelta);
    this.renderFrame();

    this.hudEmitTimer += clampedDelta;
    if (this.hudEmitTimer >= 100) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }
  }

  private stepSimulation(dtMs: number): void {
    const dtSec = dtMs / 1000;
    this.matchTimeSec += dtSec;

    // 1. Storm Phases (50s each -> ~4.5 minute tactical battle!)
    this.stormTimer += dtSec;
    const phaseInterval = 50;
    if (this.stormTimer >= phaseInterval && this.stormPhase < 5) {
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

    // 2. Player Input
    if (this.cameraMode === 'player' && this.playerBotId !== null) {
      const player = this.fighters.find((f) => f.id === this.playerBotId && f.alive);
      if (player) this.handlePlayerInput(player);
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
        const stormDps = (14 + this.stormPhase * 8) * dtSec;
        f.hp -= stormDps;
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
          if (this.isPointInView(f.x, f.y)) {
            this.spawnFloatingText(f.x, f.y - 24, `+${Math.round(healed)} HP`, '#34d399', 13);
          }
        }
      }

      if (!f.isPlayer) {
        updateBotAI(f, dtMs, aiWorld, aiActions);
      }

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

      f.x = Phaser.Math.Clamp(f.x, 36, MAP_SIZE - 36);
      f.y = Phaser.Math.Clamp(f.y, 36, MAP_SIZE - 36);

      // Obstacles
      for (let o = 0; o < this.obstacles.length; o++) {
        const obs = this.obstacles[o];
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

      // Bush Stealth
      let insideBush = false;
      for (let b = 0; b < this.bushes.length; b++) {
        const bush = this.bushes[b];
        const dx = f.x - bush.x;
        const dy = f.y - bush.y;
        if (dx * dx + dy * dy < bush.radius * bush.radius) {
          insideBush = true;
          break;
        }
      }
      f.inBush = insideBush;
      const targetAlpha =
        insideBush && !f.attack
          ? CLASS_CONFIGS[f.classId].stealthInBush
            ? 0.24
            : 0.45
          : 1;
      f.stealthAlpha += (targetAlpha - f.stealthAlpha) * 0.16;

      // Water Ripples
      let inWater = false;
      for (let w = 0; w < this.waterPools.length; w++) {
        const p = this.waterPools[w];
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
          f.waterRippleTimer = 210;
          if (this.isPointInView(f.x, f.y)) {
            this.rings.push({
              x: f.x,
              y: f.y + 4,
              radius: 6,
              maxRadius: 34,
              color: 0x38bdf8,
              life: 380,
              maxLife: 380,
              lineWidth: 2,
            });
          }
        }
      }

      // Chests
      for (let c = 0; c < this.chests.length; c++) {
        const chest = this.chests[c];
        if (chest.opened) continue;
        const dx = f.x - chest.x;
        const dy = f.y - chest.y;
        if (dx * dx + dy * dy < 42 * 42) {
          this.openChest(f, chest);
        }
      }

      // Skill Scrolls pickup (Cuộn Bí Kíp!)
      for (let scIdx = 0; scIdx < this.scrolls.length; scIdx++) {
        const sc = this.scrolls[scIdx];
        if (sc.picked) continue;
        const dx = f.x - sc.x;
        const dy = f.y - sc.y;
        if (dx * dx + dy * dy < 38 * 38) {
          sc.picked = true;
          f.ultimateId = sc.ultimateId;
          f.ultimateCooldown = 0;
          const ultCfg = ULTIMATE_CONFIGS[sc.ultimateId];
          if (this.isPointInView(f.x, f.y)) {
            this.spawnFloatingText(f.x, f.y - 30, `Bí Kíp: ${ultCfg.shortName}!`, ultCfg.hex, 14);
          }
        }
      }

      if (f.attack) {
        this.updateFighterAttack(f, dtMs);
      }
    }

    // 3. Update Projectiles (with Parry Reflection!)
    this.updateProjectiles(dtMs);

    // 4. Update Tangmen Explosive Traps
    this.updateTraps(dtMs);

    // 5. Update Sky Swords (Vạn Kiếm Quy Tông)
    this.updateSkySwords(dtMs);

    // 6. Soft Fighter Separation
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
          const nx = dx / d;
          const ny = dy / d;
          a.x -= nx * overlap;
          a.y -= ny * overlap;
          b.x += nx * overlap;
          b.y += ny * overlap;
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

  private updateProjectiles(dtMs: number): void {
    const dtSec = dtMs / 1000;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dtMs;
      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec;

      if (p.life <= 0 || p.x < 0 || p.x > MAP_SIZE || p.y < 0 || p.y > MAP_SIZE) {
        this.projectiles.splice(i, 1);
        continue;
      }

      // Hit obstacles
      let hitWall = false;
      for (let o = 0; o < this.obstacles.length; o++) {
        const obs = this.obstacles[o];
        const dx = p.x - obs.x;
        const dy = p.y - obs.y;
        if (dx * dx + dy * dy < obs.radius * obs.radius) {
          hitWall = true;
          break;
        }
      }
      if (hitWall) {
        this.projectiles.splice(i, 1);
        continue;
      }

      // Hit fighters
      let consumed = false;
      for (let j = 0; j < this.fighters.length; j++) {
        const target = this.fighters[j];
        if (!target.alive || target.id === p.ownerId || p.hitIds.has(target.id)) continue;

        const dx = target.x - p.x;
        const dy = target.y - p.y;
        const hitR = target.radius + 9;
        if (dx * dx + dy * dy > hitR * hitR) continue;

        if (target.dashTimer > 0) {
          p.hitIds.add(target.id);
          if (this.isPointInView(target.x, target.y)) {
            this.spawnFloatingText(target.x, target.y - 24, 'NÉ!', '#94a3b8', 12);
          }
          continue;
        }

        // === PROJECTILE PARRY REFLECTION! ===
        if (target.parryWindowTimer > 0) {
          target.parryWindowTimer = 0;
          target.parryCooldown = 450;
          target.parries++;
          target.parryFlashTimer = 300;
          target.hp = Math.min(target.maxHp, target.hp + 55);
          target.lastActionIntensity += 95;

          // Reflect projectile back at 1.45x speed & 1.5x damage!
          p.vx = -p.vx * 1.45;
          p.vy = -p.vy * 1.45;
          p.angle = Math.atan2(p.vy, p.vx);
          p.ownerId = target.id;
          p.damage = Math.round(p.damage * 1.5);
          p.color = 0xfacc15;
          p.reflected = true;
          p.life = 900;
          p.hitIds.clear();

          this.rings.push({
            x: target.x,
            y: target.y,
            radius: 10,
            maxRadius: 72,
            color: 0xfacc15,
            life: 260,
            maxLife: 260,
            lineWidth: 4.5,
          });

          if (this.isPointInView(target.x, target.y)) {
            this.spawnFloatingText(target.x, target.y - 30, 'PARRY PHẢN ĐẠN!', '#facc15', 16);
            soundFX.playParry();
          }
          continue;
        }

        p.hitIds.add(target.id);
        const owner = this.fighters.find((f) => f.id === p.ownerId) ?? null;
        this.applyDirectDamage(owner, target, p.damage, p.pierce, false);
        if (p.poison) {
          target.poisonSlowTimer = 2500;
        }

        if (!p.pierce) {
          consumed = true;
          break;
        }
      }

      if (consumed) {
        this.projectiles.splice(i, 1);
      }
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
      if (tr.life <= 0) {
        this.traps.splice(i, 1);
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
        this.rings.push({
          x: tr.x,
          y: tr.y,
          radius: 12,
          maxRadius: tr.radius + 32,
          color: 0xec4899,
          life: 300,
          maxLife: 300,
          lineWidth: 5,
        });
        for (const f of this.fighters) {
          if (!f.alive || f.id === tr.ownerId) continue;
          if (Math.hypot(f.x - tr.x, f.y - tr.y) < tr.radius + 30) {
            this.applyDirectDamage(owner, f, tr.damage, false, true);
            f.poisonSlowTimer = 2500;
          }
        }
        if (this.isPointInView(tr.x, tr.y)) {
          soundFX.playHit(true);
        }
        this.traps.splice(i, 1);
      }
    }
  }

  private updateSkySwords(dtMs: number): void {
    for (let i = this.skySwords.length - 1; i >= 0; i--) {
      const sw = this.skySwords[i];
      if (sw.delay > 0) {
        sw.delay -= dtMs;
        continue;
      }
      if (!sw.struck) {
        sw.struck = true;
        const owner = this.fighters.find((f) => f.id === sw.ownerId) ?? null;
        this.rings.push({
          x: sw.x,
          y: sw.y,
          radius: 8,
          maxRadius: 48,
          color: 0x38bdf8,
          life: 240,
          maxLife: 240,
          lineWidth: 3,
        });
        for (const f of this.fighters) {
          if (!f.alive || f.id === sw.ownerId) continue;
          if (Math.hypot(f.x - sw.x, f.y - sw.y) < 52) {
            this.applyDirectDamage(owner, f, sw.damage, true, false);
          }
        }
      }
      sw.life -= dtMs;
      if (sw.life <= 0) this.skySwords.splice(i, 1);
    }
  }

  private handlePlayerInput(player: Fighter): void {
    const cfg = CLASS_CONFIGS[player.classId];
    const moveSpd = cfg.moveSpeed * (player.poisonSlowTimer > 0 ? 0.65 : 1);

    if (Phaser.Input.Keyboard.JustDown(this.keys.Q)) this.triggerEscape(player);
    if (Phaser.Input.Keyboard.JustDown(this.keys.U)) this.triggerUltimate(player, player.facing);

    if (player.staggerTimer > 0) {
      player.vx = 0;
      player.vy = 0;
      return;
    }

    let mx = this.joyX;
    let my = this.joyY;
    if (this.keys.W.isDown || this.keys.UP.isDown) my -= 1;
    if (this.keys.S.isDown || this.keys.DOWN.isDown) my += 1;
    if (this.keys.A.isDown || this.keys.LEFT.isDown) mx -= 1;
    if (this.keys.D.isDown || this.keys.RIGHT.isDown) mx += 1;

    const len = Math.hypot(mx, my);
    if (len > 0.1) {
      const clampedLen = Math.min(1, len);
      mx = (mx / len) * clampedLen;
      my = (my / len) * clampedLen;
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

    if (Math.hypot(this.joyX, this.joyY) <= 0.15) {
      const pointer = this.input.activePointer;
      if (!pointer.wasTouch) {
        const worldPt = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
        const aimAngle = Math.atan2(worldPt.y - player.y, worldPt.x - player.x);
        if (!player.attack) player.facing = aimAngle;
      }
    }

    if (Phaser.Input.Keyboard.JustDown(this.keys.SPACE)) {
      const dashAngle = len > 0.1 ? Math.atan2(my, mx) : player.facing;
      this.triggerDash(player, dashAngle);
    }
    if (
      Phaser.Input.Keyboard.JustDown(this.keys.E) ||
      Phaser.Input.Keyboard.JustDown(this.keys.SHIFT)
    ) {
      this.triggerParry(player);
    }
    if (Phaser.Input.Keyboard.JustDown(this.keys.F)) this.startAttack(player, 'special', player.facing);
    if (Phaser.Input.Keyboard.JustDown(this.keys.J)) this.startAttack(player, 'light', player.facing);
    if (Phaser.Input.Keyboard.JustDown(this.keys.K)) this.startAttack(player, 'heavy', player.facing);
    if (Phaser.Input.Keyboard.JustDown(this.keys.R)) this.startHeal(player);
  }

  private openChest(f: Fighter, chest: LootChest): void {
    chest.opened = true;
    const rCfg = RARITY_CONFIGS[chest.rarity];

    if (chest.lootKind === 'scroll') {
      const ultId = ULTIMATE_LIST[Math.floor(Math.random() * ULTIMATE_LIST.length)];
      f.ultimateId = ultId;
      f.ultimateCooldown = 0;
      const uCfg = ULTIMATE_CONFIGS[ultId];
      if (this.isPointInView(f.x, f.y)) {
        this.spawnFloatingText(f.x, f.y - 28, `Bí Kíp: ${uCfg.shortName}!`, uCfg.hex, 14);
      }
    } else if (chest.lootKind === 'weapon') {
      if (rCfg.tier > RARITY_CONFIGS[f.weaponRarity].tier) {
        f.weaponRarity = chest.rarity;
        if (this.isPointInView(f.x, f.y)) {
          this.spawnFloatingText(f.x, f.y - 26, `Vũ khí ${rCfg.name}!`, rCfg.hex, 13);
        }
      }
    } else if (chest.lootKind === 'armor') {
      if (rCfg.tier >= RARITY_CONFIGS[f.armorRarity].tier) {
        f.armorRarity = chest.rarity;
        f.maxArmor = rCfg.armorBonus;
        f.armor = rCfg.armorBonus;
        if (this.isPointInView(f.x, f.y)) {
          this.spawnFloatingText(f.x, f.y - 26, `Giáp ${rCfg.name}!`, rCfg.hex, 13);
        }
      }
    } else {
      f.potions = Math.min(3, f.potions + 1);
      if (this.isPointInView(f.x, f.y)) {
        this.spawnFloatingText(f.x, f.y - 26, '+1 Bình Máu', '#34d399', 13);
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
          // Ranged classes spawn projectiles!
          if (attacker.classId === 'archer') {
            if (atk.kind === 'special') {
              // Mưa Tên: 5-arrow fan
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
            // Đường Môn: 3 poisoned shurikens in a fan!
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
          atk.fired = true;
          return;
        }

        // Melee Slash Trail
        this.slashes.push({
          x: attacker.x,
          y: attacker.y,
          angle: atk.angle,
          arcRad: atk.arcRad,
          range: atk.range,
          color: atk.hyperArmor ? 0xf59e0b : cfg.color,
          accentColor: atk.hyperArmor ? 0xfef08a : 0xffffff,
          life: 185,
          maxLife: 185,
          heavy: atk.kind !== 'light',
          kind:
            atk.arcRad >= Math.PI * 1.9
              ? 'ring'
              : attacker.classId === 'spear'
              ? 'thrust'
              : attacker.classId === 'assassin'
              ? 'double_arc'
              : 'arc',
          swingDir: atk.swingDir,
        });
      }
      return;
    }

    if (atk.phase === 'active') {
      if (!cfg.isRanged) {
        const hitRange = atk.range + FIGHTER_RADIUS;
        const hitRangeSq = hitRange * hitRange;

        for (let i = 0; i < this.fighters.length; i++) {
          const target = this.fighters[i];
          if (!target.alive || target.id === attacker.id || atk.hitIds.has(target.id)) continue;

          const dx = target.x - attacker.x;
          const dy = target.y - attacker.y;
          if (dx * dx + dy * dy > hitRangeSq) continue;

          if (atk.arcRad < Math.PI * 1.9) {
            const angleToTarget = Math.atan2(dy, dx);
            const diff = Math.abs(Phaser.Math.Angle.Wrap(angleToTarget - atk.angle));
            if (diff > atk.arcRad * 0.54) continue;
          }

          atk.hitIds.add(target.id);

          if (target.dashTimer > 0) {
            if (this.isPointInView(target.x, target.y)) {
              this.spawnFloatingText(target.x, target.y - 24, 'NÉ!', '#94a3b8', 12);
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

    if (atk.phase === 'recovery') {
      if (atk.timer >= atk.recoveryMs) attacker.attack = null;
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

    this.rings.push({
      x: midX,
      y: midY,
      radius: 10,
      maxRadius: 96,
      color: 0xfacc15,
      life: 300,
      maxLife: 300,
      lineWidth: 5,
    });
    this.rings.push({
      x: midX,
      y: midY,
      radius: 6,
      maxRadius: 54,
      color: 0xffffff,
      life: 180,
      maxLife: 180,
      lineWidth: 3,
    });

    if (this.isPointInView(midX, midY)) {
      this.spawnFloatingText(midX, midY - 30, 'PARRY!', '#facc15', 22);
      soundFX.playParry();
      if (Math.hypot(midX - this.camX, midY - this.camY) < 440) {
        this.cameras.main.shake(130, 0.0055);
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
    // Hộ Thể Kim Chung invulnerability & 70% damage reflect!
    if (target.invulnerableTimer > 0) {
      if (this.isPointInView(target.x, target.y)) {
        this.spawnFloatingText(target.x, target.y - 28, 'KIM CHUNG PHẢN!', '#fbbf24', 13);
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
      const armorAbsorb = remainingDmg * (1 - pierce);
      const absorbed = Math.min(target.armor, armorAbsorb);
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

    if (this.isPointInView(target.x, target.y)) {
      this.spawnFloatingText(
        target.x + (Math.random() - 0.5) * 18,
        target.y - 22,
        `-${finalDmg}`,
        heavy ? '#fb7185' : '#f8fafc',
        heavy ? 16 : 13
      );
      soundFX.playHit(heavy);
    }

    if (target.hp <= 0) {
      this.handleFighterDeath(target, attacker, false);
    }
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
    } else if (this.isPointInView(target.x, target.y)) {
      this.spawnFloatingText(target.x, target.y - 36, 'BÁ THỂ!', '#f97316', 13);
    }

    if (atk.kind !== 'light' && Math.hypot(target.x - this.camX, target.y - this.camY) < 400) {
      this.cameras.main.shake(90, 0.0035);
    }
  }

  private handleFighterDeath(victim: Fighter, killer: Fighter | null, viaStorm: boolean): void {
    victim.alive = false;
    victim.hp = 0;
    victim.attack = null;

    // Drop a glowing Skill Scroll on death (55% chance or if victim had one!)
    if (victim.ultimateId || Math.random() < 0.45) {
      this.scrolls.push({
        id: this.entitySeq++,
        x: victim.x,
        y: victim.y,
        ultimateId:
          victim.ultimateId ?? ULTIMATE_LIST[Math.floor(Math.random() * ULTIMATE_LIST.length)],
        picked: false,
        pulsePhase: 0,
      });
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

    this.rings.push({
      x: victim.x,
      y: victim.y,
      radius: 12,
      maxRadius: 68,
      color: 0xef4444,
      life: 320,
      maxLife: 320,
      lineWidth: 4,
    });

    if (this.isPointInView(victim.x, victim.y)) soundFX.playKill();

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

  private updateCamera(dtMs: number): void {
    // Smooth zoom lerp
    this.currentZoom += (this.targetZoom - this.currentZoom) * 0.12;
    this.cameras.main.setZoom(this.currentZoom);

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

        for (let i = 0; i < this.fighters.length; i++) {
          const f = this.fighters[i];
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
          this.autoCamSwitchTimer = 4200; // Smoother hold so viewers enjoy full 1v1s!
        } else {
          this.autoCamSwitchTimer = 1400;
        }
      }
      targetFighter = this.fighters.find((f) => f.id === this.focusedBotId && f.alive);
    }

    if (targetFighter) {
      const lerp = this.cameraMode === 'player' ? 0.16 : 0.055;
      this.camX += (targetFighter.x - this.camX) * lerp;
      this.camY += (targetFighter.y - this.camY) * lerp;
    }

    this.cameras.main.centerOn(this.camX, this.camY);
  }

  private updateVisualEffects(dtMs: number): void {
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      this.slashes[i].life -= dtMs;
      if (this.slashes[i].life <= 0) this.slashes.splice(i, 1);
    }
    for (let i = this.lightningArcs.length - 1; i >= 0; i--) {
      this.lightningArcs[i].life -= dtMs;
      if (this.lightningArcs[i].life <= 0) this.lightningArcs.splice(i, 1);
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dtMs;
      const t = 1 - r.life / r.maxLife;
      r.radius = 8 + (r.maxRadius - 8) * t;
      if (r.life <= 0) this.rings.splice(i, 1);
    }

    const dtSec = dtMs / 1000;
    for (let i = 0; i < this.floatingPool.length; i++) {
      const item = this.floatingPool[i];
      if (!item.active) continue;
      item.life -= dtMs;
      if (item.life <= 0) {
        item.active = false;
        item.text.setVisible(false);
      } else {
        item.text.y += item.vy * dtSec;
        item.text.setAlpha(Math.min(1, (item.life / item.maxLife) * 1.6));
      }
    }
  }

  private spawnFloatingText(
    x: number,
    y: number,
    msg: string,
    color: string,
    fontSize = 14
  ): void {
    for (let i = 0; i < this.floatingPool.length; i++) {
      const item = this.floatingPool[i];
      if (!item.active) {
        item.active = true;
        item.life = 820;
        item.maxLife = 820;
        item.vy = -44;
        item.text
          .setPosition(x, y)
          .setText(msg)
          .setColor(color)
          .setFontSize(fontSize)
          .setAlpha(1)
          .setVisible(true);
        return;
      }
    }
  }

  private isPointInView(x: number, y: number): boolean {
    const view = this.cameras.main.worldView;
    const pad = 220 / Math.max(0.5, this.currentZoom);
    return x >= view.x - pad && x <= view.right + pad && y >= view.y - pad && y <= view.bottom + pad;
  }

  private renderFrame(): void {
    const wg = this.worldGfx;
    const fg = this.fxGfx;
    const sg = this.stormGfx;
    wg.clear();
    fg.clear();
    sg.clear();

    const nowSec = performance.now() * 0.004;
    void this.bgTile; // keeps bgTile referenced cleanly

    // 1. Flickering Campfires in Treasure Camps
    for (const cf of this.campfires) {
      if (!this.isPointInView(cf.x, cf.y)) continue;
      const flicker = Math.sin(nowSec * 6 + cf.phase) * 4;
      wg.fillStyle(0xf97316, 0.22);
      wg.fillCircle(cf.x, cf.y, 44 + flicker);
      wg.fillStyle(0x78350f, 1);
      wg.fillCircle(cf.x, cf.y, 13);
      wg.fillStyle(0xf97316, 0.95);
      wg.fillCircle(cf.x, cf.y - 2, 10 + flicker * 0.35);
      wg.fillStyle(0xfef08a, 0.95);
      wg.fillCircle(cf.x, cf.y - 4, 5.5);
    }

    // 2. Loot Chests
    for (let i = 0; i < this.chests.length; i++) {
      const c = this.chests[i];
      if (c.opened || !this.isPointInView(c.x, c.y)) continue;
      const rCfg = RARITY_CONFIGS[c.rarity];
      const pulse = 0.55 + Math.sin(nowSec + c.pulsePhase) * 0.25;
      const boxColor = c.lootKind === 'scroll' ? 0xfacc15 : rCfg.color;

      wg.fillStyle(boxColor, 0.24 * pulse);
      wg.fillCircle(c.x, c.y, 22);
      wg.fillStyle(0x1e293b, 1);
      wg.fillRoundedRect(c.x - 12, c.y - 9, 24, 18, 4);
      wg.lineStyle(2.2, boxColor, 0.95);
      wg.strokeRoundedRect(c.x - 12, c.y - 9, 24, 18, 4);
      wg.fillStyle(boxColor, 1);
      wg.fillRect(c.x - 3, c.y - 3, 6, 6);
    }

    // 3. Glowing Skill Scrolls (Cuộn Bí Kíp!)
    for (let i = 0; i < this.scrolls.length; i++) {
      const sc = this.scrolls[i];
      if (sc.picked || !this.isPointInView(sc.x, sc.y)) continue;
      const uCfg = ULTIMATE_CONFIGS[sc.ultimateId];
      const bob = Math.sin(nowSec * 3 + sc.pulsePhase) * 3;
      wg.fillStyle(uCfg.color, 0.25);
      wg.fillCircle(sc.x, sc.y, 18 + bob * 0.6);
      // Rolled ancient scroll graphic
      wg.fillStyle(0xfef3c7, 1);
      wg.fillRoundedRect(sc.x - 10, sc.y - 5 + bob, 20, 10, 3);
      wg.lineStyle(2, uCfg.color, 1);
      wg.strokeRoundedRect(sc.x - 10, sc.y - 5 + bob, 20, 10, 3);
      wg.fillStyle(0xdc2626, 1);
      wg.fillRect(sc.x - 2, sc.y - 5 + bob, 4, 10);
    }

    // 4. Tangmen Explosive Traps
    for (const tr of this.traps) {
      if (!this.isPointInView(tr.x, tr.y)) continue;
      wg.fillStyle(0xec4899, 0.16);
      wg.fillCircle(tr.x, tr.y, tr.radius);
      wg.lineStyle(1.8, 0xec4899, 0.7);
      wg.strokeCircle(tr.x, tr.y, tr.radius);
      wg.fillStyle(0xf43f5e, 1);
      wg.fillCircle(tr.x, tr.y, 6);
    }

    // 5. High-Detail Wuxia Fighters + Bars + Labels
    let labelIdx = 0;
    for (let i = 0; i < this.fighters.length; i++) {
      const f = this.fighters[i];
      if (!f.alive || !this.isPointInView(f.x, f.y)) continue;

      const isFocused = f.id === this.focusedBotId;

      if (f.attack && f.attack.phase === 'startup' && !CLASS_CONFIGS[f.classId].isRanged) {
        const progress = f.attack.timer / f.attack.startupMs;
        const telegraphColor = f.attack.hyperArmor
          ? 0xf97316
          : f.attack.kind !== 'light'
          ? 0xf43f5e
          : 0x38bdf8;
        fg.fillStyle(telegraphColor, 0.12 + progress * 0.22);
        fg.lineStyle(2, telegraphColor, 0.55 + progress * 0.4);
        fg.beginPath();
        fg.moveTo(f.x, f.y);
        fg.arc(
          f.x,
          f.y,
          f.attack.range,
          f.attack.angle - f.attack.arcRad * 0.5,
          f.attack.angle + f.attack.arcRad * 0.5,
          false
        );
        fg.closePath();
        fg.fillPath();
        fg.strokePath();
      }

      drawWuxiaFighter(wg, fg, f, nowSec, isFocused);

      const barW = 38;
      const barX = f.x - barW / 2;
      const barY = f.y - f.radius - 17;

      wg.fillStyle(0x020617, 0.82);
      wg.fillRect(barX - 1, barY - 1, barW + 2, 6);
      const hpRatio = Math.max(0, f.hp / f.maxHp);
      wg.fillStyle(f.isPlayer ? 0x38bdf8 : hpRatio < 0.3 ? 0xef4444 : 0x10b981, 0.95);
      wg.fillRect(barX, barY, barW * hpRatio, 4);

      if (f.armor > 0) {
        const armorRatio = Math.min(1, f.armor / Math.max(1, f.maxArmor));
        wg.fillStyle(0x60a5fa, 0.95);
        wg.fillRect(barX, barY - 2, barW * armorRatio, 2);
      }

      const stamRatio = Math.max(0, f.stamina / f.maxStamina);
      wg.fillStyle(0xfbbf24, 0.85);
      wg.fillRect(barX, barY + 5, barW * stamRatio, 2);

      if (labelIdx < this.nameLabels.length) {
        const lbl = this.nameLabels[labelIdx++];
        lbl.setPosition(f.x, barY - 3);
        const ultTag = f.ultimateId ? '★ ' : '';
        lbl.setText(f.kills > 0 ? `${ultTag}${f.name} [${f.kills}]` : `${ultTag}${f.name}`);
        lbl.setColor(f.isPlayer ? '#38bdf8' : isFocused ? '#fde047' : '#e2e8f0');
        lbl.setAlpha(f.stealthAlpha);
        lbl.setVisible(true);
      }
    }

    for (let i = labelIdx; i < this.nameLabels.length; i++) {
      this.nameLabels[i].setVisible(false);
    }

    // 6. Ranged Projectiles (Arrows & Poison Shurikens)
    for (const p of this.projectiles) {
      if (!this.isPointInView(p.x, p.y)) continue;
      const cos = Math.cos(p.angle);
      const sin = Math.sin(p.angle);
      if (p.kind === 'shuriken') {
        fg.fillStyle(p.color, 1);
        fg.fillCircle(p.x, p.y, 5);
        fg.lineStyle(2, 0xffffff, 0.9);
        fg.lineBetween(p.x - 7, p.y, p.x + 7, p.y);
        fg.lineBetween(p.x, p.y - 7, p.x, p.y + 7);
      } else {
        // Gleaming Arrow with trail
        fg.lineStyle(p.kind === 'ult_arrow' ? 4.5 : 3, p.color, 0.95);
        fg.lineBetween(p.x - cos * 22, p.y - sin * 22, p.x + cos * 12, p.y + sin * 12);
        fg.lineStyle(1.5, 0xffffff, 0.9);
        fg.lineBetween(p.x - cos * 10, p.y - sin * 10, p.x + cos * 14, p.y + sin * 14);
      }
    }

    // 7. Vạn Kiếm Quy Tông Sky Swords FX
    for (const sw of this.skySwords) {
      if (!this.isPointInView(sw.x, sw.y)) continue;
      if (sw.delay > 0) {
        fg.lineStyle(1.5, 0x38bdf8, 0.5);
        fg.strokeCircle(sw.x, sw.y, 18);
      } else {
        const a = Math.max(0, sw.life / 480);
        fg.lineStyle(4, 0x38bdf8, a);
        fg.lineBetween(sw.x, sw.y - 42 * a, sw.x, sw.y + 10);
        fg.lineStyle(2, 0xffffff, a);
        fg.lineBetween(sw.x, sw.y - 36 * a, sw.x, sw.y + 10);
      }
    }

    // 8. Lôi Đình Trảm Lightning Arcs FX
    for (const arc of this.lightningArcs) {
      const a = Math.max(0, arc.life / arc.maxLife);
      fg.lineStyle(5, 0xfacc15, a * 0.95);
      fg.lineBetween(arc.x1, arc.y1, arc.x2, arc.y2);
      fg.lineStyle(2, 0xffffff, a);
      fg.lineBetween(arc.x1, arc.y1, arc.x2, arc.y2);
    }

    // 9. Bamboo Stealth Bushes OVER fighters
    for (let i = 0; i < this.bushes.length; i++) {
      const b = this.bushes[i];
      if (!this.isPointInView(b.x, b.y)) continue;
      fg.fillStyle(0x065f46, 0.56);
      fg.fillCircle(b.x, b.y, b.radius);
      fg.fillStyle(0x10b981, 0.24);
      fg.fillCircle(b.x - b.radius * 0.25, b.y - b.radius * 0.2, b.radius * 0.6);
      fg.fillCircle(b.x + b.radius * 0.24, b.y + b.radius * 0.18, b.radius * 0.54);
      fg.lineStyle(1.5, 0x34d399, 0.32);
      fg.strokeCircle(b.x, b.y, b.radius);
    }

    // 10. Slash Trails
    for (const s of this.slashes) {
      const alpha = Math.max(0, s.life / s.maxLife);
      if (s.kind === 'ring') {
        fg.lineStyle(s.heavy ? 12 : 7, s.color, alpha * 0.9);
        fg.strokeCircle(s.x, s.y, s.range * (1 - alpha * 0.15));
      } else if (s.kind === 'thrust') {
        const ex = s.x + Math.cos(s.angle) * s.range;
        const ey = s.y + Math.sin(s.angle) * s.range;
        fg.lineStyle(s.heavy ? 11 : 6, s.color, alpha * 0.9);
        fg.lineBetween(s.x + Math.cos(s.angle) * 14, s.y + Math.sin(s.angle) * 14, ex, ey);
      } else if (s.kind === 'double_arc') {
        fg.lineStyle(s.heavy ? 9 : 5, s.color, alpha * 0.92);
        fg.beginPath();
        fg.arc(s.x, s.y, s.range * 0.88, s.angle - s.arcRad * 0.5, s.angle + s.arcRad * 0.5, false);
        fg.strokePath();
        fg.lineStyle(s.heavy ? 6 : 3.5, 0xe879f9, alpha * 0.85);
        fg.beginPath();
        fg.arc(s.x, s.y, s.range * 0.68, s.angle - s.arcRad * 0.42, s.angle + s.arcRad * 0.42, false);
        fg.strokePath();
      } else {
        fg.lineStyle(s.heavy ? 14 : 8, s.color, alpha * 0.9);
        fg.beginPath();
        fg.arc(s.x, s.y, s.range * 0.86, s.angle - s.arcRad * 0.5, s.angle + s.arcRad * 0.5, false);
        fg.strokePath();
        fg.lineStyle(3.5, s.accentColor, alpha * 0.85);
        fg.beginPath();
        fg.arc(s.x, s.y, s.range * 0.94, s.angle - s.arcRad * 0.44, s.angle + s.arcRad * 0.44, false);
        fg.strokePath();
      }
    }

    // 11. Impact Rings & Water Ripples
    for (const r of this.rings) {
      const alpha = Math.max(0, r.life / r.maxLife);
      fg.lineStyle(r.lineWidth, r.color, alpha);
      fg.strokeCircle(r.x, r.y, r.radius);
    }

    // 12. Storm Border
    sg.lineStyle(7, 0xef4444, 0.85);
    sg.strokeCircle(this.stormCenterX, this.stormCenterY, this.stormRadius);
    sg.lineStyle(2, 0xf87171, 0.4);
    sg.strokeCircle(this.stormTargetCenterX, this.stormTargetCenterY, this.stormTargetRadius);
  }

  private emitHud(): void {
    if (!this.onHudUpdate) return;

    let aliveCount = 0;
    const minimapDots: HudSnapshot['minimapDots'] = [];

    for (let i = 0; i < this.fighters.length; i++) {
      const f = this.fighters[i];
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
}
