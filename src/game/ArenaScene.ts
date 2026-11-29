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
} from './constants';
import {
  AttackKind,
  Bush,
  CameraMode,
  Fighter,
  HudSnapshot,
  ImpactRing,
  KillFeedItem,
  LootChest,
  Obstacle,
  RarityId,
  SlashEffect,
} from './types';
import { AIActions, updateBotAI } from './ai';
import { soundFX } from './sound';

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
  private chests: LootChest[] = [];
  private slashes: SlashEffect[] = [];
  private rings: ImpactRing[] = [];
  private killFeed: KillFeedItem[] = [];
  private killFeedSeq = 1;

  // Graphics layers
  private bgGfx!: Phaser.GameObjects.Graphics;
  private worldGfx!: Phaser.GameObjects.Graphics;
  private fxGfx!: Phaser.GameObjects.Graphics;
  private stormGfx!: Phaser.GameObjects.Graphics;

  // Pooled text labels for 60 FPS
  private nameLabels: Phaser.GameObjects.Text[] = [];
  private floatingPool: FloatingTextItem[] = [];

  // Storm state
  private stormCenterX = MAP_SIZE / 2;
  private stormCenterY = MAP_SIZE / 2;
  private stormRadius = 1950;
  private stormTargetRadius = 1400;
  private stormPhase = 1;
  private stormTimer = 0;
  private matchTimeSec = 0;

  // Camera & Controls
  public cameraMode: CameraMode = 'auto';
  public speedMultiplier: 1 | 2 | 4 = 1;
  private focusedBotId: number | null = null;
  private autoCamSwitchTimer = 0;
  private camX = MAP_SIZE / 2;
  private camY = MAP_SIZE / 2;
  private playerBotId: number | null = null;

  // Input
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
    J: Phaser.Input.Keyboard.Key;
    K: Phaser.Input.Keyboard.Key;
  };

  // HUD callback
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
    this.cameras.main.setBackgroundColor('#070a12');

    this.bgGfx = this.add.graphics().setDepth(0);
    this.worldGfx = this.add.graphics().setDepth(10);
    this.fxGfx = this.add.graphics().setDepth(20);
    this.stormGfx = this.add.graphics().setDepth(30);

    // Pre-allocate 60 name labels (reused each frame only for visible fighters)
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

    // Pre-allocate 50 floating combat text objects
    for (let i = 0; i < 50; i++) {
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
        vy: -36,
        life: 0,
        maxLife: 700,
        active: false,
      });
    }

    // Keyboard setup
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
        J: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.J),
        K: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.K),
      };
    }

    // Disable right click context menu on canvas
    this.input.mouse?.disableContextMenu();

    // Pointer click: select bot in spectator mode OR attack in player mode
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      const worldPt = this.cameras.main.getWorldPoint(pointer.x, pointer.y);

      if (this.cameraMode === 'player' && this.playerBotId !== null) {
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
        return;
      }

      // Spectator click: lock onto nearest bot within 48px
      let closest: Fighter | null = null;
      let bestD2 = 52 * 52;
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

    this.resetMatch();
  }

  public resetMatch(): void {
    this.fighters = [];
    this.obstacles = [];
    this.bushes = [];
    this.chests = [];
    this.slashes = [];
    this.rings = [];
    this.killFeed = [];
    this.winnerSnapshot = null;
    this.matchTimeSec = 0;

    // Reset storm
    this.stormCenterX = MAP_SIZE / 2 + (Math.random() - 0.5) * 320;
    this.stormCenterY = MAP_SIZE / 2 + (Math.random() - 0.5) * 320;
    this.stormRadius = 1950;
    this.stormTargetRadius = 1400;
    this.stormPhase = 1;
    this.stormTimer = 0;

    // Reset player control to Spectator Auto Cam
    this.playerBotId = null;
    this.cameraMode = 'auto';
    this.autoCamSwitchTimer = 0;

    // Hide all floating texts
    for (const item of this.floatingPool) {
      item.active = false;
      item.text.setVisible(false);
    }

    // Generate Obstacles (38 stone pillars/rocks)
    let obsId = 1;
    for (let i = 0; i < 38; i++) {
      const radius = 32 + Math.random() * 34;
      const x = 220 + Math.random() * (MAP_SIZE - 440);
      const y = 220 + Math.random() * (MAP_SIZE - 440);
      // Keep central dojo clear
      if (Math.hypot(x - MAP_SIZE / 2, y - MAP_SIZE / 2) < 220) continue;
      this.obstacles.push({
        id: obsId++,
        x,
        y,
        radius,
        kind: i % 2 === 0 ? 'pillar' : 'rock',
      });
    }

    // Generate Stealth Bushes (34 bushes)
    for (let i = 0; i < 34; i++) {
      const radius = 48 + Math.random() * 24;
      const x = 180 + Math.random() * (MAP_SIZE - 360);
      const y = 180 + Math.random() * (MAP_SIZE - 360);
      this.bushes.push({ id: i + 1, x, y, radius });
    }

    // Generate Loot Chests (56 chests)
    for (let i = 0; i < 56; i++) {
      const x = 200 + Math.random() * (MAP_SIZE - 400);
      const y = 200 + Math.random() * (MAP_SIZE - 400);
      const roll = Math.random();
      const rarity: RarityId =
        roll < 0.14 ? 'legendary' : roll < 0.4 ? 'epic' : roll < 0.75 ? 'rare' : 'common';
      const lootRoll = Math.random();
      const lootKind = lootRoll < 0.45 ? 'weapon' : lootRoll < 0.78 ? 'armor' : 'potion';
      this.chests.push({
        id: i + 1,
        x,
        y,
        rarity,
        opened: false,
        lootKind,
        pulsePhase: Math.random() * Math.PI * 2,
      });
    }

    // Spawn 60 Bots distributed across arena
    for (let i = 0; i < BOT_COUNT; i++) {
      const classId = CLASS_LIST[i % CLASS_LIST.length];
      const cfg = CLASS_CONFIGS[classId];
      // Ring + jitter spawn so fights start fast and evenly
      const angle = (i / BOT_COUNT) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const dist = 280 + Math.random() * 1180;
      let sx = Phaser.Math.Clamp(MAP_SIZE / 2 + Math.cos(angle) * dist, 140, MAP_SIZE - 140);
      let sy = Phaser.Math.Clamp(MAP_SIZE / 2 + Math.sin(angle) * dist, 140, MAP_SIZE - 140);

      // Push out of obstacles
      for (const obs of this.obstacles) {
        const d = Math.hypot(sx - obs.x, sy - obs.y);
        if (d < obs.radius + FIGHTER_RADIUS + 10) {
          const a = Math.atan2(sy - obs.y, sx - obs.x);
          sx = obs.x + Math.cos(a) * (obs.radius + FIGHTER_RADIUS + 14);
          sy = obs.y + Math.sin(a) * (obs.radius + FIGHTER_RADIUS + 14);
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
        stealthAlpha: 1,
        hitFlashTimer: 0,
        parryFlashTimer: 0,
        lastActionIntensity: 0,
        lastAttackerId: null,

        isPlayer: false,
        aiIntention: 'Tuần tra tìm địch',
        aiTargetId: null,
        aiStrafeDir: Math.random() < 0.5 ? -1 : 1,
        aiDecisionTimer: Math.random() * 200,
        aiSkillLevel: 0.62 + Math.random() * 0.34,
        aiWanderAngle: Math.random() * Math.PI * 2,
        aiAggroTimer: 0,
      });
    }

    this.focusedBotId = this.fighters[0]?.id ?? null;
    this.camX = this.fighters[0]?.x ?? MAP_SIZE / 2;
    this.camY = this.fighters[0]?.y ?? MAP_SIZE / 2;

    this.drawStaticBackground();
    this.emitHud();
  }

  private drawStaticBackground(): void {
    const g = this.bgGfx;
    g.clear();

    // Base dark martial arena stone floor
    g.fillStyle(0x0b101b, 1);
    g.fillRect(0, 0, MAP_SIZE, MAP_SIZE);

    // Subtle stone grid
    g.lineStyle(1, 0x162033, 0.7);
    const step = 128;
    for (let x = 0; x <= MAP_SIZE; x += step) {
      g.lineBetween(x, 0, x, MAP_SIZE);
    }
    for (let y = 0; y <= MAP_SIZE; y += step) {
      g.lineBetween(0, y, MAP_SIZE, y);
    }

    // Decorative central dojo arena rings
    const cx = MAP_SIZE / 2;
    const cy = MAP_SIZE / 2;
    g.lineStyle(3, 0x1e293b, 0.9);
    g.strokeCircle(cx, cy, 240);
    g.lineStyle(2, 0x334155, 0.5);
    g.strokeCircle(cx, cy, 520);
    g.strokeCircle(cx, cy, 980);

    // Subtle center emblem
    g.fillStyle(0x131c2e, 0.7);
    g.fillCircle(cx, cy, 110);
    g.lineStyle(2, 0x10b981, 0.25);
    g.strokeCircle(cx, cy, 110);

    // Draw Stone Obstacles onto static bg layer
    for (const obs of this.obstacles) {
      // Shadow
      g.fillStyle(0x020617, 0.65);
      g.fillCircle(obs.x + 6, obs.y + 8, obs.radius + 2);
      // Stone body
      g.fillStyle(obs.kind === 'pillar' ? 0x1e293b : 0x263348, 1);
      g.fillCircle(obs.x, obs.y, obs.radius);
      // Inner bevel
      g.lineStyle(3, 0x334155, 0.9);
      g.strokeCircle(obs.x, obs.y, obs.radius - 2);
      g.fillStyle(0x334155, 0.55);
      g.fillCircle(obs.x - obs.radius * 0.22, obs.y - obs.radius * 0.22, obs.radius * 0.45);
    }

    // Arena outer border
    g.lineStyle(8, 0xef4444, 0.45);
    g.strokeRect(4, 4, MAP_SIZE - 8, MAP_SIZE - 8);
  }

  // === PUBLIC CONTROLS CALLED BY REACT UI ===
  public setCameraMode(mode: CameraMode): void {
    if (mode === 'player') {
      // Release old player if any
      if (this.playerBotId !== null) {
        const oldP = this.fighters.find((f) => f.id === this.playerBotId);
        if (oldP) oldP.isPlayer = false;
      }
      // Pick focused live bot or any live bot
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
        this.speedMultiplier = 1; // Normal speed when playing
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

  public setSpeed(mult: 1 | 2 | 4): void {
    this.speedMultiplier = this.cameraMode === 'player' ? 1 : mult;
    this.emitHud();
  }

  public focusNextBot(): void {
    const alive = this.fighters.filter((f) => f.alive);
    if (alive.length === 0) return;

    if (this.cameraMode === 'player') {
      this.setCameraMode('follow');
    } else {
      this.cameraMode = 'follow';
    }

    const idx = alive.findIndex((f) => f.id === this.focusedBotId);
    const next = alive[(idx + 1) % alive.length];
    this.focusedBotId = next.id;
    this.emitHud();
  }

  public focusBotById(id: number): void {
    const target = this.fighters.find((f) => f.id === id && f.alive);
    if (!target) return;
    if (this.cameraMode === 'player') {
      this.setCameraMode('follow');
    } else {
      this.cameraMode = 'follow';
    }
    this.focusedBotId = target.id;
    this.emitHud();
  }

  public jumpCameraToWorld(wx: number, wy: number): void {
    // Lock onto nearest alive bot to clicked minimap point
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
      if (this.cameraMode !== 'player') {
        this.cameraMode = 'follow';
      }
      this.emitHud();
    }
  }

  // === COMBAT ACTIONS ===
  private startAttack = (f: Fighter, kind: AttackKind, angle: number): void => {
    if (!f.alive || f.staggerTimer > 0 || f.dashTimer > 0 || f.attack !== null) return;

    const cfg = CLASS_CONFIGS[f.classId];
    if (kind === 'special' && f.specialCooldown > 0) {
      kind = 'heavy';
    }

    // Cancel heal if attacking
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
    let pierceArmor = f.classId === 'spear';

    if (kind === 'light') {
      f.comboStep = (f.comboStep % 4) + 1;
      f.comboResetTimer = 1400;
      // 4th hit in combo deals bonus damage & knock-up
      if (f.comboStep === 4) {
        damage *= 1.35;
        knockUp = true;
      }
    } else if (kind === 'heavy') {
      startup = cfg.heavyStartup;
      active = cfg.heavyActive;
      recovery = cfg.heavyRecovery;
      damage = cfg.heavyDamage * rarityMult;
      range = cfg.range * 1.1;
      hyperArmor = cfg.hyperArmorOnHeavy;
      knockUp = f.classId === 'sword';
      pierceArmor = f.classId === 'spear' || f.classId === 'greatsword';
      f.comboStep = Math.min(4, f.comboStep + 1);
      f.comboResetTimer = 1400;
    } else if (kind === 'special') {
      startup = cfg.specialStartup;
      active = cfg.specialActive;
      recovery = cfg.specialRecovery;
      damage = cfg.specialDamage * rarityMult;
      f.specialCooldown = cfg.specialCooldown;
      if (f.classId === 'greatsword') {
        arcRad = Math.PI * 2; // 360 degree sweep!
        range = cfg.range * 1.25;
        hyperArmor = true;
      } else if (f.classId === 'spear') {
        range = cfg.range * 1.32;
        pierceArmor = true;
      } else if (f.classId === 'sword' || f.classId === 'assassin') {
        // Lunge forward on special
        f.vx = Math.cos(angle) * 340;
        f.vy = Math.sin(angle) * 340;
        knockUp = f.classId === 'sword';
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
    };

    // Slight forward step on attack
    f.vx = Math.cos(angle) * 65;
    f.vy = Math.sin(angle) * 65;

    if (this.isPointInView(f.x, f.y)) {
      soundFX.playSlash(kind !== 'light');
    }
  };

  private triggerParry = (f: Fighter): void => {
    if (!f.alive || f.staggerTimer > 0 || f.parryCooldown > 0 || f.attack !== null) return;
    f.healTimer = 0;
    f.parryWindowTimer = PARRY_WINDOW_MS;
    f.parryCooldown = PARRY_COOLDOWN_MS;
    f.vx = 0;
    f.vy = 0;
  };

  private triggerDash = (f: Fighter, angle: number): void => {
    if (
      !f.alive ||
      f.staggerTimer > 0 ||
      f.dashCooldown > 0 ||
      f.stamina < DASH_STAMINA_COST
    ) {
      return;
    }
    f.healTimer = 0;
    f.attack = null; // Dash cancels recovery/startup
    f.stamina -= DASH_STAMINA_COST;
    f.dashTimer = DASH_DURATION_MS;
    f.dashCooldown = DASH_COOLDOWN_MS;
    f.facing = angle;
    f.dashVx = Math.cos(angle) * 580;
    f.dashVy = Math.sin(angle) * 580;

    if (this.isPointInView(f.x, f.y)) {
      soundFX.playDash();
    }
  };

  private triggerEscape = (f: Fighter): void => {
    if (!f.alive || f.escapeCooldown > 0) return;
    f.staggerTimer = 0;
    f.attack = null;
    f.escapeCooldown = ESCAPE_COOLDOWN_MS;

    // Knockback shockwave around fighter
    this.rings.push({
      x: f.x,
      y: f.y,
      radius: 16,
      maxRadius: 115,
      color: 0x38bdf8,
      life: 280,
      maxLife: 280,
    });

    if (this.isPointInView(f.x, f.y)) {
      this.spawnFloatingText(f.x, f.y - 28, 'THOÁT HIỂM!', '#38bdf8', 15);
      soundFX.playDash();
    }

    for (const other of this.fighters) {
      if (!other.alive || other.id === f.id) continue;
      const d = Math.hypot(other.x - f.x, other.y - f.y);
      if (d < 120) {
        const pushAngle = Math.atan2(other.y - f.y, other.x - f.x);
        other.x += Math.cos(pushAngle) * 48;
        other.y += Math.sin(pushAngle) * 48;
        other.staggerTimer = Math.max(other.staggerTimer, 350);
      }
    }
  };

  private startHeal = (f: Fighter): void => {
    if (!f.alive || f.potions <= 0 || f.healTimer > 0 || f.hp >= f.maxHp) return;
    f.healTimer = HEAL_DURATION_MS;
  };

  // === MAIN UPDATE LOOP ===
  public update(_time: number, delta: number): void {
    const clampedDelta = Math.min(delta, 50);
    const totalSimMs = clampedDelta * this.speedMultiplier;

    // Sub-step physics at <= 20ms so 4x speed never skips parry/hit windows
    const steps = this.speedMultiplier;
    const stepMs = totalSimMs / steps;

    for (let s = 0; s < steps; s++) {
      this.stepSimulation(stepMs);
    }

    this.updateCamera(clampedDelta);
    this.updateVisualEffects(clampedDelta);
    this.renderFrame();

    // Throttle React HUD updates to ~10 Hz
    this.hudEmitTimer += clampedDelta;
    if (this.hudEmitTimer >= 100) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }
  }

  private stepSimulation(dtMs: number): void {
    const dtSec = dtMs / 1000;
    this.matchTimeSec += dtSec;

    // 1. Update Shrinking Storm (Vòng Bo)
    this.stormTimer += dtSec;
    const phaseInterval = 28; // every 28s new storm phase
    if (this.stormTimer >= phaseInterval && this.stormPhase < 5) {
      this.stormTimer = 0;
      this.stormPhase++;
      const targets = [1400, 950, 560, 260, 90];
      this.stormTargetRadius = targets[this.stormPhase - 1] ?? 90;
    }
    if (this.stormRadius > this.stormTargetRadius) {
      this.stormRadius = Math.max(this.stormTargetRadius, this.stormRadius - 26 * dtSec);
    }

    // 2. Player Input (if Player Mode)
    if (this.cameraMode === 'player' && this.playerBotId !== null) {
      const player = this.fighters.find((f) => f.id === this.playerBotId && f.alive);
      if (player) {
        this.handlePlayerInput(player);
      } else {
        // Player died -> return to Auto Spectator Cam
        this.cameraMode = 'auto';
        this.playerBotId = null;
      }
    }

    const aiWorld = {
      fighters: this.fighters,
      chests: this.chests,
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
    };

    // 3. Update all 60 fighters
    let aliveCount = 0;
    let lastAlive: Fighter | null = null;

    for (let i = 0; i < this.fighters.length; i++) {
      const f = this.fighters[i];
      if (!f.alive) continue;
      aliveCount++;
      lastAlive = f;

      // Cooldowns & timers
      if (f.parryWindowTimer > 0) f.parryWindowTimer = Math.max(0, f.parryWindowTimer - dtMs);
      if (f.parryCooldown > 0) f.parryCooldown = Math.max(0, f.parryCooldown - dtMs);
      if (f.staggerTimer > 0) f.staggerTimer = Math.max(0, f.staggerTimer - dtMs);
      if (f.dashCooldown > 0) f.dashCooldown = Math.max(0, f.dashCooldown - dtMs);
      if (f.specialCooldown > 0) f.specialCooldown = Math.max(0, f.specialCooldown - dtMs);
      if (f.escapeCooldown > 0) f.escapeCooldown = Math.max(0, f.escapeCooldown - dtMs);
      if (f.hitFlashTimer > 0) f.hitFlashTimer = Math.max(0, f.hitFlashTimer - dtMs);
      if (f.parryFlashTimer > 0) f.parryFlashTimer = Math.max(0, f.parryFlashTimer - dtMs);
      if (f.comboResetTimer > 0) {
        f.comboResetTimer -= dtMs;
        if (f.comboResetTimer <= 0) f.comboStep = 0;
      }

      // Decay intensity score for Auto Action Cam
      f.lastActionIntensity = Math.max(0, f.lastActionIntensity - dtSec * 14);

      // Stamina regeneration (faster when not dashing/attacking)
      if (f.dashTimer <= 0 && !f.attack) {
        f.stamina = Math.min(f.maxStamina, f.stamina + 24 * dtSec);
      }

      // Heal potion channeling
      if (f.healTimer > 0) {
        f.healTimer -= dtMs;
        if (f.healTimer <= 0 && f.potions > 0) {
          f.potions--;
          const healed = Math.min(f.maxHp - f.hp, HEAL_AMOUNT);
          f.hp += healed;
          if (this.isPointInView(f.x, f.y)) {
            this.spawnFloatingText(f.x, f.y - 24, `+${Math.round(healed)} HP`, '#34d399', 14);
          }
        }
      }

      // AI Decision
      if (!f.isPlayer) {
        updateBotAI(f, dtMs, aiWorld, aiActions);
      }

      // Movement
      if (f.dashTimer > 0) {
        f.dashTimer = Math.max(0, f.dashTimer - dtMs);
        f.x += f.dashVx * dtSec;
        f.y += f.dashVy * dtSec;
      } else {
        f.x += f.vx * dtSec;
        f.y += f.vy * dtSec;
        // Apply damping during attacks
        if (f.attack) {
          f.vx *= 0.86;
          f.vy *= 0.86;
        }
      }

      // Clamp to arena
      f.x = Phaser.Math.Clamp(f.x, 30, MAP_SIZE - 30);
      f.y = Phaser.Math.Clamp(f.y, 30, MAP_SIZE - 30);

      // Obstacle collisions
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

      // Bush detection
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
        insideBush && CLASS_CONFIGS[f.classId].stealthInBush && !f.attack ? 0.28 : 1;
      f.stealthAlpha += (targetAlpha - f.stealthAlpha) * 0.15;

      // Loot Chest pickup
      for (let c = 0; c < this.chests.length; c++) {
        const chest = this.chests[c];
        if (chest.opened) continue;
        const dx = f.x - chest.x;
        const dy = f.y - chest.y;
        if (dx * dx + dy * dy < 38 * 38) {
          this.openChest(f, chest);
        }
      }

      // Attack State Machine (Startup -> Active -> Recovery)
      if (f.attack) {
        this.updateFighterAttack(f, dtMs);
      }

      // Storm Damage
      const distCenter = Math.hypot(f.x - this.stormCenterX, f.y - this.stormCenterY);
      if (distCenter > this.stormRadius) {
        const stormDps = (8 + this.stormPhase * 4.5) * dtSec;
        f.hp -= stormDps;
        if (f.hp <= 0) {
          this.handleFighterDeath(f, null, true);
        }
      }
    }

    // 4. Soft fighter-fighter separation so bots don't stack on top of each other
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

    // 5. Check Victory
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

  private handlePlayerInput(player: Fighter): void {
    const cfg = CLASS_CONFIGS[player.classId];

    // Escape skill (works even while staggered!)
    if (Phaser.Input.Keyboard.JustDown(this.keys.Q)) {
      this.triggerEscape(player);
    }

    if (player.staggerTimer > 0) {
      player.vx = 0;
      player.vy = 0;
      return;
    }

    // Movement vector
    let mx = 0;
    let my = 0;
    if (this.keys.W.isDown || this.keys.UP.isDown) my -= 1;
    if (this.keys.S.isDown || this.keys.DOWN.isDown) my += 1;
    if (this.keys.A.isDown || this.keys.LEFT.isDown) mx -= 1;
    if (this.keys.D.isDown || this.keys.RIGHT.isDown) mx += 1;

    if (mx !== 0 || my !== 0) {
      const len = Math.hypot(mx, my);
      mx /= len;
      my /= len;
      if (!player.attack && player.dashTimer <= 0 && player.parryWindowTimer <= 0) {
        player.vx = mx * cfg.moveSpeed;
        player.vy = my * cfg.moveSpeed;
      }
    } else if (!player.attack && player.dashTimer <= 0) {
      player.vx = 0;
      player.vy = 0;
    }

    // Aim toward mouse cursor
    const pointer = this.input.activePointer;
    const worldPt = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const aimAngle = Math.atan2(worldPt.y - player.y, worldPt.x - player.x);
    if (!player.attack) {
      player.facing = aimAngle;
    }

    // Dash
    if (Phaser.Input.Keyboard.JustDown(this.keys.SPACE)) {
      const dashAngle = mx !== 0 || my !== 0 ? Math.atan2(my, mx) : aimAngle;
      this.triggerDash(player, dashAngle);
    }

    // Parry
    if (
      Phaser.Input.Keyboard.JustDown(this.keys.E) ||
      Phaser.Input.Keyboard.JustDown(this.keys.SHIFT)
    ) {
      this.triggerParry(player);
    }

    // Special Skill
    if (Phaser.Input.Keyboard.JustDown(this.keys.F)) {
      this.startAttack(player, 'special', aimAngle);
    }

    // Keyboard attack alternatives (J = Light, K = Heavy)
    if (Phaser.Input.Keyboard.JustDown(this.keys.J)) {
      this.startAttack(player, 'light', aimAngle);
    }
    if (Phaser.Input.Keyboard.JustDown(this.keys.K)) {
      this.startAttack(player, 'heavy', aimAngle);
    }

    // Heal Potion
    if (Phaser.Input.Keyboard.JustDown(this.keys.R)) {
      this.startHeal(player);
    }
  }

  private openChest(f: Fighter, chest: LootChest): void {
    chest.opened = true;
    const rCfg = RARITY_CONFIGS[chest.rarity];

    if (chest.lootKind === 'weapon') {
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

    if (atk.phase === 'startup') {
      if (atk.timer >= atk.startupMs) {
        atk.phase = 'active';
        atk.timer = 0;

        // Spawn Weapon Slash Trail visual!
        const cls = CLASS_CONFIGS[attacker.classId];
        this.slashes.push({
          x: attacker.x,
          y: attacker.y,
          angle: atk.angle,
          arcRad: atk.arcRad,
          range: atk.range,
          color: atk.hyperArmor ? 0xfbbf24 : cls.color,
          life: 170,
          maxLife: 170,
          heavy: atk.kind !== 'light',
          kind:
            atk.arcRad >= Math.PI * 1.9
              ? 'ring'
              : attacker.classId === 'spear'
              ? 'thrust'
              : 'arc',
        });
      }
      return;
    }

    if (atk.phase === 'active') {
      // Check hit collision against all nearby enemies
      const hitRange = atk.range + FIGHTER_RADIUS;
      const hitRangeSq = hitRange * hitRange;

      for (let i = 0; i < this.fighters.length; i++) {
        const target = this.fighters[i];
        if (!target.alive || target.id === attacker.id || atk.hitIds.has(target.id)) {
          continue;
        }

        const dx = target.x - attacker.x;
        const dy = target.y - attacker.y;
        if (dx * dx + dy * dy > hitRangeSq) continue;

        // Check angle cone (unless 360 ring)
        if (atk.arcRad < Math.PI * 1.9) {
          const angleToTarget = Math.atan2(dy, dx);
          const diff = Math.abs(Phaser.Math.Angle.Wrap(angleToTarget - atk.angle));
          if (diff > atk.arcRad * 0.52) continue;
        }

        atk.hitIds.add(target.id);

        // Dash i-frames dodge!
        if (target.dashTimer > 0) {
          if (this.isPointInView(target.x, target.y)) {
            this.spawnFloatingText(target.x, target.y - 24, 'NÉ!', '#94a3b8', 12);
          }
          continue;
        }

        // === PARRY CHECK ===
        // 1) Defender has active 200ms Parry stance OR
        // 2) Simultaneous melee clash (both in active attack facing each other)
        const isSimultaneousClash =
          target.attack !== null &&
          target.attack.phase === 'active' &&
          !target.attack.hitIds.has(attacker.id);

        if (target.parryWindowTimer > 0 || isSimultaneousClash) {
          this.executeParry(target, attacker);
          return; // Attacker's swing is interrupted by Parry!
        }

        // === APPLY HIT DAMAGE ===
        this.applyCombatHit(attacker, target);
      }

      if (atk.timer >= atk.activeMs) {
        atk.phase = 'recovery';
        atk.timer = 0;
      }
      return;
    }

    if (atk.phase === 'recovery') {
      if (atk.timer >= atk.recoveryMs) {
        attacker.attack = null;
      }
    }
  }

  private executeParry(defender: Fighter, attacker: Fighter): void {
    defender.parryWindowTimer = 0;
    defender.parryCooldown = 500; // Reward successful parry with low CD
    defender.parries++;
    defender.parryFlashTimer = 300;
    defender.stamina = Math.min(defender.maxStamina, defender.stamina + 35);
    defender.lastActionIntensity += 95;
    attacker.lastActionIntensity += 95;

    // Stagger attacker for 1.2s -> opens 3-4 hit true combo!
    attacker.attack = null;
    attacker.staggerTimer = STAGGER_PARRY_MS;
    attacker.comboStep = 0;

    // Push attacker slightly back
    const pushAngle = Math.atan2(attacker.y - defender.y, attacker.x - defender.x);
    attacker.x += Math.cos(pushAngle) * 16;
    attacker.y += Math.sin(pushAngle) * 16;

    const midX = (defender.x + attacker.x) * 0.5;
    const midY = (defender.y + attacker.y) * 0.5;

    // Golden Parry Flash Ring
    this.rings.push({
      x: midX,
      y: midY,
      radius: 10,
      maxRadius: 88,
      color: 0xfacc15,
      life: 280,
      maxLife: 280,
    });

    if (this.isPointInView(midX, midY)) {
      this.spawnFloatingText(midX, midY - 28, 'PARRY!', '#facc15', 20);
      soundFX.playParry();
    }
  }

  private applyCombatHit(attacker: Fighter, target: Fighter): void {
    const atk = attacker.attack;
    if (!atk) return;

    const attackerCfg = CLASS_CONFIGS[attacker.classId];
    const pierce = atk.pierceArmor ? attackerCfg.armorPierce : 0.1;

    let remainingDmg = atk.damage;
    if (target.armor > 0) {
      const armorAbsorb = remainingDmg * (1 - pierce);
      const absorbed = Math.min(target.armor, armorAbsorb);
      target.armor -= absorbed;
      remainingDmg -= absorbed * 0.82; // Armor mitigates 82% of absorbed chunk
    }

    const finalDmg = Math.max(6, Math.round(remainingDmg));
    target.hp -= finalDmg;
    target.hitFlashTimer = 140;
    target.healTimer = 0; // Interrupt heal
    target.lastAttackerId = attacker.id;
    attacker.damageDealt += finalDmg;

    // Boost action intensity for Auto Action Cam
    attacker.lastActionIntensity += atk.kind === 'light' ? 22 : 40;
    target.lastActionIntensity += 25;

    // Check Hyper-Armor (Bá Thể)
    const targetHasHyperArmor =
      target.attack !== null && target.attack.hyperArmor;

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

    if (this.isPointInView(target.x, target.y)) {
      const dmgColor = atk.kind !== 'light' ? '#fb7185' : '#f8fafc';
      this.spawnFloatingText(
        target.x + (Math.random() - 0.5) * 18,
        target.y - 20,
        `-${finalDmg}`,
        dmgColor,
        atk.kind !== 'light' ? 16 : 13
      );
      soundFX.playHit(atk.kind !== 'light');
    }

    if (target.hp <= 0) {
      this.handleFighterDeath(target, attacker, false);
    }
  }

  private handleFighterDeath(victim: Fighter, killer: Fighter | null, viaStorm: boolean): void {
    victim.alive = false;
    victim.hp = 0;
    victim.attack = null;

    if (killer && killer.id !== victim.id) {
      killer.kills++;
      // Small heal + stamina restore on kill (battle royale siphon)
      killer.hp = Math.min(killer.maxHp, killer.hp + killer.maxHp * 0.22);
      killer.stamina = killer.maxStamina;
      killer.lastActionIntensity += 65;

      // Loot upgrade from victim
      if (RARITY_CONFIGS[victim.weaponRarity].tier > RARITY_CONFIGS[killer.weaponRarity].tier) {
        killer.weaponRarity = victim.weaponRarity;
      }
      if (victim.potions > 0) {
        killer.potions = Math.min(3, killer.potions + 1);
      }
    }

    this.rings.push({
      x: victim.x,
      y: victim.y,
      radius: 12,
      maxRadius: 64,
      color: 0xef4444,
      life: 320,
      maxLife: 320,
    });

    if (this.isPointInView(victim.x, victim.y)) {
      soundFX.playKill();
    }

    this.killFeed.unshift({
      id: this.killFeedSeq++,
      killerName: killer ? killer.name : 'Vòng Bo',
      killerClass: killer ? killer.classId : victim.classId,
      victimName: victim.name,
      victimClass: victim.classId,
      viaStorm,
      timestamp: Date.now(),
    });
    if (this.killFeed.length > 5) {
      this.killFeed.pop();
    }

    // If focused bot died in follow mode, switch smoothly to killer or next alive bot
    if (this.focusedBotId === victim.id) {
      if (killer && killer.alive) {
        this.focusedBotId = killer.id;
      } else {
        const nextAlive = this.fighters.find((f) => f.alive);
        this.focusedBotId = nextAlive ? nextAlive.id : null;
      }
    }
  }

  // === CAMERA SYSTEM ===
  private updateCamera(dtMs: number): void {
    let targetFighter: Fighter | undefined;

    if (this.cameraMode === 'player' && this.playerBotId !== null) {
      targetFighter = this.fighters.find((f) => f.id === this.playerBotId && f.alive);
    } else if (this.cameraMode === 'follow' && this.focusedBotId !== null) {
      targetFighter = this.fighters.find((f) => f.id === this.focusedBotId && f.alive);
    } else {
      // AUTO ACTION CAM: find most intense fight (highest parry/combo intensity)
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

        if (bestBot && (!current || bestScore > current.lastActionIntensity + 18)) {
          this.focusedBotId = bestBot.id;
          this.autoCamSwitchTimer = 2800; // hold camera at least 2.8s so it doesn't jitter
        } else {
          this.autoCamSwitchTimer = 1000;
        }
      }

      targetFighter = this.fighters.find((f) => f.id === this.focusedBotId && f.alive);
    }

    if (targetFighter) {
      const lerp = this.cameraMode === 'player' ? 0.18 : 0.08;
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

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dtMs;
      const t = 1 - r.life / r.maxLife;
      r.radius = 12 + (r.maxRadius - 12) * t;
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
        item.life = 720;
        item.maxLife = 720;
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
    return (
      x >= view.x - 140 &&
      x <= view.right + 140 &&
      y >= view.y - 140 &&
      y <= view.bottom + 140
    );
  }

  // === RENDER ALL DYNAMIC ENTITIES AT 60 FPS ===
  private renderFrame(): void {
    const wg = this.worldGfx;
    const fg = this.fxGfx;
    const sg = this.stormGfx;
    wg.clear();
    fg.clear();
    sg.clear();

    const nowSec = performance.now() * 0.004;

    // 1. Draw Loot Chests inside viewport
    for (let i = 0; i < this.chests.length; i++) {
      const c = this.chests[i];
      if (c.opened || !this.isPointInView(c.x, c.y)) continue;
      const rCfg = RARITY_CONFIGS[c.rarity];
      const pulse = 0.55 + Math.sin(nowSec + c.pulsePhase) * 0.25;

      // Rarity glow aura
      wg.fillStyle(rCfg.color, 0.2 * pulse);
      wg.fillCircle(c.x, c.y, 20);
      // Chest box
      wg.fillStyle(0x1e293b, 1);
      wg.fillRoundedRect(c.x - 11, c.y - 9, 22, 18, 4);
      wg.lineStyle(2, rCfg.color, 0.95);
      wg.strokeRoundedRect(c.x - 11, c.y - 9, 22, 18, 4);
      // Clasp
      wg.fillStyle(rCfg.color, 1);
      wg.fillRect(c.x - 3, c.y - 3, 6, 6);
    }

    // 2. Draw Fighters inside viewport + update pooled name labels
    let labelIdx = 0;

    for (let i = 0; i < this.fighters.length; i++) {
      const f = this.fighters[i];
      if (!f.alive || !this.isPointInView(f.x, f.y)) continue;

      const cfg = CLASS_CONFIGS[f.classId];
      const rCfg = RARITY_CONFIGS[f.weaponRarity];
      const alpha = f.stealthAlpha;
      const isFocused = f.id === this.focusedBotId;

      // Selection highlight ring for focused fighter
      if (isFocused) {
        wg.lineStyle(2.5, f.isPlayer ? 0x38bdf8 : 0xfacc15, 0.9);
        wg.strokeCircle(f.x, f.y, f.radius + 9 + Math.sin(nowSec * 2) * 2);
      }

      // Startup Attack Telegraph Cone (Vòng sáng báo hiệu hướng chém)
      if (f.attack && f.attack.phase === 'startup') {
        const progress = f.attack.timer / f.attack.startupMs;
        const telegraphColor = f.attack.hyperArmor
          ? 0xf97316
          : f.attack.kind !== 'light'
          ? 0xf43f5e
          : 0x38bdf8;
        fg.fillStyle(telegraphColor, 0.14 + progress * 0.22);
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

      // Parry Stance Shield Arc
      if (f.parryWindowTimer > 0) {
        fg.lineStyle(4, 0xfacc15, 0.95);
        fg.beginPath();
        fg.arc(f.x, f.y, f.radius + 8, f.facing - 1.0, f.facing + 1.0, false);
        fg.strokePath();
      }

      // Hyper-Armor (Bá Thể) Golden Aura
      if (f.attack && f.attack.hyperArmor) {
        fg.lineStyle(3.5, 0xf59e0b, 0.9);
        fg.strokeCircle(f.x, f.y, f.radius + 5);
      }

      // Dash Afterimage
      if (f.dashTimer > 0) {
        wg.fillStyle(cfg.color, 0.28);
        wg.fillCircle(f.x - f.dashVx * 0.03, f.y - f.dashVy * 0.03, f.radius * 0.9);
      }

      // Shadow
      wg.fillStyle(0x020617, 0.5 * alpha);
      wg.fillCircle(f.x + 3, f.y + 5, f.radius);

      // Fighter Body Circle
      const bodyColor =
        f.hitFlashTimer > 0 ? 0xffffff : f.parryFlashTimer > 0 ? 0xfacc15 : cfg.color;
      wg.fillStyle(bodyColor, alpha);
      wg.fillCircle(f.x, f.y, f.radius);

      // Armor rim color based on armor rarity
      wg.lineStyle(2.5, RARITY_CONFIGS[f.armorRarity].color, 0.9 * alpha);
      wg.strokeCircle(f.x, f.y, f.radius);

      // Stagger indicator (spinning stars/ring)
      if (f.staggerTimer > 0) {
        fg.lineStyle(2.5, 0xfacc15, 0.9);
        fg.strokeCircle(f.x, f.y - f.radius - 6, 5);
      }

      // Weapon visual (styled per class + colored by weapon rarity)
      this.drawWeapon(wg, f, rCfg.color, alpha);

      // Mini HP & Stamina bars above head
      const barW = 36;
      const barX = f.x - barW / 2;
      const barY = f.y - f.radius - 13;

      // HP Bar background
      wg.fillStyle(0x020617, 0.8);
      wg.fillRect(barX - 1, barY - 1, barW + 2, 6);
      // HP fill
      const hpRatio = Math.max(0, f.hp / f.maxHp);
      wg.fillStyle(f.isPlayer ? 0x38bdf8 : hpRatio < 0.3 ? 0xef4444 : 0x10b981, 0.95);
      wg.fillRect(barX, barY, barW * hpRatio, 4);

      // Armor thin bar overlay if > 0
      if (f.armor > 0) {
        const armorRatio = Math.min(1, f.armor / Math.max(1, f.maxArmor));
        wg.fillStyle(0x60a5fa, 0.95);
        wg.fillRect(barX, barY - 2, barW * armorRatio, 2);
      }

      // Stamina thin bar below HP
      const stamRatio = Math.max(0, f.stamina / f.maxStamina);
      wg.fillStyle(0xfbbf24, 0.85);
      wg.fillRect(barX, barY + 5, barW * stamRatio, 2);

      // Name label (from pool)
      if (labelIdx < this.nameLabels.length) {
        const lbl = this.nameLabels[labelIdx++];
        lbl.setPosition(f.x, barY - 3);
        lbl.setText(f.kills > 0 ? `${f.name} [${f.kills}]` : f.name);
        lbl.setColor(f.isPlayer ? '#38bdf8' : isFocused ? '#fde047' : '#e2e8f0');
        lbl.setAlpha(alpha);
        lbl.setVisible(true);
      }
    }

    // Hide unused pooled labels
    for (let i = labelIdx; i < this.nameLabels.length; i++) {
      this.nameLabels[i].setVisible(false);
    }

    // 3. Draw Stealth Bushes OVER fighters so bots look hidden inside foliage
    for (let i = 0; i < this.bushes.length; i++) {
      const b = this.bushes[i];
      if (!this.isPointInView(b.x, b.y)) continue;
      fg.fillStyle(0x065f46, 0.55);
      fg.fillCircle(b.x, b.y, b.radius);
      fg.fillStyle(0x10b981, 0.25);
      fg.fillCircle(b.x - b.radius * 0.25, b.y - b.radius * 0.2, b.radius * 0.6);
      fg.fillCircle(b.x + b.radius * 0.25, b.y + b.radius * 0.18, b.radius * 0.55);
      fg.lineStyle(1.5, 0x34d399, 0.35);
      fg.strokeCircle(b.x, b.y, b.radius);
    }

    // 4. Draw Weapon Slash Trails
    for (let i = 0; i < this.slashes.length; i++) {
      const s = this.slashes[i];
      const alpha = Math.max(0, s.life / s.maxLife);

      if (s.kind === 'ring') {
        fg.lineStyle(s.heavy ? 10 : 6, s.color, alpha * 0.85);
        fg.strokeCircle(s.x, s.y, s.range * (1 - alpha * 0.15));
      } else if (s.kind === 'thrust') {
        fg.lineStyle(s.heavy ? 9 : 5, s.color, alpha * 0.95);
        const ex = s.x + Math.cos(s.angle) * s.range;
        const ey = s.y + Math.sin(s.angle) * s.range;
        fg.lineBetween(s.x + Math.cos(s.angle) * 14, s.y + Math.sin(s.angle) * 14, ex, ey);
        fg.fillStyle(0xffffff, alpha * 0.8);
        fg.fillCircle(ex, ey, s.heavy ? 8 : 5);
      } else {
        fg.lineStyle(s.heavy ? 12 : 7, s.color, alpha * 0.9);
        fg.beginPath();
        fg.arc(
          s.x,
          s.y,
          s.range * 0.85,
          s.angle - s.arcRad * 0.5,
          s.angle + s.arcRad * 0.5,
          false
        );
        fg.strokePath();
        fg.lineStyle(3, 0xffffff, alpha * 0.75);
        fg.beginPath();
        fg.arc(
          s.x,
          s.y,
          s.range * 0.92,
          s.angle - s.arcRad * 0.45,
          s.angle + s.arcRad * 0.45,
          false
        );
        fg.strokePath();
      }
    }

    // 5. Draw Impact & Parry Rings
    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      const alpha = Math.max(0, r.life / r.maxLife);
      fg.lineStyle(4, r.color, alpha);
      fg.strokeCircle(r.x, r.y, r.radius);
    }

    // 6. Draw Storm Zone (Vòng Bo) border & danger indicator
    sg.lineStyle(6, 0xef4444, 0.85);
    sg.strokeCircle(this.stormCenterX, this.stormCenterY, this.stormRadius);
    sg.lineStyle(2, 0xf87171, 0.35);
    sg.strokeCircle(this.stormCenterX, this.stormCenterY, this.stormTargetRadius);
  }

  private drawWeapon(
    g: Phaser.GameObjects.Graphics,
    f: Fighter,
    rarityColor: number,
    alpha: number
  ): void {
    const cos = Math.cos(f.facing);
    const sin = Math.sin(f.facing);
    const px = -sin;
    const py = cos;

    const handX = f.x + cos * (f.radius - 2) + px * 9;
    const handY = f.y + sin * (f.radius - 2) + py * 9;

    if (f.classId === 'sword') {
      g.lineStyle(3.5, rarityColor, alpha);
      g.lineBetween(handX, handY, handX + cos * 32, handY + sin * 32);
    } else if (f.classId === 'assassin') {
      // Dual daggers
      const leftHandX = f.x + cos * (f.radius - 2) - px * 9;
      const leftHandY = f.y + sin * (f.radius - 2) - py * 9;
      g.lineStyle(3, rarityColor, alpha);
      g.lineBetween(handX, handY, handX + cos * 20, handY + sin * 20);
      g.lineBetween(leftHandX, leftHandY, leftHandX + cos * 20, leftHandY + sin * 20);
    } else if (f.classId === 'greatsword') {
      // Heavy wide blade
      g.lineStyle(6.5, rarityColor, alpha);
      g.lineBetween(handX - cos * 4, handY - sin * 4, handX + cos * 38, handY + sin * 38);
    } else if (f.classId === 'spear') {
      // Long spear shaft + tip
      g.lineStyle(3, 0x94a3b8, alpha);
      g.lineBetween(handX - cos * 16, handY - sin * 16, handX + cos * 44, handY + sin * 44);
      g.lineStyle(4.5, rarityColor, alpha);
      g.lineBetween(handX + cos * 36, handY + sin * 36, handX + cos * 50, handY + sin * 50);
    }
  }

  // === BUILD SNAPSHOT FOR REACT HUD ===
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
      stormPhase: this.stormPhase,
      matchTimeSec: Math.floor(this.matchTimeSec),
      speedMultiplier: this.speedMultiplier,
      cameraMode: this.cameraMode,
      topKills,
      killFeed: [...this.killFeed],
      focused,
      winner: this.winnerSnapshot,
      minimapDots,
    });
  }
}
