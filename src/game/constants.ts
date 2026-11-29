import { ClassConfig, FighterClassId, RarityConfig, RarityId } from './types';

export const MAP_SIZE = 3200;
export const BOT_COUNT = 60;
export const FIGHTER_RADIUS = 17;

export const PARRY_WINDOW_MS = 220; // ~200ms parry window
export const PARRY_COOLDOWN_MS = 1600;
export const STAGGER_PARRY_MS = 1200; // 1.2s stagger on parry!
export const STAGGER_LIGHT_MS = 280;
export const STAGGER_KNOCKUP_MS = 850;
export const DASH_DURATION_MS = 210;
export const DASH_COOLDOWN_MS = 1100;
export const DASH_STAMINA_COST = 28;
export const ESCAPE_COOLDOWN_MS = 25000; // 25s Escape CD
export const HEAL_DURATION_MS = 1400;
export const HEAL_AMOUNT = 150;

export const RARITY_ORDER: RarityId[] = ['common', 'rare', 'epic', 'legendary'];

export const RARITY_CONFIGS: Record<RarityId, RarityConfig> = {
  common: {
    id: 'common',
    name: 'Trắng',
    color: 0xe2e8f0,
    hex: '#e2e8f0',
    damageMult: 1.0,
    armorBonus: 40,
    tier: 1,
  },
  rare: {
    id: 'rare',
    name: 'Xanh',
    color: 0x38bdf8,
    hex: '#38bdf8',
    damageMult: 1.22,
    armorBonus: 85,
    tier: 2,
  },
  epic: {
    id: 'epic',
    name: 'Tím',
    color: 0xc084fc,
    hex: '#c084fc',
    damageMult: 1.45,
    armorBonus: 135,
    tier: 3,
  },
  legendary: {
    id: 'legendary',
    name: 'Vàng',
    color: 0xfbbf24,
    hex: '#fbbf24',
    damageMult: 1.72,
    armorBonus: 200,
    tier: 4,
  },
};

