import {
  ClassConfig,
  FighterClassId,
  RarityConfig,
  RarityId,
  UltimateConfig,
  UltimateId,
} from './types';

export const MAP_SIZE = 16000;
export const BOT_COUNT = 60;
export const FIGHTER_RADIUS = 19;

export const PARRY_WINDOW_MS = 220; // 220ms Perfect Timing window!
export const PARRY_COOLDOWN_MS = 4200; // 4.2s CD on Missed Timing (0s Reset on Perfect!)
export const PARRY_MISS_STUMBLE_MS = 220;
export const STAGGER_PARRY_MS = 1050;
export const STAGGER_LIGHT_MS = 120; // Max 0.12s Hit-Stun (Anti-Stunlock!)
export const STAGGER_KNOCKUP_MS = 720;
export const DASH_DURATION_MS = 155; // +40% faster dash!
export const DASH_COOLDOWN_MS = 780;
export const DASH_SPEED = 840;
export const DASH_STAMINA_COST = 25;
export const ESCAPE_COOLDOWN_MS = 22000;
export const HEAL_DURATION_MS = 1250;
export const HEAL_AMOUNT = 360;
export const WEAPON_SWAP_COOLDOWN_MS = 350;

export const UNARMED_CONFIG = {
  weaponName: 'Tay Trắng (Quyền Cước)',
  range: 54,
  arcRad: Math.PI * 0.65,
  lightDamage: 18,
  heavyDamage: 30,
  startupMs: 90,
  activeMs: 75,
  recoveryMs: 115,
};

export const RARITY_ORDER: RarityId[] = ['common', 'rare', 'epic', 'legendary', 'mythic'];

export const RARITY_CONFIGS: Record<RarityId, RarityConfig> = {
  common: {
    id: 'common',
    name: 'Trắng',
    color: 0xe2e8f0,
    hex: '#e2e8f0',
    damageMult: 1.0,
    armorBonus: 150,
    tier: 1,
  },
  rare: {
    id: 'rare',
    name: 'Xanh',
    color: 0x38bdf8,
    hex: '#38bdf8',
    damageMult: 1.18,
    armorBonus: 260,
    tier: 2,
  },
  epic: {
    id: 'epic',
    name: 'Tím',
    color: 0xc084fc,
    hex: '#c084fc',
    damageMult: 1.38,
    armorBonus: 380,
    tier: 3,
  },
  legendary: {
    id: 'legendary',
    name: 'Vàng',
    color: 0xfbbf24,
    hex: '#fbbf24',
    damageMult: 1.62,
    armorBonus: 500,
    tier: 4,
  },
  mythic: {
    id: 'mythic',
    name: 'Đỏ',
    color: 0xef4444,
    hex: '#ef4444',
    damageMult: 1.9,
    armorBonus: 600,
    tier: 5,
  },
};

export const ULTIMATE_LIST: UltimateId[] = [
  'van_kiem',
  'loi_dinh',
  'kim_chung',
  'bao_tien',
];

export const ULTIMATE_CONFIGS: Record<UltimateId, UltimateConfig> = {
  van_kiem: {
    id: 'van_kiem',
    name: 'Vạn Kiếm Quy Tông',
    shortName: 'Vạn Kiếm',
    color: 0x38bdf8,
    hex: '#38bdf8',
    cooldownMs: 20000,
    desc: 'Mở pháp trận trên trời phóng hàng chục thanh kiếm ánh sáng nổ tung tóe',
  },
  loi_dinh: {
    id: 'loi_dinh',
    name: 'Lôi Đình Trảm',
    shortName: 'Lôi Đình',
    color: 0xc026d3,
    hex: '#e879f9',
    cooldownMs: 18000,
    desc: 'Dịch chuyển tia chớp tím neon chém liên hoàn 5 mục tiêu',
  },
  kim_chung: {
    id: 'kim_chung',
    name: 'Hộ Thể Kim Chung',
    shortName: 'Kim Chung',
    color: 0xf59e0b,
    hex: '#f59e0b',
    cooldownMs: 22000,
    desc: 'Bất tử 2.5 giây & phản 70% sát thương lại kẻ tấn công',
  },
  bao_tien: {
    id: 'bao_tien',
    name: 'Bão Tiễn Thiên Thạch',
    shortName: 'Bão Tiễn',
    color: 0x10b981,
    hex: '#34d399',
    cooldownMs: 17500,
    desc: 'Bắn loạt 14 mũi tên cầu vồng xuyên phá diện rộng tầm xa',
  },
};

