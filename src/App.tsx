import React, { useEffect, useRef, useState } from 'react';
import Phaser from 'phaser';
import {
  Swords,
  Eye,
  Gamepad2,
  SkipForward,
  RotateCcw,
  Volume2,
  VolumeX,
  Trophy,
  Shield,
  Zap,
  Heart,
  Flame,
  Crosshair,
  Skull,
} from 'lucide-react';
import { ArenaScene } from './game/ArenaScene';
import { CLASS_CONFIGS, MAP_SIZE, RARITY_CONFIGS } from './game/constants';
import { HudSnapshot } from './game/types';
import { soundFX } from './game/sound';

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<ArenaScene | null>(null);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    if (!mountRef.current) return;

    const scene = new ArenaScene();
    sceneRef.current = scene;
    scene.setHudCallback((snap) => {
      setHud(snap);
    });

    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: mountRef.current,
      width: window.innerWidth,
      height: window.innerHeight,
      backgroundColor: '#070a12',
      scale: {
        mode: Phaser.Scale.RESIZE,
        autoCenter: Phaser.Scale.CENTER_BOTH,
      },
      fps: {
        target: 60,
        forceSetTimeOut: false,
      },
      scene: [scene],
    });

    return () => {
      game.destroy(true);
      sceneRef.current = null;
    };
  }, []);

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

  const focused = hud?.focused ?? null;
  const focusedClass = focused ? CLASS_CONFIGS[focused.classId] : null;
  const focusedWeaponRarity = focused ? RARITY_CONFIGS[focused.weaponRarity] : null;
  const focusedArmorRarity = focused ? RARITY_CONFIGS[focused.armorRarity] : null;

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#070a12] select-none">
      {/* Phaser 3 Canvas Container */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* === TOP HUD BAR === */}
      {hud && (
        <div className="pointer-events-none fixed top-0 left-0 right-0 z-20 flex flex-wrap items-start justify-between gap-2 p-2.5 sm:p-3">
          {/* Left: Alive Counter & Storm Info */}
          <div className="pointer-events-auto flex items-center gap-2 rounded-2xl border border-slate-800/90 bg-slate-950/85 px-3 py-2 backdrop-blur-md shadow-xl">
            <div className="flex items-center gap-2 pr-2 border-r border-slate-800">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-tr from-amber-500 to-rose-500 text-slate-950 shadow-md">
                <Swords className="h-4 w-4 stroke-[2.5]" />
              </div>
              <div className="hidden sm:block">
                <div className="text-xs font-black tracking-tight text-white leading-none">
                  SHADOW ROYALE <span className="text-amber-400">60 AI</span>
                </div>
                <div className="text-[10px] text-slate-400 font-medium mt-0.5">
                  Vòng Bo #{hud.stormPhase} • {formatTime(hud.matchTimeSec)}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="text-center px-1.5">
                <div className="text-[9px] uppercase font-bold text-slate-400">Còn sống</div>
                <div className="text-lg font-black leading-none text-emerald-400">
                  {hud.aliveCount}
                  <span className="text-xs text-slate-500 font-bold">/{hud.totalCount}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Center: Spectator & Speed Controls */}
          <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-800/90 bg-slate-950/85 p-1.5 backdrop-blur-md shadow-xl">
            {/* Auto Action Cam */}
            <button
              type="button"
              onClick={() => sceneRef.current?.setCameraMode('auto')}
              className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-bold transition-all active:scale-95 ${
                hud.cameraMode === 'auto'
                  ? 'bg-amber-400 text-slate-950 shadow-md shadow-amber-500/30'
                  : 'bg-slate-900 text-slate-300 hover:text-white border border-slate-800'
              }`}
            >
              <Flame className="h-3.5 w-3.5" />
              <span>Auto Action Cam</span>
            </button>

            {/* Next Bot */}
            <button
              type="button"
              onClick={() => sceneRef.current?.focusNextBot()}
              className="flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs font-bold text-slate-200 hover:bg-slate-800 active:scale-95 transition-all"
              title="Theo dõi Bot tiếp theo"
            >
              <SkipForward className="h-3.5 w-3.5 text-sky-400" />
              <span className="hidden md:inline">Bot tiếp theo</span>
            </button>

            {/* Speed 1x / 2x / 4x */}
            <div className="flex items-center rounded-xl border border-slate-800 bg-slate-900 p-0.5">
              {([1, 2, 4] as const).map((spd) => (
                <button
                  key={spd}
                  type="button"
                  disabled={hud.cameraMode === 'player' && spd !== 1}
                  onClick={() => sceneRef.current?.setSpeed(spd)}
                  className={`rounded-lg px-2 py-1 text-[11px] font-black transition-all ${
                    hud.speedMultiplier === spd
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-slate-400 hover:text-white disabled:opacity-35'
                  }`}
                >
                  {spd}x
                </button>
              ))}
            </div>

            {/* Player Control Toggle */}
            <button
              type="button"
              onClick={() =>
                sceneRef.current?.setCameraMode(
                  hud.cameraMode === 'player' ? 'auto' : 'player'
                )
              }
              className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-black transition-all active:scale-95 ${
                hud.cameraMode === 'player'
                  ? 'bg-sky-500 text-slate-950 shadow-md shadow-sky-500/30'
                  : 'bg-indigo-600/90 text-white hover:bg-indigo-500'
              }`}
            >
              {hud.cameraMode === 'player' ? (
                <>
                  <Eye className="h-3.5 w-3.5" />
                  <span>Về Quan Sát</span>
                </>
              ) : (
                <>
                  <Gamepad2 className="h-3.5 w-3.5" />
                  <span>Điều khiển 1 tướng</span>
                </>
              )}
            </button>

            {/* Sound Toggle */}
            <button
              type="button"
              onClick={toggleMute}
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-800 bg-slate-900 text-slate-300 hover:text-white"
              title={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
            >
              {muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4 text-emerald-400" />}
            </button>

            {/* Restart Match */}
            <button
              type="button"
              onClick={() => sceneRef.current?.resetMatch()}
              className="flex items-center gap-1 rounded-xl border border-rose-500/40 bg-rose-500/15 px-2.5 py-1.5 text-xs font-bold text-rose-300 hover:bg-rose-500/25 active:scale-95 transition-all"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Trận mới</span>
            </button>
          </div>
        </div>
      )}

      {/* === TOP-RIGHT: TOP KILLS LEADERBOARD & KILL FEED === */}
      {hud && (
        <div className="pointer-events-none fixed top-16 right-2.5 sm:right-3 z-20 flex flex-col items-end gap-2 w-52 sm:w-56">
          {/* Top Kills */}
          <div className="pointer-events-auto w-full rounded-2xl border border-slate-800/90 bg-slate-950/80 p-2.5 backdrop-blur-md shadow-xl">
            <div className="flex items-center justify-between mb-1.5 pb-1 border-b border-slate-800/80">
              <span className="flex items-center gap-1 text-[11px] font-black uppercase tracking-wider text-amber-400">
                <Trophy className="h-3.5 w-3.5" /> Top Kills
              </span>
              <span className="text-[10px] text-slate-500 font-semibold">Chạm để xem</span>
            </div>
            <div className="space-y-1">
              {hud.topKills.map((row, idx) => {
                const cls = CLASS_CONFIGS[row.classId];
                return (
                  <button
                    key={row.id}
                    type="button"
                    disabled={!row.alive}
                    onClick={() => sceneRef.current?.focusBotById(row.id)}
                    className={`w-full flex items-center justify-between rounded-lg px-1.5 py-1 text-left text-[11px] transition-colors ${
                      row.alive
                        ? 'hover:bg-slate-800/80 text-slate-200'
                        : 'opacity-45 text-slate-500 line-through'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 truncate">
                      <span className="w-3.5 text-[10px] font-black text-slate-500">
                        {idx + 1}.
                      </span>
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{ backgroundColor: cls.hex }}
                      />
                      <span className="font-bold truncate">{row.name}</span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0 font-black">
                      <span className="text-rose-400">{row.kills}K</span>
                      <span className="text-[10px] text-amber-400">{row.parries}P</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Mini Kill Feed */}
          {hud.killFeed.length > 0 && (
            <div className="w-full space-y-1">
              {hud.killFeed.slice(0, 4).map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-end gap-1 rounded-lg border border-slate-800/60 bg-slate-950/75 px-2 py-1 text-[10px] backdrop-blur-sm"
                >
                  <span
                    className="font-bold truncate max-w-[78px]"
                    style={{
                      color: item.viaStorm ? '#f87171' : CLASS_CONFIGS[item.killerClass].hex,
                    }}
                  >
                    {item.killerName}
                  </span>
                  <Skull className="h-3 w-3 text-rose-500 shrink-0" />
                  <span className="text-slate-400 truncate max-w-[78px]">
                    {item.victimName}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* === BOTTOM-LEFT: INTERACTIVE MINIMAP === */}
      {hud && (
        <div className="fixed bottom-3 left-3 z-20 hidden sm:block">
          <div
            onClick={handleMinimapClick}
            title="Chạm vào bản đồ nhỏ để nhảy camera tới khu vực đó"
            className="relative h-36 w-36 cursor-crosshair overflow-hidden rounded-2xl border border-slate-700/90 bg-slate-950/90 shadow-2xl backdrop-blur-md"
          >
            {/* Grid lines */}
            <div className="pointer-events-none absolute inset-0 opacity-20 bg-[linear-gradient(to_right,#334155_1px,transparent_1px),linear-gradient(to_bottom,#334155_1px,transparent_1px)] bg-[size:24px_24px]" />

            {/* Storm Circle */}
            <div
              className="pointer-events-none absolute rounded-full border border-rose-500/80"
              style={{
                width: `${(hud.stormRadius * 2 / MAP_SIZE) * 100}%`,
                height: `${(hud.stormRadius * 2 / MAP_SIZE) * 100}%`,
                left: `${hud.stormCenterX * 100}%`,
                top: `${hud.stormCenterY * 100}%`,
                transform: 'translate(-50%, -50%)',
              }}
            />

            {/* Bot Dots */}
            {hud.minimapDots.map((dot, idx) => (
              <div
                key={idx}
                className="pointer-events-none absolute rounded-full"
                style={{
                  left: `${dot.x * 100}%`,
                  top: `${dot.y * 100}%`,
                  width: dot.isFocused ? '8px' : '4px',
                  height: dot.isFocused ? '8px' : '4px',
                  backgroundColor: dot.isPlayer
                    ? '#38bdf8'
                    : dot.isFocused
                    ? '#facc15'
                    : dot.color,
                  boxShadow: dot.isFocused ? '0 0 8px #facc15' : undefined,
                  transform: 'translate(-50%, -50%)',
                  zIndex: dot.isFocused ? 10 : 1,
                }}
              />
            ))}

            <div className="pointer-events-none absolute bottom-1 right-1.5 text-[9px] font-bold text-slate-500">
              3200×3200
            </div>
          </div>
        </div>
      )}

      {/* === BOTTOM-CENTER: FOCUSED BOT INSPECTOR / PLAYER HUD === */}
      {focused && focusedClass && focusedWeaponRarity && focusedArmorRarity && (
        <div className="pointer-events-none fixed bottom-3 left-1/2 -translate-x-1/2 z-20 w-[94vw] max-w-xl">
          <div className="pointer-events-auto rounded-2xl border border-slate-800/90 bg-slate-950/90 p-3 backdrop-blur-xl shadow-2xl">
            {/* Header Row: Name + Class + AI Intention Badge */}
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2">
                <span
                  className="h-3 w-3 rounded-full shadow-sm"
                  style={{ backgroundColor: focusedClass.hex }}
                />
                <span className="text-sm font-black text-white">
                  {focused.name}
                </span>
                <span
                  className="rounded-md px-1.5 py-0.5 text-[10px] font-extrabold border"
                  style={{
                    color: focusedClass.accentHex,
                    borderColor: `${focusedClass.hex}55`,
                    backgroundColor: `${focusedClass.hex}18`,
                  }}
                >
                  {focusedClass.name} ({focusedClass.weaponName})
                </span>
                {focused.isPlayer && (
                  <span className="rounded-md bg-sky-500 px-1.5 py-0.5 text-[10px] font-black text-slate-950">
                    BẠN
                  </span>
                )}
              </div>

              {/* AI Intention Pill */}
              <div className="flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-300">
                <Crosshair className="h-3 w-3" />
                <span>{focused.aiIntention}</span>
              </div>
            </div>

            {/* Bars + Equipment Row */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
              {/* HP & Stamina */}
              <div className="sm:col-span-7 space-y-1.5">
                {/* HP + Armor */}
                <div>
                  <div className="flex justify-between text-[10px] font-bold mb-0.5">
                    <span className="flex items-center gap-1 text-emerald-400">
                      <Heart className="h-3 w-3" /> HP: {focused.hp}/{focused.maxHp}
                    </span>
                    <span className="flex items-center gap-1 text-sky-400">
                      <Shield className="h-3 w-3" /> Giáp: {focused.armor}/{focused.maxArmor}
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800 relative">
                    <div
                      className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-100"
                      style={{ width: `${Math.max(0, (focused.hp / focused.maxHp) * 100)}%` }}
                    />
                  </div>
                </div>

                {/* Stamina */}
                <div>
                  <div className="flex justify-between text-[10px] font-bold mb-0.5">
                    <span className="flex items-center gap-1 text-amber-400">
                      <Zap className="h-3 w-3" /> Thể lực: {focused.stamina}/{focused.maxStamina}
                    </span>
                    <span className="text-slate-400">
                      Hạ gục: <strong className="text-rose-400">{focused.kills}</strong> • Parry:{' '}
                      <strong className="text-amber-300">{focused.parries}</strong>
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full bg-amber-400 transition-all duration-100"
                      style={{
                        width: `${Math.max(0, (focused.stamina / focused.maxStamina) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Equipment Badges */}
              <div className="sm:col-span-5 flex flex-wrap sm:justify-end gap-1.5 text-[10px] font-bold">
                <div
                  className="rounded-lg border px-2 py-1 bg-slate-900/90"
                  style={{
                    borderColor: `${focusedWeaponRarity.hex}66`,
                    color: focusedWeaponRarity.hex,
                  }}
                >
                  ⚔️ VK: {focusedWeaponRarity.name}
                </div>
                <div
                  className="rounded-lg border px-2 py-1 bg-slate-900/90"
                  style={{
                    borderColor: `${focusedArmorRarity.hex}66`,
                    color: focusedArmorRarity.hex,
                  }}
                >
                  🛡️ Giáp: {focusedArmorRarity.name}
                </div>
                <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/30 px-2 py-1 text-emerald-300">
                  🧪 Bình máu: {focused.potions}
                </div>
              </div>
            </div>

            {/* 3 Class Skills + Escape Skill */}
            <div className="mt-2.5 grid grid-cols-4 gap-1.5 pt-2 border-t border-slate-800/80">
              {focusedClass.skills.map((sk, idx) => {
                const isSpecial = idx === 2;
                const onCd = isSpecial && focused.specialCd > 0.1;
                return (
                  <div
                    key={sk.name}
                    className={`rounded-xl border px-2 py-1.5 text-[10px] ${
                      onCd
                        ? 'border-slate-800 bg-slate-900/60 opacity-60'
                        : 'border-slate-700/80 bg-slate-900/90'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[9px] font-black text-slate-400">
                      <span>{sk.key}</span>
                      {onCd && (
                        <span className="text-amber-400">{focused.specialCd.toFixed(1)}s</span>
                      )}
                    </div>
                    <div className="font-bold text-slate-100 truncate mt-0.5">{sk.name}</div>
                  </div>
                );
              })}

              {/* Escape Skill (25s CD) */}
              <div
                className={`rounded-xl border px-2 py-1.5 text-[10px] ${
                  focused.escapeCd > 0.1
                    ? 'border-slate-800 bg-slate-900/60 opacity-60'
                    : 'border-sky-500/50 bg-sky-950/40'
                }`}
              >
                <div className="flex items-center justify-between text-[9px] font-black text-sky-400">
                  <span>Q • Thoát</span>
                  <span>
                    {focused.escapeCd > 0.1 ? `${focused.escapeCd.toFixed(0)}s` : 'Sẵn sàng'}
                  </span>
                </div>
                <div className="font-bold text-sky-200 truncate mt-0.5">Thoát Hiểm</div>
              </div>
            </div>

            {/* Player Mode Control Hint */}
            {focused.isPlayer && (
              <div className="mt-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-lg bg-sky-950/40 border border-sky-500/30 px-2 py-1 text-[10px] text-sky-200 font-semibold">
                <span><strong className="text-white">WASD</strong> Di chuyển</span>
                <span><strong className="text-white">Chuột Trái/J</strong> Combo</span>
                <span><strong className="text-white">Chuột Phải/K</strong> Đòn Nặng</span>
                <span><strong className="text-white">F</strong> Tuyệt Chiêu</span>
                <span><strong className="text-white">Space</strong> Lướt Né</span>
                <span><strong className="text-white">E/Shift</strong> Parry</span>
                <span><strong className="text-white">Q</strong> Thoát Hiểm</span>
                <span><strong className="text-white">R</strong> Hồi Máu</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* === VICTORY MODAL === */}
      {hud?.winner && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-3xl border border-amber-500/50 bg-slate-950/95 p-6 text-center shadow-2xl">
            <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-tr from-amber-400 to-yellow-300 text-slate-950 shadow-lg shadow-amber-500/30">
              <Trophy className="h-9 w-9" />
            </div>
            <div className="text-xs font-black uppercase tracking-widest text-amber-400">
              Kẻ Sống Sót Cuối Cùng (Top 1 / 60)
            </div>
            <h2 className="mt-1 text-2xl font-black text-white">{hud.winner.name}</h2>
            <p
              className="text-sm font-bold mt-0.5"
              style={{ color: CLASS_CONFIGS[hud.winner.classId].hex }}
            >
              {CLASS_CONFIGS[hud.winner.classId].name} •{' '}
              {CLASS_CONFIGS[hud.winner.classId].weaponName}
            </p>

            <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl border border-slate-800 bg-slate-900/70 p-3 text-xs">
              <div>
                <div className="text-slate-400 text-[10px]">Hạ gục</div>
                <div className="text-lg font-black text-rose-400">{hud.winner.kills}</div>
              </div>
              <div>
                <div className="text-slate-400 text-[10px]">Parry chuẩn</div>
                <div className="text-lg font-black text-amber-400">{hud.winner.parries}</div>
              </div>
              <div>
                <div className="text-slate-400 text-[10px]">Sát thương</div>
                <div className="text-lg font-black text-emerald-400">
                  {hud.winner.damageDealt}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => sceneRef.current?.resetMatch()}
              className="mt-5 w-full flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 py-3 text-sm font-black text-slate-950 shadow-lg shadow-amber-500/30 active:scale-95 transition-all"
            >
              <RotateCcw className="h-4 w-4" />
              <span>BẮT ĐẦU TRẬN 60 BOT MỚI</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
