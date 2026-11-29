import {
  ClassConfig,
  FighterClassId,
  RarityConfig,
  RarityId,
  UltimateConfig,
  UltimateId,
} from './types';

export const MAP_SIZE = 8000;
export const BOT_COUNT = 60;
export const FIGHTER_RADIUS = 19;

export const PARRY_WINDOW_MS = 220; // 220ms Perfect Timing window!
export const PARRY_COOLDOWN_MS = 4500; // 4.5s CD on Missed Timing (0s Reset on Perfect!)
export const PARRY_MISS_STUMBLE_MS = 250; // 0.25s stumble on Missed Timing!
export const STAGGER_PARRY_MS = 1100;
export const STAGGER_LIGHT_MS = 240;
export const STAGGER_KNOCKUP_MS = 780;
export const DASH_DURATION_MS = 215;
export const DASH_COOLDOWN_MS = 1050;
export const DASH_STAMINA_COST = 26;
export const ESCAPE_COOLDOWN_MS = 25000;
export const HEAL_DURATION_MS = 1500;
export const HEAL_AMOUNT = 340;

export const RARITY_ORDER: RarityId[] = ['common', 'rare', 'epic', 'legendary', 'mythic'];

export const RARITY_CONFIGS: Record<RarityId, RarityConfig> = {
  common: {
    id: 'common',
    name: 'Trắng',
    color: 0xe2e8f0,
    hex: '#e2e8f0',
    damageMult: 1.0,
    armorBonus: 120,
    tier: 1,
  },
  rare: {
    id: 'rare',
    name: 'Xanh',
    color: 0x38bdf8,
    hex: '#38bdf8',
    damageMult: 1.18,
    armorBonus: 230,
    tier: 2,
  },
  epic: {
    id: 'epic',
    name: 'Tím',
    color: 0xc084fc,
    hex: '#c084fc',
    damageMult: 1.38,
    armorBonus: 360,
    tier: 3,
  },
  legendary: {
    id: 'legendary',
    name: 'Vàng',
    color: 0xfbbf24,
    hex: '#fbbf24',
    damageMult: 1.62,
    armorBonus: 520,
    tier: 4,
  },
  mythic: {
    id: 'mythic',
    name: 'Đỏ',
    color: 0xef4444,
    hex: '#ef4444',
    damageMult: 1.9,
    armorBonus: 680,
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
    cooldownMs: 22000,
    desc: 'Triệu hồi mưa 14 thanh phi kiếm giáng xuống vùng mục tiêu',
  },
  loi_dinh: {
    id: 'loi_dinh',
    name: 'Lôi Đình Trảm',
    shortName: 'Lôi Đình',
    color: 0xfacc15,
    hex: '#facc15',
    cooldownMs: 20000,
    desc: 'Lướt chém tia chớp liên hoàn tối đa 5 kẻ địch gần nhất',
  },
  kim_chung: {
    id: 'kim_chung',
    name: 'Hộ Thể Kim Chung',
    shortName: 'Kim Chung',
    color: 0xf59e0b,
    hex: '#f59e0b',
    cooldownMs: 24000,
    desc: 'Bất tử 2.5 giây & phản 70% sát thương lại kẻ tấn công',
  },
  bao_tien: {
    id: 'bao_tien',
    name: 'Bão Tiễn Xuyên Tâm',
    shortName: 'Bão Tiễn',
    color: 0x34d399,
    hex: '#34d399',
    cooldownMs: 19000,
    desc: 'Bắn loạt 12 mũi tên xuyên phá diện rộng tầm xa',
  },
};

