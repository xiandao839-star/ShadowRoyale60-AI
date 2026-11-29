import {
  CLASS_CONFIGS,
  DASH_STAMINA_COST,
  RARITY_CONFIGS,
} from './constants';
import { AttackKind, Bush, Fighter, LootChest } from './types';

export interface AIWorldView {
  fighters: Fighter[];
  chests: LootChest[];
  bushes: Bush[];
  stormCenterX: number;
  stormCenterY: number;
  stormRadius: number;
}

export interface AIActions {
  startAttack: (f: Fighter, kind: AttackKind, angle: number) => void;
  triggerParry: (f: Fighter) => void;
  triggerDash: (f: Fighter, angle: number) => void;
  triggerEscape: (f: Fighter) => void;
  startHeal: (f: Fighter) => void;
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

  // 1. If Staggered: check if we should use Escape Skill (25s CD)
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

  // 2. If currently dashing or mid-attack, let animation complete
  if (bot.dashTimer > 0 || bot.attack !== null) {
    return;
  }

  // 3. If currently channeling heal potion
  if (bot.healTimer > 0) {
    bot.vx *= 0.6;
    bot.vy *= 0.6;
    bot.aiIntention = 'Đang uống bình hồi máu';
    return;
  }

  // 4. If actively holding Parry stance
  if (bot.parryWindowTimer > 0) {
    bot.vx = 0;
    bot.vy = 0;
    bot.aiIntention = 'Canh Parry!';
    return;
  }

  // Update decision timer
  bot.aiDecisionTimer -= dtMs;
  if (bot.aiDecisionTimer <= 0) {
    bot.aiDecisionTimer = 180 + Math.random() * 240;
    if (Math.random() < 0.35) {
      bot.aiStrafeDir *= -1;
    }
    bot.aiWanderAngle += (Math.random() - 0.5) * 1.1;
  }

  // Find nearest visible enemy
  let nearestEnemy: Fighter | null = null;
  let nearestEnemyDistSq = 680 * 680;

  for (let i = 0; i < world.fighters.length; i++) {
    const other = world.fighters[i];
    if (!other.alive || other.id === bot.id) continue;

    const d2 = distSq(bot.x, bot.y, other.x, other.y);
    // Stealth check: hidden assassin in bush is invisible beyond 150px unless attacking
    if (other.inBush && CLASS_CONFIGS[other.classId].stealthInBush && !other.attack && d2 > 155 * 155) {
      continue;
    }
    if (d2 < nearestEnemyDistSq) {
      nearestEnemyDistSq = d2;
      nearestEnemy = other;
    }
  }

  const enemyDist = nearestEnemy ? Math.sqrt(nearestEnemyDistSq) : Infinity;

  // === PRIORITY 1: REACTIVE DEFENSE (PARRY / DASH READ) ===
  if (nearestEnemy && nearestEnemy.attack && nearestEnemy.attack.phase === 'startup') {
    const threatRange = nearestEnemy.attack.range + bot.radius + 26;
    if (enemyDist <= threatRange) {
      const timeLeft = nearestEnemy.attack.startupMs - nearestEnemy.attack.timer;
      // React right inside the 220ms parry window!
      if (timeLeft <= 210 && timeLeft >= 20) {
        const angleToEnemy = Math.atan2(nearestEnemy.y - bot.y, nearestEnemy.x - bot.x);
        bot.facing = angleToEnemy;

        // Higher chance to parry heavy/special telegraphed attacks
        const parryChance =
          (nearestEnemy.attack.kind === 'heavy' || nearestEnemy.attack.kind === 'special'
            ? 0.44
            : 0.24) * bot.aiSkillLevel;

        if (bot.parryCooldown <= 0 && Math.random() < parryChance) {
          bot.aiIntention = 'Canh Parry';
          actions.triggerParry(bot);
          return;
        }

        // Otherwise try to side-dash with i-frames
        if (
          bot.dashCooldown <= 0 &&
          bot.stamina >= DASH_STAMINA_COST &&
          Math.random() < 0.32 * bot.aiSkillLevel
        ) {
          bot.aiIntention = 'Lướt né đòn';
          const dodgeAngle = angleToEnemy + (Math.PI * 0.55) * bot.aiStrafeDir;
          actions.triggerDash(bot, dodgeAngle);
          return;
        }
      }
    }
  }