/**
 * v9.0 Extended 5-6 Min Match Balance: ~1800 Base HP, 600 Max Armor, -35% Damage!
 */
export const CLASS_CONFIGS: Record<FighterClassId, ClassConfig> = {
  sword: {
    id: 'sword',
    name: 'Kiếm Khách',
    weaponName: 'Trường Kiếm',
    isRanged: false,
    color: 0x06b6d4,
    hex: '#06b6d4',
    accentHex: '#67e8f9',
    cloakColor: 0x0e7490,
    maxHp: 1800,
    maxStamina: 120,
    moveSpeed: 310,
    range: 92,
    arcRad: Math.PI * 0.78,
    lightDamage: 24,
    heavyDamage: 44,
    specialDamage: 56,
    lightStartup: 110,
    lightActive: 80,
    lightRecovery: 120,
    heavyStartup: 225,
    heavyActive: 95,
    heavyRecovery: 185,
    specialStartup: 145,
    specialActive: 110,
    specialRecovery: 160,
    specialCooldown: 5200,
    hyperArmorOnHeavy: false,
    stealthInBush: false,
    armorPierce: 0.15,
    skills: [
      { key: 'LMB', name: 'Liên Hoàn Kiếm', desc: 'Lướt chém nhanh 6-8 thức', cooldown: 0 },
      { key: 'RMB', name: 'Trọng Kiếm Hất Tung', desc: 'Kiếm khí trăng khuyết lửa vàng-đỏ', cooldown: 0 },
      { key: 'F', name: 'Kiếm Khí Lướt Trảm', desc: 'Lướt nhanh chém xuyên mục tiêu', cooldown: 5.2 },
    ],
  },
  assassin: {
    id: 'assassin',
    name: 'Sát Thủ',
    weaponName: 'Song Đao',
    isRanged: false,
    color: 0xa855f7,
    hex: '#a855f7',
    accentHex: '#e879f9',
    cloakColor: 0x581c87,
    maxHp: 1680,
    maxStamina: 140,
    moveSpeed: 340,
    range: 72,
    arcRad: Math.PI * 0.72,
    lightDamage: 21,
    heavyDamage: 39,
    specialDamage: 60,
    lightStartup: 80,
    lightActive: 68,
    lightRecovery: 95,
    heavyStartup: 165,
    heavyActive: 82,
    heavyRecovery: 145,
    specialStartup: 105,
    specialActive: 95,
    specialRecovery: 135,
    specialCooldown: 4500,
    hyperArmorOnHeavy: false,
    stealthInBush: true,
    armorPierce: 0.25,
    skills: [
      { key: 'LMB', name: 'Song Đao Tốc Trảm', desc: 'Tốc độ ra đòn siêu nhanh', cooldown: 0 },
      { key: 'RMB', name: 'Tử Lôi Đột Kích', desc: 'Mạng lưới tia chớp tím neon', cooldown: 0 },
      { key: 'F', name: 'Ảnh Bộ Ám Sát', desc: 'Lướt để lại dư ảnh phân thân', cooldown: 4.5 },
    ],
  },
  greatsword: {
    id: 'greatsword',
    name: 'Đại Đao',
    weaponName: 'Trọng Đại Đao',
    isRanged: false,
    color: 0xf97316,
    hex: '#f97316',
    accentHex: '#fdba74',
    cloakColor: 0x9a3412,
    maxHp: 2100,
    maxStamina: 115,
    moveSpeed: 275,
    range: 105,
    arcRad: Math.PI * 1.22,
    lightDamage: 33,
    heavyDamage: 64,
    specialDamage: 78,
    lightStartup: 165,
    lightActive: 100,
    lightRecovery: 180,
    heavyStartup: 295,
    heavyActive: 115,
    heavyRecovery: 235,
    specialStartup: 220,
    specialActive: 130,
    specialRecovery: 215,
    specialCooldown: 6500,
    hyperArmorOnHeavy: true,
    stealthInBush: false,
    armorPierce: 0.2,
    skills: [
      { key: 'LMB', name: 'Bá Đao Trảm', desc: 'Đòn nặng sát thương cao', cooldown: 0 },
      { key: 'RMB', name: 'Nham Thạch Phá Sơn', desc: 'Tạo khe nứt dung nham phun lửa', cooldown: 0 },
      { key: 'F', name: 'Cuồng Phong Quét Ngang', desc: 'Quét 360° kèm Bá Thể hất tung', cooldown: 6.5 },
    ],
  },
  spear: {
    id: 'spear',
    name: 'Thương Thủ',
    weaponName: 'Trường Thương',
    isRanged: false,
    color: 0x0ea5e9,
    hex: '#0ea5e9',
    accentHex: '#7dd3fc',
    cloakColor: 0x0369a1,
    maxHp: 1860,
    maxStamina: 125,
    moveSpeed: 302,
    range: 130,
    arcRad: Math.PI * 0.4,
    lightDamage: 26,
    heavyDamage: 48,
    specialDamage: 62,
    lightStartup: 122,
    lightActive: 86,
    lightRecovery: 130,
    heavyStartup: 230,
    heavyActive: 100,
    heavyRecovery: 180,
    specialStartup: 155,
    specialActive: 110,
    specialRecovery: 160,
    specialCooldown: 5400,
    hyperArmorOnHeavy: false,
    stealthInBush: false,
    armorPierce: 0.55,
    skills: [
      { key: 'LMB', name: 'Liên Châu Thương', desc: 'Tầm chọc xa giữ khoảng cách', cooldown: 0 },
      { key: 'RMB', name: 'Băng Long Phá Giáp', desc: 'Giáo băng xoáy ốc xuyên 55% giáp', cooldown: 0 },
      { key: 'F', name: 'Thủy Long Đột Phá', desc: 'Rồng nước xoáy ốc khổng lồ', cooldown: 5.4 },
    ],
  },
  archer: {
    id: 'archer',
    name: 'Thần Tiễn Thủ',
    weaponName: 'Trường Cung',
    isRanged: true,
    color: 0x10b981,
    hex: '#10b981',
    accentHex: '#6ee7b7',
    cloakColor: 0x065f46,
    maxHp: 1720,
    maxStamina: 130,
    moveSpeed: 312,
    range: 470,
    arcRad: Math.PI * 0.25,
    lightDamage: 26,
    heavyDamage: 50,
    specialDamage: 38,
    lightStartup: 145,
    lightActive: 58,
    lightRecovery: 170,
    heavyStartup: 275,
    heavyActive: 65,
    heavyRecovery: 210,
    specialStartup: 185,
    specialActive: 80,
    specialRecovery: 185,
    specialCooldown: 6000,
    hyperArmorOnHeavy: false,
    stealthInBush: false,
    armorPierce: 0.4,
    skills: [
      { key: 'LMB', name: 'Cầu Vồng Tiễn', desc: 'Mũi tên cầu vồng xuyên phá', cooldown: 0 },
      { key: 'RMB', name: 'Lốc Xoáy Ngọc Tiễn', desc: 'Tên siêu tốc xuyên giáp', cooldown: 0 },
      { key: 'F', name: 'Mưa Tên Thiên Thạch', desc: 'Bắn 5 mũi tên quạt rộng', cooldown: 6.0 },
    ],
  },
  tangmen: {
    id: 'tangmen',
    name: 'Đường Môn',
    weaponName: 'Ám Khí Quạt Độc',
    isRanged: true,
    color: 0xec4899,
    hex: '#ec4899',
    accentHex: '#f9a8d4',
    cloakColor: 0x831843,
    maxHp: 1740,
    maxStamina: 135,
    moveSpeed: 322,
    range: 370,
    arcRad: Math.PI * 0.45,
    lightDamage: 16,
    heavyDamage: 25,
    specialDamage: 60,
    lightStartup: 112,
    lightActive: 58,
    lightRecovery: 162,
    heavyStartup: 205,
    heavyActive: 65,
    heavyRecovery: 190,
    specialStartup: 120,
    specialActive: 70,
    specialRecovery: 145,
    specialCooldown: 5600,
    hyperArmorOnHeavy: false,
    stealthInBush: true,
    armorPierce: 0.2,
    skills: [
      { key: 'LMB', name: 'Tam Liên Phi Tiêu', desc: 'Phóng 3 phi tiêu tẩm độc', cooldown: 0 },
      { key: 'RMB', name: 'Thiết Phiến Độc Châm', desc: 'Quạt sắt phóng chùm ám khí độc', cooldown: 0 },
      { key: 'F', name: 'Lướt Đặt Bẫy Khói Độc', desc: 'Lướt lùi thả bẫy khói độc tím-xanh', cooldown: 5.6 },
    ],
  },
  monk: {
    id: 'monk',
    name: 'Cuồng Tăng',
    weaponName: 'Hàng Ma Thiết Trượng',
    isRanged: false,
    color: 0xfacc15,
    hex: '#facc15',
    accentHex: '#fef08a',
    cloakColor: 0x92400e,
    maxHp: 2020,
    maxStamina: 125,
    moveSpeed: 292,
    range: 108,
    arcRad: Math.PI * 1.05,
    lightDamage: 30,
    heavyDamage: 58,
    specialDamage: 74,
    lightStartup: 135,
    lightActive: 90,
    lightRecovery: 150,
    heavyStartup: 255,
    heavyActive: 110,
    heavyRecovery: 210,
    specialStartup: 180,
    specialActive: 120,
    specialRecovery: 190,
    specialCooldown: 5800,
    hyperArmorOnHeavy: true,
    stealthInBush: false,
    armorPierce: 0.3,
    skills: [
      { key: 'LMB', name: 'Phục Ma Côn Pháp', desc: 'Quét thiết trượng rộng hất lùi', cooldown: 0 },
      { key: 'RMB', name: 'Lôi Minh Hàng Ma', desc: 'Đập trượng giáng cột sét vàng', cooldown: 0 },
      { key: 'F', name: 'Kim Cang Chấn Địa', desc: 'Cột sét vàng + Bá Thể áp sát', cooldown: 5.8 },
    ],
  },
};