/**
 * 6 Classes with 2.5x HP (800-1050 HP) and balanced damage for thrilling 15-30s 1v1 duels!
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
    maxHp: 860,
    maxStamina: 110,
    moveSpeed: 224,
    range: 82,
    arcRad: Math.PI * 0.74,
    lightDamage: 34,
    heavyDamage: 64,
    specialDamage: 78,
    lightStartup: 165,
    lightActive: 115,
    lightRecovery: 185,
    heavyStartup: 340,
    heavyActive: 135,
    heavyRecovery: 280,
    specialStartup: 215,
    specialActive: 155,
    specialRecovery: 240,
    specialCooldown: 6500,
    hyperArmorOnHeavy: false,
    stealthInBush: false,
    armorPierce: 0.15,
    skills: [
      { key: 'LMB', name: 'Liên Hoàn Kiếm', desc: 'Lướt chém nhanh 4 thức', cooldown: 0 },
      { key: 'RMB', name: 'Trọng Kiếm Hất Tung', desc: 'Hất tung nối chuỗi combo', cooldown: 0 },
      { key: 'F', name: 'Kiếm Khí Lướt Trảm', desc: 'Lướt nhanh chém xuyên mục tiêu', cooldown: 6.5 },
    ],
  },
  assassin: {
    id: 'assassin',
    name: 'Sát Thủ',
    weaponName: 'Song Đoản Đao',
    isRanged: false,
    color: 0xa855f7,
    hex: '#a855f7',
    accentHex: '#e879f9',
    cloakColor: 0x581c87,
    maxHp: 780,
    maxStamina: 130,
    moveSpeed: 248,
    range: 64,
    arcRad: Math.PI * 0.68,
    lightDamage: 29,
    heavyDamage: 56,
    specialDamage: 86,
    lightStartup: 120,
    lightActive: 95,
    lightRecovery: 145,
    heavyStartup: 250,
    heavyActive: 115,
    heavyRecovery: 220,
    specialStartup: 160,
    specialActive: 135,
    specialRecovery: 210,
    specialCooldown: 5500,
    hyperArmorOnHeavy: false,
    stealthInBush: true,
    armorPierce: 0.25,
    skills: [
      { key: 'LMB', name: 'Song Đao Tốc Trảm', desc: 'Tốc độ ra đòn cực nhanh', cooldown: 0 },
      { key: 'RMB', name: 'Đoạt Mệnh Đột Kích', desc: 'Dồn sát thương chớp nhoáng', cooldown: 0 },
      { key: 'F', name: 'Ảnh Bộ Ám Sát', desc: 'Áp sát chớp nhoáng + tàng hình bụi cỏ', cooldown: 5.5 },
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
    maxHp: 1050,
    maxStamina: 105,
    moveSpeed: 198,
    range: 94,
    arcRad: Math.PI * 1.18,
    lightDamage: 48,
    heavyDamage: 94,
    specialDamage: 112,
    lightStartup: 250,
    lightActive: 145,
    lightRecovery: 275,
    heavyStartup: 450,
    heavyActive: 165,
    heavyRecovery: 360,
    specialStartup: 340,
    specialActive: 185,
    specialRecovery: 325,
    specialCooldown: 8000,
    hyperArmorOnHeavy: true,
    stealthInBush: false,
    armorPierce: 0.2,
    skills: [
      { key: 'LMB', name: 'Bá Đao Trảm', desc: 'Đòn nặng sát thương cao', cooldown: 0 },
      { key: 'RMB', name: 'Bá Thể Phá Sơn', desc: 'Gồng Bá Thể rực lửa vàng', cooldown: 0 },
      { key: 'F', name: 'Cuồng Phong Quét Ngang', desc: 'Quét diện rộng 360° kèm Bá Thể', cooldown: 8.0 },
    ],
  },
  spear: {
    id: 'spear',
    name: 'Thương Thủ',
    weaponName: 'Trường Thương',
    isRanged: false,
    color: 0x10b981,
    hex: '#10b981',
    accentHex: '#6ee7b7',
    cloakColor: 0x065f46,
    maxHp: 900,
    maxStamina: 115,
    moveSpeed: 218,
    range: 120,
    arcRad: Math.PI * 0.36,
    lightDamage: 37,
    heavyDamage: 70,
    specialDamage: 88,
    lightStartup: 185,
    lightActive: 125,
    lightRecovery: 195,
    heavyStartup: 345,
    heavyActive: 145,
    heavyRecovery: 275,
    specialStartup: 230,
    specialActive: 155,
    specialRecovery: 240,
    specialCooldown: 6500,
    hyperArmorOnHeavy: false,
    stealthInBush: false,
    armorPierce: 0.55,
    skills: [
      { key: 'LMB', name: 'Liên Châu Thương', desc: 'Tầm chọc xa, giữ khoảng cách tốt', cooldown: 0 },
      { key: 'RMB', name: 'Long Thương Phá Giáp', desc: 'Đâm xuyên phá 55% giáp địch', cooldown: 0 },
      { key: 'F', name: 'Du Long Đột Phá', desc: 'Lao dài xuyên giáp đẩy lùi', cooldown: 6.5 },
    ],
  },
  archer: {
    id: 'archer',
    name: 'Thần Tiễn Thủ',
    weaponName: 'Trường Cung',
    isRanged: true,
    color: 0x84cc16,
    hex: '#84cc16',
    accentHex: '#bef264',
    cloakColor: 0x3f6212,
    maxHp: 800,
    maxStamina: 120,
    moveSpeed: 226,
    range: 420,
    arcRad: Math.PI * 0.25,
    lightDamage: 38,
    heavyDamage: 74,
    specialDamage: 52,
    lightStartup: 220,
    lightActive: 80,
    lightRecovery: 260,
    heavyStartup: 420,
    heavyActive: 90,
    heavyRecovery: 320,
    specialStartup: 280,
    specialActive: 110,
    specialRecovery: 280,
    specialCooldown: 7500,
    hyperArmorOnHeavy: false,
    stealthInBush: false,
    armorPierce: 0.4,
    skills: [
      { key: 'LMB', name: 'Xuyên Tâm Tiễn', desc: 'Bắn tên tầm xa xuyên phá', cooldown: 0 },
      { key: 'RMB', name: 'Trọng Tiễn Phá Giáp', desc: 'Kéo cung bắn tên siêu tốc', cooldown: 0 },
      { key: 'F', name: 'Mưa Tên Diện Rộng', desc: 'Bắn 5 mũi tên quạt rộng', cooldown: 7.5 },
    ],
  },
  tangmen: {
    id: 'tangmen',
    name: 'Đường Môn',
    weaponName: 'Phi Tiêu Quạt Sắt',
    isRanged: true,
    color: 0xec4899,
    hex: '#ec4899',
    accentHex: '#f9a8d4',
    cloakColor: 0x831843,
    maxHp: 810,
    maxStamina: 125,
    moveSpeed: 234,
    range: 340,
    arcRad: Math.PI * 0.45,
    lightDamage: 22, // x3 shurikens!
    heavyDamage: 36, // x3 poisoned fan!
    specialDamage: 88, // Explosive trap!
    lightStartup: 170,
    lightActive: 80,
    lightRecovery: 250,
    heavyStartup: 310,
    heavyActive: 90,
    heavyRecovery: 290,
    specialStartup: 180,
    specialActive: 100,
    specialRecovery: 220,
    specialCooldown: 7000,
    hyperArmorOnHeavy: false,
    stealthInBush: true,
    armorPierce: 0.2,
    skills: [
      { key: 'LMB', name: 'Tam Liên Phi Tiêu', desc: 'Phóng 3 phi tiêu tẩm độc làm chậm', cooldown: 0 },
      { key: 'RMB', name: 'Thiết Phiến Độc Châm', desc: 'Quạt sắt phóng chùm ám khí độc', cooldown: 0 },
      { key: 'F', name: 'Lướt Đặt Bẫy Nổ', desc: 'Lướt lùi để lại Bẫy Nổ phía sau', cooldown: 7.0 },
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

