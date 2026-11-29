/**
 * Camera-Locked Funny Vietnamese TikTok AI Caster (v6.2)
 * Powered 100% by Neural Female Voice (vi-VN-HoaiMyNeural) via /api/tts + Audio Blob Cache.
 * ZERO window.speechSynthesis!
 */
export type CasterEventType =
  | 'match_start'
  | 'switch_focus'
  | 'loot_epic'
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

class NeuralTikTokCaster {
  public voiceEnabled = false;
  public subtitleEnabled = true;

  private lastSpokenAt = 0;
  private seq = 1;
  private currentSubtitle: CasterSubtitle | null = null;
  private onSubtitleChange?: (sub: CasterSubtitle | null) => void;

  // Managed HTMLAudioElement + In-Memory Audio Blob URL Cache
  private currentAudio: HTMLAudioElement | null = null;
  private abortController: AbortController | null = null;
  private audioCache: Map<string, string> = new Map();

  public setCallback(cb: (sub: CasterSubtitle | null) => void): void {
    this.onSubtitleChange = cb;
  }

  public setVoiceEnabled(enabled: boolean): void {
    this.voiceEnabled = enabled;
    if (!enabled) {
      this.stopCurrentAudio();
    }
  }

  public stopCurrentAudio(): void {
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
    if (this.currentAudio) {
      this.currentAudio.pause();
      this.currentAudio.currentTime = 0;
      this.currentAudio = null;
    }
  }

  public reset(): void {
    this.stopCurrentAudio();
    this.lastSpokenAt = 0;
    this.currentSubtitle = null;
    this.onSubtitleChange?.(null);
  }

  /**
   * Immediately interrupts any ongoing line and introduces the newly followed character.
   */
  public interruptAndTrigger(
    type: CasterEventType,
    vars: {
      name?: string;
      killer?: string;
      victim?: string;
      count?: number;
      ult?: string;
      phase?: number;
      className?: string;
      item?: string;
    }
  ): void {
    this.stopCurrentAudio();
    this.lastSpokenAt = 0;
    this.trigger(type, vars, true);
  }

  public trigger(
    type: CasterEventType,
    vars: {
      name?: string;
      killer?: string;
      victim?: string;
      count?: number;
      ult?: string;
      phase?: number;
      className?: string;
      item?: string;
    },
    force = false
  ): void {
    if (!this.subtitleEnabled && !this.voiceEnabled) return;

    const now = performance.now();
    // 6.2s pacing between lines unless forced (e.g. switching camera focus or victory)
    if (!force && now - this.lastSpokenAt < 6200) return;

    const line = this.pickLine(type, vars);
    if (!line) return;

    this.lastSpokenAt = now;
    const sub: CasterSubtitle = {
      id: this.seq++,
      text: line.text,
      tag: line.tag,
      timestamp: Date.now(),
    };
    this.currentSubtitle = sub;
    this.onSubtitleChange?.(sub);

    if (this.voiceEnabled) {
      this.playNeuralVoice(line.text);
    }
  }

  private async playNeuralVoice(text: string): Promise<void> {
    this.stopCurrentAudio();

    try {
      let blobUrl = this.audioCache.get(text);

      if (!blobUrl) {
        const controller = new AbortController();
        this.abortController = controller;

        const resp = await fetch(`/api/tts?text=${encodeURIComponent(text)}`, {
          signal: controller.signal,
        });
        if (!resp.ok) return;

        const blob = await resp.blob();
        if (controller.signal.aborted) return;

        blobUrl = URL.createObjectURL(blob);
        // Keep cache bounded at 45 clips
        if (this.audioCache.size >= 45) {
          const oldestKey = this.audioCache.keys().next().value;
          if (oldestKey) {
            const oldUrl = this.audioCache.get(oldestKey);
            if (oldUrl) URL.revokeObjectURL(oldUrl);
            this.audioCache.delete(oldestKey);
          }
        }
        this.audioCache.set(text, blobUrl);
      }

      const audio = new Audio(blobUrl);
      audio.volume = 0.92;
      this.currentAudio = audio;
      await audio.play().catch(() => {
        // Mobile autoplay policy may wait for next user tap
      });
    } catch {
      // Aborted or network unavailable
    }
  }

  public getCurrentSubtitle(): CasterSubtitle | null {
    if (this.currentSubtitle && Date.now() - this.currentSubtitle.timestamp > 5800) {
      return null;
    }
    return this.currentSubtitle;
  }