export const CLASS_CONFIGS: Record<FighterClassId, ClassConfig> = {
  sword: {
    id: 'sword',
    name: 'Kiếm Khách',
    weaponName: 'Trường Kiếm',
    color: 0x38bdf8,
    hex: '#38bdf8',
    accentHex: '#7dd3fc',
    maxHp: 320,
    maxStamina: 100,
    moveSpeed: 218,
    range: 76,
    arcRad: Math.PI * 0.72,
    lightDamage: 34,
    heavyDamage: 62,
    specialDamage: 70,
    lightStartup: 170,
    lightActive: 110,
    lightRecovery: 180,
    heavyStartup: 340,
    heavyActive: 130,
    heavyRecovery: 280,
    specialStartup: 220,
    specialActive: 150,
    specialRecovery: 240,
    specialCooldown: 6500,
    hyperArmorOnHeavy: false,
    stealthInBush: false,
    armorPierce: 0.15,
    skills: [
      { key: 'LMB/J', name: 'Liên Hoàn Kiếm', desc: 'Lướt chém nhanh 4 thức', cooldown: 0 },
      { key: 'RMB/K', name: 'Trọng Kiếm Hất Tung', desc: 'Hất tung nối chuỗi combo', cooldown: 0 },
      { key: 'F/Chiêu', name: 'Kiếm Khí Lướt Trảm', desc: 'Lướt nhanh chém xuyên mục tiêu', cooldown: 6.5 },
    ],
  },
  assassin: {
    id: 'assassin',
    name: 'Sát Thủ',
    weaponName: 'Song Đoản Đao',
    color: 0xc084fc,
    hex: '#c084fc',
    accentHex: '#e879f9',
    maxHp: 275,
    maxStamina: 120,
    moveSpeed: 244,
    range: 58,
    arcRad: Math.PI * 0.65,
    lightDamage: 29,
    heavyDamage: 56,
    specialDamage: 82,
    lightStartup: 120,
    lightActive: 90,
    lightRecovery: 140,
    heavyStartup: 250,
    heavyActive: 110,
    heavyRecovery: 220,
    specialStartup: 160,
    specialActive: 130,
    specialRecovery: 210,
    specialCooldown: 5500,
    hyperArmorOnHeavy: false,
    stealthInBush: true,
    armorPierce: 0.25,
    skills: [
      { key: 'LMB/J', name: 'Song Đao Tốc Trảm', desc: 'Tốc độ ra đòn cực nhanh', cooldown: 0 },
      { key: 'RMB/K', name: 'Đoạt Mệnh Đột Kích', desc: 'Dồn sát thương chớp nhoáng', cooldown: 0 },
      { key: 'F/Chiêu', name: 'Ảnh Bộ Ám Sát', desc: 'Áp sát chớp nhoáng + tàng hình bụi cỏ', cooldown: 5.5 },
    ],
  },
  greatsword: {
    id: 'greatsword',
    name: 'Đại Đao',
    weaponName: 'Trọng Đại Đao',
    color: 0xf97316,
    hex: '#f97316',
    accentHex: '#fdba74',
    maxHp: 390,
    maxStamina: 95,
    moveSpeed: 192,
    range: 88,
    arcRad: Math.PI * 1.15,
    lightDamage: 48,
    heavyDamage: 92,
    specialDamage: 105,
    lightStartup: 250,
    lightActive: 140,
    lightRecovery: 270,
    heavyStartup: 460,
    heavyActive: 160,
    heavyRecovery: 360,
    specialStartup: 340,
    specialActive: 180,
    specialRecovery: 320,
    specialCooldown: 8000,
    hyperArmorOnHeavy: true,
    stealthInBush: false,
    armorPierce: 0.2,
    skills: [
      { key: 'LMB/J', name: 'Bá Đao Trảm', desc: 'Đòn nặng sát thương cao', cooldown: 0 },
      { key: 'RMB/K', name: 'Bá Thể Phá Sơn', desc: 'Gồng Bá Thể không thể bị ngắt đòn', cooldown: 0 },
      { key: 'F/Chiêu', name: 'Cuồng Phong Quét Ngang', desc: 'Quét diện rộng 360° kèm Bá Thể', cooldown: 8.0 },
    ],
  },
  spear: {
    id: 'spear',
    name: 'Thương Thủ',
    weaponName: 'Trường Thương',
    color: 0x10b981,
    hex: '#10b981',
    accentHex: '#6ee7b7',
    maxHp: 330,
    maxStamina: 105,
    moveSpeed: 214,
    range: 112,
    arcRad: Math.PI * 0.36,
    lightDamage: 36,
    heavyDamage: 68,
    specialDamage: 84,
    lightStartup: 185,
    lightActive: 120,
    lightRecovery: 195,
    heavyStartup: 350,
    heavyActive: 140,
    heavyRecovery: 280,
    specialStartup: 230,
    specialActive: 150,
    specialRecovery: 240,
    specialCooldown: 6500,
    hyperArmorOnHeavy: false,
    stealthInBush: false,
    armorPierce: 0.55,
    skills: [
      { key: 'LMB/J', name: 'Liên Châu Thương', desc: 'Tầm chọc xa, giữ khoảng cách tốt', cooldown: 0 },
      { key: 'RMB/K', name: 'Long Thương Phá Giáp', desc: 'Đâm xuyên phá 55% giáp địch', cooldown: 0 },
      { key: 'F/Chiêu', name: 'Du Long Đột Phá', desc: 'Lao dài xuyên giáp đẩy lùi', cooldown: 6.5 },
    ],
  },
};

export const CLASS_LIST: FighterClassId[] = ['sword', 'assassin', 'greatsword', 'spear'];

export const BOT_NAMES: string[] = [
  'Kiếm Thánh', 'Huyết Ảnh', 'Bá Đao Vương', 'Long Thương', 'Vô Danh',
  'Lãnh Huyết', 'Bạch Hổ', 'Thanh Long', 'Chu Tước', 'Huyền Vũ',
  'Phong Trần', 'Hàn Băng', 'Liệt Hỏa', 'U Minh', 'Thiên Sát',
  'Độc Cô', 'Tây Môn', 'Lục Tiểu', 'Triệu Tử', 'Quan Vũ',
  'Lữ Bố', 'Ảnh Ma', 'Tử Thần', 'Kiếm Ma', 'Đao Hoàng',
  'Thương Thần', 'Ngọc Diện', 'Bích Huyết', 'Hắc Ưng', 'Xích Thố',
  'Lôi Công', 'Cuồng Phong', 'Tuyết Ưng', 'Huyết Nguyệt', 'Thiên Kiếm',
  'Ám Dạ', 'Trọng Giáp', 'Phá Quân', 'Thất Sát', 'Tham Lang',
  'Cửu U', 'Tàn Ảnh', 'Đoạn Hồn', 'Truy Phong', 'Băng Tâm',
  'Hỏa Kỳ Lân', 'Thiết Diện', 'Ma Tôn', 'Kiếm Tôn', 'Võ Thần',
  'Tử Điện', 'Hắc Long', 'Bạch Liên', 'Thương Hạo', 'Linh Hồ',
  'Ngân Thương', 'Xích Đao', 'Minh Nguyệt', 'Lãng Khách', 'Bất Bại',
];
