import { useEffect, useRef, useState } from 'react';
import {
  Crosshair,
  Headset,
  Lock,
  Play,
  RotateCcw,
  Unlock,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { DIFFICULTIES, DIFFICULTY_ORDER } from './game/config';
import { createGameEngine, GameEngine } from './game/engine';
import { buildHudSnapshot, createInitialState, HudSnapshot } from './game/state';

const INITIAL_HUD: HudSnapshot = buildHudSnapshot(createInitialState());

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [vrSupported, setVrSupported] = useState(false);
  const [vrError, setVrError] = useState<string | null>(null);
  const [mpName, setMpName] = useState('');

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const engine = createGameEngine(mount, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;
    engine.setPlayerName(mpName);

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setPlayerName(mpName);
  }, [mpName]);

  useEffect(() => {
    let active = true;
    const checkXR = async () => {
      if (!navigator.xr) {
        if (active) setVrSupported(false);
        return;
      }
      try {
        const supported = await navigator.xr.isSessionSupported('immersive-vr');
        if (active) setVrSupported(supported);
      } catch {
        if (active) setVrSupported(false);
      }
    };
    void checkXR();
    return () => {
      active = false;
    };
  }, []);

  const handleEnterVR = async (autoStart = true) => {
    if (!engineRef.current || !vrSupported) return;
    setVrError(null);
    try {
      await engineRef.current.enterVR({ autoStart });
    } catch (err) {
      setVrError(
        err instanceof Error ? err.message : 'Unable to start WebXR session.',
      );
    }
  };

  const handleHostRoom = () => {
    const engine = engineRef.current;
    if (!engine) return;
    setVrError(null);
    // Start VR synchronously inside the click gesture so Quest Browser preserves user activation
    if (vrSupported) {
      void handleEnterVR(false);
    }
    void engine.hostRoom(mpName);
  };

  const handleJoinRoom = (code: string) => {
    const engine = engineRef.current;
    if (!engine) return;
    setVrError(null);
    // Start VR synchronously inside the click gesture so Quest Browser preserves user activation
    if (vrSupported) {
      void handleEnterVR(false);
    }
    void engine.joinRoom(code, mpName);
  };

  const cartHpPct = Math.max(
    0,
    Math.min(100, (hud.cartHp / Math.max(1, hud.maxCartHp)) * 100),
  );
  const playerHpPct = Math.max(
    0,
    Math.min(100, (hud.playerHp / Math.max(1, hud.maxPlayerHp)) * 100),
  );

  const showCrosshair =
    hud.phase === 'station' ||
    hud.phase === 'wave' ||
    hud.phase === 'driving' ||
    hud.phase === 'shop';

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#060913] text-slate-100">
      {/* Dedicated WebGL Mount Container */}
      <div ref={mountRef} className="absolute inset-0" />

      {/* Subtle Red Vignette Flash When Cart Takes Damage */}
      {hud.cartDamageFlash && (
        <div
          className="pointer-events-none absolute inset-0 border-4 border-red-500/60"
          style={{ boxShadow: 'inset 0 0 70px rgba(220, 38, 38, 0.38)' }}
        />
      )}

      {/* Center Crosshair, Hit Marker & 3D Shop Hover Prompt */}
      {showCrosshair && !hud.inVR && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="relative flex items-center justify-center">
            <div
              className={`w-1.5 h-1.5 rounded-full transition-transform duration-75 ${
                hud.hitMarkerKind === 'head'
                  ? 'bg-amber-300 scale-150'
                  : hud.hitMarkerKind === 'body'
                    ? 'bg-red-400 scale-125'
                    : hud.hoveredPrompt
                      ? 'bg-amber-400 scale-125'
                      : 'bg-white/90'
              }`}
            />
            <span className="absolute -left-3.5 w-2 h-0.5 bg-white/75" />
            <span className="absolute -right-3.5 w-2 h-0.5 bg-white/75" />
            <span className="absolute -top-3.5 w-0.5 h-2 bg-white/75" />
            <span className="absolute -bottom-3.5 w-0.5 h-2 bg-white/75" />

            {hud.hitMarkerKind && (
              <div
                className={`absolute -top-8 whitespace-nowrap text-xs font-bold tracking-wide font-display ${
                  hud.hitMarkerKind === 'head'
                    ? 'text-amber-300'
                    : 'text-red-300'
                }`}
              >
                {hud.hitMarkerKind === 'head' ? 'HEADSHOT 2x' : 'HIT'}
              </div>
            )}

            {hud.hoveredPrompt && (
              <div className="absolute top-7 whitespace-nowrap bg-[#0b1120]/90 border border-amber-400/50 rounded-md px-3 py-1 text-xs font-medium text-amber-200">
                {hud.hoveredPrompt}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Active Gameplay HUD */}
      {hud.phase !== 'title' && (
        <>
          {/* Top-Left Wave, Remaining Zombies, Cash */}
          <div className="pointer-events-none absolute top-4 left-4 z-10 bg-[#0b1120]/90 border border-slate-700/80 rounded-lg px-4 py-2.5 flex items-center gap-4 text-sm">
            <div>
              <div className="text-[11px] text-slate-400">Stop</div>
              <div className="font-display font-bold text-lg text-amber-400 font-mono-num">
                {hud.wave}
              </div>
            </div>
            <div className="h-7 w-px bg-slate-700/80" />
            <div>
              <div className="text-[11px] text-slate-400">Hostiles</div>
              <div className="font-display font-bold text-lg text-slate-100 font-mono-num">
                {hud.zombiesRemaining}
              </div>
            </div>
            <div className="h-7 w-px bg-slate-700/80" />
            <div>
              <div className="text-[11px] text-slate-400">Cash</div>
              <div className="font-display font-bold text-lg text-emerald-400 font-mono-num">
                ${hud.cash}
              </div>
            </div>
            {hud.mpRoomCode && (
              <>
                <div className="h-7 w-px bg-slate-700/80" />
                <div>
                  <div className="text-[11px] text-slate-400">
                    {hud.mpRole === 'host' ? 'Host' : 'Co-op'} · {hud.mpPlayers.length}/4
                  </div>
                  <div className="font-display font-bold text-base text-sky-300 font-mono-num tracking-wider">
                    {hud.mpRoomCode}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Top-Center Station, Driving or Shop Status Banner */}
          {hud.phase === 'station' && (
            <div
              className={`pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 z-10 rounded-lg px-4 py-2 text-xs font-medium whitespace-nowrap border ${
                hud.unarmedWarning
                  ? 'bg-red-950/95 border-red-400 text-amber-200'
                  : 'bg-[#0b1120]/90 border-amber-500/40 text-amber-200'
              }`}
            >
              {hud.unarmedWarning
                ? 'WARNING: No weapon equipped! Press the red button again to depart anyway.'
                : 'Starting Station · Buy Starter Gear on the Right Stall · Press Red Button to Depart'}
            </div>
          )}

          {hud.phase === 'driving' && (
            <div className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 z-10 bg-[#0b1120]/90 border border-amber-500/40 rounded-lg px-5 py-2.5 min-w-[240px]">
              <div className="flex items-center justify-between text-xs text-amber-300 font-medium mb-1.5">
                <span>
                  {hud.stationDeparting
                    ? 'Departing Station · Stop 1'
                    : `Rolling to Stop ${hud.wave + 1}`}
                </span>
                <span className="font-mono-num">
                  {Math.round(hud.driveProgress * 100)}%
                </span>
              </div>
              <div className="h-1.5 w-full bg-slate-800 rounded overflow-hidden">
                <div
                  className="h-full bg-amber-400 transition-all duration-100"
                  style={{ width: `${hud.driveProgress * 100}%` }}
                />
              </div>
            </div>
          )}

          {hud.phase === 'shop' && (
            <div className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 z-10 bg-[#0b1120]/90 border border-emerald-500/40 rounded-lg px-4 py-2 text-xs text-emerald-300 font-medium whitespace-nowrap">
              {hud.inSafeZone
                ? `Safe Zone (Stop ${hud.wave}) · Restock at Both Depots · Press Red Button to Enter Endless City`
                : hud.inCityShelter
                  ? `Safe Shelter (Stop ${hud.wave}) · Blast Doors Sealed · Restock & Press Red Button`
                  : hud.autoDepartRemaining > 0
                    ? `Stop ${hud.wave} Cleared · Auto-Departing in ${hud.autoDepartRemaining.toFixed(1)}s`
                    : hud.hasActiveTrader
                      ? `Stop ${hud.wave} Cleared · Trader Truck Parked · Press Red Button for Next Stop`
                      : `Stop ${hud.wave} Cleared · Rest Stop · Reload & Press Red Button for Next Stop`}
            </div>
          )}

          {/* Top-Right Controls: Pointer Lock & Mute */}
          <div className="absolute top-4 right-4 z-10 flex items-center gap-2">
            {!hud.inVR && (
              <button
                type="button"
                onClick={() => engineRef.current?.togglePointerLock()}
                className={`px-3 py-2 rounded-lg border text-xs font-medium flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  hud.pointerLocked
                    ? 'bg-amber-500 text-slate-950 border-amber-400'
                    : 'bg-[#0b1120]/90 text-slate-200 border-slate-700/80 hover:border-slate-500'
                }`}
              >
                {hud.pointerLocked ? (
                  <Lock className="w-3.5 h-3.5" />
                ) : (
                  <Unlock className="w-3.5 h-3.5" />
                )}
                <span>{hud.pointerLocked ? 'FPS Look On (Esc)' : 'Enable FPS Look'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => engineRef.current?.toggleMute()}
              aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
              className="p-2 rounded-lg bg-[#0b1120]/90 border border-slate-700/80 text-slate-200 hover:border-slate-500 transition-colors cursor-pointer"
            >
              {hud.muted ? (
                <VolumeX className="w-4 h-4 text-red-400" />
              ) : (
                <Volume2 className="w-4 h-4 text-slate-200" />
              )}
            </button>
          </div>

          {/* Bottom-Left Cart HP & Player HP */}
          <div className="pointer-events-none absolute bottom-4 left-4 z-10 bg-[#0b1120]/90 border border-slate-700/80 rounded-lg px-4 py-3 w-64 space-y-2.5">
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="text-slate-300 font-medium">Cart Integrity</span>
                <span className="font-mono-num text-slate-100 font-semibold">
                  {hud.cartHp} / {hud.maxCartHp}
                </span>
              </div>
              <div className="h-2 w-full bg-slate-800 rounded overflow-hidden">
                <div
                  className={`h-full transition-all duration-150 ${
                    cartHpPct > 50
                      ? 'bg-amber-400'
                      : cartHpPct > 25
                        ? 'bg-orange-500'
                        : 'bg-red-500'
                  }`}
                  style={{ width: `${cartHpPct}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="text-slate-400 font-medium">Survivor HP</span>
                <span className="font-mono-num text-slate-300">
                  {hud.playerHp} / {hud.maxPlayerHp}
                </span>
              </div>
              <div className="h-1.5 w-full bg-slate-800 rounded overflow-hidden">
                <div
                  className="h-full bg-emerald-400 transition-all duration-150"
                  style={{ width: `${playerHpPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Bottom-Right Ammo & Reload */}
          <div className="absolute bottom-4 right-4 z-10 bg-[#0b1120]/90 border border-slate-700/80 rounded-lg px-4 py-3 flex items-center gap-4">
            <div className="text-right">
              <div className="text-[11px] text-slate-400">
                {hud.weaponName}
                {hud.hasGun && hud.ammoType !== 'standard' && (
                  <span
                    className={`ml-1.5 font-mono-num font-semibold uppercase ${
                      hud.ammoType === 'shock'
                        ? 'text-yellow-300'
                        : hud.ammoType === 'freeze'
                          ? 'text-sky-300'
                          : hud.ammoType === 'explosive'
                            ? 'text-red-400'
                            : hud.ammoType === 'toxic'
                              ? 'text-purple-300'
                              : 'text-slate-100'
                    }`}
                  >
                    · {hud.ammoType} ({hud.specialAmmoReserve})
                  </span>
                )}
              </div>
              <div className="font-display font-bold text-2xl font-mono-num text-slate-100">
                {!hud.hasGun ? (
                  <span className="text-slate-500 text-lg">—</span>
                ) : hud.infiniteAmmo ? (
                  <span className="text-emerald-300">∞</span>
                ) : hud.isReloading ? (
                  <span className="text-amber-400 text-lg">Reloading...</span>
                ) : hud.inVR || hud.usesInternalCylinder ? (
                  <>
                    <span className={hud.ammo <= 2 ? 'text-red-400' : 'text-slate-100'}>
                      {hud.ammo}
                    </span>
                    <span className="text-slate-500 text-base"> / {hud.magSize}</span>
                  </>
                ) : (
                  <span className="text-amber-300">{hud.specialAmmoReserve}</span>
                )}
              </div>
            </div>
            {hud.usesInternalCylinder && !hud.inVR ? (
              <button
                type="button"
                onClick={() => engineRef.current?.reload()}
                disabled={hud.ammo >= hud.magSize && hud.specialAmmoReserve <= 0}
                className="px-3 py-2 rounded-md bg-slate-800 hover:bg-slate-700 disabled:opacity-45 text-xs font-medium text-slate-200 border border-slate-600 transition-colors cursor-pointer whitespace-nowrap"
              >
                Reload [R]
              </button>
            ) : !hud.inVR ? (
              <div className="px-2.5 py-1.5 rounded-md bg-slate-800/80 text-[11px] font-medium text-slate-300 border border-slate-700 whitespace-nowrap">
                {!hud.hasGun
                  ? 'Buy Gear'
                  : hud.ammoType === 'standard'
                    ? 'STD (Tab Ammo)'
                    : 'Tab Ammo'}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => engineRef.current?.reload()}
                disabled={hud.isReloading || hud.ammo >= hud.magSize}
                className="px-3 py-2 rounded-md bg-slate-800 hover:bg-slate-700 disabled:opacity-45 text-xs font-medium text-slate-200 border border-slate-600 transition-colors cursor-pointer whitespace-nowrap"
              >
                Reload [R]
              </button>
            )}
            {!hud.inVR && hud.totalThrowables > 0 && hud.desktopThrowable && (
              <div className="pl-3 border-l border-slate-700/80 text-right">
                <div
                  className={`text-[11px] font-semibold uppercase ${
                    hud.desktopThrowable === 'frag'
                      ? 'text-red-400'
                      : hud.desktopThrowable === 'shock'
                        ? 'text-yellow-300'
                        : hud.desktopThrowable === 'freeze'
                          ? 'text-sky-300'
                          : hud.desktopThrowable === 'toxic'
                            ? 'text-purple-300'
                            : 'text-slate-100'
                  }`}
                >
                  {hud.desktopThrowable}
                </div>
                <div className="font-mono-num text-sm font-bold text-slate-100">
                  x{hud.desktopThrowableCount}{' '}
                  <span className="text-[10px] font-normal text-slate-400">[G/T]</span>
                </div>
              </div>
            )}
          </div>

          {/* Subtle Bottom-Center Controls Hint */}
          {!hud.inVR &&
            (hud.phase === 'station' || hud.phase === 'wave' || hud.phase === 'shop') && (
              <div className="pointer-events-none hidden md:block absolute bottom-4 left-1/2 -translate-x-1/2 z-10 text-xs text-slate-400 bg-[#0b1120]/80 border border-slate-800 rounded-md px-3 py-1.5 whitespace-nowrap">
                {hud.phase === 'station'
                  ? 'WASD Walk · Aim at Market Stall or Red Button · Press E or Left-Click'
                  : hud.phase === 'shop'
                    ? hud.hasActiveTrader
                      ? 'WASD Walk · Aim at 3D Shop Board or Red Button · Press E or Left-Click'
                      : 'WASD Walk · Reload & Refill · Press Red Button for Next Stop'
                    : hud.hasOverdrive
                      ? hud.overdriveReady
                        ? 'WASD Move · Right-Drag or Q/E Look · Left-Click Shoot · O Emergency Depart'
                        : 'WASD Move · Right-Drag or Q/E Look · Left-Click Shoot · Emergency Depart Cooling'
                      : 'WASD Move · Right-Drag or Q/E Look · Left-Click Shoot'}
              </div>
            )}
        </>
      )}

      {/* Title Screen Overlay */}
      {hud.phase === 'title' && (
        <div className="absolute inset-0 z-20 flex items-center justify-center p-6 bg-[#060913]/45">
          <div className="w-full max-w-md bg-[#0b1120]/95 border border-slate-700/90 rounded-xl p-7 shadow-2xl">
            <h1 className="font-display text-4xl font-bold tracking-tight text-white">
              NIGHT TRAIN
            </h1>
            <p className="text-sm text-slate-300 mt-2.5 leading-relaxed">
              Defend your rail cart as the undead close in from the dark tracks.
              Upgrade your gear at each stop and push toward the safe zone.
            </p>

            <div className="mt-5">
              <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold mb-2">
                Difficulty
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {DIFFICULTY_ORDER.map((id) => {
                  const cfg = DIFFICULTIES[id];
                  const selected = hud.difficulty === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => engineRef.current?.setDifficulty(id)}
                      className={`px-2 py-2.5 rounded-lg border text-center transition-colors cursor-pointer ${
                        selected
                          ? id === 'nightmare'
                            ? 'bg-red-500/20 border-red-400 text-red-100'
                            : id === 'hard'
                              ? 'bg-orange-500/20 border-orange-400 text-orange-100'
                              : id === 'easy'
                                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-100'
                                : 'bg-amber-500/20 border-amber-400 text-amber-100'
                          : 'bg-slate-900/70 border-slate-700/80 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      <div className="font-display font-bold text-sm leading-tight">
                        {cfg.label}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-4 pt-4 border-t border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                <span className="flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-sky-400" />
                  Co-op Room (2–4 Players)
                </span>
                {hud.mpRoomCode && (
                  <button
                    type="button"
                    onClick={() => void engineRef.current?.leaveRoom()}
                    className="text-red-300 hover:text-red-200 underline cursor-pointer normal-case font-medium"
                  >
                    Leave
                  </button>
                )}
              </div>

              {hud.mpRoomCode ? (
                <div className="bg-slate-900/80 border border-sky-500/40 rounded-lg p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-slate-300">
                      {hud.mpRole === 'host' ? 'Hosting Room' : 'Joined Room'}
                    </span>
                    <span className="font-display font-bold text-lg tracking-[0.2em] text-sky-300 font-mono-num">
                      {hud.mpRoomCode}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {hud.mpPlayers.map((p) => (
                      <span
                        key={p.id}
                        className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-slate-800 text-[11px] text-slate-100 border border-slate-700"
                      >
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: p.colorHex }}
                        />
                        {p.name}
                        {p.isHost ? ' (Host)' : ''}
                      </span>
                    ))}
                  </div>
                  {hud.mpRole === 'client' && (
                    <div className="text-[11px] text-sky-200/80">
                      Waiting for host to start...
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      maxLength={14}
                      placeholder="Your name (optional)"
                      value={mpName}
                      onChange={(e) => setMpName(e.target.value)}
                      className="flex-1 px-3 py-2 rounded-lg bg-slate-900/80 border border-slate-700/80 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                    />
                    <button
                      type="button"
                      disabled={hud.mpStatus === 'connecting'}
                      onClick={handleHostRoom}
                      className="py-2 px-3.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/70 text-sky-100 font-display font-bold text-xs transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      {hud.mpStatus === 'connecting' ? 'Hosting...' : 'Host Game'}
                    </button>
                  </div>

                  <div className="rounded-lg bg-slate-900/60 border border-slate-800 p-2 space-y-1.5 max-h-36 overflow-y-auto">
                    {hud.mpRooms.length === 0 ? (
                      <div className="text-[11px] text-slate-500 text-center py-1.5">
                        No open games right now — click Host Game.
                      </div>
                    ) : (
                      hud.mpRooms.map((room) => {
                        const isFull = room.playerCount >= room.maxPlayers;
                        return (
                          <div
                            key={room.code}
                            className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-slate-800/80 border border-slate-700/70"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-slate-100 truncate">
                                {room.hostName}
                              </div>
                              <div className="text-[10px] text-slate-400">
                                {room.playerCount}/{room.maxPlayers} ·{' '}
                                {room.phase === 'title' ? 'Lobby' : `Stop ${room.wave}`} ·{' '}
                                {DIFFICULTIES[room.difficulty]?.label ?? room.difficulty}
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={isFull || hud.mpStatus === 'connecting'}
                              onClick={() => handleJoinRoom(room.code)}
                              className="px-3 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/70 text-emerald-100 font-display font-bold text-xs transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
                            >
                              {isFull ? 'Full' : 'Join'}
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {hud.mpError && (
                <div className="text-xs text-red-400">{hud.mpError}</div>
              )}
            </div>

            <div className="mt-5 space-y-2.5">
              {vrSupported ? (
                <button
                  type="button"
                  onClick={() => void handleEnterVR(hud.mpRole !== 'client')}
                  className="w-full py-3 px-4 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-display font-bold text-base flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Headset className="w-4 h-4" />
                  <span>
                    {hud.mpRole === 'client'
                      ? 'Enter Co-op in VR'
                      : hud.mpRole === 'host'
                        ? 'Enter Hosted Game (VR)'
                        : 'Play Solo in VR (Quest 3)'}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => engineRef.current?.startDesktopPlay()}
                  className="w-full py-3 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-base flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>
                    {hud.mpRole === 'host'
                      ? 'Start Co-op (Desktop)'
                      : hud.mpRole === 'client'
                        ? 'Waiting for Host'
                        : 'Play Solo (Desktop)'}
                  </span>
                </button>
              )}

              {vrError && (
                <div className="text-xs text-red-400 pt-1">{vrError}</div>
              )}
            </div>

            <div className="mt-4 pt-3 border-t border-slate-800 text-[11px] text-slate-400 flex items-center gap-1.5">
              <Crosshair className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>
                {vrSupported
                  ? 'Trigger shoot · Grip grab/throw · Thumbstick turn/walk'
                  : 'WASD move · Click shoot · R reload · G/T throw · E shop'}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Game Over Overlay */}
      {hud.phase === 'gameover' && (
        <div className="absolute inset-0 z-20 flex items-center justify-center p-6 bg-[#060913]/65">
          <div className="w-full max-w-sm bg-[#0b1120]/95 border border-red-500/50 rounded-xl p-6 shadow-2xl text-center">
            <div className="text-xs font-medium text-red-400">Cart Breached</div>
            <h2 className="font-display text-3xl font-bold text-white mt-1">
              DERAILED
            </h2>

            <div className="grid grid-cols-3 gap-3 mt-5 py-3 border-y border-slate-800">
              <div>
                <div className="text-[11px] text-slate-400">Stop</div>
                <div className="font-display font-bold text-xl text-amber-400 font-mono-num">
                  {hud.wave}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Kills</div>
                <div className="font-display font-bold text-xl text-slate-100 font-mono-num">
                  {hud.kills}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Headshots</div>
                <div className="font-display font-bold text-xl text-sky-300 font-mono-num">
                  {hud.headshots}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => engineRef.current?.restartGame()}
              className="mt-5 w-full py-3 px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-base flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Restart Run</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
