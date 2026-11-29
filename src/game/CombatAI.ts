import { Fighter } from './types';
export { updateBotAI } from './ai';
export type { AIActions } from './ai';

/**
 * Stage 6: Anti-Stunlock & Combo Breaker Enforcement
 * - Max Hit-Stun is 120ms (0.12s)
 * - Taking 3 consecutive hits within 1.5s triggers ccImmunity = 1.2s
 *   and an automatic 220px Escape Dash with glowing afterimages!
 */
export const MAX_HIT_STUN_MS = 120;
export const COMBO_BREAKER_HITS = 3;
export const COMBO_BREAKER_WINDOW_MS = 1500;
export const COMBO_BREAKER_IMMUNITY_MS = 1200;
export const COMBO_BREAKER_DASH_DIST = 220;
export const MIN_SOLO_SEPARATION_PX = 130;

const hitTracker = new Map<number, { count: number; firstHitAt: number }>();

export function resetComboBreakerState(): void {
  hitTracker.clear();
}

export function evaluateComboBreaker(
  defender: Fighter,
  nowMs: number,
  attackerX: number,
  attackerY: number
): { triggered: boolean; escapeAngle: number } {
  const prev = hitTracker.get(defender.id);
  let count = 1;
  let firstHitAt = nowMs;

  if (prev && nowMs - prev.firstHitAt <= COMBO_BREAKER_WINDOW_MS) {
    count = prev.count + 1;
    firstHitAt = prev.firstHitAt;
  }

  if (count >= COMBO_BREAKER_HITS) {
    hitTracker.delete(defender.id);
    const escapeAngle = Math.atan2(defender.y - attackerY, defender.x - attackerX);
    defender.staggerTimer = 0;
    defender.invulnerableTimer = Math.max(defender.invulnerableTimer, COMBO_BREAKER_IMMUNITY_MS);
    defender.stamina = Math.min(defender.maxStamina, defender.stamina + 30);
    return { triggered: true, escapeAngle };
  }

  hitTracker.set(defender.id, { count, firstHitAt });
  return { triggered: false, escapeAngle: 0 };
}
