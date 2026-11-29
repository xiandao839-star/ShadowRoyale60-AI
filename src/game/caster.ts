/**
 * Camera-Locked Hilarious Vietnamese Streamer AI Caster (v9.0)
 * - 100% Neural Female Voice (vi-VN-HoaiMyNeural) via /api/tts
 * - Preloads 25 core phrases into RAM Blob URLs on startup (0ms latency!)
 * - Downloads 100% MP3 BEFORE displaying subtitle & playing for dynamic lines (ZERO stutter!)
 * - Single Audio Channel with smooth 120ms fade-out on interruption
 * - ZERO window.speechSynthesis!
 */
export type CasterEventType =
  | 'match_start'
  | 'switch_focus'
  | 'loot_epic'
  | 'loot_unarmed'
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

const PRELOADED_BANK: Record<
  | 'match_start'
  | 'multi_dodge'
  | 'clutch_parry'
  | 'bush_chase'
  | 'parry_reflect'
  | 'kill_ambush'
  | 'ultimate'
  | 'loot_epic'
  | 'storm',
  PreloadedLine[]
> = {
  match_start: [
    { tag: 'KHAI CUỘC', text: 'Sáu mươi con người tay trắng rải khắp bản đồ rồi anh em ơi cùng soi ai hôi của nhanh nhất nhé!' },
    { tag: 'KHAI CUỘC', text: 'Trận chiến sinh tồn bắt đầu rồi vuốt màn hình đi soi từng nhà xem ai vớ được hàng nóng nào!' },
  ],
  multi_dodge: [
    { tag: 'MÚA NÉ', text: 'Ối giời ơi né kiểu gì mà dẻo như kẹo kéo thế này đối thủ chém hụt chắc cay đỏ cả mắt!' },
    { tag: 'MÚA NÉ', text: 'Bật Parry liên hoàn không trượt một nhịp nào đúng kiểu bật hack phản xạ luôn anh em ạ!' },
    { tag: 'MÚA NÉ', text: 'Né chuẩn reset hồi chiêu liên tục nhìn hoa cả mắt đúng là cao thủ võ lâm!' },
  ],
  clutch_parry: [
    { tag: 'LẬT KÈO', text: 'Còn đúng cái nịt mà vẫn bật Parry phản công lật kèo được đúng là con cưng của nhà phát hành!' },
    { tag: 'LẬT KÈO', text: 'Một chấm máu mong manh như sợi chỉ mà vẫn đỡ đòn cứu mạng đỉnh của chóp luôn!' },
    { tag: 'LẬT KÈO', text: 'Tưởng lên bảng đếm số rồi ai ngờ lật ngược thế cờ không thể tin nổi!' },
  ],
  bush_chase: [
    { tag: 'LÙA BỤI CỎ', text: 'Tưởng chui vào bụi cỏ là thoát à ăn ngay một đường kiếm bổ thẳng vào bụi cho chừa!' },
    { tag: 'LÙA BỤI CỎ', text: 'Núp lùm không ăn thua đâu cao thủ lao thẳng vào bụi quét sạch sẽ luôn!' },
    { tag: 'LÙA BỤI CỎ', text: 'Lôi đầu kẻ địch ra khỏi bụi cỏ quá gắt luôn anh em ơi!' },
  ],
  parry_reflect: [
    { tag: 'PHẢN ĐẠN', text: 'Gậy ông đập lưng ông chém bật ngược mũi tên vào mặt đối thủ quá mãn nhãn!' },
    { tag: 'PHẢN ĐẠN', text: 'Bắn trộm từ xa mà gặp cao thủ Parry thì chỉ có nước khóc thét thôi bạn ơi!' },
    { tag: 'PHẢN ĐẠN', text: 'Pha phản đạn chuẩn từng tích tắc khiến đối thủ đứng hình mất năm giây!' },
  ],
  kill_ambush: [
    { tag: 'HẠ GỤC', text: 'Xong phim luôn tiễn đối thủ lên bảng đếm số một cách không thể gọn gàng hơn!' },
    { tag: 'HẠ GỤC', text: 'Combo đẹp như trong phim chưởng hạ gục đối thủ trong chớp mắt!' },
    { tag: 'HẠ GỤC', text: 'Quá nhanh quá nguy hiểm đối thủ chưa kịp bấm nút né đã bay màu!' },
  ],
  ultimate: [
    { tag: 'TUYỆT KỸ', text: 'Ánh sáng rực trời chiêu cuối bí kíp đã được kích hoạt cháy máy rồi anh em ơi!' },
    { tag: 'TUYỆT KỸ', text: 'Bung tuyệt kỹ hủy diệt cả một góc bản đồ đẹp hơn cả phim tiên hiệp!' },
    { tag: 'TUYỆT KỸ', text: 'Chiêu cuối bùng nổ sát thương cực khủng ai đứng gần là xác định bay màu!' },
  ],
  loot_epic: [
    { tag: 'HÔI ĐỒ XỊN', text: 'Đập vỡ rương vớ ngay được hàng cực phẩm sáng choang pha này khối ông chuẩn bị khóc thét!' },
    { tag: 'BÍ KÍP', text: 'Nhặt được bí kíp xịn sò rồi từ giờ ai dám đụng vào là ăn đủ!' },
    { tag: 'ĐỒ THẦN', text: 'Trang bị lấp lánh hào quang sức mạnh tăng vọt chuẩn bị làm trùm bản đồ!' },
  ],
  storm: [
    { tag: 'VÒNG BO', text: 'Vòng bo thu hẹp lệch tâm rồi anh em ơi chạy qua cầu nhanh không là cháy hết mông!' },
    { tag: 'VÒNG BO', text: 'Không còn chỗ trốn nữa rồi tất cả dồn về vòng bo cuối quyết chiến một mất một còn!' },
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

  private currentAudio: HTMLAudioElement | null = null;
  private fadeTimer: ReturnType<typeof setInterval> | null = null;
  private audioCache: Map<string, string> = new Map();
  private inflightFetches: Map<string, Promise<string | null>> = new Map();
  private preloadStarted = false;

  constructor() {
    if (typeof window !== 'undefined') {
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
      void this.fadeOutAndStop();
    }
  }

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
        await this.fetchAudioBlobUrl(allTexts[idx]);
      }
    };

    for (let w = 0; w < 3; w++) {
      worker().catch(() => {});
    }
  }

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
      prevWeaponName?: string;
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
      prevWeaponName?: string;
      intention?: string;
    },
    force = false
  ): void {
    if (!this.subtitleEnabled && !this.voiceEnabled) return;

    const now = performance.now();
    if (!force && (this.isPlayingAudio || now - this.lastSpokenAt < 4500)) return;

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
      prevWeaponName?: string;
      intention?: string;
    }
  ): PreloadedLine | null {
    const name = vars.name ?? 'Cao thủ';
    const killer = vars.killer ?? 'Cao thủ';
    const victim = vars.victim ?? 'đối thủ';
    const opp = vars.opponent;
    const loc = vars.location ?? 'trên bản đồ';
    const wName = vars.weaponName ?? 'hàng nóng';
    const prevW = vars.prevWeaponName ?? 'vũ khí cũ';
    const count = vars.count ?? 2;

    switch (type) {
      case 'match_start':
        return this.pickFromBank('match_start');
      case 'multi_dodge':
        if (opp) {
          return {
            tag: 'MÚA NÉ',
            text: `Ối giời ơi né kiểu gì mà dẻo như kẹo kéo thế ${name} ơi! ${opp} chém hụt liên tiếp chắc đang cay đỏ cả mắt!`,
          };
        }
        return this.pickFromBank('multi_dodge');
      case 'clutch_parry':
        return {
          tag: 'LẬT KÈO',
          text: `Còn đúng cái nịt mà ${name} vẫn bật Parry phản công cực gắt đúng là con cưng của nhà phát hành!`,
        };
      case 'bush_chase':
        return this.pickFromBank('bush_chase');
      case 'parry_reflect':
        return this.pickFromBank('parry_reflect');
      case 'kill_ambush':
        return {
          tag: 'HẠ GỤC',
          text: `Còn đúng cái nịt mà ${killer} vẫn tiễn ${victim} lên bảng đếm số ngay ${loc} quá khét!`,
        };
      case 'ultimate':
        return this.pickFromBank('ultimate');
      case 'loot_epic':
        return {
          tag: 'HÔI ĐỒ XỊN',
          text: `${name} vừa đập vỡ rương vớ ngay được ${vars.item ?? 'cây hàng sáng choang'} pha này khối ông chuẩn bị khóc thét!`,
        };
      case 'loot_unarmed':
        return {
          tag: 'CHẠY HÔI CỦA',
          text: `Nhìn thanh niên ${name} cắm đầu chạy đi hôi của ${loc} kìa chưa có cây hàng nào mà chạy nhanh hơn cả chó đuổi!`,
        };
      case 'storm':
        return this.pickFromBank('storm');
      case 'weapon_swap':
        return {
          tag: 'ĐỔI VŨ KHÍ',
          text: `Đổi từ ${prevW} sang ${wName} nhanh như người yêu cũ trở mặt! ${name} xả combo không cho đối thủ kịp thở luôn!`,
        };
      case 'ambient_action':
        if (opp) {
          return {
            tag: 'CHẠM TRÁN',
            text: `Á à ${name} với ${opp} chạm mặt nhau ${loc} rồi! Không nói nhiều rút hàng ra phang luôn xem ai mới là trùm khu này!`,
          };
        }
        return {
          tag: 'SOI MAP',
          text: `Nhìn thanh niên ${name} đang ${vars.intention?.toLowerCase() ?? 'đi hôi của'} ${loc} kìa chạy hăng hái thực sự!`,
        };
      case 'switch_focus':
        return {
          tag: 'SOI CAO THỦ',
          text: `Cùng camera ghé qua xem thanh niên ${name} đang làm trò gì ${loc} nhé anh em!`,
        };
      case 'kill_streak':
        return {
          tag: `CHUỖI ${count} MẠNG`,
          text: `${killer} đang gánh cả bản đồ với ${count} mạng hạ gục liên tiếp ${loc} không ai cản nổi!`,
        };
      case 'followed_killed':
        return {
          tag: 'BAY MÀU',
          text: `${victim} đã lên bảng đếm số rồi chuyển ngay camera sang kẻ chiến thắng ${killer}!`,
        };
      case 'winner':
        return {
          tag: 'TOP 1 VÕ LÂM',
          text: `Chúc mừng ${name} vô địch Top 1 ${loc} với ${count} mạng hạ gục đúng là trùm cuối của giải đấu!`,
        };
      default:
        return null;
    }
  }
}

export const tiktokCaster = new ZeroLatencyNeuralCaster();
