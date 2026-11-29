/**
 * Camera-Locked Funny Vietnamese TikTok AI Caster (v7.0)
 * - 100% Neural Female Voice (vi-VN-HoaiMyNeural) via /api/tts
 * - Preloads 25 short comma-free exclamations into RAM Blob URLs on startup (0ms latency!)
 * - Full MP3 download before showing subtitle & playing for dynamic character lines (ZERO stutter!)
 * - Single Audio Channel with smooth 120ms fade-out on interruption
 * - ZERO window.speechSynthesis!
 */
export type CasterEventType =
  | 'match_start'
  | 'switch_focus'
  | 'loot_epic'
  | 'weapon_swap'
  | 'ambient_action'
  | 'multi_dodge'
  | 'clutch_parry'
  | 'bush_chase'
  | 'parry_reflect'
  | 'kill_ambush'
  | 'kill_streak'
  | 'followed_killed'
  | 'ultimate'
  | 'storm'
  | 'winner';

export interface CasterSubtitle {
  id: number;
  text: string;
  tag: string;
  timestamp: number;
}

interface PreloadedLine {
  tag: string;
  text: string;
}

// 25 crisp, short, comma-free Vietnamese exclamations preloaded at startup for 0ms playback!
const PRELOADED_BANK: Record<
  'match_start' | 'multi_dodge' | 'clutch_parry' | 'bush_chase' | 'parry_reflect' | 'kill_ambush' | 'ultimate' | 'loot_epic' | 'storm',
  PreloadedLine[]
> = {
  match_start: [
    { tag: 'KHAI CUỘC', text: 'Sáu mươi cao thủ đã hạ cánh xuống chiến trường đêm trăng cực cháy!' },
    { tag: 'KHAI CUỘC', text: 'Trận chiến sinh tồn bắt đầu rồi anh em ơi cùng soi cao thủ nhé!' },
  ],
  multi_dodge: [
    { tag: 'SIÊU NÉ ĐÒN', text: 'Trời ơi pha né đòn mượt như bôi mỡ không trượt nhịp nào!' },
    { tag: 'SIÊU NÉ ĐÒN', text: 'Bóng ma tốc độ là đây chứ đâu né liên hoàn quá ảo diệu!' },
    { tag: 'SIÊU NÉ ĐÒN', text: 'Phản xạ thượng thừa reset hồi chiêu liên tục quá đỉnh cao!' },
  ],
  clutch_parry: [
    { tag: 'LẬT KÈO', text: 'Còn đúng một chấm máu mà vẫn bật Parry thần sầu quá cháy!' },
    { tag: 'LẬT KÈO', text: 'Pha đỡ đòn cứu mạng ở giây cuối cùng đỉnh của chóp luôn!' },
    { tag: 'LẬT KÈO', text: 'Tưởng nằm xuống rồi ai ngờ phản công ngoạn mục không thể tin nổi!' },
  ],
  bush_chase: [
    { tag: 'LÙA BỤI CỎ', text: 'Tưởng chui bụi cỏ là thoát à ăn ngay một đường kiếm vào bụi!' },
    { tag: 'LÙA BỤI CỎ', text: 'Núp lùm không ăn thua đâu cao thủ lao thẳng vào bụi quét sạch!' },
    { tag: 'LÙA BỤI CỎ', text: 'Lôi đầu kẻ địch ra khỏi bụi cỏ quá gắt luôn anh em ơi!' },
  ],
  parry_reflect: [
    { tag: 'PHẢN ĐẠN', text: 'Gậy ông đập lưng ông chém bật ngược mũi tên quá mãn nhãn!' },
    { tag: 'PHẢN ĐẠN', text: 'Pha phản đạn chuẩn từng tích tắc khiến đối thủ đứng hình!' },
    { tag: 'PHẢN ĐẠN', text: 'Bắn từ xa mà gặp cao thủ Parry thì chỉ có nước khóc thét!' },
  ],
  kill_ambush: [
    { tag: 'HẠ GỤC', text: 'Một pha kết liễu gọn gàng tiễn đối thủ lên bảng đếm số!' },
    { tag: 'HẠ GỤC', text: 'Quá nhanh quá nguy hiểm đối thủ không kịp trở tay luôn!' },
    { tag: 'HẠ GỤC', text: 'Combo đẹp như trong phim hạ gục đối thủ trong chớp mắt!' },
  ],
  ultimate: [
    { tag: 'TUYỆT KỸ', text: 'Ánh sáng rực trời chiêu cuối bí kíp đã được kích hoạt quá đẹp!' },
    { tag: 'TUYỆT KỸ', text: 'Bung tuyệt kỹ hủy diệt cả một góc bản đồ cháy máy rồi!' },
    { tag: 'TUYỆT KỸ', text: 'Chiêu cuối bùng nổ sát thương cực khủng anh em mau xem kìa!' },
  ],
  loot_epic: [
    { tag: 'ĐỒ THẦN', text: 'Rương thần phát sáng lên đồ cực phẩm chuẩn bị làm trùm bản đồ!' },
    { tag: 'ĐỒ THẦN', text: 'Nhặt được bí kíp xịn sò rồi từ giờ ai dám đụng vào đây!' },
    { tag: 'ĐỒ THẦN', text: 'Trang bị lấp lánh hào quang sức mạnh tăng vọt quá bá đạo!' },
  ],
  storm: [
    { tag: 'VÒNG BO', text: 'Vòng bo lửa đang thu hẹp dồn các cao thủ vào đại chiến trung tâm!' },
    { tag: 'VÒNG BO', text: 'Không còn chỗ trốn nữa rồi tất cả chuẩn bị lao vào quyết chiến!' },
  ],
};