  // === PRIORITY 2: STORM ZONE SAFETY ===
  const distToCenter = Math.hypot(bot.x - world.stormCenterX, bot.y - world.stormCenterY);
  if (distToCenter > world.stormRadius - 95) {
    const toCenterAngle = Math.atan2(world.stormCenterY - bot.y, world.stormCenterX - bot.x);
    bot.facing = toCenterAngle;
    bot.vx = Math.cos(toCenterAngle) * cfg.moveSpeed;
    bot.vy = Math.sin(toCenterAngle) * cfg.moveSpeed;
    bot.aiIntention = 'Chạy vào vòng bo';
    return;
  }

  // === PRIORITY 3: LOW HP RETREAT & HEAL IN BUSH ===
  const hpRatio = bot.hp / bot.maxHp;
  if (hpRatio < 0.26) {
    // If safe enough, not corroded, and has potion, drink potion!
    if (!bot.corroded && bot.potions > 0 && (enemyDist > 260 || bot.inBush)) {
      bot.aiIntention = 'Hồi máu trong bụi';
      actions.startHeal(bot);
      return;
    }

    // Retreat toward nearest bush or away from enemy
    let retreatAngle = nearestEnemy
      ? Math.atan2(bot.y - nearestEnemy.y, bot.x - nearestEnemy.x)
      : Math.atan2(world.stormCenterY - bot.y, world.stormCenterX - bot.x);

    // Prefer a nearby bush inside the storm
    let bestBush: Bush | null = null;
    let bestBushD2 = 420 * 420;
    for (let i = 0; i < world.bushes.length; i++) {
      const b = world.bushes[i];
      const bd2 = distSq(bot.x, bot.y, b.x, b.y);
      if (bd2 < bestBushD2 && Math.hypot(b.x - world.stormCenterX, b.y - world.stormCenterY) < world.stormRadius - 60) {
        bestBushD2 = bd2;
        bestBush = b;
      }
    }
    if (bestBush && bestBushD2 > 28 * 28) {
      retreatAngle = Math.atan2(bestBush.y - bot.y, bestBush.x - bot.x);
    }

    bot.facing = retreatAngle;
    bot.vx = Math.cos(retreatAngle) * cfg.moveSpeed;
    bot.vy = Math.sin(retreatAngle) * cfg.moveSpeed;
    bot.aiIntention = 'Rút lui hồi thể lực';

    if (nearestEnemy && enemyDist < 140 && bot.dashCooldown <= 0 && bot.stamina >= DASH_STAMINA_COST) {
      actions.triggerDash(bot, retreatAngle);
    }
    return;
  }

