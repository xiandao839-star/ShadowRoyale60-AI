import Phaser from 'phaser';
import { CLASS_CONFIGS, RARITY_CONFIGS } from './constants';
import { Fighter } from './types';

function rotatePt(
  cx: number,
  cy: number,
  lx: number,
  ly: number,
  cos: number,
  sin: number
): [number, number] {
  return [cx + lx * cos - ly * sin, cy + lx * sin + ly * cos];
}

/**
 * Compute procedural weapon swing angle offset and forward thrust offset
 * based on current attack phase (Startup -> Active -> Recovery).
 */
function getSwingTransform(f: Fighter): { angleOffset: number; thrust: number } {
  const atk = f.attack;
  if (!atk) return { angleOffset: 0, thrust: 0 };

  const dir = atk.swingDir;
  const halfArc = Math.min(atk.arcRad * 0.55, 1.35);

  if (atk.phase === 'startup') {
    const t = Math.min(1, atk.timer / Math.max(1, atk.startupMs));
    const ease = t * t;
    if (f.classId === 'spear') {
      return { angleOffset: 0, thrust: -14 * ease };
    }
    return { angleOffset: -halfArc * dir * ease, thrust: -4 * ease };
  }

  if (atk.phase === 'active') {
    const t = Math.min(1, atk.timer / Math.max(1, atk.activeMs));
    if (f.classId === 'spear') {
      const punch = Math.sin(t * Math.PI);
      return { angleOffset: 0, thrust: 32 * punch };
    }
    if (atk.arcRad >= Math.PI * 1.9) {
      // 360 degree greatsword spin!
      return { angleOffset: (-Math.PI + t * Math.PI * 2.2) * dir, thrust: 6 };
    }
    return { angleOffset: (-halfArc + t * halfArc * 2.15) * dir, thrust: 7 };
  }

  // recovery
  const t = Math.min(1, atk.timer / Math.max(1, atk.recoveryMs));
  if (f.classId === 'spear') {
    return { angleOffset: 0, thrust: 10 * (1 - t) };
  }
  return { angleOffset: halfArc * 1.1 * dir * (1 - t), thrust: 4 * (1 - t) };
}

/**
 * Draw a detailed Top-Down Wuxia Martial Warrior (no plain circles!).
 */
