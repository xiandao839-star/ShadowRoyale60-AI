/**
 * Funny Vietnamese TikTok / Livestream AI Caster (BLV Hài Hước)
 * Uses window.speechSynthesis (vi-VN) + live subtitle feed with 6.5-8s pacing.
 */
export type CasterEventType =
  | 'match_start'
  | 'multi_dodge'
  | 'clutch_parry'
  | 'parry_reflect'
  | 'kill_ambush'
  | 'kill_streak'
  | 'ultimate'
  | 'storm'
  | 'winner';

export interface CasterSubtitle {
  id: number;
  text: string;
  tag: string;
  timestamp: number;
}

class TikTokCaster {
  public voiceEnabled = false;
  public subtitleEnabled = true;
  private lastSpokenAt = 0;
  private seq = 1;
  private currentSubtitle: CasterSubtitle | null = null;
  private onSubtitleChange?: (sub: CasterSubtitle | null) => void;

  public setCallback(cb: (sub: CasterSubtitle | null) => void): void {
    this.onSubtitleChange = cb;
  }

  public setVoiceEnabled(enabled: boolean): void {
    this.voiceEnabled = enabled;
    if (!enabled && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  public reset(): void {
    this.lastSpokenAt = 0;
    this.currentSubtitle = null;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    this.onSubtitleChange?.(null);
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
    },
    force = false
  ): void {
    if (!this.subtitleEnabled && !this.voiceEnabled) return;

    const now = performance.now();
    // Enforce 6.5s - 8s gap so the caster never overlaps sentences
    const minGap = 6800;
    if (!force && now - this.lastSpokenAt < minGap) return;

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

    if (this.voiceEnabled && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(line.text);
        utter.lang = 'vi-VN';
        utter.rate = 1.12;
        utter.pitch = 1.05;
        utter.volume = 0.85;
        const voices = window.speechSynthesis.getVoices();
        const viVoice = voices.find((v) => v.lang.toLowerCase().includes('vi'));
        if (viVoice) utter.voice = viVoice;
        window.speechSynthesis.speak(utter);
      } catch {
        // Ignore TTS errors on restricted browsers
      }
    }
  }

  public getCurrentSubtitle(): CasterSubtitle | null {
    if (this.currentSubtitle && Date.now() - this.currentSubtitle.timestamp > 6200) {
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
    }
  ): { tag: string; text: string } | null {
    const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

    if (type === 'match_start') {
      return {
        tag: 'KHAI CUỘC',
        text: pick([
          'Chào mừng 60 cao thủ tới bản đồ 8000 mét vuông! Phút đầu đi nhặt đồ lấy bí kíp trước nha mấy anh em!',
          '60 chiến thần đã nhảy dù xuống Cổ Trấn và Rừng Trúc! Ai loot được rương đỏ trước là auto làm bố!',
        ]),
      };
    }

    if (type === 'multi_dodge') {
      const n = v.name ?? 'game thủ';
      const c = v.count ?? 2;
      return {
        tag: 'MÚA CỘT',
        text: pick([
          `Ối giời ơi! Pha múa cột né ${c} chiêu liên tiếp của ${n}, đối thủ cay đỏ dái rồi!`,
          `Trời đất ơi ${n} bật bản năng vô cực né ${c} phát liên hoàn không mất giọt máu nào, out trình thực sự!`,
          `Nhìn ${n} lướt né ${c} đòn liên tiếp mà tôi chóng mặt giùm đối thủ luôn á mấy ông ơi!`,
        ]),
      };
    }

    if (type === 'clutch_parry') {
      const n = v.name ?? 'game thủ';
      return {
        tag: 'LẬT KÈO',
        text: pick([
          `Thanh niên ${n} còn đúng 1 giọt máu vẫn lật kèo Parry thành công, đúng là con cưng của nhà phát hành!`,
          `Không thể tin nổi! ${n} máu chấm đỏ vẫn căn Parry chuẩn từng mili giây, pha này lên top trending TikTok chắc luôn!`,
        ]),
      };
    }

    if (type === 'parry_reflect') {
      const n = v.name ?? 'game thủ';
      return {
        tag: 'PHẢN ĐẠN',
        text: pick([
          `${n} vừa chém bay ngược mũi tên trả lại tận mồm xạ thủ, đúng kiểu gậy ông đập lưng ông!`,
          `Bắn ai không bắn lại bắn ${n}, bị gạt tên bay ngược lại đau điếng luôn kìa!`,
        ]),
      };
    }

    if (type === 'kill_ambush') {
      const k = v.killer ?? 'cao thủ';
      const vic = v.victim ?? 'nạn nhân';
      return {
        tag: 'HẠ GỤC',
        text: pick([
          `Đang loay hoay nhặt đồ thì bị ${k} đánh lén sau lưng, pha này thì chịu chết rồi ${vic} ơi!`,
          `${k} tiễn ${vic} lên bảng đếm số nhẹ như lông hồng, chia buồn cùng gia quyến nhé!`,
          `${vic} vừa kịp mở mắt ra đã thấy ${k} đứng trước mặt, thế là hết nước chấm!`,
        ]),
      };
    }

    if (type === 'kill_streak') {
      const k = v.killer ?? 'cao thủ';
      const c = v.count ?? 3;
      return {
        tag: 'CHUỖI HẠ GỤC',
        text: pick([
          `Báo động đỏ! ${k} đã gom ${c} mạng rồi, ai đó làm ơn ra cản thanh niên này lại giùm cái!`,
          `${k} đang bật chế độ đồ sát với ${c} kill, cả bản đồ nhìn thấy là phải quay xe gấp!`,
        ]),
      };
    }

    if (type === 'ultimate') {
      const n = v.name ?? 'game thủ';
      const u = v.ult ?? 'Chiêu Cuối';
      return {
        tag: 'CHIÊU CUỐI',
        text: pick([
          `Bật mode hủy diệt! ${n} vừa tung ${u} sáng rực cả góc trời, chạy ngay đi mấy cháu ơi!`,
          `Ối dồi ôi ${n} xả ${u} rồi! Ai đứng gần pha này chỉ có nước niệm chú về thành!`,
        ]),
      };
    }

    if (type === 'storm') {
      const p = v.phase ?? 2;
      return {
        tag: 'VÒNG BO',
        text: pick([
          `Vòng bo số ${p} thu rồi, các anh tài chuẩn bị ra giữa sân đấm nhau không trượt phát nào!`,
          `Bo ${p} đang ép vào Lôi Đài Bát Quái rồi anh em ơi, núp bụi hết thời rồi nha!`,
        ]),
      };
    }

    if (type === 'winner') {
      const n = v.name ?? 'nhà vô địch';
      const c = v.count ?? 1;
      return {
        tag: 'TOP 1 VÔ ĐỊCH',
        text: `Chúc mừng ${n} chính thức húp trọn Top 1 trên 60 cao thủ với ${c} mạng hạ gục, quá tín luôn anh em ơi!`,
      };
    }

    return null;
  }
}

export const tiktokCaster = new TikTokCaster();
