export type FighterClassId =
  | 'sword'
  | 'assassin'
  | 'greatsword'
  | 'spear'
  | 'archer'
  | 'tangmen'
  | 'monk';

export type RarityId = 'common' | 'rare' | 'epic' | 'legendary' | 'mythic';

export type UltimateId = 'van_kiem' | 'loi_dinh' | 'kim_chung' | 'bao_tien';

export type AttackKind = 'light' | 'heavy' | 'special';

export type AttackPhase = 'none' | 'startup' | 'active' | 'recovery';

export type CameraMode = 'free' | 'auto' | 'follow' | 'player';

export interface WeaponSlot {
  classId: FighterClassId;
  rarity: RarityId;
}

export interface StormZone {
  id: number;
  x: number;
  y: number;
  radius: number;
  targetX: number;
  targetY: number;
  targetRadius: number;
}

export interface BridgeRect {
  x: number;
  y: number;
  halfW: number;
  halfH: number;
  rotY: number;
  name: string;
}

export interface RiverSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  halfWidth: number;
}

export interface SkillMeta {
  key: string;
  name: string;
  desc: string;
  cooldown: number;
}

export interface UltimateConfig {
  id: UltimateId;
  name: string;
  shortName: string;
  color: number;
  hex: string;
  cooldownMs: number;
  desc: string;
}

export interface ClassConfig {
  id: FighterClassId;
  name: string;
  weaponName: string;
  isRanged: boolean;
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
  swingDir: number;
  fired?: boolean;
  weaponClassId: FighterClassId | 'unarmed';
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

  // Dual-Weapon System (starts unarmed [null, null]!)
  weapons: [WeaponSlot | null, WeaponSlot | null];
  activeWeaponIdx: 0 | 1;
  weaponSwapCooldown: number;
  weaponRarity: RarityId;
  armorRarity: RarityId;
  potions: number;
  alive: boolean;
  kills: number;
  parries: number;
  damageDealt: number;
  locationName: string;

  // Ultimate Scroll & Loot Upgrades
  ultimateId: UltimateId | null;
  ultimateCooldown: number;
  invulnerableTimer: number;
  poisonSlowTimer: number;
  speedBoots: boolean;
  passiveGem: boolean;

  // Combat & Environment states
  attack: ActiveAttack | null;
  comboStep: number;
  comboResetTimer: number;
  parryWindowTimer: number;
  parryTriggeredHit: boolean;
  parryCooldown: number;
  dodgeChain: number;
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
  corroded: boolean;
  waterRippleTimer: number;
  stealthAlpha: number;
  hitFlashTimer: number;
  parryFlashTimer: number;
  lastActionIntensity: number;
  lastAttackerId: number | null;
  walkPhase: number;

  // AI brain state + 4s Combat Aggro Memory
  isPlayer: boolean;
  aiIntention: string;
  aiTargetId: number | null;
  aiStrafeDir: number;
  aiDecisionTimer: number;
  aiSkillLevel: number;
  aiWanderAngle: number;
  aiAggroTimer: number;
  lastEnemyId: number | null;
  lastEnemyX: number;
  lastEnemyY: number;
  aggroMemoryTimer: number;
  inDuelWith: number | null;
  isDueling: boolean;
  noDamageTimer: number;
  combatIdleTimer: number;
  counterStrikeTimer: number;
  staminaRetreatTimer: number;
  getPosition?: () => { x: number; y: number };
}

export function getEntityPos(e: unknown): { x: number; y: number } {
  if (!e || typeof e !== 'object') return { x: 0, y: 0 };
  const obj = e as {
    getPosition?: () => { x?: number; y?: number; z?: number };
    position?: { x?: number; y?: number; z?: number };
    x?: number;
    y?: number;
  };
  if (typeof obj.getPosition === 'function') {
    const p = obj.getPosition();
    return { x: p?.x ?? 0, y: p?.y ?? p?.z ?? 0 };
  }
  if (obj.position) {
    return { x: obj.position.x ?? 0, y: obj.position.y ?? obj.position.z ?? 0 };
  }
  return { x: obj.x ?? 0, y: obj.y ?? 0 };
}

export interface Obstacle {
  id: number;
  x: number;
  y: number;
  radius: number;
  kind: 'pillar' | 'rock' | 'bamboo_cluster' | 'tent' | 'house' | 'mountain';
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

export interface Campfire {
  x: number;
  y: number;
  phase: number;
}

export interface LootChest {
  id: number;
  x: number;
  y: number;
  rarity: RarityId;
  opened: boolean;
  lootKind: 'weapon' | 'armor' | 'potion' | 'scroll' | 'boots' | 'gem';
  weaponClass?: FighterClassId;
  pulsePhase: number;
}

export interface SkillScrollDrop {
  id: number;
  x: number;
  y: number;
  ultimateId: UltimateId;
  picked: boolean;
  pulsePhase: number;
}

export interface LootDrop {
  id: number;
  x: number;
  y: number;
  kind: 'weapon' | 'armor' | 'scroll' | 'potion' | 'boots' | 'gem';
  rarity: RarityId;
  weaponClass?: FighterClassId;
  ultimateId?: UltimateId;
  label: string;
  picked: boolean;
  magnetTargetId: number | null;
  spawnLockTimer: number;
  pulsePhase: number;
}

export interface Projectile {
  id: number;
  ownerId: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  damage: number;
  color: number;
  kind: 'arrow' | 'shuriken' | 'ult_arrow';
  pierce: boolean;
  poison: boolean;
  life: number;
  reflected: boolean;
  hitIds: Set<number>;
}

export interface ExplosiveTrap {
  id: number;
  ownerId: number;
  x: number;
  y: number;
  radius: number;
  damage: number;
  life: number;
  armedTimer: number;
}

export interface SkySwordFX {
  x: number;
  y: number;
  ownerId: number;
  delay: number;
  struck: boolean;
  life: number;
  damage: number;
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
  weapons: [WeaponSlot | null, WeaponSlot | null];
  activeWeaponIdx: 0 | 1;
  weaponRarity: RarityId;
  armorRarity: RarityId;
  potions: number;
  kills: number;
  parries: number;
  aiIntention: string;
  locationName: string;
  isPlayer: boolean;
  staggered: boolean;
  inBush: boolean;
  corroded: boolean;
  speedBoots: boolean;
  passiveGem: boolean;
  dodgeChain: number;
  ultimateId: UltimateId | null;
  ultimateCd: number;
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
  stormZones: Array<{
    x: number;
    y: number;
    radius: number;
    targetX: number;
    targetY: number;
    targetRadius: number;
  }>;
  stormPhase: number;
  matchTimeSec: number;
  speedMultiplier: 1 | 2 | 4;
  cameraMode: CameraMode;
  zoom: number;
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