class ZeroLatencyNeuralCaster {
  public voiceEnabled = false;
  public subtitleEnabled = true;

  private lastSpokenAt = 0;
  private seq = 1;
  private playToken = 0;
  private isPlayingAudio = false;
  private onSubtitleChange?: (sub: CasterSubtitle | null) => void;

  // Single Audio Channel + In-Memory Blob URL Cache
  private currentAudio: HTMLAudioElement | null = null;
  private fadeTimer: ReturnType<typeof setInterval> | null = null;
  private audioCache: Map<string, string> = new Map();
  private inflightFetches: Map<string, Promise<string | null>> = new Map();
  private preloadStarted = false;

  constructor() {
    if (typeof window !== 'undefined') {
      // Kick off silent background preloading of the 25 core phrases
      setTimeout(() => this.preloadCorePhrases(), 600);
    }
  }

  public setCallback(cb: (sub: CasterSubtitle | null) => void): void {
    this.onSubtitleChange = cb;
  }

  public setVoiceEnabled(enabled: boolean): void {
    this.voiceEnabled = enabled;
    if (enabled) {
      this.preloadCorePhrases();
    } else {
      this.playToken++;
      this.fadeOutAndStop();
    }
  }

  /**
   * Background preloader for all 25 core phrases (3 concurrent fetches -> 0ms playback later!)
   */
  public preloadCorePhrases(): void {
    if (this.preloadStarted || typeof fetch === 'undefined') return;
    this.preloadStarted = true;

    const allTexts: string[] = [];
    for (const bucket of Object.values(PRELOADED_BANK)) {
      for (const item of bucket) {
        allTexts.push(item.text);
      }
    }

    let cursor = 0;
    const worker = async () => {
      while (cursor < allTexts.length) {
        const idx = cursor++;
        const text = allTexts[idx];
        await this.fetchAudioBlobUrl(text);
      }
    };

    // 3 gentle parallel workers so we saturate browser cache quickly without hammering server
    for (let w = 0; w < 3; w++) {
      worker().catch(() => {});
    }
  }

