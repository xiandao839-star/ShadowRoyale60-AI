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
  maxHp: number;
  maxStamina: number;
  moveSpeed: number;
  range: number;
  arcRad: number; // Attack cone angle in radians
  lightDamage: number;
  heavyDamage: number;
  specialDamage: number;
  lightStartup: number; // ms
  lightActive: number;
  lightRecovery: number;
  heavyStartup: number;
  heavyActive: number;
  heavyRecovery: number;
  specialStartup: number;
  specialActive: number;
  specialRecovery: number;
  specialCooldown: number; // ms
  hyperArmorOnHeavy: boolean;
  stealthInBush: boolean;
  armorPierce: number; // 0..1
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
  timer: number; // ms elapsed in current phase
  startupMs: number;
  activeMs: number;
  recoveryMs: number;
  angle: number;
  range: number;
  arcRad: number;
  damage: number;
  comboStep: number; // 1..4
  hyperArmor: boolean;
  hitIds: Set<number>;
  knockUp?: boolean;
  pierceArmor?: boolean;
}

export interface Fighter {
  id: number;
  name: string;
  classId: FighterClassId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number; // radians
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

  // Combat states
  attack: ActiveAttack | null;
  comboStep: number;
  comboResetTimer: number;
  parryWindowTimer: number; // >0 means active 200ms parry stance
  parryCooldown: number;
  staggerTimer: number; // >0 means stunned/staggered (cannot act except Escape)
  dashTimer: number; // >0 means dashing with i-frames
  dashVx: number;
  dashVy: number;
  dashCooldown: number;
  specialCooldown: number;
  escapeCooldown: number; // 25s escape skill
  healTimer: number; // channeling heal
  inBush: boolean;
  stealthAlpha: number; // 0.22 for assassin in bush
  hitFlashTimer: number;
  parryFlashTimer: number;
  lastActionIntensity: number; // for Auto Action Cam scoring
  lastAttackerId: number | null;

  // AI brain state
  isPlayer: boolean;
  aiIntention: string;
  aiTargetId: number | null;
  aiStrafeDir: number; // -1 or 1
  aiDecisionTimer: number;
  aiSkillLevel: number; // 0.55 .. 0.95 reaction/footsies skill
  aiWanderAngle: number;
  aiAggroTimer: number;
}

export interface Obstacle {
  id: number;
  x: number;
  y: number;
  radius: number;
  kind: 'pillar' | 'rock';
}

export interface Bush {
  id: number;
  x: number;
  y: number;
  radius: number;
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
  life: number;
  maxLife: number;
  heavy: boolean;
  kind: 'arc' | 'thrust' | 'ring';
}

export interface ImpactRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: number;
  life: number;
  maxLife: number;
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
