import {
  CLASS_CONFIGS,
  DASH_STAMINA_COST,
  RARITY_CONFIGS,
  ULTIMATE_CONFIGS,
  UNARMED_CONFIG,
} from './constants';
import {
  AttackKind,
  BridgeRect,
  Bush,
  Fighter,
  LootChest,
  LootDrop,
  Projectile,
  SkillScrollDrop,
  StormZone,
} from './types';
import { getNearestBridge } from './worldBuilder3d';

export interface AIWorldView {
  fighters: Fighter[];
  chests: LootChest[];
  lootDrops: LootDrop[];
  scrolls: SkillScrollDrop[];
  projectiles: Projectile[];
  bushes: Bush[];
  stormZones: StormZone[];
  bridges: BridgeRect[];
  matchTimeSec: number;
  stormPhase: number;
  aliveCount: number;
}

export interface AIActions {
  startAttack: (f: Fighter, kind: AttackKind, angle: number) => void;
  triggerParry: (f: Fighter) => void;
  triggerDash: (f: Fighter, angle: number) => void;
  triggerEscape: (f: Fighter) => void;
  startHeal: (f: Fighter) => void;
  triggerUltimate: (f: Fighter, angle: number) => void;
  swapWeapon: (f: Fighter, triggerSlash?: boolean, angle?: number) => void;
  onBushChase?: (bot: Fighter) => void;
}