export const CLASS_LIST: FighterClassId[] = [
  'sword',
  'assassin',
  'greatsword',
  'spear',
  'archer',
  'tangmen',
  'monk',
];

const REAL_GAMER_BASE_NAMES: string[] = [
  'huyzzz', 'túccc', 'hausjsj', 'minh2k5', 'kaiz_vn',
  'nampro99', 'duy_solo', 'khang_cuto', 'linh_nhi', 'thanh_bo',
  'dat_g', 'hoang_f1', 'tuan_anh_07', 'bao_bi_bo', 'long_beo',
  'quang_99', 'binz_k8', 'nhi_cuti', 'tung_mlem', 'phuong_xinh',
  'kiet_pro', 'khoa_ga', 'tien_bui', 'thinh_vip', 'vinh_06',
  'hieu_lol', 'son_fake', 'lam_dz', 'nam_thuc_dem', 'hung_trau',
  'duc_an_hanh', 'khanh_sky', 'thao_my', 'trung_k9', 'loc_fuho',
  'cuong_7vien', 'dat_02', 'bo_sua', 'meo_beo', 'gau_truc_vn',
  'thien_an', 'phong_sao', 'khang_2k7', 'tai_smile', 'hoai_nam',
  'ngoc_01', 'quynh_aka', 'duong_9x', 'toan_tay_to', 'manh_meo',
  'hai_dang_05', 'phuc_map', 'tri_ngao', 'chau_bui', 'vy_cute',
  'khai_dz', 'nhat_minh', 'bui_doi_08', 'tam_tit', 'vjp_pro_60',
];

export function generateRealGamerNames(count: number): string[] {
  const pool = [...REAL_GAMER_BASE_NAMES];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const suffixes = ['', '', '', 'zz', '_vn', '99', '2k6', '07', '_pro', 'kk'];
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const base = pool[i % pool.length];
    const suf = i < pool.length ? '' : suffixes[i % suffixes.length];
    out.push(`${base}${suf}`);
  }
  return out;
}

