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

function getSwingTransform(f: Fighter): { angleOffset: number; thrust: number } {
  const atk = f.attack;
  if (!atk) return { angleOffset: 0, thrust: 0 };

  const dir = atk.swingDir;
  const halfArc = Math.min(atk.arcRad * 0.55, 1.35);

  if (atk.phase === 'startup') {
    const t = Math.min(1, atk.timer / Math.max(1, atk.startupMs));
    const ease = t * t;
    if (f.classId === 'spear' || f.classId === 'archer') {
      return { angleOffset: 0, thrust: -13 * ease };
    }
    return { angleOffset: -halfArc * dir * ease, thrust: -4 * ease };
  }

  if (atk.phase === 'active') {
    const t = Math.min(1, atk.timer / Math.max(1, atk.activeMs));
    if (f.classId === 'spear') {
      const punch = Math.sin(t * Math.PI);
      return { angleOffset: 0, thrust: 34 * punch };
    }
    if (f.classId === 'archer') {
      return { angleOffset: 0, thrust: 6 * (1 - t) };
    }
    if (atk.arcRad >= Math.PI * 1.9) {
      return { angleOffset: (-Math.PI + t * Math.PI * 2.2) * dir, thrust: 6 };
    }
    return { angleOffset: (-halfArc + t * halfArc * 2.15) * dir, thrust: 7 };
  }

  const t = Math.min(1, atk.timer / Math.max(1, atk.recoveryMs));
  if (f.classId === 'spear') {
    return { angleOffset: 0, thrust: 10 * (1 - t) };
  }
  return { angleOffset: halfArc * 1.1 * dir * (1 - t), thrust: 4 * (1 - t) };
}