export function drawWuxiaFighter(
  g: Phaser.GameObjects.Graphics,
  fg: Phaser.GameObjects.Graphics,
  f: Fighter,
  nowSec: number,
  isFocused: boolean
): void {
  const cfg = CLASS_CONFIGS[f.classId];
  const weaponRarity = RARITY_CONFIGS[f.weaponRarity];
  const armorRarity = RARITY_CONFIGS[f.armorRarity];
  const alpha = f.stealthAlpha;
  const speed = Math.hypot(f.vx, f.vy);

  const cos = Math.cos(f.facing);
  const sin = Math.sin(f.facing);

  const { angleOffset, thrust } = getSwingTransform(f);
  const bodyAngle = f.facing + angleOffset * 0.28;
  const bCos = Math.cos(bodyAngle);
  const bSin = Math.sin(bodyAngle);

  // 1. Focus Selection Ring (subtle golden/cyan ground ring)
  if (isFocused) {
    g.lineStyle(2.2, f.isPlayer ? 0x38bdf8 : 0xfacc15, 0.85);
    g.strokeCircle(f.x, f.y, f.radius + 10 + Math.sin(nowSec * 2.4) * 2);
  }

  // 2. Soft Drop Shadow under feet
  g.fillStyle(0x020617, 0.48 * alpha);
  g.fillEllipse(f.x + 3, f.y + 6, f.radius * 2.05, f.radius * 1.55);

  // 3. Flowing Martial Cape / Cloak (Tà áo choàng bay theo hướng chạy)
  const flutter = Math.sin(f.walkPhase * 1.8 + f.id) * (speed > 20 ? 5.5 : 1.8);
  const capeLen = speed > 20 ? 25 : 17;
  const [cL1x, cL1y] = rotatePt(f.x, f.y, -4, -10, bCos, bSin);
  const [cR1x, cR1y] = rotatePt(f.x, f.y, -4, 10, bCos, bSin);
  const [cTip1x, cTip1y] = rotatePt(f.x, f.y, -capeLen, -7 + flutter, bCos, bSin);
  const [cTip2x, cTip2y] = rotatePt(f.x, f.y, -capeLen - 3, flutter * 0.5, bCos, bSin);
  const [cTip3x, cTip3y] = rotatePt(f.x, f.y, -capeLen, 7 + flutter, bCos, bSin);

  g.fillStyle(cfg.cloakColor, 0.88 * alpha);
  g.beginPath();
  g.moveTo(cL1x, cL1y);
  g.lineTo(cTip1x, cTip1y);
  g.lineTo(cTip2x, cTip2y);
  g.lineTo(cTip3x, cTip3y);
  g.lineTo(cR1x, cR1y);
  g.closePath();
  g.fillPath();

  // Cloak hem accent
  g.lineStyle(1.5, cfg.color, 0.65 * alpha);
  g.lineBetween(cTip1x, cTip1y, cTip2x, cTip2y);
  g.lineBetween(cTip2x, cTip2y, cTip3x, cTip3y);

  // 4. Torso Robe / Armored Chest (Thân võ phục có họa tiết)
  const torsoColor =
    f.hitFlashTimer > 0
      ? 0xffffff
      : f.parryFlashTimer > 0
      ? 0xfacc15
      : f.corroded
      ? 0x7f1d1d
      : 0x1e293b;

  const [t1x, t1y] = rotatePt(f.x, f.y, 8, -11, bCos, bSin);
  const [t2x, t2y] = rotatePt(f.x, f.y, 10, 0, bCos, bSin);
  const [t3x, t3y] = rotatePt(f.x, f.y, 8, 11, bCos, bSin);
  const [t4x, t4y] = rotatePt(f.x, f.y, -8, 13, bCos, bSin);
  const [t5x, t5y] = rotatePt(f.x, f.y, -8, -13, bCos, bSin);

  g.fillStyle(torsoColor, alpha);
  g.beginPath();
  g.moveTo(t1x, t1y);
  g.lineTo(t2x, t2y);
  g.lineTo(t3x, t3y);
  g.lineTo(t4x, t4y);
  g.lineTo(t5x, t5y);
  g.closePath();
  g.fillPath();

  // Martial robe collar / sash V-trim
  g.lineStyle(2, cfg.color, 0.9 * alpha);
  g.lineBetween(t1x, t1y, t2x, t2y);
  g.lineBetween(t3x, t3y, t2x, t2y);

  // 5. Armored Shoulders / Pauldrons (Cầu vai giáp theo cấp độ giáp)
  const [shLx, shLy] = rotatePt(f.x, f.y, -1, -13, bCos, bSin);
  const [shRx, shRy] = rotatePt(f.x, f.y, -1, 13, bCos, bSin);
  const pauldronR = f.classId === 'greatsword' ? 7.5 : 5.8;

  g.fillStyle(cfg.color, 0.92 * alpha);
  g.fillCircle(shLx, shLy, pauldronR);
  g.fillCircle(shRx, shRy, pauldronR);
  g.lineStyle(1.8, armorRarity.color, 0.95 * alpha);
  g.strokeCircle(shLx, shLy, pauldronR);
  g.strokeCircle(shRx, shRy, pauldronR);

  // 6. Detached Hands & Procedural Animated Weapons
  const weaponAngle = f.facing + angleOffset;
  const wCos = Math.cos(weaponAngle);
  const wSin = Math.sin(weaponAngle);

  const [rHandX, rHandY] = rotatePt(f.x, f.y, 12 + thrust * 0.55, 11, wCos, wSin);
  const [lHandX, lHandY] = rotatePt(
    f.x,
    f.y,
    f.classId === 'assassin' ? 12 + thrust * 0.5 : 8 + thrust * 0.3,
    -11,
    wCos,
    wSin
  );

  // Draw Weapon first so hand/head overlaps naturally
  drawDetailedWeapon(g, fg, f, rHandX, rHandY, lHandX, lHandY, wCos, wSin, weaponRarity.color, alpha, nowSec);

  // Detached gloved hands
  g.fillStyle(0xfde68a, 0.95 * alpha);
  g.fillCircle(rHandX, rHandY, 3.6);
  g.fillCircle(lHandX, lHandY, 3.4);
  g.lineStyle(1.2, 0x0f172a, 0.9 * alpha);
  g.strokeCircle(rHandX, rHandY, 3.6);
  g.strokeCircle(lHandX, lHandY, 3.4);

  // 7. Detailed Head & Class-Specific Wuxia Hat / Headband / Hood
  const [hx, hy] = rotatePt(f.x, f.y, 2, 0, cos, sin);

  if (f.classId === 'spear') {
    // Conical Bamboo Wuxia Hat (Đấu Lạp / Nón lá võ hiệp)
    g.fillStyle(0x064e3b, 0.95 * alpha);
    g.fillCircle(hx, hy, 12.5);
    g.lineStyle(2, 0x34d399, 0.9 * alpha);
    g.strokeCircle(hx, hy, 12.5);
    // Bamboo woven concentric lines
    g.lineStyle(1, 0x6ee7b7, 0.45 * alpha);
    g.strokeCircle(hx, hy, 7.5);
    // Golden hat peak
    g.fillStyle(0xfbbf24, alpha);
    g.fillCircle(hx, hy, 3);
  } else if (f.classId === 'greatsword') {
    // Heavy Iron Plated War Helm with Fiery Crest
    g.fillStyle(0x334155, alpha);
    g.fillCircle(hx, hy, 10);
    g.lineStyle(2, 0xf97316, 0.95 * alpha);
    g.strokeCircle(hx, hy, 10);
    // Helm horns
    const [hnLx, hnLy] = rotatePt(hx, hy, 4, -12, cos, sin);
    const [hnRx, hnRy] = rotatePt(hx, hy, 4, 12, cos, sin);
    g.lineStyle(2.6, 0xfbbf24, alpha);
    g.lineBetween(hx, hy - 6, hnLx, hnLy);
    g.lineBetween(hx, hy + 6, hnRx, hnRy);
    // Crest
    const [cr1x, cr1y] = rotatePt(hx, hy, -8, 0, cos, sin);
    const [cr2x, cr2y] = rotatePt(hx, hy, 6, 0, cos, sin);
    g.lineStyle(3.2, 0xf97316, alpha);
    g.lineBetween(cr1x, cr1y, cr2x, cr2y);
  } else if (f.classId === 'assassin') {
    // Shadow Hood + Glowing Violet Visor Eyes + Scarf Tail
    g.fillStyle(0x1e1b4b, alpha);
    g.fillCircle(hx, hy, 9.2);
    g.lineStyle(1.8, 0xc084fc, 0.9 * alpha);
    g.strokeCircle(hx, hy, 9.2);
    // Glowing eyes facing forward
    const [e1x, e1y] = rotatePt(hx, hy, 5.5, -2.8, cos, sin);
    const [e2x, e2y] = rotatePt(hx, hy, 5.5, 2.8, cos, sin);
    g.fillStyle(0xe879f9, alpha);
    g.fillCircle(e1x, e1y, 1.5);
    g.fillCircle(e2x, e2y, 1.5);
    // Trailing shadow scarf
    const [scx, scy] = rotatePt(hx, hy, -16, flutter * 0.7, cos, sin);
    g.lineStyle(2.5, 0xa855f7, 0.85 * alpha);
    g.lineBetween(hx - cos * 6, hy - sin * 6, scx, scy);
  } else {
    // Kiếm Khách: Dark Hair Bun + Cyan Martial Headband + Ribbons
    g.fillStyle(0x0f172a, alpha);
    g.fillCircle(hx, hy, 9.2);
    // Headband
    g.lineStyle(2.4, 0x22d3ee, alpha);
    g.strokeCircle(hx, hy, 9.2);
    // Topknot hair bun
    const [bx, by] = rotatePt(hx, hy, -3, 0, cos, sin);
    g.fillStyle(0x020617, alpha);
    g.fillCircle(bx, by, 4.2);
    g.lineStyle(1.5, 0xfbbf24, alpha);
    g.strokeCircle(bx, by, 4.2);
    // Flowing headband ribbons
    const [rb1x, rb1y] = rotatePt(hx, hy, -19, -4 + flutter * 0.8, cos, sin);
    const [rb2x, rb2y] = rotatePt(hx, hy, -17, 4 + flutter * 0.6, cos, sin);
    g.lineStyle(1.8, 0x67e8f9, 0.85 * alpha);
    g.lineBetween(bx, by, rb1x, rb1y);
    g.lineBetween(bx, by, rb2x, rb2y);
  }

  // 8. Hyper-Armor (Bá Thể) Fiery Golden Aura
  if (f.attack && f.attack.hyperArmor) {
    const pulseR = f.radius + 7 + Math.sin(nowSec * 9) * 3;
    fg.lineStyle(3.5, 0xf59e0b, 0.92);
    fg.strokeCircle(f.x, f.y, pulseR);
    fg.fillStyle(0xfbbf24, 0.16);
    fg.fillCircle(f.x, f.y, pulseR);
  }

  // 9. Parry Stance Golden Guard Arc
  if (f.parryWindowTimer > 0) {
    fg.lineStyle(4.5, 0xfacc15, 0.98);
    fg.beginPath();
    fg.arc(f.x, f.y, f.radius + 10, f.facing - 1.05, f.facing + 1.05, false);
    fg.strokePath();
  }

  // 10. Corrosion Warning Ring (when outside Storm)
  if (f.corroded) {
    fg.lineStyle(1.8, 0xef4444, 0.65);
    fg.strokeCircle(f.x, f.y, f.radius + 3);
  }

  // 11. Staggered Indicator (spinning golden stars above head)
  if (f.staggerTimer > 0) {
    for (let s = 0; s < 3; s++) {
      const a = nowSec * 5 + (s * Math.PI * 2) / 3;
      const sx = f.x + Math.cos(a) * 10;
      const sy = f.y - f.radius - 8 + Math.sin(a) * 4;
      fg.fillStyle(0xfacc15, 0.95);
      fg.fillCircle(sx, sy, 2.6);
    }
  }
}