  /**
   * Downloads 100% of the MP3 into RAM as a Blob URL (deduplicated & cached).
   */
  private async fetchAudioBlobUrl(text: string): Promise<string | null> {
    const cached = this.audioCache.get(text);
    if (cached) return cached;

    const existing = this.inflightFetches.get(text);
    if (existing) return existing;

    const promise = (async () => {
      try {
        const res = await fetch(`/api/tts?text=${encodeURIComponent(text)}`);
        if (!res.ok) return null;
        const blob = await res.blob();
        if (blob.size < 200) return null;
        const blobUrl = URL.createObjectURL(blob);
        this.audioCache.set(text, blobUrl);
        return blobUrl;
      } catch {
        return null;
      } finally {
        this.inflightFetches.delete(text);
      }
    })();

    this.inflightFetches.set(text, promise);
    return promise;
  }

  /**
   * Smoothly fades out the currently playing audio over ~120ms (Single Audio Channel).
   */
  public fadeOutAndStop(): Promise<void> {
    return new Promise((resolve) => {
      if (this.fadeTimer) {
        clearInterval(this.fadeTimer);
        this.fadeTimer = null;
      }
      const audio = this.currentAudio;
      this.currentAudio = null;
      this.isPlayingAudio = false;

      if (!audio || audio.paused) {
        resolve();
        return;
      }

      let vol = audio.volume;
      this.fadeTimer = setInterval(() => {
        vol = Math.max(0, vol - 0.22);
        try {
          audio.volume = vol;
        } catch {
          // ignore
        }
        if (vol <= 0.02) {
          if (this.fadeTimer) {
            clearInterval(this.fadeTimer);
            this.fadeTimer = null;
          }
          audio.pause();
          audio.currentTime = 0;
          resolve();
        }
      }, 24);
    });
  }