  private pickLine(
    type: CasterEventType,
    v: {
      name?: string;
      killer?: string;
      victim?: string;
      count?: number;
      ult?: string;
      phase?: number;
      className?: string;
      item?: string;
    }
  ): { tag: string; text: string } | null {
    const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

    if (type === 'match_start') {
      return {
        tag: 'KHAI CUỘC',
        text: '60 chiến thần đã đổ bộ xuống đại bản đồ 8000 mét vuông! Cùng theo chân các cao thủ đi loot đồ và săn bí kíp nhé!',
      };
    }

    if (type === 'switch_focus') {
      const n = v.name ?? 'game thủ';
      const cls = v.className ?? 'cao thủ';
      return {
        tag: 'GÓC MÁY MỚI',
        text: pick([
          `Chuyển góc máy sang ${n} hệ ${cls}, nhìn bước chạy là biết sắp có biến căng rồi đây!`,
          `Đang soi kèo thanh niên ${n} cầm ${cls}, cùng xem pha xử lý tiếp theo có uy tín không nhé!`,
        ]),
      };
    }

    if (type === 'loot_epic') {
      const n = v.name ?? 'game thủ';
      const item = v.item ?? 'đồ xịn';
      return {
        tag: 'NHÂN PHẨM',
        text: pick([
          `Ối giời ơi nhân phẩm vô cực! ${n} vừa vớ ngay ${item}, pha này ai đụng vào là bốc hơi!`,
          `${n} húp trọn ${item} cực thơm, đúng kiểu con cưng nhà phát hành rồi anh em ơi!`,
        ]),
      };
    }

    if (type === 'bush_chase') {
      const n = v.name ?? 'game thủ';
      return {
        tag: 'CHÉM BỤI',
        text: pick([
          `Định núp bụi thoát thân à? ${n} nhớ dai lắm, lao thẳng vào bụi chém mò lôi cổ đối thủ ra đấm tiếp!`,
          `${n} không tin vào phép màu tàng hình, phi thẳng vào bụi cỏ quét chiêu cực gắt!`,
        ]),
      };
    }

    if (type === 'multi_dodge') {
      const n = v.name ?? 'game thủ';
      const c = v.count ?? 2;
      return {
        tag: 'MÚA CỘT',
        text: pick([
          `Ối giời ơi! ${n} múa Né Chuẩn ${c} phát liên hoàn reset hồi chiêu, đối thủ cay lắm rồi!`,
          `Bản năng vô cực là có thật! ${n} lướt bóng mờ né ${c} chiêu liên tiếp không sứt mẻ miếng nào!`,
        ]),
      };
    }

    if (type === 'clutch_parry') {
      const n = v.name ?? 'game thủ';
      return {
        tag: 'LẬT KÈO',
        text: pick([
          `Còn đúng một giọt máu mà ${n} vẫn căn Parry chuẩn từng mili giây, lật kèo đi vào lòng đất!`,
          `Máu chấm đỏ vẫn không hề nao núng, ${n} phản đòn cực cháy khiến đối thủ choáng váng!`,
        ]),
      };
    }

    if (type === 'parry_reflect') {
      const n = v.name ?? 'game thủ';
      return {
        tag: 'PHẢN ĐẠN',
        text: pick([
          `${n} gạt ngược mũi tên bay thẳng về mặt xạ thủ, đúng kiểu gậy ông đập lưng ông!`,
          `Pha phản đạn điểm 10 của ${n}! Bắn ai không bắn lại bắn ngay cao thủ Parry!`,
        ]),
      };
    }

    if (type === 'followed_killed') {
      const k = v.killer ?? 'đối thủ';
      const vic = v.victim ?? 'nhân vật';
      return {
        tag: 'ĐỔI NGÔI',
        text: pick([
          `Thôi xong! ${vic} đã bị ${k} tiễn lên bảng đếm số, ta chuyển camera theo chân ${k} luôn nhé!`,
          `${k} kết liễu ${vic} quá gọn gàng! Góc máy lập tức khóa sang kẻ chiến thắng ${k}!`,
        ]),
      };
    }

    if (type === 'kill_ambush') {
      const k = v.killer ?? 'cao thủ';
      const vic = v.victim ?? 'đối thủ';
      return {
        tag: 'HẠ GỤC',
        text: pick([
          `${k} vừa tiễn ${vic} về nơi an nghỉ cực nhanh gọn, cộng thêm một mạng quá uy tín!`,
          `Pha kết liễu không trượt phát nào! ${k} hạ gục ${vic} nhẹ như lông hồng!`,
        ]),
      };
    }

    if (type === 'kill_streak') {
      const k = v.killer ?? 'cao thủ';
      const c = v.count ?? 3;
      return {
        tag: 'CHUỖI HẠ GỤC',
        text: `Báo động đỏ! ${k} đã gom ${c} mạng hạ gục rồi, ai gặp thanh niên này tốt nhất quay xe gấp!`,
      };
    }

    if (type === 'ultimate') {
      const n = v.name ?? 'game thủ';
      const u = v.ult ?? 'Chiêu Cuối';
      return {
        tag: 'CHIÊU CUỐI',
        text: pick([
          `Bật mode hủy diệt! ${n} vừa tung ${u} sáng rực cả bầu trời, chạy ngay đi mấy cháu ơi!`,
          `${n} xả tuyệt kỹ ${u} cực mãn nhãn! Đứng gần pha này chỉ có nước niệm chú về thành!`,
        ]),
      };
    }

    if (type === 'storm') {
      const p = v.phase ?? 2;
      return {
        tag: 'VÒNG BO',
        text: `Vòng bo số ${p} đang ép vào Lôi Đài Bát Quái, các anh tài chuẩn bị ra giữa sân đấm nhau!`,
      };
    }

    if (type === 'winner') {
      const n = v.name ?? 'nhà vô địch';
      const c = v.count ?? 1;
      return {
        tag: 'TOP 1 VÔ ĐỊCH',
        text: `Chúc mừng ${n} chính thức húp trọn Top 1 trên 60 cao thủ với ${c} mạng hạ gục, quá đẳng cấp!`,
      };
    }

    return null;
  }
}

export const tiktokCaster = new NeuralTikTokCaster();
