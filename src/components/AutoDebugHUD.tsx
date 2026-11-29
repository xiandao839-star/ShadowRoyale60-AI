import React, { useEffect, useState } from 'react';
import { autoDebug, AutoDebugSnapshot } from '../game/autoDebug';

export const AutoDebugHUD: React.FC = () => {
  const [snap, setSnap] = useState<AutoDebugSnapshot>(() => autoDebug.getSnapshot());
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    autoDebug.install();
    let timer = 0;
    const unsub = autoDebug.subscribe(() => {
      if (timer) return;
      timer = window.setTimeout(() => {
        timer = 0;
        const next = autoDebug.getSnapshot();
        setSnap(next);
        // Auto-expand immediately if a critical JS/asset/freeze error is captured
        if (next.errors.some((e) => e.kind === 'js' || e.kind === 'promise' || e.kind === 'asset')) {
          setExpanded(true);
        }
      }, 250);
    });
    return () => {
      unsub();
      if (timer) clearTimeout(timer);
    };
  }, []);

  const hasCritical = snap.errors.some(
    (e) => e.kind === 'js' || e.kind === 'promise' || e.kind === 'asset' || e.kind === 'console'
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(autoDebug.buildFullReport());
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="pointer-events-auto fixed bottom-2 right-2 z-50 flex flex-col items-end gap-1.5 font-mono text-[10px]">
      {expanded && (
        <div className="w-80 sm:w-96 max-h-56 overflow-y-auto rounded-xl border border-slate-700/90 bg-slate-950/92 p-2.5 text-slate-200 shadow-2xl backdrop-blur-md">
          <div className="mb-1.5 flex items-center justify-between border-b border-slate-800 pb-1">
            <span className="font-bold text-amber-300">
              AUTO-DEBUG ({snap.errors.length} events)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                onClick={handleCopy}
                className="rounded bg-sky-600/80 px-2 py-0.5 text-[9px] font-bold text-white hover:bg-sky-500"
              >
                {copied ? 'COPIED!' : 'Copy Full Debug Log'}
              </button>
              <button
                onClick={() => setExpanded(false)}
                className="rounded bg-slate-800 px-1.5 py-0.5 text-[9px] text-slate-300 hover:bg-slate-700"
              >
                Ẩn
              </button>
            </div>
          </div>

          {snap.errors.length === 0 ? (
            <div className="text-emerald-400">Hệ thống sạch lỗi • 0 error / 0 freeze</div>
          ) : (
            <div className="flex flex-col gap-1">
              {snap.errors.slice(0, 12).map((e) => (
                <div
                  key={e.id}
                  className={`rounded px-1.5 py-1 text-[9px] leading-snug ${
                    e.kind === 'recovery'
                      ? 'bg-amber-950/70 text-amber-200'
                      : e.kind === 'freeze'
                      ? 'bg-orange-950/70 text-orange-200'
                      : 'bg-rose-950/80 text-rose-200'
                  }`}
                >
                  <span className="font-bold">[{e.kind.toUpperCase()}]</span> {e.message}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Compact Diagnostic Status Pill */}
      <div className="flex items-center gap-1.5 rounded-lg border border-slate-800/90 bg-slate-950/85 px-2 py-1 text-slate-300 shadow-lg backdrop-blur-md">
        <button
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center gap-1.5 hover:text-white"
          title="Mở bảng Auto-Debug"
        >
          <span
            className={`font-bold ${
              snap.fps >= 45 ? 'text-emerald-400' : snap.fps >= 25 ? 'text-amber-400' : 'text-rose-400'
            }`}
          >
            {snap.fps} FPS
          </span>
          <span className="text-slate-600">•</span>
          <span>{snap.frameMs}ms</span>
          <span className="text-slate-600">•</span>
          <span>{snap.drawCalls} DC</span>
          {snap.heapMb > 0 && (
            <>
              <span className="text-slate-600">•</span>
              <span>{snap.heapMb}MB</span>
            </>
          )}
          {snap.autoDegraded && (
            <span className="rounded bg-amber-500/20 px-1 text-[8px] font-bold text-amber-300">
              ECO
            </span>
          )}
          {snap.errors.length > 0 && (
            <span
              className={`rounded px-1 text-[8px] font-bold ${
                hasCritical ? 'bg-rose-600 text-white' : 'bg-amber-600 text-white'
              }`}
            >
              {snap.errors.length} ERR
            </span>
          )}
        </button>
        <button
          onClick={handleCopy}
          className="rounded bg-slate-800 px-1.5 py-0.5 text-[8px] font-bold text-sky-300 hover:bg-slate-700"
          title="Copy Full Debug Log"
        >
          {copied ? '✓' : 'LOG'}
        </button>
      </div>
    </div>
  );
};