function distSq(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

function isInsideAnySafeZone(x: number, y: number, zones: StormZone[], margin = 120): boolean {
  for (let i = 0; i < zones.length; i++) {
    const z = zones[i];
    if (Math.hypot(x - z.x, y - z.y) <= Math.max(80, z.radius - margin)) return true;
  }
  return false;
}

function getNearestSafeZone(x: number, y: number, zones: StormZone[]): StormZone | null {
  let best: StormZone | null = null;
  let bestD = Infinity;
  for (let i = 0; i < zones.length; i++) {
    const z = zones[i];
    const d = Math.hypot(x - z.x, y - z.y) - z.radius;
    if (d < bestD) {
      bestD = d;
      best = z;
    }
  }
  return best;
}

/**
 * Steers across a bridge if the bot and destination are on opposite sides of the winding river.
 */
function steerWithBridges(
  botX: number,
  botY: number,
  destX: number,
  destY: number,
  bridges: BridgeRect[]
): number {
  const riverBandTop = 5050;
  const riverBandBot = 6750;
  const crossesRiver =
    (botY < riverBandTop && destY > riverBandBot) ||
    (botY > riverBandBot && destY < riverBandTop);
  if (crossesRiver && bridges.length > 0) {
    const br = getNearestBridge((botX + destX) * 0.5, (botY + destY) * 0.5, bridges);
    if (br && Math.hypot(br.x - botX, br.y - botY) > 130) {
      return Math.atan2(br.y - botY, br.x - botX);
    }
  }
  return Math.atan2(destY - botY, destX - botX);
}

export function updateBotAI(
  bot: Fighter,
  dtMs: number,
  world: AIWorldView,
  actions: AIActions
): void {
  if (!bot.alive || bot.isPlayer) return;

  const activeSlot = bot.weapons[bot.activeWeaponIdx];
  const otherSlot = bot.weapons[bot.activeWeaponIdx === 0 ? 1 : 0];
  const weaponCount = (bot.weapons[0] ? 1 : 0) + (bot.weapons[1] ? 1 : 0);
  const isUnarmed = !activeSlot;

  const baseCfg = CLASS_CONFIGS[bot.classId];
  const activeCfg = activeSlot ? CLASS_CONFIGS[activeSlot.classId] : baseCfg;
  const effectiveRange = activeSlot ? activeCfg.range : UNARMED_CONFIG.range;
  const effectiveIsRanged = activeSlot ? activeCfg.isRanged : false;

  const slowMult = bot.poisonSlowTimer > 0 ? 0.65 : 1;
  const bootsMult = bot.speedBoots ? 1.18 : 1;
  const moveSpd = baseCfg.moveSpeed * slowMult * bootsMult;

  // 1. Staggered -> check Escape (22s CD)
  if (bot.staggerTimer > 0) {
    bot.vx = 0;
    bot.vy = 0;
    if (bot.staggerTimer > 420 && bot.escapeCooldown <= 0 && Math.random() < 0.16) {
      bot.aiIntention = 'Dùng Thoát Hiểm!';
      actions.triggerEscape(bot);
      return;
    }
    bot.aiIntention = 'Bị Choáng (Dính Combo)';
    return;
  }

  if (bot.dashTimer > 0 || bot.attack !== null) return;

  if (bot.healTimer > 0) {
    bot.vx *= 0.6;
    bot.vy *= 0.6;
    bot.aiIntention = 'Đang hồi máu';
    return;
  }

  if (bot.parryWindowTimer > 0) {
    bot.vx = 0;
    bot.vy = 0;
    bot.aiIntention = 'Canh Parry!';
    return;
  }

  bot.aiDecisionTimer -= dtMs;
  if (bot.aiDecisionTimer <= 0) {
    bot.aiDecisionTimer = 160 + Math.random() * 210;
    if (Math.random() < 0.35) bot.aiStrafeDir *= -1;
    bot.aiWanderAngle += (Math.random() - 0.5) * 1.1;
  }

  const combatReady = weaponCount >= 2;
  const ignoreEnemies = !combatReady;

  // === PRIORITY 0: REACTIVE PROJECTILE PARRY (Only when Combat Ready!) ===
  if (!ignoreEnemies && bot.parryCooldown <= 0) {
    for (let i = 0; i < world.projectiles.length; i++) {
      const p = world.projectiles[i];
      if (p.ownerId === bot.id) continue;
      const d2 = distSq(bot.x, bot.y, p.x, p.y);
      if (d2 < 125 * 125) {
        const toBotX = bot.x - p.x;
        const toBotY = bot.y - p.y;
        const dot = toBotX * p.vx + toBotY * p.vy;
        if (dot > 0 && Math.random() < 0.38 * bot.aiSkillLevel) {
          bot.facing = Math.atan2(p.y - bot.y, p.x - bot.x);
          bot.aiIntention = 'Parry phản đạn!';
          actions.triggerParry(bot);
          return;
        }
      }
    }
  }

  const freeForAll = world.stormPhase >= 5 && world.aliveCount < 5;

  // Find nearest visible enemy (completely skipped when ignoreEnemies = true!)
  let nearestEnemy: Fighter | null = null;
  let nearestEnemyDistSq = 860 * 860;
  let nearestDuelBlocker: Fighter | null = null;
  let nearestDuelBlockerD2 = 450 * 450;

  if (!ignoreEnemies) {
    if (!freeForAll && bot.isDueling && bot.inDuelWith !== null) {
      // Locked in 1v1 Solo Duel: focus exclusively on duel opponent!
      const partner = world.fighters.find((f) => f.alive && f.id === bot.inDuelWith) ?? null;
      if (partner) {
        nearestEnemy = partner;
        nearestEnemyDistSq = distSq(bot.x, bot.y, partner.x, partner.y);
      } else {
        bot.inDuelWith = null;
        bot.isDueling = false;
      }
    }

    if (!nearestEnemy) {
      for (let i = 0; i < world.fighters.length; i++) {
        const other = world.fighters[i];
        if (!other.alive || other.id === bot.id) continue;

        const d2 = distSq(bot.x, bot.y, other.x, other.y);
        if (!freeForAll && other.isDueling) {
          if (d2 < nearestDuelBlockerD2) {
            nearestDuelBlockerD2 = d2;
            nearestDuelBlocker = other;
          }
          continue; // Respect active 1v1 duel!
        }

        if (other.inBush && CLASS_CONFIGS[other.classId].stealthInBush && !other.attack && d2 > 175 * 175) {
          continue;
        }
        if (d2 < nearestEnemyDistSq) {
          nearestEnemyDistSq = d2;
          nearestEnemy = other;
        }
      }

      // Engage & Lock 1v1 Solo Duel when both are available and within 550px
      if (
        !freeForAll &&
        !bot.isDueling &&
        nearestEnemy &&
        !nearestEnemy.isDueling &&
        nearestEnemyDistSq < 550 * 550 &&
        (nearestEnemy.weapons[0] !== null || nearestEnemy.weapons[1] !== null)
      ) {
        bot.inDuelWith = nearestEnemy.id;
        bot.isDueling = true;
        bot.noDamageTimer = 0;
        nearestEnemy.inDuelWith = bot.id;
        nearestEnemy.isDueling = true;
        nearestEnemy.noDamageTimer = 0;
      }
    }
  }

  // Respect ongoing 1v1 duels: stay at least 450px away if not in a duel
  if (!freeForAll && !bot.isDueling && nearestDuelBlocker && (!nearestEnemy || nearestEnemyDistSq > 420 * 420)) {
    const awayAngle = Math.atan2(bot.y - nearestDuelBlocker.y, bot.x - nearestDuelBlocker.x);
    bot.facing = awayAngle;
    bot.vx = Math.cos(awayAngle) * moveSpd;
    bot.vy = Math.sin(awayAngle) * moveSpd;
    bot.aiIntention = 'Tôn trọng kèo 1v1';
    return;
  }

  const enemyDist = nearestEnemy ? Math.sqrt(nearestEnemyDistSq) : Infinity;

  // Refresh 4-second Combat Aggro Memory whenever a visible enemy is locked on
  if (nearestEnemy) {
    bot.lastEnemyId = nearestEnemy.id;
    bot.lastEnemyX = nearestEnemy.x;
    bot.lastEnemyY = nearestEnemy.y;
    bot.aggroMemoryTimer = 4000;
  }

  // === PRIORITY 1: REACTIVE MELEE DEFENSE (60% 45-DEG FLANK DODGE -> COUNTER_STRIKE / <=25% PARRY) ===
  if (
    !ignoreEnemies &&
    nearestEnemy &&
    nearestEnemy.attack &&
    nearestEnemy.attack.phase === 'startup' &&
    nearestEnemy.attack.weaponClassId !== 'archer' &&
    nearestEnemy.attack.weaponClassId !== 'tangmen'
  ) {
    const threatRange = nearestEnemy.attack.range + bot.radius + 36;
    if (enemyDist <= threatRange) {
      const timeLeft = nearestEnemy.attack.startupMs - nearestEnemy.attack.timer;
      if (timeLeft <= 210 && timeLeft >= 15) {
        const angleToEnemy = Math.atan2(nearestEnemy.y - bot.y, nearestEnemy.x - bot.x);
        bot.facing = angleToEnemy;

        const roll = Math.random();
        // 60% Né chéo góc 45 độ ra sườn/sau lưng đối thủ -> bật cờ COUNTER_STRIKE!
        if (roll < 0.6 && bot.dashCooldown <= 0 && bot.stamina >= DASH_STAMINA_COST) {
          bot.aiIntention = effectiveIsRanged ? 'Lướt lùi giữ cự ly' : 'Né chéo 45° phản công!';
          const dodgeAngle = effectiveIsRanged
            ? angleToEnemy + Math.PI
            : angleToEnemy + Math.PI * 0.25 * bot.aiStrafeDir;
          bot.counterStrikeTimer = 700;
          actions.triggerDash(bot, dodgeAngle);
          return;
        }

        // Giới hạn canh Parry thụ động tối đa 25%
        if (!effectiveIsRanged && !isUnarmed && bot.parryCooldown <= 0 && roll < 0.85) {
          bot.aiIntention = 'Canh Parry phản đòn';
          actions.triggerParry(bot);
          return;
        }
      }
    }
  }

  // === PRIORITY 2: MULTI-ZONE ECCENTRIC STORM SAFETY (VIA BRIDGES!) ===
  if (!isInsideAnySafeZone(bot.x, bot.y, world.stormZones, 120)) {
    const targetZone = getNearestSafeZone(bot.x, bot.y, world.stormZones);
    if (targetZone) {
      const angle = steerWithBridges(bot.x, bot.y, targetZone.x, targetZone.y, world.bridges);
      bot.facing = angle;
      bot.vx = Math.cos(angle) * moveSpd;
      bot.vy = Math.sin(angle) * moveSpd;
      bot.aiIntention = 'Chạy bo qua cầu';
      if (bot.dashCooldown <= 0 && bot.stamina >= 65) {
        actions.triggerDash(bot, angle);
      }
      return;
    }
  }

  // === PRIORITY 3: GEAR-DRIVEN LOOT RUSH (Smoothly sprint to drops/chests until 2 weapons!) ===
  if (ignoreEnemies) {
    bot.aiTargetId = null;
    // 1. Check nearby floating 3D LootDrops first (especially weapons!)
    let bestDrop: LootDrop | null = null;
    let bestDropD2 = 1400 * 1400;
    for (let i = 0; i < world.lootDrops.length; i++) {
      const ld = world.lootDrops[i];
      if (ld.picked || ld.spawnLockTimer > 0) continue;
      const d2 = distSq(bot.x, bot.y, ld.x, ld.y);
      if (d2 < bestDropD2) {
        bestDropD2 = d2;
        bestDrop = ld;
      }
    }
    if (bestDrop) {
      const angle = steerWithBridges(bot.x, bot.y, bestDrop.x, bestDrop.y, world.bridges);
      bot.facing = angle;
      bot.vx = Math.cos(angle) * moveSpd * 1.06;
      bot.vy = Math.sin(angle) * moveSpd * 1.06;
      bot.aiIntention = `Nhặt ${bestDrop.label}`;
      return;
    }

    // 2. Otherwise sprint smoothly to the nearest unopened chest!
    let bestChest: LootChest | null = null;
    let bestChestD2 = 4500 * 4500;
    for (let i = 0; i < world.chests.length; i++) {
      const c = world.chests[i];
      if (c.opened) continue;
      if (!isInsideAnySafeZone(c.x, c.y, world.stormZones, 20)) continue;
      const cd2 = distSq(bot.x, bot.y, c.x, c.y);
      if (cd2 < bestChestD2) {
        bestChestD2 = cd2;
        bestChest = c;
      }
    }
    if (bestChest) {
      const angle = steerWithBridges(bot.x, bot.y, bestChest.x, bestChest.y, world.bridges);
      bot.facing = angle;
      bot.vx = Math.cos(angle) * moveSpd * 1.04;
      bot.vy = Math.sin(angle) * moveSpd * 1.04;
      bot.aiIntention = isUnarmed ? 'Cắm đầu chạy tìm rương' : 'Tìm đủ cặp 2 vũ khí';
      return;
    }
  }

  // === PRIORITY 4: ULTIMATE SKILL CASTING ===
  if (bot.ultimateId && bot.ultimateCooldown <= 0 && nearestEnemy) {
    const ultCfg = ULTIMATE_CONFIGS[bot.ultimateId];
    const angleToEnemy = Math.atan2(nearestEnemy.y - bot.y, nearestEnemy.x - bot.x);
    if (bot.ultimateId === 'kim_chung' && bot.hp / bot.maxHp < 0.55 && enemyDist < 240) {
      bot.aiIntention = `Tung ${ultCfg.shortName}!`;
      actions.triggerUltimate(bot, angleToEnemy);
      return;
    }
    if (bot.ultimateId !== 'kim_chung' && enemyDist < 380 && Math.random() < 0.1) {
      bot.aiIntention = `Tung ${ultCfg.shortName}!`;
      actions.triggerUltimate(bot, angleToEnemy);
      return;
    }
  }

  // === PRIORITY 5: LOW HP RETREAT & HEAL ===
  const hpRatio = bot.hp / bot.maxHp;
  if (hpRatio < 0.28) {
    if (!bot.corroded && bot.potions > 0 && (enemyDist > 260 || bot.inBush)) {
      bot.aiIntention = 'Hồi máu trong bụi';
      actions.startHeal(bot);
      return;
    }
    const retreatAngle = nearestEnemy
      ? Math.atan2(bot.y - nearestEnemy.y, bot.x - nearestEnemy.x)
      : bot.aiWanderAngle;
    bot.facing = retreatAngle;
    bot.vx = Math.cos(retreatAngle) * moveSpd;
    bot.vy = Math.sin(retreatAngle) * moveSpd;
    bot.aiIntention = 'Rút lui hồi thể lực';
    if (nearestEnemy && enemyDist < 170 && bot.dashCooldown <= 0 && bot.stamina >= DASH_STAMINA_COST) {
      actions.triggerDash(bot, retreatAngle);
    }
    return;
  }

  // === PRIORITY 6: PICK UP NEARBY SKILL SCROLL OR UPGRADE CHEST ===
  if (!bot.ultimateId && enemyDist > 200) {
    let bestScroll: SkillScrollDrop | null = null;
    let bestScrollD2 = 900 * 900;
    for (let i = 0; i < world.scrolls.length; i++) {
      const sc = world.scrolls[i];
      if (sc.picked) continue;
      const sd2 = distSq(bot.x, bot.y, sc.x, sc.y);
      if (sd2 < bestScrollD2) {
        bestScrollD2 = sd2;
        bestScroll = sc;
      }
    }
    if (bestScroll) {
      const angle = steerWithBridges(bot.x, bot.y, bestScroll.x, bestScroll.y, world.bridges);
      bot.facing = angle;
      bot.vx = Math.cos(angle) * moveSpd;
      bot.vy = Math.sin(angle) * moveSpd;
      bot.aiIntention = 'Đi nhặt Bí Kíp';
      return;
    }
  }

  const myTier = activeSlot ? RARITY_CONFIGS[activeSlot.rarity].tier : 0;
  if ((myTier < 3 || bot.potions === 0) && enemyDist > 280) {
    let bestChest: LootChest | null = null;
    let bestChestD2 = 760 * 760;
    for (let i = 0; i < world.chests.length; i++) {
      const c = world.chests[i];
      if (c.opened) continue;
      if (!isInsideAnySafeZone(c.x, c.y, world.stormZones, 40)) continue;
      const cd2 = distSq(bot.x, bot.y, c.x, c.y);
      if (cd2 < bestChestD2) {
        bestChestD2 = cd2;
        bestChest = c;
      }
    }
    if (bestChest) {
      const angle = steerWithBridges(bot.x, bot.y, bestChest.x, bestChest.y, world.bridges);
      bot.facing = angle;
      bot.vx = Math.cos(angle) * moveSpd;
      bot.vy = Math.sin(angle) * moveSpd;
      bot.aiIntention = 'Lục rương nâng đồ';
      return;
    }
  }

  // === PRIORITY 7: SMART DUAL-WEAPON SWAP & HIGH-SPEED COMBAT ===
  if (nearestEnemy) {
    bot.aiTargetId = nearestEnemy.id;
    const angleToEnemy = Math.atan2(nearestEnemy.y - bot.y, nearestEnemy.x - bot.x);
    bot.facing = angleToEnemy;

    // WEAPON STATE MACHINE (280px threshold + Post-Parry instant melee swap)
    if (activeSlot && otherSlot && bot.weaponSwapCooldown <= 0) {
      const otherIsRanged = CLASS_CONFIGS[otherSlot.classId].isRanged;
      const justParried = bot.parryTriggeredHit || bot.parryFlashTimer > 0;
      // <= 280px OR vừa Parry xong -> Lập tức đổi sang vũ khí cận chiến lao vào chém combo!
      if ((enemyDist <= 280 || justParried) && effectiveIsRanged && !otherIsRanged) {
        bot.aiIntention = justParried ? 'Vừa Parry — Đổi VK áp sát!' : 'Đổi VK Chớp Nhoáng áp sát!';
        actions.swapWeapon(bot, true, angleToEnemy);
        return;
      }
      // > 280px (và không vừa Parry) -> Rút vũ khí tầm xa thực hiện Hit & Run!
      if (enemyDist > 280 && !justParried && !effectiveIsRanged && otherIsRanged) {
        bot.aiIntention = 'Rút VK Tầm Xa (Hit & Run)';
        actions.swapWeapon(bot, false, angleToEnemy);
        return;
      }
    }

    // --- RANGED AI: HIT & RUN (Cung / Ám Khí) ---
    if (effectiveIsRanged) {
      const idealMin = activeSlot?.classId === 'archer' ? 255 : 220;
      const idealMax = effectiveRange * 0.9;

      if (enemyDist < idealMin) {
        if (activeSlot?.classId === 'tangmen' && bot.specialCooldown <= 0 && enemyDist < 185) {
          bot.aiIntention = 'Đặt Bẫy Khói Độc!';
          actions.startAttack(bot, 'special', angleToEnemy);
          return;
        }
        if (enemyDist < 175 && bot.dashCooldown <= 0 && bot.stamina >= DASH_STAMINA_COST) {
          bot.aiIntention = 'Lướt lùi Hit & Run';
          actions.triggerDash(bot, angleToEnemy + Math.PI);
          return;
        }
        bot.aiIntention = 'Hit & Run giữ cự ly';
        const kiteAngle = angleToEnemy + Math.PI + bot.aiStrafeDir * 0.35;
        bot.vx = Math.cos(kiteAngle) * moveSpd;
        bot.vy = Math.sin(kiteAngle) * moveSpd;
        // Vừa lùi vừa bắn tỉa
        if (Math.random() < 0.09) {
          actions.startAttack(bot, 'light', angleToEnemy);
        }
      } else if (enemyDist > idealMax) {
        bot.aiIntention = 'Áp sát tầm bắn';
        bot.vx = Math.cos(angleToEnemy) * moveSpd * 0.96;
        bot.vy = Math.sin(angleToEnemy) * moveSpd * 0.96;
      } else {
        bot.aiIntention =
          activeSlot?.classId === 'archer' ? 'Bắn Tiễn Sao Chổi' : 'Phóng Quạt Ám Khí';
        const strafeAngle = angleToEnemy + Math.PI * 0.5 * bot.aiStrafeDir;
        bot.vx = Math.cos(strafeAngle) * moveSpd * 0.78;
        bot.vy = Math.sin(strafeAngle) * moveSpd * 0.78;

        if (Math.random() < 0.14) {
          const kind: AttackKind =
            bot.specialCooldown <= 0 && Math.random() < 0.38
              ? 'special'
              : Math.random() < 0.35
              ? 'heavy'
              : 'light';
          actions.startAttack(bot, kind, angleToEnemy);
        }
      }
      return;
    }

    // --- ACTIVE MELEE AI: ANTI-STALEMATE (1.0s INITIATE_RUSH) + COUNTER_STRIKE + STAMINA RECOVERY ---
    bot.combatIdleTimer += dtMs;
    if (bot.counterStrikeTimer > 0) bot.counterStrikeTimer = Math.max(0, bot.counterStrikeTimer - dtMs);
    if (bot.staminaRetreatTimer > 0) bot.staminaRetreatTimer = Math.max(0, bot.staminaRetreatTimer - dtMs);

    // Stamina < 20 -> Trigger Ultimate to recover stamina OR retreat lightly for 1.5s
    if (bot.stamina < 20 && bot.staminaRetreatTimer <= 0) {
      if (bot.ultimateId && bot.ultimateCooldown <= 0) {
        bot.stamina = Math.min(bot.maxStamina, bot.stamina + 50);
        bot.aiIntention = 'Tung Chiêu Cuối hồi thể lực!';
        actions.triggerUltimate(bot, angleToEnemy);
        return;
      }
      bot.staminaRetreatTimer = 1500;
    }
    if (bot.staminaRetreatTimer > 0 && bot.stamina < 45) {
      const backAngle = angleToEnemy + Math.PI + bot.aiStrafeDir * 0.25;
      bot.vx = Math.cos(backAngle) * moveSpd * 0.85;
      bot.vy = Math.sin(backAngle) * moveSpd * 0.85;
      bot.aiIntention = 'Lùi nhẹ hồi thể lực';
      return;
    }

    // NHỊP 3: COUNTER_STRIKE ngay sau khi né chéo 45 độ!
    if (bot.counterStrikeTimer > 0) {
      if (enemyDist <= effectiveRange + 32) {
        bot.aiIntention = 'COUNTER_STRIKE phản công!';
        bot.combatIdleTimer = 0;
        const cKind: AttackKind = !isUnarmed && bot.specialCooldown <= 0 ? 'special' : 'heavy';
        actions.startAttack(bot, cKind, angleToEnemy);
        bot.counterStrikeTimer = 0;
        return;
      }
      bot.aiIntention = 'Lao vào sườn phản công!';
      bot.vx = Math.cos(angleToEnemy) * moveSpd * 1.15;
      bot.vy = Math.sin(angleToEnemy) * moveSpd * 1.15;
      return;
    }

    // Punish staggered enemy with rapid combo!
    if (nearestEnemy.staggerTimer > 0) {
      if (enemyDist <= effectiveRange + 24) {
        bot.aiIntention = 'Nối chuỗi Combo tốc độ cao!';
        bot.combatIdleTimer = 0;
        const nextKind: AttackKind =
          bot.comboStep >= 4 && bot.specialCooldown <= 0
            ? 'special'
            : bot.comboStep >= 2
            ? 'heavy'
            : 'light';
        actions.startAttack(bot, nextKind, angleToEnemy);
        return;
      } else {
        bot.aiIntention = 'Lao tới nối Combo';
        bot.vx = Math.cos(angleToEnemy) * moveSpd * 1.12;
        bot.vy = Math.sin(angleToEnemy) * moveSpd * 1.12;
        return;
      }
    }

    // ANTI-STALEMATE (> 1.0s chưa ra đòn -> BẮT BUỘC INITIATE_RUSH lao lên phủ đầu!)
    const mustRush = bot.combatIdleTimer >= 1000;
    if (mustRush || enemyDist > effectiveRange + 35) {
      bot.aiIntention = mustRush ? 'INITIATE_RUSH lao lên phủ đầu!' : 'Áp sát tung 3 thức';
      bot.vx = Math.cos(angleToEnemy) * moveSpd * (mustRush ? 1.14 : 1.04);
      bot.vy = Math.sin(angleToEnemy) * moveSpd * (mustRush ? 1.14 : 1.04);
      if (mustRush && enemyDist > effectiveRange + 65 && bot.dashCooldown <= 0 && bot.stamina >= DASH_STAMINA_COST + 15) {
        actions.triggerDash(bot, angleToEnemy);
        return;
      }
      if (enemyDist <= effectiveRange + 28) {
        bot.combatIdleTimer = 0;
        const openKind: AttackKind =
          !isUnarmed && bot.specialCooldown <= 0 && Math.random() < 0.4 ? 'special' : 'light';
        actions.startAttack(bot, openKind, angleToEnemy);
      }
      return;
    }

    // Close-quarters active exchange (75% aggressive offense)
    const strafeAngle = angleToEnemy + Math.PI * 0.35 * bot.aiStrafeDir;
    bot.vx = Math.cos(strafeAngle) * moveSpd * 0.78;
    bot.vy = Math.sin(strafeAngle) * moveSpd * 0.78;
    bot.aiIntention = isUnarmed ? 'Đấu quyền cước' : 'Xả combo 3 thức!';

    const attackChance = 0.24 + bot.aiSkillLevel * 0.1;
    if (enemyDist <= effectiveRange + 28 && Math.random() < attackChance) {
      bot.combatIdleTimer = 0;
      let kind: AttackKind = 'light';
      if (!isUnarmed && bot.specialCooldown <= 0 && Math.random() < 0.34) {
        kind = 'special';
        bot.aiIntention = 'Tung tuyệt chiêu!';
      } else if (Math.random() < 0.36) {
        kind = 'heavy';
        bot.aiIntention = 'Tung đòn nặng!';
      }
      actions.startAttack(bot, kind, angleToEnemy);
    }
    return;
  }

  // === PRIORITY 7B: 4-SECOND COMBAT AGGRO MEMORY (BUSH CHASE!) ===
  if (bot.aggroMemoryTimer > 0 && bot.lastEnemyId !== null) {
    const remembered = world.fighters.find((f) => f.id === bot.lastEnemyId && f.alive);
    if (!remembered) {
      bot.aggroMemoryTimer = 0;
      bot.lastEnemyId = null;
    } else {
      const dx = bot.lastEnemyX - bot.x;
      const dy = bot.lastEnemyY - bot.y;
      const distToMem = Math.hypot(dx, dy);
      const chaseAngle = Math.atan2(dy, dx);
      bot.facing = chaseAngle;
      bot.aiTargetId = bot.lastEnemyId;

      const probeRange = effectiveIsRanged ? 250 : effectiveRange + 28;
      if (distToMem <= probeRange) {
        bot.vx = Math.cos(chaseAngle) * moveSpd * 0.55;
        bot.vy = Math.sin(chaseAngle) * moveSpd * 0.55;
        bot.aiIntention = 'Chém mò bụi cỏ!';
        const probeKind: AttackKind =
          !isUnarmed && bot.specialCooldown <= 0
            ? 'special'
            : Math.random() < 0.65
            ? 'heavy'
            : 'light';
        actions.startAttack(bot, probeKind, chaseAngle);
        actions.onBushChase?.(bot);
        if (distToMem < 28) {
          bot.aggroMemoryTimer = Math.min(bot.aggroMemoryTimer, 900);
        }
        return;
      }

      bot.vx = Math.cos(chaseAngle) * moveSpd * 1.05;
      bot.vy = Math.sin(chaseAngle) * moveSpd * 1.05;
      bot.aiIntention = 'Truy đuổi bụi cỏ!';
      if (distToMem > 160 && bot.dashCooldown <= 0 && bot.stamina >= DASH_STAMINA_COST + 15) {
        actions.triggerDash(bot, chaseAngle);
      }
      return;
    }
  }

  // Roam toward nearest safe zone (via bridges if needed)
  bot.aiTargetId = null;
  const zone = getNearestSafeZone(bot.x, bot.y, world.stormZones);
  const roamAngle =
    zone && Math.hypot(bot.x - zone.x, bot.y - zone.y) > zone.radius * 0.52
      ? steerWithBridges(bot.x, bot.y, zone.x, zone.y, world.bridges)
      : bot.aiWanderAngle;
  bot.facing = roamAngle;
  bot.vx = Math.cos(roamAngle) * moveSpd * 0.84;
  bot.vy = Math.sin(roamAngle) * moveSpd * 0.84;
  bot.aiIntention = 'Tuần tra tìm địch';
}
