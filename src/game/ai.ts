import {
  CLASS_CONFIGS,
  DASH_STAMINA_COST,
  RARITY_CONFIGS,
  ULTIMATE_CONFIGS,
} from './constants';
import {
  AttackKind,
  Bush,
  Fighter,
  LootChest,
  Projectile,
  SkillScrollDrop,
} from './types';

export interface AIWorldView {
  fighters: Fighter[];
  chests: LootChest[];
  scrolls: SkillScrollDrop[];
  projectiles: Projectile[];
  bushes: Bush[];
  stormCenterX: number;
  stormCenterY: number;
  stormRadius: number;
  matchTimeSec: number;
}

export interface AIActions {
  startAttack: (f: Fighter, kind: AttackKind, angle: number) => void;
  triggerParry: (f: Fighter) => void;
  triggerDash: (f: Fighter, angle: number) => void;
  triggerEscape: (f: Fighter) => void;
  startHeal: (f: Fighter) => void;
  triggerUltimate: (f: Fighter, angle: number) => void;
  onBushChase?: (bot: Fighter) => void;
}

function distSq(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

export function updateBotAI(
  bot: Fighter,
  dtMs: number,
  world: AIWorldView,
  actions: AIActions
): void {
  if (!bot.alive || bot.isPlayer) return;

  const cfg = CLASS_CONFIGS[bot.classId];
  const slowMult = bot.poisonSlowTimer > 0 ? 0.65 : 1;
  const bootsMult = bot.speedBoots ? 1.18 : 1;
  const moveSpd = cfg.moveSpeed * slowMult * bootsMult;

  // 1. Staggered -> check Escape (25s CD)
  if (bot.staggerTimer > 0) {
    bot.vx = 0;
    bot.vy = 0;
    if (bot.staggerTimer > 450 && bot.escapeCooldown <= 0 && Math.random() < 0.14) {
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
    bot.aiDecisionTimer = 180 + Math.random() * 240;
    if (Math.random() < 0.35) bot.aiStrafeDir *= -1;
    bot.aiWanderAngle += (Math.random() - 0.5) * 1.1;
  }

  // === PRIORITY 0: REACTIVE PROJECTILE PARRY (Phản mũi tên / phi tiêu!) ===
  if (bot.parryCooldown <= 0) {
    for (let i = 0; i < world.projectiles.length; i++) {
      const p = world.projectiles[i];
      if (p.ownerId === bot.id) continue;
      const d2 = distSq(bot.x, bot.y, p.x, p.y);
      if (d2 < 110 * 110) {
        // Check if projectile is flying toward bot
        const toBotX = bot.x - p.x;
        const toBotY = bot.y - p.y;
        const dot = toBotX * p.vx + toBotY * p.vy;
        if (dot > 0 && Math.random() < 0.36 * bot.aiSkillLevel) {
          bot.facing = Math.atan2(p.y - bot.y, p.x - bot.x);
          bot.aiIntention = 'Parry phản đạn!';
          actions.triggerParry(bot);
          return;
        }
      }
    }
  }

  // Find nearest visible enemy
  let nearestEnemy: Fighter | null = null;
  let nearestEnemyDistSq = 740 * 740;

  for (let i = 0; i < world.fighters.length; i++) {
    const other = world.fighters[i];
    if (!other.alive || other.id === bot.id) continue;

    const d2 = distSq(bot.x, bot.y, other.x, other.y);
    if (other.inBush && CLASS_CONFIGS[other.classId].stealthInBush && !other.attack && d2 > 165 * 165) {
      continue;
    }
    if (d2 < nearestEnemyDistSq) {
      nearestEnemyDistSq = d2;
      nearestEnemy = other;
    }
  }

  const enemyDist = nearestEnemy ? Math.sqrt(nearestEnemyDistSq) : Infinity;

  // Refresh 4-second Combat Aggro Memory whenever a visible enemy is locked on
  if (nearestEnemy) {
    bot.lastEnemyId = nearestEnemy.id;
    bot.lastEnemyX = nearestEnemy.x;
    bot.lastEnemyY = nearestEnemy.y;
    bot.aggroMemoryTimer = 4000;
  }

  // === PRIORITY 1: REACTIVE MELEE DEFENSE (PARRY / DASH) ===
  if (
    nearestEnemy &&
    nearestEnemy.attack &&
    nearestEnemy.attack.phase === 'startup' &&
    !CLASS_CONFIGS[nearestEnemy.classId].isRanged
  ) {
    const threatRange = nearestEnemy.attack.range + bot.radius + 28;
    if (enemyDist <= threatRange) {
      const timeLeft = nearestEnemy.attack.startupMs - nearestEnemy.attack.timer;
      if (timeLeft <= 220 && timeLeft >= 20) {
        const angleToEnemy = Math.atan2(nearestEnemy.y - bot.y, nearestEnemy.x - bot.x);
        bot.facing = angleToEnemy;

        const parryChance =
          (nearestEnemy.attack.kind !== 'light' ? 0.45 : 0.25) * bot.aiSkillLevel;

        if (!cfg.isRanged && bot.parryCooldown <= 0 && Math.random() < parryChance) {
          bot.aiIntention = 'Canh Parry';
          actions.triggerParry(bot);
          return;
        }

        if (
          bot.dashCooldown <= 0 &&
          bot.stamina >= DASH_STAMINA_COST &&
          Math.random() < 0.36 * bot.aiSkillLevel
        ) {
          bot.aiIntention = cfg.isRanged ? 'Lướt lùi giữ khoảng cách' : 'Lướt né đòn';
          const dodgeAngle = cfg.isRanged
            ? angleToEnemy + Math.PI
            : angleToEnemy + Math.PI * 0.55 * bot.aiStrafeDir;
          actions.triggerDash(bot, dodgeAngle);
          return;
        }
      }
    }
  }

  // === PRIORITY 2: STORM ZONE SAFETY ===
  const distToCenter = Math.hypot(bot.x - world.stormCenterX, bot.y - world.stormCenterY);
  if (distToCenter > world.stormRadius - 110) {
    const toCenterAngle = Math.atan2(world.stormCenterY - bot.y, world.stormCenterX - bot.x);
    bot.facing = toCenterAngle;
    bot.vx = Math.cos(toCenterAngle) * moveSpd;
    bot.vy = Math.sin(toCenterAngle) * moveSpd;
    bot.aiIntention = 'Chạy vào vòng bo';
    return;
  }

  // === PRIORITY 3: ULTIMATE SKILL CASTING (BÍ KÍP TUYỆT KỸ) ===
  if (bot.ultimateId && bot.ultimateCooldown <= 0 && nearestEnemy) {
    const ultCfg = ULTIMATE_CONFIGS[bot.ultimateId];
    const angleToEnemy = Math.atan2(nearestEnemy.y - bot.y, nearestEnemy.x - bot.x);
    if (bot.ultimateId === 'kim_chung' && bot.hp / bot.maxHp < 0.55 && enemyDist < 220) {
      bot.aiIntention = `Tung ${ultCfg.shortName}!`;
      actions.triggerUltimate(bot, angleToEnemy);
      return;
    }
    if (bot.ultimateId !== 'kim_chung' && enemyDist < 340 && Math.random() < 0.08) {
      bot.aiIntention = `Tung ${ultCfg.shortName}!`;
      actions.triggerUltimate(bot, angleToEnemy);
      return;
    }
  }

  // === PRIORITY 4: LOW HP RETREAT & HEAL ===
  const hpRatio = bot.hp / bot.maxHp;
  if (hpRatio < 0.28) {
    if (!bot.corroded && bot.potions > 0 && (enemyDist > 260 || bot.inBush)) {
      bot.aiIntention = 'Hồi máu trong bụi';
      actions.startHeal(bot);
      return;
    }

    let retreatAngle = nearestEnemy
      ? Math.atan2(bot.y - nearestEnemy.y, bot.x - nearestEnemy.x)
      : Math.atan2(world.stormCenterY - bot.y, world.stormCenterX - bot.x);

    let bestBush: Bush | null = null;
    let bestBushD2 = 440 * 440;
    for (let i = 0; i < world.bushes.length; i++) {
      const b = world.bushes[i];
      const bd2 = distSq(bot.x, bot.y, b.x, b.y);
      if (
        bd2 < bestBushD2 &&
        Math.hypot(b.x - world.stormCenterX, b.y - world.stormCenterY) < world.stormRadius - 60
      ) {
        bestBushD2 = bd2;
        bestBush = b;
      }
    }
    if (bestBush && bestBushD2 > 30 * 30) {
      retreatAngle = Math.atan2(bestBush.y - bot.y, bestBush.x - bot.x);
    }

    bot.facing = retreatAngle;
    bot.vx = Math.cos(retreatAngle) * moveSpd;
    bot.vy = Math.sin(retreatAngle) * moveSpd;
    bot.aiIntention = 'Rút lui hồi thể lực';

    if (nearestEnemy && enemyDist < 150 && bot.dashCooldown <= 0 && bot.stamina >= DASH_STAMINA_COST) {
      actions.triggerDash(bot, retreatAngle);
    }
    return;
  }

  // === PRIORITY 5: PICK UP NEARBY SKILL SCROLL (CUỘN BÍ KÍP) ===
  const isEarlyLootPhase = world.matchTimeSec < 60;
  const scrollAggroDist = isEarlyLootPhase ? 170 : 160;
  const scrollSearchRad = isEarlyLootPhase ? 860 : 520;
  if (!bot.ultimateId && enemyDist > scrollAggroDist) {
    let bestScroll: SkillScrollDrop | null = null;
    let bestScrollD2 = scrollSearchRad * scrollSearchRad;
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
      const angle = Math.atan2(bestScroll.y - bot.y, bestScroll.x - bot.x);
      bot.facing = angle;
      bot.vx = Math.cos(angle) * moveSpd;
      bot.vy = Math.sin(angle) * moveSpd;
      bot.aiIntention = 'Đi nhặt Bí Kíp';
      return;
    }
  }

  // === PRIORITY 6: LOOT CHESTS (Strong priority in first 60s!) ===
  const myWeaponTier = RARITY_CONFIGS[bot.weaponRarity].tier;
  const wantsLoot =
    isEarlyLootPhase
      ? myWeaponTier < 4 || !bot.speedBoots || !bot.passiveGem
      : myWeaponTier < 3 || bot.potions === 0;
  const lootSafeDist = isEarlyLootPhase ? 175 : 220;
  const lootSearchRad = isEarlyLootPhase ? 950 : 520;

  if (wantsLoot && enemyDist > lootSafeDist) {
    let bestChest: LootChest | null = null;
    let bestChestD2 = lootSearchRad * lootSearchRad;
    for (let i = 0; i < world.chests.length; i++) {
      const c = world.chests[i];
      if (c.opened) continue;
      if (Math.hypot(c.x - world.stormCenterX, c.y - world.stormCenterY) > world.stormRadius - 40) {
        continue;
      }
      const cd2 = distSq(bot.x, bot.y, c.x, c.y);
      if (cd2 < bestChestD2) {
        bestChestD2 = cd2;
        bestChest = c;
      }
    }

    if (bestChest) {
      const angle = Math.atan2(bestChest.y - bot.y, bestChest.x - bot.x);
      bot.facing = angle;
      bot.vx = Math.cos(angle) * moveSpd;
      bot.vy = Math.sin(angle) * moveSpd;
      bot.aiIntention = 'Loot đồ đầu trận';
      return;
    }
  }

  // === PRIORITY 7: COMBAT (RANGED KITING vs MELEE FOOTSIES/COMBO) ===
  if (nearestEnemy) {
    bot.aiTargetId = nearestEnemy.id;
    const angleToEnemy = Math.atan2(nearestEnemy.y - bot.y, nearestEnemy.x - bot.x);
    bot.facing = angleToEnemy;

    // --- RANGED AI (ARCHER & TANGMEN) ---
    if (cfg.isRanged) {
      const idealMin = bot.classId === 'archer' ? 230 : 180;
      const idealMax = cfg.range * 0.88;

      if (enemyDist < idealMin) {
        // Kite away! Tangmen drops explosive trap on special!
        if (bot.classId === 'tangmen' && bot.specialCooldown <= 0 && enemyDist < 165) {
          bot.aiIntention = 'Đặt Bẫy Nổ & Lướt lùi';
          actions.startAttack(bot, 'special', angleToEnemy);
          return;
        }
        if (enemyDist < 135 && bot.dashCooldown <= 0 && bot.stamina >= DASH_STAMINA_COST) {
          bot.aiIntention = 'Lướt lùi thả diều';
          actions.triggerDash(bot, angleToEnemy + Math.PI);
          return;
        }
        bot.aiIntention = 'Thả diều giữ cự ly';
        const kiteAngle = angleToEnemy + Math.PI + bot.aiStrafeDir * 0.4;
        bot.vx = Math.cos(kiteAngle) * moveSpd;
        bot.vy = Math.sin(kiteAngle) * moveSpd;
      } else if (enemyDist > idealMax) {
        bot.aiIntention = 'Áp sát tầm bắn';
        bot.vx = Math.cos(angleToEnemy) * moveSpd * 0.92;
        bot.vy = Math.sin(angleToEnemy) * moveSpd * 0.92;
      } else {
        // Strafe & Shoot!
        bot.aiIntention =
          bot.classId === 'archer' ? 'Ngắm bắn Trường Cung' : 'Phóng Phi Tiêu Độc';
        const strafeAngle = angleToEnemy + Math.PI * 0.5 * bot.aiStrafeDir;
        bot.vx = Math.cos(strafeAngle) * moveSpd * 0.72;
        bot.vy = Math.sin(strafeAngle) * moveSpd * 0.72;

        if (Math.random() < 0.085) {
          const kind: AttackKind =
            bot.specialCooldown <= 0 && Math.random() < 0.35
              ? 'special'
              : Math.random() < 0.32
              ? 'heavy'
              : 'light';
          actions.startAttack(bot, kind, angleToEnemy);
        }
      }
      return;
    }

    // --- MELEE AI (SWORD, ASSASSIN, GREATSWORD, SPEAR) ---
    if (nearestEnemy.staggerTimer > 0) {
      if (enemyDist <= cfg.range + 16) {
        bot.aiIntention = 'Tung Combo 4 thức';
        const nextKind: AttackKind =
          bot.comboStep >= 3 && bot.specialCooldown <= 0
            ? 'special'
            : bot.comboStep >= 2
            ? 'heavy'
            : 'light';
        actions.startAttack(bot, nextKind, angleToEnemy);
        return;
      } else {
        bot.aiIntention = 'Áp sát nối Combo';
        bot.vx = Math.cos(angleToEnemy) * moveSpd * 1.06;
        bot.vy = Math.sin(angleToEnemy) * moveSpd * 1.06;
        return;
      }
    }

    if (nearestEnemy.attack && nearestEnemy.attack.phase === 'recovery' && enemyDist <= cfg.range + 48) {
      bot.aiIntention = 'Trừng phạt đánh hụt';
      if (enemyDist <= cfg.range + 10) {
        const punishKind: AttackKind =
          bot.specialCooldown <= 0 ? 'special' : Math.random() < 0.55 ? 'heavy' : 'light';
        actions.startAttack(bot, punishKind, angleToEnemy);
        return;
      } else if (bot.dashCooldown <= 0 && bot.stamina >= DASH_STAMINA_COST) {
        actions.triggerDash(bot, angleToEnemy);
        return;
      }
    }

    if (bot.stamina < 24 && enemyDist < cfg.range + 75) {
      bot.aiIntention = 'Rút lui hồi thể lực';
      const backAngle = angleToEnemy + Math.PI + bot.aiStrafeDir * 0.4;
      bot.vx = Math.cos(backAngle) * moveSpd * 0.9;
      bot.vy = Math.sin(backAngle) * moveSpd * 0.9;
      return;
    }

    const enemyRange = CLASS_CONFIGS[nearestEnemy.classId].range;
    const idealDist = Math.max(cfg.range * 0.85, Math.min(115, enemyRange * 0.92));

    if (enemyDist > cfg.range + 95) {
      bot.aiIntention =
        bot.inBush && cfg.stealthInBush ? 'Tàng hình rình rập' : 'Áp sát giao tranh';
      const approachAngle = angleToEnemy + bot.aiStrafeDir * 0.22;
      bot.vx = Math.cos(approachAngle) * moveSpd;
      bot.vy = Math.sin(approachAngle) * moveSpd;
      return;
    }

    const footsieWave = Math.sin(performance.now() * 0.0045 + bot.id);
    if (enemyDist > cfg.range + 10) {
      bot.aiIntention = 'Đang nhử đòn';
      const moveAngle = angleToEnemy + (footsieWave > 0 ? 0.55 : 1.15) * bot.aiStrafeDir;
      bot.vx = Math.cos(moveAngle) * moveSpd * 0.88;
      bot.vy = Math.sin(moveAngle) * moveSpd * 0.88;

      if (bot.specialCooldown <= 0 && enemyDist < cfg.range + 65 && Math.random() < 0.04) {
        bot.aiIntention = cfg.hyperArmorOnHeavy ? 'Gồng Bá Thể' : 'Tung tuyệt chiêu';
        actions.startAttack(bot, 'special', angleToEnemy);
      }
      return;
    }

    if (enemyDist < idealDist * 0.65 && bot.classId === 'spear') {
      bot.aiIntention = 'Giữ cự ly Trường Thương';
      const kiteAngle = angleToEnemy + Math.PI + bot.aiStrafeDir * 0.45;
      bot.vx = Math.cos(kiteAngle) * moveSpd * 0.85;
      bot.vy = Math.sin(kiteAngle) * moveSpd * 0.85;
    } else {
      const strafeAngle = angleToEnemy + Math.PI * 0.5 * bot.aiStrafeDir;
      bot.vx = Math.cos(strafeAngle) * moveSpd * 0.65;
      bot.vy = Math.sin(strafeAngle) * moveSpd * 0.65;
      bot.aiIntention = 'Đang nhử đòn';
    }

    const attackChance = 0.085 + bot.aiSkillLevel * 0.055;
    if (Math.random() < attackChance) {
      let kind: AttackKind = 'light';
      if (bot.specialCooldown <= 0 && Math.random() < 0.28) {
        kind = 'special';
        bot.aiIntention = cfg.hyperArmorOnHeavy ? 'Gồng Bá Thể Quét Ngang' : 'Tung tuyệt chiêu';
      } else if (Math.random() < (cfg.hyperArmorOnHeavy ? 0.42 : 0.25)) {
        kind = 'heavy';
        bot.aiIntention = cfg.hyperArmorOnHeavy ? 'Gồng Bá Thể' : 'Tung đòn nặng';
      } else {
        bot.aiIntention = 'Tung liên hoàn kích';
      }
      actions.startAttack(bot, kind, angleToEnemy);
    }
    return;
  }

  // === PRIORITY 7B: 4-SECOND COMBAT AGGRO MEMORY (BUSH CHASE & BLIND SLASH!) ===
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

      const probeRange = cfg.isRanged ? 240 : cfg.range + 26;
      if (distToMem <= probeRange) {
        bot.vx = Math.cos(chaseAngle) * moveSpd * 0.55;
        bot.vy = Math.sin(chaseAngle) * moveSpd * 0.55;
        bot.aiIntention = 'Chém mò bụi cỏ!';
        // Unleash AOE / Special / Heavy probe slash into the bush to flush enemy out
        const probeKind: AttackKind =
          bot.specialCooldown <= 0
            ? 'special'
            : Math.random() < 0.65
            ? 'heavy'
            : 'light';
        actions.startAttack(bot, probeKind, chaseAngle);
        actions.onBushChase?.(bot);
        if (distToMem < 26) {
          // Reached last known spot & swept it; reduce remaining timer slightly
          bot.aggroMemoryTimer = Math.min(bot.aggroMemoryTimer, 900);
        }
        return;
      }

      // Charge straight into the bush where the target vanished!
      bot.vx = Math.cos(chaseAngle) * moveSpd * 1.04;
      bot.vy = Math.sin(chaseAngle) * moveSpd * 1.04;
      bot.aiIntention = 'Truy đuổi bụi cỏ!';
      if (distToMem > 150 && bot.dashCooldown <= 0 && bot.stamina >= DASH_STAMINA_COST + 15) {
        actions.triggerDash(bot, chaseAngle);
      }
      return;
    }
  }

  // Roam toward safe zone
  bot.aiTargetId = null;
  const centerAngle = Math.atan2(world.stormCenterY - bot.y, world.stormCenterX - bot.x);
  const roamAngle = distToCenter > world.stormRadius * 0.55 ? centerAngle : bot.aiWanderAngle;
  bot.facing = roamAngle;
  bot.vx = Math.cos(roamAngle) * moveSpd * 0.78;
  bot.vy = Math.sin(roamAngle) * moveSpd * 0.78;
  bot.aiIntention = 'Tuần tra tìm địch';
}
