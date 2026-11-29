import React, { useEffect, useRef, useState } from 'react';
import { AutoDebugHUD } from './components/AutoDebugHUD';
import {
  Eye,
  Gamepad2,
  SkipForward,
  RotateCcw,
  Volume2,
  VolumeX,
  Trophy,
  Flame,
  Crosshair,
  Skull,
  Smartphone,
  Maximize,
  ChevronDown,
  ChevronUp,
  ZoomIn,
  ZoomOut,
  Sparkles,
  Mic,
  MicOff,
} from 'lucide-react';
import { Arena3DEngine } from './game/Arena3D';
import {
  CLASS_CONFIGS,
  MAP_SIZE,
  RARITY_CONFIGS,
  ULTIMATE_CONFIGS,
} from './game/constants';
import { HudSnapshot } from './game/types';
import { soundFX } from './game/sound';
import { CasterSubtitle, tiktokCaster } from './game/caster';

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<Arena3DEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [muted, setMuted] = useState(false);
  const [casterVoice, setCasterVoice] = useState(false);
  const [subtitle, setSubtitle] = useState<CasterSubtitle | null>(null);

  const [showTopKills, setShowTopKills] = useState(false);
  const [isPortraitMobile, setIsPortraitMobile] = useState(false);
  const [dismissPortraitWarn, setDismissPortraitWarn] = useState(false);
  const autoFullscreenDoneRef = useRef(false);

  // Pinch Zoom tracking
  const pinchDistRef = useRef<number | null>(null);
  const pinchStartZoomRef = useRef<number>(0.65);

  // Virtual Joystick (Player Mode only)
  const joyBaseRef = useRef<HTMLDivElement | null>(null);
  const [joyKnob, setJoyKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const joyTouchIdRef = useRef<number | null>(null);

  const requestLandscapeFullscreen = async () => {
    try {
      const el = document.documentElement;
      if (el.requestFullscreen && !document.fullscreenElement) {
        await el.requestFullscreen();
      }
      const orient = screen.orientation as unknown as {
        lock?: (mode: string) => Promise<void>;
      };
      if (orient && typeof orient.lock === 'function') {
        await orient.lock('landscape');
      }
    } catch {
      // Ignore if browser restricts fullscreen/orientation lock
    }
    setDismissPortraitWarn(true);
  };

  useEffect(() => {
    const handleResize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const portrait = h > w && w < 920;
      setIsPortraitMobile(portrait);
      if (!portrait) setDismissPortraitWarn(false);
      sceneRef.current?.handleResize();
    };

    handleResize();
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', () => {
      setTimeout(handleResize, 120);
      setTimeout(handleResize, 350);
    });

    const handleFirstTouch = () => {
      if (autoFullscreenDoneRef.current) return;
      autoFullscreenDoneRef.current = true;
      if ('ontouchstart' in window && !document.fullscreenElement) {
        requestLandscapeFullscreen().catch(() => {});
      }
    };
    window.addEventListener('touchstart', handleFirstTouch, { once: true, passive: true });

    // Subscribe to TikTok Caster subtitles & auto-clear after 6.2s
    tiktokCaster.setCallback((sub) => {
      setSubtitle(sub);
    });
    const subCheck = setInterval(() => {
      setSubtitle((cur) => (cur && Date.now() - cur.timestamp > 6200 ? null : cur));
    }, 800);

    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('touchstart', handleFirstTouch);
      clearInterval(subCheck);
    };
  }, []);

  useEffect(() => {
    if (!mountRef.current) return;
    const engine = new Arena3DEngine(mountRef.current, (snap) => {
      setHud(snap);
    });
    sceneRef.current = engine;

    return () => {
      engine.destroy();
      sceneRef.current = null;
    };
  }, []);

  const toggleCasterVoice = () => {
    const next = !casterVoice;
    setCasterVoice(next);
    tiktokCaster.setVoiceEnabled(next);
  };

  // 2-Finger Pinch-to-Zoom on Canvas
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchDistRef.current = Math.hypot(dx, dy);
      pinchStartZoomRef.current = hud?.zoom ?? 0.92;
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && pinchDistRef.current && sceneRef.current) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const curDist = Math.hypot(dx, dy);
      const scale = curDist / Math.max(10, pinchDistRef.current);
      sceneRef.current.setZoomAbsolute(pinchStartZoomRef.current * scale);
    }
  };

  const handleTouchEnd = () => {
    pinchDistRef.current = null;
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    soundFX.muted = next;
  };

  const handleMinimapClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!sceneRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    sceneRef.current.jumpCameraToWorld(nx * MAP_SIZE, ny * MAP_SIZE);
  };

  // Virtual Joystick Handlers
  const updateJoystickFromClient = (clientX: number, clientY: number) => {
    if (!joyBaseRef.current || !sceneRef.current) return;
    const rect = joyBaseRef.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.42;

    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setJoyKnob({ x: dx, y: dy });
    sceneRef.current.setVirtualJoystick(dx / maxR, dy / maxR);
  };

  const handleJoyPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    joyTouchIdRef.current = e.pointerId;
    updateJoystickFromClient(e.clientX, e.clientY);
  };

  const handleJoyPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyTouchIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    updateJoystickFromClient(e.clientX, e.clientY);
  };

  const handleJoyPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyTouchIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    joyTouchIdRef.current = null;
    setJoyKnob({ x: 0, y: 0 });
    sceneRef.current?.setVirtualJoystick(0, 0);
  };

  const focused = hud?.focused ?? null;
  const focusedClass = focused ? CLASS_CONFIGS[focused.classId] : null;
  const focusedWeaponRarity = focused ? RARITY_CONFIGS[focused.weaponRarity] : null;
  const focusedArmorRarity = focused ? RARITY_CONFIGS[focused.armorRarity] : null;
  const focusedUlt = focused?.ultimateId ? ULTIMATE_CONFIGS[focused.ultimateId] : null;
  const isPlayerMode = hud?.cameraMode === 'player';

  return (
    <div
      className="fixed inset-0 w-screen h-screen overflow-hidden bg-[#070b14] select-none"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      {/* True 100% Fullscreen Phaser 3 Canvas */}
      <div ref={mountRef} className="fixed inset-0 w-screen h-screen" />

      {/* === PORTRAIT ORIENTATION GUARD OVERLAY (MOBILE) === */}
      {isPortraitMobile && !dismissPortraitWarn && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#070b14]/95 p-6 text-center backdrop-blur-md">
          <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-500/40 bg-amber-500/15 text-amber-400 animate-pulse">
            <Smartphone className="h-9 w-9 rotate-90" />
          </div>
          <h2 className="text-lg font-black text-white">
            Xoay Ngang Điện Thoại (Landscape)
          </h2>
          <p className="mt-1.5 max-w-xs text-xs text-slate-400 leading-relaxed">
            ShadowRoyale 60 AI v8.2 — Map 16.000px Cầu-Núi-Sông-Nhà, Đổi 2 Vũ Khí & Vòng Bo Ngẫu Nhiên.
          </p>
          <button
            type="button"
            onClick={requestLandscapeFullscreen}
            className="mt-5 flex items-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 px-5 py-3 text-xs font-black text-slate-950 shadow-lg shadow-amber-500/30 active:scale-95"
          >
            <Maximize className="h-4 w-4" />
            <span>XOAY NGANG & TOÀN MÀN HÌNH</span>
          </button>
          <button
            type="button"
            onClick={() => setDismissPortraitWarn(true)}
            className="mt-3 text-[11px] font-semibold text-slate-500 underline hover:text-slate-300"
          >
            Vẫn xem ở màn hình dọc
          </button>
        </div>
      )}

      {/* === TOP-LEFT: CIRCULAR MINIMAP + ALIVE COUNTER === */}
      {hud && (
        <div className="pointer-events-none fixed top-2 left-2 z-20 flex items-start gap-2">
          <div
            onClick={handleMinimapClick}
            title="Chạm vào điểm nóng giao tranh để lia camera tới xem ngay"
            className="pointer-events-auto relative h-22 w-22 sm:h-28 sm:w-28 cursor-crosshair overflow-hidden rounded-full border-2 border-slate-700/90 bg-slate-950/85 shadow-2xl backdrop-blur-sm"
          >
            {/* River Strip & Biome Tints */}
            <div className="pointer-events-none absolute top-[32%] left-0 w-full h-[8%] bg-cyan-400/35 -rotate-3" />
            <div className="pointer-events-none absolute -top-2 -left-2 h-1/2 w-1/2 rounded-full bg-amber-900/25" />
            <div className="pointer-events-none absolute -bottom-2 -right-2 h-1/2 w-1/2 rounded-full bg-emerald-800/35" />
            <div className="pointer-events-none absolute left-1/2 top-1/2 h-[24%] w-[24%] -translate-x-1/2 -translate-y-1/2 rounded-full border border-amber-500/40 bg-slate-700/40" />

            {/* Multi-Zone Eccentric Shifting Storm Circles (3 Split Zones in Phase 1-2!) */}
            {hud.stormZones.map((z, idx) => (
              <React.Fragment key={idx}>
                <div
                  className="pointer-events-none absolute rounded-full border border-rose-500/90"
                  style={{
                    width: `${((z.radius * 2) / MAP_SIZE) * 100}%`,
                    height: `${((z.radius * 2) / MAP_SIZE) * 100}%`,
                    left: `${z.x * 100}%`,
                    top: `${z.y * 100}%`,
                    transform: 'translate(-50%, -50%)',
                  }}
                />
                <div
                  className="pointer-events-none absolute rounded-full border border-dashed border-amber-300/60"
                  style={{
                    width: `${((z.targetRadius * 2) / MAP_SIZE) * 100}%`,
                    height: `${((z.targetRadius * 2) / MAP_SIZE) * 100}%`,
                    left: `${z.targetX * 100}%`,
                    top: `${z.targetY * 100}%`,
                    transform: 'translate(-50%, -50%)',
                  }}
                />
              </React.Fragment>
            ))}

            {hud.minimapDots.map((dot, idx) => (
              <div
                key={idx}
                className="pointer-events-none absolute rounded-full"
                style={{
                  left: `${dot.x * 100}%`,
                  top: `${dot.y * 100}%`,
                  width: dot.isFocused ? '7px' : '3.5px',
                  height: dot.isFocused ? '7px' : '3.5px',
                  backgroundColor: dot.isPlayer
                    ? '#38bdf8'
                    : dot.isFocused
                    ? '#facc15'
                    : dot.color,
                  boxShadow: dot.isFocused ? '0 0 6px #facc15' : undefined,
                  transform: 'translate(-50%, -50%)',
                  zIndex: dot.isFocused ? 10 : 1,
                }}
              />
            ))}
          </div>

          {/* Slim Alive & Storm Pill */}
          <div className="pointer-events-auto flex items-center gap-2 rounded-xl border border-slate-800/80 bg-slate-950/75 px-2.5 py-1 backdrop-blur-md shadow-lg">
            <div>
              <div className="text-[8px] font-bold uppercase text-slate-400 leading-none">
                Sống sót
              </div>
              <div className="text-sm font-black leading-tight text-emerald-400">
                {hud.aliveCount}
                <span className="text-[10px] text-slate-500">/{hud.totalCount}</span>
              </div>
            </div>
            <div className="h-5 w-px bg-slate-800" />
            <div className="text-[10px] leading-tight">
              <div className="font-bold text-rose-400">Bo #{hud.stormPhase}</div>
              <div className="text-slate-400 font-mono">
                {hud.matchTimeSec < 60 ? (
                  <span className="text-emerald-300 font-bold">Loot {60 - hud.matchTimeSec}s</span>
                ) : (
                  formatTime(hud.matchTimeSec)
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* === TOP-RIGHT: SLIM TOOLBAR + ZOOM +/- + COLLAPSED TOP KILLS + 2-LINE KILL FEED === */}
      {hud && (
        <div className="pointer-events-none fixed top-2 right-2 z-20 flex flex-col items-end gap-1.5">
          <div className="pointer-events-auto flex items-center gap-1 rounded-xl border border-slate-800/80 bg-slate-950/75 p-1 backdrop-blur-md shadow-lg">
            {/* Free Pan vs Auto Action Cam */}
            <button
              type="button"
              onClick={() =>
                sceneRef.current?.setCameraMode(hud.cameraMode === 'auto' ? 'free' : 'auto')
              }
              className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold transition-all active:scale-95 ${
                hud.cameraMode === 'auto'
                  ? 'bg-amber-400 text-slate-950'
                  : hud.cameraMode === 'free'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
              title={
                hud.cameraMode === 'free'
                  ? 'Đang vuốt tự do — Bấm để bật Auto Cam'
                  : 'Auto Action Cam (Vuốt màn hình để mở tự do)'
              }
            >
              <Flame className="h-3.5 w-3.5" />
              <span className="hidden md:inline">
                {hud.cameraMode === 'free' ? 'Tự Do' : 'Auto Cam'}
              </span>
            </button>

            {/* Next Bot */}
            <button
              type="button"
              onClick={() => sceneRef.current?.focusNextBot()}
              className="flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-slate-200 hover:bg-slate-800 active:scale-95"
              title="Theo dõi Bot tiếp theo"
            >
              <SkipForward className="h-3.5 w-3.5 text-sky-400" />
            </button>

            {/* Zoom - / + */}
            <div className="flex items-center rounded-lg bg-slate-900/90 p-0.5">
              <button
                type="button"
                onClick={() => sceneRef.current?.adjustZoom(-0.14)}
                className="flex h-6 w-6 items-center justify-center rounded-md text-slate-300 hover:bg-slate-800 hover:text-white active:scale-90"
                title="Thu nhỏ camera"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => sceneRef.current?.adjustZoom(0.14)}
                className="flex h-6 w-6 items-center justify-center rounded-md text-slate-300 hover:bg-slate-800 hover:text-white active:scale-90"
                title="Phóng to camera"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Speed 1x / 2x / 4x */}
            <div className="flex items-center rounded-lg bg-slate-900/90 p-0.5">
              {([1, 2, 4] as const).map((spd) => (
                <button
                  key={spd}
                  type="button"
                  disabled={isPlayerMode && spd !== 1}
                  onClick={() => sceneRef.current?.setSpeed(spd)}
                  className={`rounded-md px-1.5 py-0.5 text-[10px] font-black ${
                    hud.speedMultiplier === spd
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-slate-400 hover:text-white disabled:opacity-30'
                  }`}
                >
                  {spd}x
                </button>
              ))}
            </div>

            {/* Play / Spectate Toggle */}
            <button
              type="button"
              onClick={() =>
                sceneRef.current?.setCameraMode(isPlayerMode ? 'auto' : 'player')
              }
              className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-black transition-all active:scale-95 ${
                isPlayerMode
                  ? 'bg-sky-500 text-slate-950'
                  : 'bg-indigo-600/90 text-white hover:bg-indigo-500'
              }`}
            >
              {isPlayerMode ? (
                <>
                  <Eye className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Quan sát</span>
                </>
              ) : (
                <>
                  <Gamepad2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Điều khiển</span>
                </>
              )}
            </button>

            {/* Collapsed TOP KILLS Button */}
            <button
              type="button"
              onClick={() => setShowTopKills((v) => !v)}
              className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold transition-all ${
                showTopKills
                  ? 'bg-amber-500/25 text-amber-300 border border-amber-500/40'
                  : 'text-amber-400 hover:bg-slate-800'
              }`}
              title="Bảng xếp hạng Top Kills"
            >
              <Trophy className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Top</span>
              {showTopKills ? (
                <ChevronUp className="h-3 w-3" />
              ) : (
                <ChevronDown className="h-3 w-3" />
              )}
            </button>

            {/* BLV Hài Hước (Voice) Toggle */}
            <button
              type="button"
              onClick={toggleCasterVoice}
              className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold transition-all active:scale-95 ${
                casterVoice
                  ? 'bg-pink-500 text-white shadow-sm shadow-pink-500/40'
                  : 'text-pink-300 hover:bg-slate-800'
              }`}
              title="Bật/Tắt giọng nữ Bình Luận Viên AI Hoài My (Neural vi-VN)"
            >
              {casterVoice ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
              <span className="hidden lg:inline">BLV Hoài My</span>
            </button>

            {/* Mute */}
            <button
              type="button"
              onClick={toggleMute}
              className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-300 hover:bg-slate-800"
              title={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
            >
              {muted ? (
                <VolumeX className="h-3.5 w-3.5 text-rose-400" />
              ) : (
                <Volume2 className="h-3.5 w-3.5 text-emerald-400" />
              )}
            </button>

            {/* Fullscreen */}
            <button
              type="button"
              onClick={requestLandscapeFullscreen}
              className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-300 hover:bg-slate-800"
              title="Toàn màn hình ngang"
            >
              <Maximize className="h-3.5 w-3.5" />
            </button>

            {/* Restart */}
            <button
              type="button"
              onClick={() => sceneRef.current?.resetMatch()}
              className="flex h-7 w-7 items-center justify-center rounded-lg text-rose-400 hover:bg-rose-500/20"
              title="Chơi lại trận mới"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Dropdown TOP KILLS */}
          {showTopKills && (
            <div className="pointer-events-auto w-48 rounded-xl border border-slate-800/90 bg-slate-950/90 p-2 backdrop-blur-md shadow-2xl">
              <div className="mb-1 flex items-center justify-between border-b border-slate-800 pb-1 text-[10px] font-black text-amber-400">
                <span>TOP KILLS</span>
                <span className="text-slate-500 font-normal">Chạm để soi</span>
              </div>
              <div className="space-y-0.5">
                {hud.topKills.map((row, idx) => {
                  const cls = CLASS_CONFIGS[row.classId];
                  return (
                    <button
                      key={row.id}
                      type="button"
                      disabled={!row.alive}
                      onClick={() => {
                        sceneRef.current?.focusBotById(row.id);
                        setShowTopKills(false);
                      }}
                      className={`w-full flex items-center justify-between rounded-md px-1.5 py-0.5 text-left text-[10px] ${
                        row.alive
                          ? 'hover:bg-slate-800 text-slate-200'
                          : 'opacity-40 text-slate-500 line-through'
                      }`}
                    >
                      <div className="flex items-center gap-1 truncate">
                        <span className="text-slate-500 font-bold">{idx + 1}.</span>
                        <span
                          className="h-2 w-2 rounded-full shrink-0"
                          style={{ backgroundColor: cls.hex }}
                        />
                        <span className="font-bold truncate">{row.name}</span>
                      </div>
                      <span className="font-black text-rose-400 shrink-0">
                        {row.kills}K <span className="text-amber-400">{row.parries}P</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Subtle Transparent 2-Line Kill Feed */}
          {!showTopKills && hud.killFeed.length > 0 && (
            <div className="flex flex-col items-end gap-0.5 pr-1">
              {hud.killFeed.slice(0, 2).map((item) => (
                <div
                  key={item.id}
                  className="flex items-center gap-1 text-[10px] font-bold drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] opacity-85"
                >
                  <span
                    style={{
                      color: item.viaStorm ? '#f87171' : CLASS_CONFIGS[item.killerClass].hex,
                    }}
                  >
                    {item.killerName}
                  </span>
                  <Skull className="h-2.5 w-2.5 text-rose-400" />
                  <span className="text-slate-300">{item.victimName}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* === PLAYER MODE ONLY: VIRTUAL JOYSTICK & SKILL BUTTONS === */}
      {isPlayerMode && focused && focusedClass && (
        <>
          <div className="fixed bottom-16 left-4 z-30">
            <div
              ref={joyBaseRef}
              onPointerDown={handleJoyPointerDown}
              onPointerMove={handleJoyPointerMove}
              onPointerUp={handleJoyPointerUp}
              onPointerCancel={handleJoyPointerUp}
              className="relative h-26 w-26 touch-none rounded-full border-2 border-slate-500/40 bg-slate-950/45 backdrop-blur-sm flex items-center justify-center"
            >
              <div
                className="h-11 w-11 rounded-full bg-sky-400/80 border-2 border-white/70 shadow-lg"
                style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }}
              />
            </div>
          </div>

          <div className="fixed bottom-16 right-4 z-30 flex flex-col items-end gap-2">
            {/* Top row: Swap Weapon, Ultimate, Escape Q, Heal R, Parry E */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  sceneRef.current?.playerAction('swap');
                }}
                disabled={!focused.weapons[1]}
                className="flex h-11 w-11 flex-col items-center justify-center rounded-full border-2 border-cyan-400/80 bg-cyan-950/75 text-[8px] font-black text-cyan-200 active:scale-90 disabled:opacity-35 backdrop-blur-sm"
              >
                <span>ĐỔI VK</span>
                <span className="text-[7px] text-cyan-300">TAB</span>
              </button>
              {focusedUlt && (
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    sceneRef.current?.playerAction('ultimate');
                  }}
                  disabled={focused.ultimateCd > 0.1}
                  className="flex h-12 w-12 flex-col items-center justify-center rounded-full border-2 border-yellow-400 bg-yellow-500/30 text-[8px] font-black text-yellow-200 shadow-lg active:scale-90 disabled:opacity-40 backdrop-blur-sm"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>
                    {focused.ultimateCd > 0.1 ? `${focused.ultimateCd.toFixed(0)}s` : 'CUỐI (U)'}
                  </span>
                </button>
              )}
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  sceneRef.current?.playerAction('escape');
                }}
                disabled={focused.escapeCd > 0.1}
                className="flex h-11 w-11 flex-col items-center justify-center rounded-full border border-sky-400/60 bg-sky-950/70 text-[9px] font-black text-sky-200 active:scale-90 disabled:opacity-40 backdrop-blur-sm"
              >
                <span>THOÁT</span>
                <span className="text-[8px] text-sky-400">
                  {focused.escapeCd > 0.1 ? `${focused.escapeCd.toFixed(0)}s` : 'Q'}
                </span>
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  sceneRef.current?.playerAction('heal');
                }}
                disabled={focused.potions <= 0 || focused.corroded}
                className="flex h-11 w-11 flex-col items-center justify-center rounded-full border border-emerald-400/60 bg-emerald-950/70 text-[9px] font-black text-emerald-200 active:scale-90 disabled:opacity-40 backdrop-blur-sm"
              >
                <span>MÁU</span>
                <span className="text-[8px] text-emerald-300">×{focused.potions}</span>
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  sceneRef.current?.playerAction('parry');
                }}
                disabled={focused.parryCd > 0.1}
                className="flex h-12 w-12 flex-col items-center justify-center rounded-full border-2 border-amber-400/80 bg-amber-500/25 text-[10px] font-black text-amber-300 active:scale-90 disabled:opacity-40 backdrop-blur-sm"
              >
                <span>PARRY</span>
                <span className="text-[8px]">E</span>
              </button>
            </div>

            {/* Bottom row: Dash, Special F, Heavy RMB, Light LMB */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  sceneRef.current?.playerAction('dash');
                }}
                className="flex h-12 w-12 flex-col items-center justify-center rounded-full border border-slate-400/60 bg-slate-900/75 text-[10px] font-black text-slate-200 active:scale-90 backdrop-blur-sm"
              >
                <span>LƯỚT</span>
                <span className="text-[8px] text-slate-400">SPC</span>
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  sceneRef.current?.playerAction('special');
                }}
                disabled={focused.specialCd > 0.1}
                className="flex h-13 w-13 flex-col items-center justify-center rounded-full border-2 border-purple-400/80 bg-purple-600/35 text-[10px] font-black text-purple-200 active:scale-90 disabled:opacity-40 backdrop-blur-sm"
              >
                <span>CHIÊU</span>
                <span className="text-[8px]">
                  {focused.specialCd > 0.1 ? `${focused.specialCd.toFixed(1)}s` : 'F'}
                </span>
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  sceneRef.current?.playerAction('heavy');
                }}
                className="flex h-13 w-13 flex-col items-center justify-center rounded-full border-2 border-orange-400/80 bg-orange-500/35 text-[10px] font-black text-orange-200 active:scale-90 backdrop-blur-sm"
              >
                <span>NẶNG</span>
                <span className="text-[8px]">RMB</span>
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  sceneRef.current?.playerAction('light');
                }}
                className="flex h-15 w-15 flex-col items-center justify-center rounded-full border-2 border-rose-400 bg-rose-500/45 text-xs font-black text-white shadow-lg active:scale-90 backdrop-blur-sm"
              >
                <span>ĐÁNH</span>
                <span className="text-[8px] text-rose-200">LMB</span>
              </button>
            </div>
          </div>
        </>
      )}

      {/* === TIKTOK / LIVESTREAM AI CASTER SUBTITLE BUBBLE === */}
      {subtitle && !isPlayerMode && (
        <div className="pointer-events-none fixed bottom-14 left-1/2 -translate-x-1/2 z-20 w-[92vw] max-w-xl flex justify-center">
          <div className="flex items-center gap-2 rounded-full border border-pink-500/40 bg-slate-950/85 px-3.5 py-1.5 text-[11px] sm:text-xs font-bold text-white shadow-xl backdrop-blur-md">
            <span className="rounded-full bg-pink-500 px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-white shrink-0">
              🎙️ {subtitle.tag}
            </span>
            <span className="text-slate-100 leading-snug">{subtitle.text}</span>
          </div>
        </div>
      )}

      {/* === BOTTOM-CENTER: ULTRA-COMPACT FOCUSED FIGHTER BAR (WITH DUAL-WEAPON SLOTS & LOCATION) === */}
      {focused && focusedClass && focusedWeaponRarity && focusedArmorRarity && (
        <div className="pointer-events-none fixed bottom-2 left-1/2 -translate-x-1/2 z-20 w-[96vw] max-w-4xl">
          <div className="pointer-events-auto flex flex-wrap sm:flex-nowrap items-center justify-between gap-x-2 gap-y-1 rounded-xl border border-slate-800/85 bg-slate-950/85 px-3 py-1.5 backdrop-blur-md shadow-xl">
            {/* Name + Location + Ultimate Scroll Badge */}
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className="h-2.5 w-2.5 rounded-full shrink-0"
                style={{ backgroundColor: focusedClass.hex }}
              />
              <span className="text-xs font-black text-white truncate max-w-[90px]">
                {focused.name}
              </span>
              <span className="hidden lg:inline rounded bg-slate-800/90 px-1.5 py-0.5 text-[9px] font-bold text-sky-300 shrink-0">
                📍 {focused.locationName}
              </span>
              {focusedUlt && (
                <span
                  className="flex items-center gap-0.5 rounded px-1.5 py-0.2 text-[9px] font-black border shrink-0"
                  style={{
                    color: focusedUlt.hex,
                    borderColor: `${focusedUlt.hex}66`,
                    backgroundColor: `${focusedUlt.hex}22`,
                  }}
                >
                  <Sparkles className="h-2.5 w-2.5" />
                  {focusedUlt.shortName}
                </span>
              )}
              {focused.corroded && (
                <span className="rounded bg-rose-500/25 border border-rose-500/50 px-1 text-[9px] font-black text-rose-300 shrink-0">
                  ĂN MÒN
                </span>
              )}
            </div>

            {/* Dual-Weapon 2-Slot Strip ([1] / [2]) */}
            <div className="flex items-center gap-1 shrink-0">
              {[0, 1].map((slotIdx) => {
                const slot = focused.weapons[slotIdx as 0 | 1];
                const isActive = focused.activeWeaponIdx === slotIdx;
                const wCfg = slot ? CLASS_CONFIGS[slot.classId] : null;
                const rCfg = slot ? RARITY_CONFIGS[slot.rarity] : null;
                return (
                  <div
                    key={slotIdx}
                    className={`flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[9px] font-black transition-all ${
                      isActive
                        ? 'border-amber-400 bg-amber-500/20 text-white shadow-sm'
                        : 'border-slate-700/80 bg-slate-900/75 text-slate-400'
                    }`}
                  >
                    <span className="text-[8px] text-amber-300">{slotIdx + 1}</span>
                    {wCfg && rCfg ? (
                      <span style={{ color: rCfg.hex }}>{wCfg.weaponName}</span>
                    ) : (
                      <span className="text-slate-500">
                        {slotIdx === 0 ? 'Tay Trắng' : 'Trống'}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Compact HP / Armor / Stamina Strip */}
            <div className="flex items-center gap-2 flex-1 min-w-[110px] max-w-[190px]">
              <div className="flex-1 space-y-1">
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800 relative">
                  <div
                    className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-100"
                    style={{ width: `${Math.max(0, (focused.hp / focused.maxHp) * 100)}%` }}
                  />
                  {focused.armor > 0 && (
                    <div
                      className="absolute top-0 left-0 h-0.5 bg-sky-400"
                      style={{
                        width: `${Math.min(100, (focused.armor / Math.max(1, focused.maxArmor)) * 100)}%`,
                      }}
                    />
                  )}
                </div>
                <div className="h-1 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full bg-amber-400 transition-all duration-100"
                    style={{
                      width: `${Math.max(0, (focused.stamina / focused.maxStamina) * 100)}%`,
                    }}
                  />
                </div>
              </div>
              <div className="text-[10px] font-mono font-bold text-slate-300 shrink-0">
                {focused.hp}
              </div>
            </div>

            {/* Compact Gear & Kills */}
            <div className="hidden md:flex items-center gap-1.5 text-[10px] font-bold shrink-0">
              <span style={{ color: focusedArmorRarity.hex }}>
                🛡️{focused.armor > 0 ? focusedArmorRarity.name : '0'}
              </span>
              <span className="text-emerald-300">🧪{focused.potions}</span>
              <span className="text-rose-400">{focused.kills}K</span>
              <span className="text-amber-400">{focused.parries}P</span>
            </div>

            {/* AI Intention Badge */}
            <div className="flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-extrabold text-amber-300 shrink-0">
              <Crosshair className="h-2.5 w-2.5" />
              <span>{focused.aiIntention}</span>
            </div>
          </div>
        </div>
      )}

      {/* === VICTORY MODAL === */}
      {hud?.winner && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-3xl border border-amber-500/50 bg-slate-950/95 p-5 text-center shadow-2xl">
            <div className="mx-auto mb-2 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-tr from-amber-400 to-yellow-300 text-slate-950 shadow-lg">
              <Trophy className="h-8 w-8" />
            </div>
            <div className="text-[11px] font-black uppercase tracking-widest text-amber-400">
              Kẻ Sống Sót Cuối Cùng (Top 1 / 60)
            </div>
            <h2 className="mt-1 text-xl font-black text-white">{hud.winner.name}</h2>
            <p
              className="text-xs font-bold mt-0.5"
              style={{ color: CLASS_CONFIGS[hud.winner.classId].hex }}
            >
              {CLASS_CONFIGS[hud.winner.classId].name} •{' '}
              {CLASS_CONFIGS[hud.winner.classId].weaponName}
            </p>

            <div className="mt-3 grid grid-cols-3 gap-2 rounded-2xl border border-slate-800 bg-slate-900/70 p-2.5 text-xs">
              <div>
                <div className="text-slate-400 text-[10px]">Hạ gục</div>
                <div className="text-base font-black text-rose-400">{hud.winner.kills}</div>
              </div>
              <div>
                <div className="text-slate-400 text-[10px]">Parry</div>
                <div className="text-base font-black text-amber-400">{hud.winner.parries}</div>
              </div>
              <div>
                <div className="text-slate-400 text-[10px]">Sát thương</div>
                <div className="text-base font-black text-emerald-400">
                  {hud.winner.damageDealt}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => sceneRef.current?.resetMatch()}
              className="mt-4 w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 py-2.5 text-xs font-black text-slate-950 shadow-lg active:scale-95"
            >
              <RotateCcw className="h-4 w-4" />
              <span>BẮT ĐẦU TRẬN 60 BOT MỚI</span>
            </button>
          </div>
        </div>
      )}
      <AutoDebugHUD />
    </div>
  );
}