function drawDetailedWeapon(
  g: Phaser.GameObjects.Graphics,
  fg: Phaser.GameObjects.Graphics,
  f: Fighter,
  rHandX: number,
  rHandY: number,
  lHandX: number,
  lHandY: number,
  cos: number,
  sin: number,
  rarityColor: number,
  alpha: number,
  nowSec: number
): void {
  const px = -sin;
  const py = cos;

  if (f.classId === 'sword') {
    // Trường Kiếm: Pommel + Gold Crossguard + Sleek Cyan-Edged Blade
    const tipX = rHandX + cos * 38;
    const tipY = rHandY + sin * 38;
    const hiltX = rHandX - cos * 6;
    const hiltY = rHandY - sin * 6;

    // Blade glow
    g.lineStyle(6, 0x22d3ee, 0.25 * alpha);
    g.lineBetween(rHandX, rHandY, tipX, tipY);
    // Steel/Rarity blade
    g.lineStyle(3.2, rarityColor, alpha);
    g.lineBetween(rHandX, rHandY, tipX, tipY);
    g.lineStyle(1.2, 0xffffff, 0.9 * alpha);
    g.lineBetween(rHandX + cos * 3, rHandY + sin * 3, tipX, tipY);
    // Crossguard
    g.lineStyle(2.5, 0xfbbf24, alpha);
    g.lineBetween(rHandX - px * 6, rHandY - py * 6, rHandX + px * 6, rHandY + py * 6);
    g.lineStyle(2.2, 0x475569, alpha);
    g.lineBetween(hiltX, hiltY, rHandX, rHandY);
  } else if (f.classId === 'assassin') {
    // Song Đoản Đao ngược tay (Reverse-grip twin daggers)
    const rTipX = rHandX + cos * 22 + px * 4;
    const rTipY = rHandY + sin * 22 + py * 4;
    const lTipX = lHandX + cos * 22 - px * 4;
    const lTipY = lHandY + sin * 22 - py * 4;

    // Right dagger + purple edge
    g.lineStyle(5, 0xc084fc, 0.3 * alpha);
    g.lineBetween(rHandX - cos * 4, rHandY - sin * 4, rTipX, rTipY);
    g.lineStyle(2.8, rarityColor, alpha);
    g.lineBetween(rHandX - cos * 4, rHandY - sin * 4, rTipX, rTipY);

    // Left dagger + purple edge
    g.lineStyle(5, 0xc084fc, 0.3 * alpha);
    g.lineBetween(lHandX - cos * 4, lHandY - sin * 4, lTipX, lTipY);
    g.lineStyle(2.8, rarityColor, alpha);
    g.lineBetween(lHandX - cos * 4, lHandY - sin * 4, lTipX, lTipY);
  } else if (f.classId === 'greatsword') {
    // Đại Đao bản rộng (Broad heavy cleaver blade) + Fiery Gold when Hyper-Armor
    const isHyper = f.attack !== null && f.attack.hyperArmor;
    const base1X = rHandX + cos * 4 - px * 3;
    const base1Y = rHandY + sin * 4 - py * 3;
    const base2X = rHandX + cos * 4 + px * 5;
    const base2Y = rHandY + sin * 4 + py * 5;
    const tip1X = rHandX + cos * 44 - px * 5;
    const tip1Y = rHandY + sin * 44 - py * 5;
    const tip2X = rHandX + cos * 40 + px * 8;
    const tip2Y = rHandY + sin * 40 + py * 8;

    if (isHyper) {
      fg.lineStyle(12, 0xf97316, 0.45 + Math.sin(nowSec * 14) * 0.2);
      fg.lineBetween(rHandX, rHandY, rHandX + cos * 46, rHandY + sin * 46);
    }

    g.fillStyle(isHyper ? 0xfbbf24 : rarityColor, alpha);
    g.beginPath();
    g.moveTo(base1X, base1Y);
    g.lineTo(tip1X, tip1Y);
    g.lineTo(tip2X, tip2Y);
    g.lineTo(base2X, base2Y);
    g.closePath();
    g.fillPath();

    g.lineStyle(1.6, 0x0f172a, 0.9 * alpha);
    g.strokePath();
    // Long handle
    g.lineStyle(3.2, 0x78350f, alpha);
    g.lineBetween(rHandX - cos * 12, rHandY - sin * 12, rHandX + cos * 4, rHandY + sin * 4);
  } else if (f.classId === 'spear') {
    // Trường Thương cán dài + tua đỏ + mũi thương nhọn
    const buttX = rHandX - cos * 22;
    const buttY = rHandY - sin * 22;
    const neckX = rHandX + cos * 38;
    const neckY = rHandY + sin * 38;
    const tipX = rHandX + cos * 56;
    const tipY = rHandY + sin * 56;

    // Long wooden/iron polearm shaft
    g.lineStyle(3, 0x94a3b8, alpha);
    g.lineBetween(buttX, buttY, neckX, neckY);

    // Red martial tassel near spearhead
    g.fillStyle(0xef4444, alpha);
    g.fillCircle(neckX - cos * 2, neckY - sin * 2, 3.5);

    // Sharp diamond spearhead
    const [slX, slY] = [neckX + cos * 4 - px * 4.5, neckY + sin * 4 - py * 4.5];
    const [srX, srY] = [neckX + cos * 4 + px * 4.5, neckY + sin * 4 + py * 4.5];
    g.fillStyle(rarityColor, alpha);
    g.beginPath();
    g.moveTo(neckX, neckY);
    g.lineTo(slX, slY);
    g.lineTo(tipX, tipY);
    g.lineTo(srX, srY);
    g.closePath();
    g.fillPath();

    g.lineStyle(1.4, 0x6ee7b7, 0.9 * alpha);
    g.lineBetween(neckX, neckY, tipX, tipY);
  }
}
