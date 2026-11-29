export type FighterClassId = 'sword' | 'assassin' | 'greatsword' | 'spear';

export type RarityId = 'common' | 'rare' | 'epic' | 'legendary';

export type AttackKind = 'light' | 'heavy' | 'special';

export type AttackPhase = 'none' | 'startup' | 'active' | 'recovery';

export type CameraMode = 'auto' | 'follow' | 'player';

export interface SkillMeta {
  key: string;
  name: string;
  desc: string;
  cooldown: number;
}

export interface ClassConfig {
  id: FighterClassId;
  name: string;
  weaponName: string;
  color: number;
  hex: string;
  accentHex: string;
  cloakColor: number;
  maxHp: number;
  maxStamina: number;
  moveSpeed: number;
  range: number;
  arcRad: number;
  lightDamage: number;
  heavyDamage: number;
  specialDamage: number;
  lightStartup: number;
  lightActive: number;
  lightRecovery: number;
  heavyStartup: number;
  heavyActive: number;
  heavyRecovery: number;
  specialStartup: number;
  specialActive: number;
  specialRecovery: number;
  specialCooldown: number;
  hyperArmorOnHeavy: boolean;
  stealthInBush: boolean;
  armorPierce: number;
  skills: [SkillMeta, SkillMeta, SkillMeta];
}

export interface RarityConfig {
  id: RarityId;
  name: string;
  color: number;
  hex: string;
  damageMult: number;
  armorBonus: number;
  tier: number;
}

export interface ActiveAttack {
  kind: AttackKind;
  phase: AttackPhase;
  timer: number;
  startupMs: number;
  activeMs: number;
  recoveryMs: number;
  angle: number;
  range: number;
  arcRad: number;
  damage: number;
  comboStep: number;
  hyperArmor: boolean;
  hitIds: Set<number>;
  knockUp?: boolean;
  pierceArmor?: boolean;
  swingDir: number; // 1 or -1 for alternating slash arcs
}

export interface Fighter {
  id: number;
  name: string;
  classId: FighterClassId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
  radius: number;
  hp: number;
  maxHp: number;
  armor: number;
  maxArmor: number;
  stamina: number;
  maxStamina: number;
  weaponRarity: RarityId;
  armorRarity: RarityId;
  potions: number;
  alive: boolean;
  kills: number;
  parries: number;
  damageDealt: number;

  // Combat & Environment states
  attack: ActiveAttack | null;
  comboStep: number;
  comboResetTimer: number;
  parryWindowTimer: number;
  parryCooldown: number;
  staggerTimer: number;
  dashTimer: number;
  dashVx: number;
  dashVy: number;
  dashCooldown: number;
  specialCooldown: number;
  escapeCooldown: number;
  healTimer: number;
  inBush: boolean;
  inWater: boolean;
  corroded: boolean; // Outside Storm Ring: blocks natural/potion heal!
  waterRippleTimer: number;
  stealthAlpha: number;
  hitFlashTimer: number;
  parryFlashTimer: number;
  lastActionIntensity: number;
  lastAttackerId: number | null;
  walkPhase: number;

  // AI brain state
  isPlayer: boolean;
  aiIntention: string;
  aiTargetId: number | null;
  aiStrafeDir: number;
  aiDecisionTimer: number;
  aiSkillLevel: number;
  aiWanderAngle: number;
  aiAggroTimer: number;
}

export interface Obstacle {
  id: number;
  x: number;
  y: number;
  radius: number;
  kind: 'pillar' | 'rock' | 'bamboo_cluster' | 'tent';
}

export interface Bush {
  id: number;
  x: number;
  y: number;
  radius: number;
}

export interface WaterPool {
  x: number;
  y: number;
  rx: number;
  ry: number;
  angle: number;
}

export interface LootChest {
  id: number;
  x: number;
  y: number;
  rarity: RarityId;
  opened: boolean;
  lootKind: 'weapon' | 'armor' | 'potion';
  pulsePhase: number;
}

export interface SlashEffect {
  x: number;
  y: number;
  angle: number;
  arcRad: number;
  range: number;
  color: number;
  accentColor: number;
  life: number;
  maxLife: number;
  heavy: boolean;
  kind: 'arc' | 'thrust' | 'ring' | 'double_arc';
  swingDir: number;
}

export interface ImpactRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: number;
  life: number;
  maxLife: number;
  lineWidth: number;
}

export interface KillFeedItem {
  id: number;
  killerName: string;
  killerClass: FighterClassId;
  victimName: string;
  victimClass: FighterClassId;
  viaStorm?: boolean;
  timestamp: number;
}

export interface FocusedFighterSnapshot {
  id: number;
  name: string;
  classId: FighterClassId;
  hp: number;
  maxHp: number;
  armor: number;
  maxArmor: number;
  stamina: number;
  maxStamina: number;
  weaponRarity: RarityId;
  armorRarity: RarityId;
  potions: number;
  kills: number;
  parries: number;
  aiIntention: string;
  isPlayer: boolean;
  staggered: boolean;
  inBush: boolean;
  corroded: boolean;
  specialCd: number;
  specialMaxCd: number;
  escapeCd: number;
  escapeMaxCd: number;
  parryCd: number;
  dashCd: number;
  comboStep: number;
  alive: boolean;
}

export interface MinimapDot {
  x: number;
  y: number;
  color: string;
  isFocused: boolean;
  isPlayer: boolean;
}

export interface HudSnapshot {
  aliveCount: number;
  totalCount: number;
  stormRadius: number;
  stormTargetRadius: number;
  stormCenterX: number;
  stormCenterY: number;
  stormTargetCenterX: number;
  stormTargetCenterY: number;
  stormPhase: number;
  matchTimeSec: number;
  speedMultiplier: 1 | 2 | 4;
  cameraMode: CameraMode;
  topKills: Array<{
    id: number;
    name: string;
    classId: FighterClassId;
    kills: number;
    parries: number;
    alive: boolean;
  }>;
  killFeed: KillFeedItem[];
  focused: FocusedFighterSnapshot | null;
  winner: {
    id: number;
    name: string;
    classId: FighterClassId;
    kills: number;
    parries: number;
    damageDealt: number;
  } | null;
  minimapDots: MinimapDot[];
}