  // === PRIORITY 4: LOOT NEARBY CHEST WHEN GEAR IS WEAK ===
  const myWeaponTier = RARITY_CONFIGS[bot.weaponRarity].tier;
  if ((myWeaponTier < 3 || bot.potions === 0) && enemyDist > 210) {
    let bestChest: LootChest | null = null;
    let bestChestD2 = 420 * 420;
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
      bot.vx = Math.cos(angle) * cfg.moveSpeed;
      bot.vy = Math.sin(angle) * cfg.moveSpeed;
      bot.aiIntention = 'Mở rương nhặt đồ';
      return;
    }
  }

  // === PRIORITY 5: TACTICAL MELEE COMBAT (SPACING, FOOTSIES, COMBOS) ===
  if (nearestEnemy) {
    bot.aiTargetId = nearestEnemy.id;
    const angleToEnemy = Math.atan2(nearestEnemy.y - bot.y, nearestEnemy.x - bot.x);
    bot.facing = angleToEnemy;

    // A) PUNISH STAGGERED ENEMY -> UNBREAKABLE 4-HIT COMBO!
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
        // Close gap quickly to continue combo
        bot.aiIntention = 'Áp sát nối Combo';
        bot.vx = Math.cos(angleToEnemy) * cfg.moveSpeed * 1.06;
        bot.vy = Math.sin(angleToEnemy) * cfg.moveSpeed * 1.06;
        return;
      }
    }

    // B) PUNISH ENEMY IN RECOVERY PHASE (WHIFF PUNISH!)
    if (nearestEnemy.attack && nearestEnemy.attack.phase === 'recovery' && enemyDist <= cfg.range + 45) {
      bot.aiIntention = 'Trừng phạt đánh hụt';
      if (enemyDist <= cfg.range + 8) {
        const punishKind: AttackKind =
          bot.specialCooldown <= 0 ? 'special' : Math.random() < 0.55 ? 'heavy' : 'light';
        actions.startAttack(bot, punishKind, angleToEnemy);
        return;
      } else if (bot.dashCooldown <= 0 && bot.stamina >= DASH_STAMINA_COST) {
        actions.triggerDash(bot, angleToEnemy);
        return;
      }
    }

    // C) LOW STAMINA SPACING
    if (bot.stamina < 24 && enemyDist < cfg.range + 70) {
      bot.aiIntention = 'Rút lui hồi thể lực';
      const backAngle = angleToEnemy + Math.PI + bot.aiStrafeDir * 0.4;
      bot.vx = Math.cos(backAngle) * cfg.moveSpeed * 0.9;
      bot.vy = Math.sin(backAngle) * cfg.moveSpeed * 0.9;
      return;
    }

    // D) SPACING & FOOTSIES AT WEAPON EDGE
    const enemyRange = CLASS_CONFIGS[nearestEnemy.classId].range;
    const idealDist = Math.max(cfg.range * 0.85, enemyRange * 0.92);

    if (enemyDist > cfg.range + 95) {
      // Approach enemy
      bot.aiIntention =
        bot.inBush && cfg.stealthInBush ? 'Tàng hình rình rập' : 'Áp sát giao tranh';
      const approachAngle = angleToEnemy + bot.aiStrafeDir * 0.22;
      bot.vx = Math.cos(approachAngle) * cfg.moveSpeed;
      bot.vy = Math.sin(approachAngle) * cfg.moveSpeed;
      return;
    }

    // Inside footsies zone: strafe in and out to bait enemy swing
    const footsieWave = Math.sin(performance.now() * 0.0045 + bot.id);
    if (enemyDist > cfg.range + 10) {
      bot.aiIntention = 'Đang nhử đòn';
      const moveAngle = angleToEnemy + (footsieWave > 0 ? 0.55 : 1.15) * bot.aiStrafeDir;
      bot.vx = Math.cos(moveAngle) * cfg.moveSpeed * 0.88;
      bot.vy = Math.sin(moveAngle) * cfg.moveSpeed * 0.88;

      // Occasional gap-closer special or dash-in
      if (bot.specialCooldown <= 0 && enemyDist < cfg.range + 65 && Math.random() < 0.04) {
        bot.aiIntention = cfg.hyperArmorOnHeavy ? 'Gồng Bá Thể' : 'Tung tuyệt chiêu';
        actions.startAttack(bot, 'special', angleToEnemy);
      }
      return;
    }

    // Inside attack range! Decide whether to attack or bait/strafe
    if (enemyDist < idealDist * 0.65 && bot.classId === 'spear') {
      // Spear kites back slightly to maintain tipper range
      bot.aiIntention = 'Giữ cự ly Trường Thương';
      const kiteAngle = angleToEnemy + Math.PI + bot.aiStrafeDir * 0.45;
      bot.vx = Math.cos(kiteAngle) * cfg.moveSpeed * 0.85;
      bot.vy = Math.sin(kiteAngle) * cfg.moveSpeed * 0.85;
    } else {
      // Strafe around target
      const strafeAngle = angleToEnemy + (Math.PI * 0.5) * bot.aiStrafeDir;
      bot.vx = Math.cos(strafeAngle) * cfg.moveSpeed * 0.65;
      bot.vy = Math.sin(strafeAngle) * cfg.moveSpeed * 0.65;
      bot.aiIntention = 'Đang nhử đòn';
    }

    // Commit to an attack
    const attackChance = 0.09 + bot.aiSkillLevel * 0.06;
    if (Math.random() < attackChance) {
      let kind: AttackKind = 'light';
      if (bot.specialCooldown <= 0 && Math.random() < 0.3) {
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

  // === PRIORITY 6: ROAM TOWARD SAFE ZONE CENTER ===
  bot.aiTargetId = null;
  const centerAngle = Math.atan2(world.stormCenterY - bot.y, world.stormCenterX - bot.x);
  const roamAngle = distToCenter > world.stormRadius * 0.55 ? centerAngle : bot.aiWanderAngle;
  bot.facing = roamAngle;
  bot.vx = Math.cos(roamAngle) * cfg.moveSpeed * 0.78;
  bot.vy = Math.sin(roamAngle) * cfg.moveSpeed * 0.78;
  bot.aiIntention = 'Tuần tra tìm địch';
}