/**
 * High-Detail Top-Down Wuxia / MOBA Character Art Renderer (6 Classes).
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
  const bodyAngle = f.facing + angleOffset * 0.25;
  const bCos = Math.cos(bodyAngle);
  const bSin = Math.sin(bodyAngle);

  // 1. Equipment Rarity Foot Aura (Vòng hào quang cấp độ trang bị dưới chân)
  const highestTier = Math.max(weaponRarity.tier, armorRarity.tier);
  if (highestTier >= 2) {
    const auraColor = weaponRarity.tier >= armorRarity.tier ? weaponRarity.color : armorRarity.color;
    const pulse = 0.24 + Math.sin(nowSec * 3.5 + f.id) * 0.12;
    g.lineStyle(highestTier === 4 ? 2.5 : 1.6, auraColor, pulse * alpha);
    g.strokeCircle(f.x, f.y, f.radius + 5);
    if (highestTier === 4) {
      g.fillStyle(auraColor, 0.09 * alpha);
      g.fillCircle(f.x, f.y, f.radius + 7);
    }
  }

  // 2. Focus Selection Ring
  if (isFocused) {
    g.lineStyle(2.4, f.isPlayer ? 0x38bdf8 : 0xfacc15, 0.9);
    g.strokeCircle(f.x, f.y, f.radius + 11 + Math.sin(nowSec * 2.5) * 2);
  }

  // 3. Soft Directional Drop Shadow
  g.fillStyle(0x020617, 0.5 * alpha);
  g.fillEllipse(f.x + 5, f.y + 8, f.radius * 2.15, f.radius * 1.65);

  // 4. 2-Layer Physics Cloak (Tà áo choàng 2 lớp uốn lượn vật lý)
  const flutter1 = Math.sin(f.walkPhase * 1.9 + f.id) * (speed > 20 ? 6.5 : 2.0);
  const flutter2 = Math.cos(f.walkPhase * 1.6 + f.id) * (speed > 20 ? 5.0 : 1.5);
  const capeLen = speed > 20 ? 28 : 19;

  // Outer cloak layer
  const [cL1x, cL1y] = rotatePt(f.x, f.y, -4, -12, bCos, bSin);
  const [cR1x, cR1y] = rotatePt(f.x, f.y, -4, 12, bCos, bSin);
  const [cT1x, cT1y] = rotatePt(f.x, f.y, -capeLen, -9 + flutter1, bCos, bSin);
  const [cT2x, cT2y] = rotatePt(f.x, f.y, -capeLen - 5, flutter1 * 0.5, bCos, bSin);
  const [cT3x, cT3y] = rotatePt(f.x, f.y, -capeLen, 9 + flutter1, bCos, bSin);

  g.fillStyle(cfg.cloakColor, 0.9 * alpha);
  g.beginPath();
  g.moveTo(cL1x, cL1y);
  g.lineTo(cT1x, cT1y);
  g.lineTo(cT2x, cT2y);
  g.lineTo(cT3x, cT3y);
  g.lineTo(cR1x, cR1y);
  g.closePath();
  g.fillPath();

  // Inner bright silk cloak lining
  const [iT1x, iT1y] = rotatePt(f.x, f.y, -capeLen * 0.72, -5 + flutter2, bCos, bSin);
  const [iT2x, iT2y] = rotatePt(f.x, f.y, -capeLen * 0.78, flutter2 * 0.5, bCos, bSin);
  const [iT3x, iT3y] = rotatePt(f.x, f.y, -capeLen * 0.72, 5 + flutter2, bCos, bSin);
  g.fillStyle(cfg.color, 0.5 * alpha);
  g.beginPath();
  g.moveTo(cL1x, cL1y);
  g.lineTo(iT1x, iT1y);
  g.lineTo(iT2x, iT2y);
  g.lineTo(iT3x, iT3y);
  g.lineTo(cR1x, cR1y);
  g.closePath();
  g.fillPath();

  // Quiver on back for Archer
  if (f.classId === 'archer') {
    const [qx, qy] = rotatePt(f.x, f.y, -11, 7, bCos, bSin);
    g.fillStyle(0x78350f, alpha);
    g.fillCircle(qx, qy, 5);
    g.fillStyle(0xfef08a, alpha);
    g.fillCircle(qx - 1, qy - 1, 2);
  }

  // 5. Layered Torso & Martial Belt (Đai lưng & Thân giáp trụ)
  const torsoColor =
    f.hitFlashTimer > 0
      ? 0xffffff
      : f.parryFlashTimer > 0
      ? 0xfacc15
      : f.corroded
      ? 0x7f1d1d
      : 0x1e293b;

  const [t1x, t1y] = rotatePt(f.x, f.y, 9, -12, bCos, bSin);
  const [t2x, t2y] = rotatePt(f.x, f.y, 11, 0, bCos, bSin);
  const [t3x, t3y] = rotatePt(f.x, f.y, 9, 12, bCos, bSin);
  const [t4x, t4y] = rotatePt(f.x, f.y, -9, 14, bCos, bSin);
  const [t5x, t5y] = rotatePt(f.x, f.y, -9, -14, bCos, bSin);

  g.fillStyle(torsoColor, alpha);
  g.beginPath();
  g.moveTo(t1x, t1y);
  g.lineTo(t2x, t2y);
  g.lineTo(t3x, t3y);
  g.lineTo(t4x, t4y);
  g.lineTo(t5x, t5y);
  g.closePath();
  g.fillPath();

  // Martial Belt / Sash across waist
  const [beltLx, beltLy] = rotatePt(f.x, f.y, -3, -12, bCos, bSin);
  const [beltRx, beltRy] = rotatePt(f.x, f.y, -3, 12, bCos, bSin);
  g.lineStyle(3, 0xfbbf24, 0.85 * alpha);
  g.lineBetween(beltLx, beltLy, beltRx, beltRy);

  // Robe V-collar trim
  g.lineStyle(2, cfg.color, 0.9 * alpha);
  g.lineBetween(t1x, t1y, t2x, t2y);
  g.lineBetween(t3x, t3y, t2x, t2y);

  // 6. Articulated Arms & Layered Pauldrons (Cầu vai rộng phân tầng + Cánh tay độc lập)
  const [shLx, shLy] = rotatePt(f.x, f.y, -1, -14, bCos, bSin);
  const [shRx, shRy] = rotatePt(f.x, f.y, -1, 14, bCos, bSin);

  const weaponAngle = f.facing + angleOffset;
  const wCos = Math.cos(weaponAngle);
  const wSin = Math.sin(weaponAngle);

  const [rHandX, rHandY] = rotatePt(f.x, f.y, 13 + thrust * 0.55, 12, wCos, wSin);
  const [lHandX, lHandY] = rotatePt(
    f.x,
    f.y,
    f.classId === 'assassin' || f.classId === 'archer'
      ? 14 + thrust * 0.45
      : 9 + thrust * 0.3,
    -12,
    wCos,
    wSin
  );

  // Independent Left & Right Forearms connecting shoulders to hands
  g.lineStyle(4.2, 0x334155, alpha);
  g.lineBetween(shRx, shRy, rHandX, rHandY);
  g.lineBetween(shLx, shLy, lHandX, lHandY);

  // Layered Armored Shoulders / Pauldrons
  const pauldronR = f.classId === 'greatsword' ? 8.2 : 6.4;
  g.fillStyle(cfg.color, 0.92 * alpha);
  g.fillCircle(shLx, shLy, pauldronR);
  g.fillCircle(shRx, shRy, pauldronR);
  g.lineStyle(2, armorRarity.color, 0.95 * alpha);
  g.strokeCircle(shLx, shLy, pauldronR);
  g.strokeCircle(shRx, shRy, pauldronR);
  // Inner metallic shoulder plate stud
  g.fillStyle(0xf8fafc, 0.7 * alpha);
  g.fillCircle(shLx, shLy, 2.2);
  g.fillCircle(shRx, shRy, 2.2);

  // 7. Detailed Weapons (6 Classes!)
  drawDetailedWeapon(
    g,
    fg,
    f,
    rHandX,
    rHandY,
    lHandX,
    lHandY,
    wCos,
    wSin,
    weaponRarity.color,
    alpha,
    nowSec
  );

  // Gloved Hands
  g.fillStyle(0xfde68a, 0.95 * alpha);
  g.fillCircle(rHandX, rHandY, 3.8);
  g.fillCircle(lHandX, lHandY, 3.5);
  g.lineStyle(1.2, 0x0f172a, 0.9 * alpha);
  g.strokeCircle(rHandX, rHandY, 3.8);
  g.strokeCircle(lHandX, lHandY, 3.5);

  // 8. Detailed Head & Class-Specific Wuxia Headgear
  const [hx, hy] = rotatePt(f.x, f.y, 2, 0, cos, sin);

  if (f.classId === 'spear') {
    // Đấu Lạp (Conical Bamboo Hat)
    g.fillStyle(0x064e3b, 0.96 * alpha);
    g.fillCircle(hx, hy, 13);
    g.lineStyle(2.2, 0x34d399, 0.95 * alpha);
    g.strokeCircle(hx, hy, 13);
    g.lineStyle(1, 0x6ee7b7, 0.5 * alpha);
    g.strokeCircle(hx, hy, 8);
    g.fillStyle(0xfbbf24, alpha);
    g.fillCircle(hx, hy, 3.2);
  } else if (f.classId === 'greatsword') {
    // Heavy Iron Horned Helm
    g.fillStyle(0x334155, alpha);
    g.fillCircle(hx, hy, 10.5);
    g.lineStyle(2.2, 0xf97316, 0.95 * alpha);
    g.strokeCircle(hx, hy, 10.5);
    const [hnLx, hnLy] = rotatePt(hx, hy, 5, -13, cos, sin);
    const [hnRx, hnRy] = rotatePt(hx, hy, 5, 13, cos, sin);
    g.lineStyle(2.8, 0xfbbf24, alpha);
    g.lineBetween(hx, hy - 6, hnLx, hnLy);
    g.lineBetween(hx, hy + 6, hnRx, hnRy);
    const [cr1x, cr1y] = rotatePt(hx, hy, -8, 0, cos, sin);
    const [cr2x, cr2y] = rotatePt(hx, hy, 6, 0, cos, sin);
    g.lineStyle(3.4, 0xf97316, alpha);
    g.lineBetween(cr1x, cr1y, cr2x, cr2y);
  } else if (f.classId === 'assassin') {
    // Shadow Hood + Glowing Violet Eyes
    g.fillStyle(0x1e1b4b, alpha);
    g.fillCircle(hx, hy, 9.5);
    g.lineStyle(2, 0xc084fc, 0.92 * alpha);
    g.strokeCircle(hx, hy, 9.5);
    const [e1x, e1y] = rotatePt(hx, hy, 5.5, -3, cos, sin);
    const [e2x, e2y] = rotatePt(hx, hy, 5.5, 3, cos, sin);
    g.fillStyle(0xe879f9, alpha);
    g.fillCircle(e1x, e1y, 1.6);
    g.fillCircle(e2x, e2y, 1.6);
  } else if (f.classId === 'archer') {
    // Forest Ranger Hood + Leaf Feather Plume
    g.fillStyle(0x1a2e05, alpha);
    g.fillCircle(hx, hy, 9.8);
    g.lineStyle(2, 0x84cc16, 0.95 * alpha);
    g.strokeCircle(hx, hy, 9.8);
    const [plx, ply] = rotatePt(hx, hy, -12, -5, cos, sin);
    g.lineStyle(2.4, 0xbef264, alpha);
    g.lineBetween(hx, hy, plx, ply);
  } else if (f.classId === 'tangmen') {
    // Tangmen Crimson-Gold Hairpin Crown + Veil
    g.fillStyle(0x4c0519, alpha);
    g.fillCircle(hx, hy, 9.5);
    g.lineStyle(2, 0xec4899, 0.95 * alpha);
    g.strokeCircle(hx, hy, 9.5);
    const [pin1x, pin1y] = rotatePt(hx, hy, -2, -12, cos, sin);
    const [pin2x, pin2y] = rotatePt(hx, hy, -2, 12, cos, sin);
    g.lineStyle(2, 0xfbbf24, alpha);
    g.lineBetween(pin1x, pin1y, pin2x, pin2y);
  } else {
    // Kiếm Khách: Hair Bun + Cyan Headband + Ribbons
    g.fillStyle(0x0f172a, alpha);
    g.fillCircle(hx, hy, 9.5);
    g.lineStyle(2.4, 0x22d3ee, alpha);
    g.strokeCircle(hx, hy, 9.5);
    const [bx, by] = rotatePt(hx, hy, -3, 0, cos, sin);
    g.fillStyle(0x020617, alpha);
    g.fillCircle(bx, by, 4.4);
    g.lineStyle(1.6, 0xfbbf24, alpha);
    g.strokeCircle(bx, by, 4.4);
    const [rb1x, rb1y] = rotatePt(hx, hy, -20, -4 + flutter1 * 0.6, cos, sin);
    const [rb2x, rb2y] = rotatePt(hx, hy, -18, 4 + flutter2 * 0.5, cos, sin);
    g.lineStyle(1.8, 0x67e8f9, 0.85 * alpha);
    g.lineBetween(bx, by, rb1x, rb1y);
    g.lineBetween(bx, by, rb2x, rb2y);
  }

  // 9. Hộ Thể Kim Chung (Golden Invulnerable Bell Shield!)
  if (f.invulnerableTimer > 0) {
    const bellR = f.radius + 13 + Math.sin(nowSec * 10) * 2;
    fg.fillStyle(0xfbbf24, 0.22);
    fg.fillCircle(f.x, f.y, bellR);
    fg.lineStyle(4, 0xfef08a, 0.95);
    fg.strokeCircle(f.x, f.y, bellR);
    fg.lineStyle(2, 0xf59e0b, 0.8);
    fg.strokeCircle(f.x, f.y, bellR - 5);
  }

  // 10. Hyper-Armor (Bá Thể) Fiery Aura
  if (f.attack && f.attack.hyperArmor) {
    const pulseR = f.radius + 8 + Math.sin(nowSec * 10) * 3;
    fg.lineStyle(3.5, 0xf59e0b, 0.92);
    fg.strokeCircle(f.x, f.y, pulseR);
    fg.fillStyle(0xfbbf24, 0.16);
    fg.fillCircle(f.x, f.y, pulseR);
  }

  // 11. Parry Stance Golden Guard Arc
  if (f.parryWindowTimer > 0) {
    fg.lineStyle(4.5, 0xfacc15, 0.98);
    fg.beginPath();
    fg.arc(f.x, f.y, f.radius + 11, f.facing - 1.1, f.facing + 1.1, false);
    fg.strokePath();
  }

  // 12. Poison Slow Ring (Đường Môn độc)
  if (f.poisonSlowTimer > 0) {
    fg.lineStyle(2, 0xa855f7, 0.75);
    fg.strokeCircle(f.x, f.y, f.radius + 4);
  }

  // 13. Stagger Stars
  if (f.staggerTimer > 0) {
    for (let s = 0; s < 3; s++) {
      const a = nowSec * 5.2 + (s * Math.PI * 2) / 3;
      fg.fillStyle(0xfacc15, 0.95);
      fg.fillCircle(f.x + Math.cos(a) * 11, f.y - f.radius - 8 + Math.sin(a) * 4, 2.7);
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
    const tipX = rHandX + cos * 40;
    const tipY = rHandY + sin * 40;
    g.lineStyle(6, 0x22d3ee, 0.25 * alpha);
    g.lineBetween(rHandX, rHandY, tipX, tipY);
    g.lineStyle(3.4, rarityColor, alpha);
    g.lineBetween(rHandX, rHandY, tipX, tipY);
    g.lineStyle(1.2, 0xffffff, 0.9 * alpha);
    g.lineBetween(rHandX + cos * 3, rHandY + sin * 3, tipX, tipY);
    g.lineStyle(2.5, 0xfbbf24, alpha);
    g.lineBetween(rHandX - px * 6, rHandY - py * 6, rHandX + px * 6, rHandY + py * 6);
  } else if (f.classId === 'assassin') {
    const rTipX = rHandX + cos * 23 + px * 4;
    const rTipY = rHandY + sin * 23 + py * 4;
    const lTipX = lHandX + cos * 23 - px * 4;
    const lTipY = lHandY + sin * 23 - py * 4;

    g.lineStyle(5, 0xc084fc, 0.3 * alpha);
    g.lineBetween(rHandX - cos * 4, rHandY - sin * 4, rTipX, rTipY);
    g.lineStyle(2.8, rarityColor, alpha);
    g.lineBetween(rHandX - cos * 4, rHandY - sin * 4, rTipX, rTipY);

    g.lineStyle(5, 0xc084fc, 0.3 * alpha);
    g.lineBetween(lHandX - cos * 4, lHandY - sin * 4, lTipX, lTipY);
    g.lineStyle(2.8, rarityColor, alpha);
    g.lineBetween(lHandX - cos * 4, lHandY - sin * 4, lTipX, lTipY);
  } else if (f.classId === 'greatsword') {
    const isHyper = f.attack !== null && f.attack.hyperArmor;
    const base1X = rHandX + cos * 4 - px * 3;
    const base1Y = rHandY + sin * 4 - py * 3;
    const base2X = rHandX + cos * 4 + px * 5;
    const base2Y = rHandY + sin * 4 + py * 5;
    const tip1X = rHandX + cos * 46 - px * 5;
    const tip1Y = rHandY + sin * 46 - py * 5;
    const tip2X = rHandX + cos * 42 + px * 9;
    const tip2Y = rHandY + sin * 42 + py * 9;

    if (isHyper) {
      fg.lineStyle(13, 0xf97316, 0.45 + Math.sin(nowSec * 14) * 0.2);
      fg.lineBetween(rHandX, rHandY, rHandX + cos * 48, rHandY + sin * 48);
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
    g.lineStyle(3.2, 0x78350f, alpha);
    g.lineBetween(rHandX - cos * 12, rHandY - sin * 12, rHandX + cos * 4, rHandY + sin * 4);
  } else if (f.classId === 'spear') {
    const buttX = rHandX - cos * 22;
    const buttY = rHandY - sin * 22;
    const neckX = rHandX + cos * 40;
    const neckY = rHandY + sin * 40;
    const tipX = rHandX + cos * 58;
    const tipY = rHandY + sin * 58;

    g.lineStyle(3.2, 0x94a3b8, alpha);
    g.lineBetween(buttX, buttY, neckX, neckY);
    g.fillStyle(0xef4444, alpha);
    g.fillCircle(neckX - cos * 2, neckY - sin * 2, 3.6);

    const [slX, slY] = [neckX + cos * 4 - px * 4.8, neckY + sin * 4 - py * 4.8];
    const [srX, srY] = [neckX + cos * 4 + px * 4.8, neckY + sin * 4 + py * 4.8];
    g.fillStyle(rarityColor, alpha);
    g.beginPath();
    g.moveTo(neckX, neckY);
    g.lineTo(slX, slY);
    g.lineTo(tipX, tipY);
    g.lineTo(srX, srY);
    g.closePath();
    g.fillPath();
  } else if (f.classId === 'archer') {
    // Trường Cung (Curved Longbow held in front) + Glowing Arrow
    const bowCx = f.x + cos * 18;
    const bowCy = f.y + sin * 18;
    g.lineStyle(3.4, rarityColor, alpha);
    g.beginPath();
    g.arc(bowCx - cos * 10, bowCy - sin * 10, 20, f.facing - 1.15, f.facing + 1.15, false);
    g.strokePath();
    // Bowstring
    const [bTopX, bTopY] = rotatePt(bowCx - cos * 10, bowCy - sin * 10, 8, -18, cos, sin);
    const [bBotX, bBotY] = rotatePt(bowCx - cos * 10, bowCy - sin * 10, 8, 18, cos, sin);
    g.lineStyle(1.4, 0xe2e8f0, 0.75 * alpha);
    g.lineBetween(bTopX, bTopY, bBotX, bBotY);
    // Drawn arrow glowing
    g.lineStyle(2.4, 0xbef264, alpha);
    g.lineBetween(f.x + cos * 8, f.y + sin * 8, f.x + cos * 34, f.y + sin * 34);
  } else if (f.classId === 'tangmen') {
    // Quạt Sắt (Iron Fan) in right hand + Glowing Poison Shuriken in left hand
    g.fillStyle(rarityColor, 0.9 * alpha);
    g.beginPath();
    g.moveTo(rHandX, rHandY);
    g.arc(rHandX, rHandY, 18, f.facing - 0.65, f.facing + 0.65, false);
    g.closePath();
    g.fillPath();
    g.lineStyle(1.5, 0xec4899, alpha);
    g.strokePath();
    // Poison star in left hand
    g.fillStyle(0xe879f9, alpha);
    g.fillCircle(lHandX + cos * 6, lHandY + sin * 6, 4);
  }
}