  public stopCurrentAudio(): void {
    this.playToken++;
    if (this.fadeTimer) {
      clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
    if (this.currentAudio) {
      this.currentAudio.pause();
      this.currentAudio.currentTime = 0;
      this.currentAudio = null;
    }
    this.isPlayingAudio = false;
  }

  public reset(): void {
    this.stopCurrentAudio();
    this.lastSpokenAt = 0;
    this.onSubtitleChange?.(null);
  }

  /**
   * High-priority interrupt (camera focus switch, followed fighter eliminated, or winner).
   */
  public interruptAndTrigger(
    type: CasterEventType,
    vars: {
      name?: string;
      killer?: string;
      victim?: string;
      opponent?: string;
      count?: number;
      ult?: string;
      phase?: number;
      className?: string;
      item?: string;
      location?: string;
      weaponName?: string;
      intention?: string;
    }
  ): void {
    this.lastSpokenAt = 0;
    this.trigger(type, vars, true);
  }

  public trigger(
    type: CasterEventType,
    vars: {
      name?: string;
      killer?: string;
      victim?: string;
      opponent?: string;
      count?: number;
      ult?: string;
      phase?: number;
      className?: string;
      item?: string;
      location?: string;
      weaponName?: string;
      intention?: string;
    },
    force = false
  ): void {
    if (!this.subtitleEnabled && !this.voiceEnabled) return;

    const now = performance.now();
    // Continuous live narration every 4.4 seconds unless interrupted!
    if (!force && (this.isPlayingAudio || now - this.lastSpokenAt < 4400)) return;

    const line = this.pickLine(type, vars);
    if (!line) return;

    this.lastSpokenAt = now;
    const myToken = ++this.playToken;

    if (!this.voiceEnabled) {
      this.emitSubtitle(line.tag, line.text);
      return;
    }

    void this.playBufferedLine(line.tag, line.text, myToken, force);
  }

  private emitSubtitle(tag: string, text: string): void {
    if (!this.subtitleEnabled) return;
    this.onSubtitleChange?.({
      id: this.seq++,
      tag,
      text,
      timestamp: Date.now(),
    });
  }

  private async playBufferedLine(
    tag: string,
    text: string,
    token: number,
    interruptPrev: boolean
  ): Promise<void> {
    const blobUrl = await this.fetchAudioBlobUrl(text);
    if (token !== this.playToken || !this.voiceEnabled) return;

    if (interruptPrev && this.currentAudio) {
      await this.fadeOutAndStop();
      if (token !== this.playToken || !this.voiceEnabled) return;
    }

    this.emitSubtitle(tag, text);
    if (!blobUrl) return;

    const audio = new Audio(blobUrl);
    audio.volume = 0.94;
    this.currentAudio = audio;
    this.isPlayingAudio = true;

    audio.onended = () => {
      if (this.currentAudio === audio) {
        this.currentAudio = null;
        this.isPlayingAudio = false;
      }
    };
    audio.onerror = () => {
      if (this.currentAudio === audio) {
        this.currentAudio = null;
        this.isPlayingAudio = false;
      }
    };

    try {
      await audio.play();
    } catch {
      if (this.currentAudio === audio) {
        this.currentAudio = null;
        this.isPlayingAudio = false;
      }
    }
  }

  private pickFromBank(key: keyof typeof PRELOADED_BANK): PreloadedLine {
    const arr = PRELOADED_BANK[key];
    const cached = arr.filter((item) => this.audioCache.has(item.text));
    const pool = cached.length > 0 ? cached : arr;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  private pickLine(
    type: CasterEventType,
    vars: {
      name?: string;
      killer?: string;
      victim?: string;
      opponent?: string;
      count?: number;
      ult?: string;
      phase?: number;
      className?: string;
      item?: string;
      location?: string;
      weaponName?: string;
      intention?: string;
    }
  ): PreloadedLine | null {
    const name = vars.name ?? 'Cao thủ';
    const killer = vars.killer ?? 'Cao thủ';
    const victim = vars.victim ?? 'đối thủ';
    const opp = vars.opponent;
    const cls = vars.className ?? 'Võ hiệp';
    const loc = vars.location ?? 'trên chiến trường';
    const wName = vars.weaponName ?? 'vũ khí mới';
    const count = vars.count ?? 2;

    switch (type) {
      case 'match_start':
        return this.pickFromBank('match_start');
      case 'multi_dodge':
        return this.pickFromBank('multi_dodge');
      case 'clutch_parry':
        return this.pickFromBank('clutch_parry');
      case 'bush_chase':
        return this.pickFromBank('bush_chase');
      case 'parry_reflect':
        return this.pickFromBank('parry_reflect');
      case 'kill_ambush':
        return this.pickFromBank('kill_ambush');
      case 'ultimate':
        return this.pickFromBank('ultimate');
      case 'loot_epic':
        return this.pickFromBank('loot_epic');
      case 'storm':
        return this.pickFromBank('storm');
      case 'weapon_swap':
        return {
          tag: 'ĐỔI VŨ KHÍ',
          text: `${name} vừa đổi chớp nhoáng sang ${wName} ngay ${loc} quá mượt mà!`,
        };
      case 'ambient_action':
        if (opp) {
          return {
            tag: 'GIAO TRANH',
            text: `${name} đang so chiêu cực gắt cùng ${opp} ngay ${loc}!`,
          };
        }
        return {
          tag: 'TƯỜNG THUẬT',
          text: `${name} đang ${vars.intention?.toLowerCase() ?? 'di chuyển chiến thuật'} ${loc}!`,
        };
      case 'switch_focus':
        return {
          tag: 'CHUYỂN GÓC NHÌN',
          text: `Đang theo sát ${name} hệ phái ${cls} đang có mặt ${loc}!`,
        };
      case 'kill_streak':
        return {
          tag: `CHUỖI ${count} MẠNG`,
          text: `${killer} đang quá bay ${loc} với ${count} mạng hạ gục liên tiếp!`,
        };
      case 'followed_killed':
        return {
          tag: 'ĐỔI NGÔI',
          text: `${victim} đã gục ngã ${loc} chuyển ngay camera sang ${killer}!`,
        };
      case 'winner':
        return {
          tag: 'TOP 1 VÕ LÂM',
          text: `Chúc mừng ${name} vô địch Top 1 ${loc} với ${count} mạng hạ gục cực cháy!`,
        };
      default:
        return null;
    }
  }
}

export const tiktokCaster = new ZeroLatencyNeuralCaster();
