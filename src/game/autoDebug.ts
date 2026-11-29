export interface DebugErrorEntry {
  id: number;
  time: string;
  kind: 'js' | 'promise' | 'console' | 'asset' | 'freeze' | 'recovery';
  message: string;
  source?: string;
  stack?: string;
}

export interface AutoDebugSnapshot {
  fps: number;
  frameMs: number;
  drawCalls: number;
  heapMb: number;
  autoDegraded: boolean;
  errors: DebugErrorEntry[];
  lastPhase: string;
}

class AutoDebugSuite {
  private errors: DebugErrorEntry[] = [];
  private seq = 1;
  private fps = 60;
  private frameMs = 16;
  private drawCalls = 0;
  private heapMb = 0;
  private autoDegraded = false;
  private lowFpsMs = 0;
  private lastPhase = 'init';
  private listeners = new Set<() => void>();
  private degradeCallbacks = new Set<() => void>();
  private installed = false;
  private bootAt = typeof performance !== 'undefined' ? performance.now() : 0;

  public install(): void {
    if (this.installed || typeof window === 'undefined') return;
    this.installed = true;

    window.addEventListener('error', (ev) => {
      if (ev.target && (ev.target as HTMLElement).tagName) {
        const el = ev.target as HTMLImageElement | HTMLScriptElement;
        const src = el.src || (ev.target as HTMLLinkElement).href || 'resource';
        this.pushError('asset', `Lỗi tải tài nguyên: ${src}`, src);
        return;
      }
      this.pushError(
        'js',
        ev.message || 'Unknown JS Error',
        `${ev.filename || 'unknown'}:${ev.lineno || 0}:${ev.colno || 0}`,
        ev.error?.stack
      );
    }, true);

    window.addEventListener('unhandledrejection', (ev) => {
      const reason = ev.reason;
      const msg = reason instanceof Error ? reason.message : String(reason);
      const stack = reason instanceof Error ? reason.stack : undefined;
      this.pushError('promise', `Unhandled Promise: ${msg}`, undefined, stack);
    });

    const origConsoleError = console.error.bind(console);
    console.error = (...args: unknown[]) => {
      origConsoleError(...args);
      const msg = args
        .map((a) => (a instanceof Error ? a.message : typeof a === 'string' ? a : JSON.stringify(a)))
        .join(' ');
      // Ignore duplicate React/Three noisy info if empty
      if (msg.trim()) {
        this.pushError('console', msg.slice(0, 320));
      }
    };

    (window as unknown as Record<string, unknown>).__SHADOW_DEBUG__ = this;
  }

  public onDegrade(cb: () => void): () => void {
    this.degradeCallbacks.add(cb);
    return () => this.degradeCallbacks.delete(cb);
  }

  public subscribe(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private notify(): void {
    for (const cb of this.listeners) cb();
  }

  public pushError(
    kind: DebugErrorEntry['kind'],
    message: string,
    source?: string,
    stack?: string
  ): void {
    const time = new Date().toLocaleTimeString('vi-VN', { hour12: false });
    // Avoid flooding identical consecutive messages
    const last = this.errors[0];
    if (last && last.message === message && last.kind === kind) return;

    this.errors.unshift({
      id: this.seq++,
      time,
      kind,
      message,
      source,
      stack,
    });
    if (this.errors.length > 40) this.errors.pop();
    this.notify();
  }

  public recordAssetError(url: string, detail: string): void {
    this.pushError('asset', `Asset Error [${url}]: ${detail}`, url);
  }

  public recordFrame(rawFrameMs: number, drawCalls: number, phase: string): void {
    this.lastPhase = phase;
    this.frameMs = Math.round(rawFrameMs);
    this.drawCalls = drawCalls;

    const instFps = rawFrameMs > 0 ? Math.min(120, Math.round(1000 / rawFrameMs)) : 60;
    this.fps = Math.round(this.fps * 0.85 + instFps * 0.15);

    if (rawFrameMs > 150 && performance.now() - this.bootAt > 4000) {
      this.pushError('freeze', `Freeze ${Math.round(rawFrameMs)}ms tại [${phase}]`);
    }

    const perf = performance as unknown as { memory?: { usedJSHeapSize: number } };
    if (perf.memory) {
      this.heapMb = Math.round(perf.memory.usedJSHeapSize / (1024 * 1024));
    }

    // Auto-Degrade if FPS < 25 for 3 consecutive seconds
    if (!this.autoDegraded) {
      if (this.fps < 25) {
        this.lowFpsMs += Math.min(rawFrameMs, 250);
        if (this.lowFpsMs >= 3000) {
          this.autoDegraded = true;
          this.pushError(
            'recovery',
            'FPS < 25 trong 3s: Tự động tắt bóng đổ & hạ PixelRatio = 1.0 để cứu mượt!'
          );
          for (const cb of this.degradeCallbacks) cb();
        }
      } else {
        this.lowFpsMs = Math.max(0, this.lowFpsMs - rawFrameMs * 0.5);
      }
    }

    this.notify();
  }

  public getSnapshot(): AutoDebugSnapshot {
    return {
      fps: this.fps,
      frameMs: this.frameMs,
      drawCalls: this.drawCalls,
      heapMb: this.heapMb,
      autoDegraded: this.autoDegraded,
      errors: [...this.errors],
      lastPhase: this.lastPhase,
    };
  }

  public buildFullReport(): string {
    const snap = this.getSnapshot();
    const lines = [
      `=== SHADOWROYALE 60 AI — AUTO DEBUG REPORT ===`,
      `Time: ${new Date().toISOString()}`,
      `UserAgent: ${typeof navigator !== 'undefined' ? navigator.userAgent : 'N/A'}`,
      `FPS: ${snap.fps} | FrameTime: ${snap.frameMs}ms | DrawCalls: ${snap.drawCalls} | JS Heap: ${snap.heapMb}MB`,
      `AutoDegraded: ${snap.autoDegraded} | LastPhase: ${snap.lastPhase}`,
      `Total Logged Events: ${snap.errors.length}`,
      `----------------------------------------`,
      ...snap.errors.map(
        (e) =>
          `[${e.time}] [${e.kind.toUpperCase()}] ${e.message}${e.source ? ` (${e.source})` : ''}${
            e.stack ? `\n  ${e.stack.split('\n').slice(0, 3).join(' | ')}` : ''
          }`
      ),
    ];
    return lines.join('\n');
  }
}

export const autoDebug = new AutoDebugSuite();
