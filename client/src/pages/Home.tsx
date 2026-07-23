import { useState } from "react";
import { useLocation } from "wouter";
import { Activity, Music2, Timer, Maximize, Info, Sliders, Zap, BarChart2, Target } from "lucide-react";
import { useGameStore, type Difficulty, type SessionMode } from "@/lib/store";
import { TRACKS } from "@/lib/tracks";
import { PAD_CAL_KEY } from "@/pages/DancePadCalibrate";

// ─── SVG Arrow (same polygon as canvas, all 4 rotations identical) ───────────
const DIR_ROT = { left: 270, down: 180, up: 0, right: 90 } as const;
type Dir = keyof typeof DIR_ROT;

function ArrowSVG({ dir, color, size = 40 }: { dir: Dir; color: string; size?: number }) {
  const h = size / 2;
  const sw = size * 0.29;
  const ny = -size * 0.15;
  const pts = [
    `0,${-h}`, `${h},${ny}`, `${sw},${ny}`,
    `${sw},${h}`, `${-sw},${h}`, `${-sw},${ny}`, `${-h},${ny}`,
  ].join(' ');
  return (
    <svg width={size} height={size} viewBox={`${-h} ${-h} ${size} ${size}`}
      style={{ transform: `rotate(${DIR_ROT[dir]}deg)`, display: 'block' }}>
      <polygon points={pts} fill={color} />
    </svg>
  );
}

// ─── Difficulty metadata (5 levels) ─────────────────────────────────────────
type DiffMeta = { label: string; color: string; desc: string; hint: string };
const DIFF: Record<Difficulty, DiffMeta> = {
  starter: { label: 'Starter', color: '#c084fc', desc: '1 arrow every 2–3 beats', hint: 'First-timers & warm-up'      },
  easy:    { label: 'Easy',    color: '#3b82f6', desc: '1 arrow every 2 beats',   hint: 'Spacious & predictable'      },
  normal:  { label: 'Normal',  color: '#22c55e', desc: '1 arrow every beat',      hint: 'Steady quarter-note flow'    },
  medium:  { label: 'Medium',  color: '#f97316', desc: 'Beat + occasional fills', hint: 'Half-beats appear sometimes' },
  hard:    { label: 'Hard',    color: '#ef4444', desc: 'Dense fills + doubles',   hint: 'Frequent half-beats & pairs' },
};
const DIFF_KEYS = Object.keys(DIFF) as Difficulty[];

// ─── Background ghost arrows ──────────────────────────────────────────────────
const BG: { dir: Dir; top: number; left: number; size: number; delay: number; color: string }[] = [
  { dir: 'up',    top: 6,  left: 4,  size: 80,  delay: 0,   color: '#ff7a00' },
  { dir: 'down',  top: 22, left: 16, size: 64,  delay: 0.4, color: '#00eaff' },
  { dir: 'left',  top: 38, left: 30, size: 88,  delay: 0.8, color: '#ff7a00' },
  { dir: 'right', top: 56, left: 48, size: 70,  delay: 1.2, color: '#00eaff' },
  { dir: 'up',    top: 72, left: 64, size: 84,  delay: 1.6, color: '#ff7a00' },
  { dir: 'down',  top: 84, left: 80, size: 60,  delay: 0.6, color: '#00eaff' },
  { dir: 'right', top: 14, left: 88, size: 76,  delay: 1.0, color: '#ff7a00' },
  { dir: 'left',  top: 48, left: 7,  size: 68,  delay: 1.4, color: '#00eaff' },
];

const LANE_PREVIEW: { dir: Dir; color: string }[] = [
  { dir: 'left', color: '#ff7a00' }, { dir: 'down',  color: '#00eaff' },
  { dir: 'up',   color: '#ff7a00' }, { dir: 'right', color: '#00eaff' },
];

const PRACTICE_BPM_DEFAULT = 70;

export default function Home() {
  const [, setLocation] = useLocation();
  const setConfig = useGameStore((s) => s.setConfig);

  const [mode, setMode] = useState<SessionMode>('practice');
  const [difficulty, setDifficulty] = useState<Difficulty>(
    () => (localStorage.getItem('fever-diff') as Difficulty) || 'easy'
  );
  const [trackId, setTrackId] = useState(TRACKS[0].id);
  const [practiceBpm, setPracticeBpm] = useState(PRACTICE_BPM_DEFAULT);
  const [duration, setDuration] = useState(180);
  const [hitWindowMs, setHitWindowMs] = useState(350);
  const [trackAccuracy, setTrackAccuracy] = useState(false);
  const [clinicianOpen, setClinicianOpen] = useState(false);
  const isCalibrated = !!localStorage.getItem(PAD_CAL_KEY);

  const track = TRACKS.find(t => t.id === trackId) ?? TRACKS[0];
  const dm    = DIFF[difficulty];
  const bpm   = mode === 'practice' ? practiceBpm : track.bpm;

  const startSession = () => {
    localStorage.setItem('fever-diff', difficulty);
    setConfig({ mode, difficulty, song: trackId, bpm, duration: mode === 'dance' ? 0 : duration, hitWindowMs, trackAccuracy });
    setLocation('/session');
  };

  return (
    <div className="h-screen w-screen overflow-hidden bg-[#EEF2F7] text-gray-800 flex flex-col relative select-none">

      {/* Background ghost arrows */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        {BG.map((a, i) => (
          <div key={i} className="absolute animate-bounce"
            style={{ top: `${a.top}%`, left: `${a.left}%`, opacity: 0.18,
              animationDuration: `${2.6 + i * 0.3}s`, animationDelay: `${a.delay}s` }}>
            <ArrowSVG dir={a.dir} color={a.color} size={a.size} />
          </div>
        ))}
      </div>

      <button onClick={() => document.documentElement.requestFullscreen()}
        className="absolute top-3 right-3 text-gray-400 hover:text-gray-600 text-[10px] font-bold z-20 flex items-center gap-1 transition-colors">
        <Maximize size={12} /> FULLSCREEN
      </button>

      <div className="relative z-10 flex flex-col h-full px-8 pt-4 pb-4 max-w-2xl mx-auto w-full gap-3">

        {/* Title */}
        <div className="text-center">
          <div className="flex items-center justify-center gap-3 mb-1">
            <div className="h-[2px] flex-1 max-w-[52px]" style={{ background: '#ff7a00' }} />
            <span className="text-[9px] font-black uppercase tracking-[0.35em] text-gray-400">
              Binocular Vision Therapy
            </span>
            <div className="h-[2px] flex-1 max-w-[52px]" style={{ background: '#00eaff' }} />
          </div>
          <h1 className="font-black italic tracking-tighter uppercase leading-none"
            style={{ fontSize: 'clamp(3.4rem, 12vw, 6.5rem)' }}>
            <span style={{ color: '#ff7a00' }}>FUSION</span>{' '}
            <span style={{ color: '#00eaff' }}>FEVER</span>
          </h1>
          <div className="flex justify-center gap-5 mt-1 text-[10px] font-black uppercase tracking-widest">
            <span className="text-[#FF4D4D]">🔴 Right Eye — Red</span>
            <span className="text-gray-300">•</span>
            <span className="text-[#4DFF4D]">🟢 Left Eye — Green</span>
          </div>
        </div>

        {/* Lane preview */}
        <div className="flex gap-[2px] rounded-xl overflow-hidden border border-gray-200" style={{ height: 58 }}>
          {LANE_PREVIEW.map(({ dir, color }, i) => (
            <div key={i} className="flex-1 flex items-center justify-center"
              style={{ background: `${color}18`,
                borderRight: i < 3 ? '1px solid #00000008' : 'none' }}>
              <ArrowSVG dir={dir} color={color} size={32} />
            </div>
          ))}
        </div>

        {/* ── Mode tabs ── */}
        <div className="flex gap-1.5 p-1 bg-gray-200/70 rounded-xl border border-gray-300/60">
          {(['practice', 'dance'] as SessionMode[]).map(m => {
            const active = mode === m;
            const Icon = m === 'practice' ? Sliders : Music2;
            return (
              <button key={m} onClick={() => setMode(m)}
                className="flex-1 h-11 rounded-lg font-black text-sm uppercase flex items-center justify-center gap-1.5 transition-all"
                style={{
                  background: active ? (m === 'practice' ? '#00eaff' : '#ff7a00') : 'transparent',
                  color:      active ? '#000' : '#6B7280',
                }}>
                <Icon size={12} />
                {m === 'practice' ? 'Practice Mode' : 'Dance Mode'}
              </button>
            );
          })}
        </div>

        {/* ── Settings card ── */}
        <div className="flex flex-col gap-2.5 bg-white/80 border border-gray-200 rounded-2xl p-3.5 shadow-sm">

          {/* Difficulty — 5 levels */}
          <div>
            <label className="text-[9px] font-black uppercase tracking-widest flex items-center gap-1.5 mb-1.5"
              style={{ color: dm.color }}>
              <Activity className="w-3 h-3" /> Difficulty
              <span className="ml-auto text-gray-500 font-bold normal-case tracking-normal text-[9px]">
                {dm.desc}
              </span>
            </label>
            <div className="grid grid-cols-5 gap-1">
              {DIFF_KEYS.map(d => {
                const meta = DIFF[d];
                const active = difficulty === d;
                return (
                  <button key={d} data-testid={`button-difficulty-${d}`}
                    onClick={() => setDifficulty(d)}
                    className="h-11 font-black uppercase rounded-xl border-2 text-[10px] transition-all hover:scale-[1.04]"
                    style={{
                      background:  active ? meta.color : 'transparent',
                      color:       active ? '#fff' : '#6B7280',
                      borderColor: active ? meta.color : '#D1D5DB',
                    }}>
                    {meta.label}
                  </button>
                );
              })}
            </div>
            <p className="text-[9px] text-gray-500 mt-1 pl-0.5">{dm.hint}</p>
          </div>

          {/* Practice: BPM slider */}
          {mode === 'practice' && (
            <div>
              <label className="text-[9px] font-black uppercase tracking-widest text-[#0ea5e9] flex items-center gap-1.5 mb-2">
                <Zap className="w-3 h-3" /> Tempo
                <span className="ml-auto text-gray-800 font-black text-base">
                  {practiceBpm} <span className="text-gray-400 text-[9px] font-bold">BPM</span>
                </span>
              </label>
              <input
                type="range" min={20} max={150} step={1}
                value={practiceBpm}
                onChange={e => setPracticeBpm(parseInt(e.target.value))}
                className="w-full h-3 rounded-full appearance-none cursor-pointer"
                style={{
                  accentColor: '#00eaff',
                  background: `linear-gradient(to right, #ff7a00 0%, #00eaff ${((practiceBpm - 20) / 130) * 100}%, #D1D5DB ${((practiceBpm - 20) / 130) * 100}%, #D1D5DB 100%)`,
                }}
              />
              <div className="flex justify-between text-[8px] text-gray-400 mt-1 font-bold">
                <span>20 — slow</span><span>70 — sweet spot</span><span>150 — fast</span>
              </div>
            </div>
          )}

          {/* Dance: Track selector */}
          {mode === 'dance' && (
            <div>
              <label className="text-[9px] font-black uppercase tracking-widest text-gray-500 flex items-center gap-1.5 mb-1.5">
                <Music2 className="w-3 h-3" /> Track
                <span className="ml-auto text-gray-400 font-bold normal-case text-[9px]">
                  {track.bpm} BPM · {track.genre}
                </span>
              </label>
              <select data-testid="select-song" value={trackId}
                onChange={e => setTrackId(e.target.value)}
                className="w-full h-9 bg-white text-gray-800 px-3 rounded-xl border border-gray-200 font-bold text-xs focus:outline-none focus:border-gray-300">
                {TRACKS.map(t => (
                  <option key={t.id} value={t.id} className="bg-white">
                    {t.title} ({t.bpm} BPM)
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Duration — only shown in practice mode */}
          {mode === 'practice' && (
            <div>
              <label className="text-[9px] font-black uppercase tracking-widest text-gray-500 flex items-center gap-1.5 mb-1.5">
                <Timer className="w-3 h-3" /> Duration
              </label>
              <div className="grid grid-cols-5 gap-1.5">
                {[1, 2, 3, 5, 10].map(m => {
                  const v = m * 60;
                  const active = duration === v;
                  return (
                    <button key={m} data-testid={`button-duration-${m}`}
                      onClick={() => setDuration(v)}
                      className="h-9 rounded-xl border-2 font-black text-xs transition-all"
                      style={{
                        background:  active ? '#00eaff' : 'transparent',
                        color:       active ? '#000' : '#6B7280',
                        borderColor: active ? '#00eaff' : '#D1D5DB',
                      }}>
                      {m}m
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {/* ── Clinician Setup (collapsible) ── */}
          <div className="pt-2 border-t border-gray-100">
            <button
              data-testid="button-clinician-toggle"
              onClick={() => setClinicianOpen(v => !v)}
              className="w-full flex items-center justify-between group"
            >
              <span className="text-[9px] font-black uppercase tracking-widest text-gray-400 flex items-center gap-1.5">
                <Info className="w-3 h-3" /> Clinician Setup
              </span>
              <span className="text-[9px] text-gray-300 group-hover:text-gray-400 transition-colors">
                {clinicianOpen ? '▲ hide' : '▼ show'}
              </span>
            </button>

            {clinicianOpen && <>
            {/* Dance pad calibration */}
            <div className="flex items-center justify-between mb-2.5 mt-2.5">
              <div>
                <p className="text-[9px] font-black uppercase tracking-widest text-gray-500">Dance Pad</p>
                <p className="text-[8px] text-gray-400">
                  {isCalibrated ? '✓ Calibrated — custom button mapping active' : 'Auto-detect: arrow keys or standard gamepad'}
                </p>
              </div>
              <button
                data-testid="button-calibrate"
                onClick={() => setLocation('/pad-calibrate')}
                className="px-3 py-1.5 rounded-xl border-2 font-black text-[9px] uppercase transition-all hover:scale-[1.03]"
                style={{
                  borderColor: isCalibrated ? '#00eaff' : '#E5E7EB',
                  color:       isCalibrated ? '#0ea5e9' : '#9CA3AF',
                  background:  isCalibrated ? '#00eaff12' : 'transparent',
                }}>
                {isCalibrated ? 'Re-calibrate' : 'Calibrate'}
              </button>
            </div>

            {/* Hit window */}
            <div className="mb-2.5">
              <div className="flex items-center gap-1.5 mb-1.5">
                <Target className="w-3 h-3 text-gray-400" />
                <p className="text-[9px] font-black uppercase tracking-widest text-gray-500">Hit Window</p>
                <span className="ml-auto text-[8px] text-gray-400 font-bold">
                  {hitWindowMs === 200 ? 'Precise' : hitWindowMs === 350 ? 'Standard' : 'Relaxed'}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1">
                {([
                  { ms: 200, label: '200 ms', sub: 'Precise'  },
                  { ms: 350, label: '350 ms', sub: 'Standard' },
                  { ms: 500, label: '500 ms', sub: 'Relaxed'  },
                ]).map(({ ms, label, sub }) => {
                  const active = hitWindowMs === ms;
                  return (
                    <button key={ms}
                      data-testid={`button-window-${ms}`}
                      onClick={() => setHitWindowMs(ms)}
                      className="h-10 rounded-xl border-2 font-bold text-[9px] flex flex-col items-center justify-center gap-0.5 transition-all hover:scale-[1.03]"
                      style={{
                        background:  active ? '#ff7a0015' : 'transparent',
                        color:       active ? '#ff7a00'   : '#9CA3AF',
                        borderColor: active ? '#ff7a00'   : '#E5E7EB',
                      }}>
                      <span className="font-black">{sub}</span>
                      <span className="text-[8px] opacity-70">{label}</span>
                    </button>
                  );
                })}
              </div>
              <p className="text-[8px] text-gray-400 mt-1 pl-0.5">
                Good hit ± {hitWindowMs} ms · Accepted ± {hitWindowMs + 150} ms · Dance pad: use Relaxed
              </p>
            </div>

            {/* Track accuracy toggle */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <BarChart2 className="w-3 h-3 text-gray-400" />
                <div>
                  <p className="text-[9px] font-black uppercase tracking-widest text-gray-500">Track Accuracy</p>
                  <p className="text-[8px] text-gray-400">Detailed hit/miss summary shown after session</p>
                </div>
              </div>
              <button
                data-testid="button-track-accuracy"
                onClick={() => setTrackAccuracy(v => !v)}
                className="relative w-11 h-6 rounded-full border-2 transition-all flex-shrink-0"
                style={{
                  background:  trackAccuracy ? '#00eaff' : '#E5E7EB',
                  borderColor: trackAccuracy ? '#00eaff' : '#D1D5DB',
                }}>
                <span className="absolute top-0.5 transition-all rounded-full w-4 h-4 bg-white shadow"
                  style={{ left: trackAccuracy ? '22px' : '2px' }} />
              </button>
            </div>
            </>}
          </div>

        </div>

        {/* Clinician note */}
        <div className="flex items-start gap-2 px-0.5">
          <Info className="w-3 h-3 text-gray-400 mt-0.5 flex-shrink-0" />
          <p className="text-[8.5px] text-gray-500 leading-relaxed font-medium">
            No score or failure penalties. Observe for suppression, head posture, laterality confusion, and fixation.
          </p>
        </div>

        {/* Start */}
        <button data-testid="button-start" onClick={startSession}
          className="w-full rounded-2xl font-black italic uppercase text-black text-2xl transition-all hover:scale-[1.02] active:scale-[0.98]"
          style={{
            height: 76,
            background: 'linear-gradient(120deg, #ff7a00 0%, #ff4400 40%, #00eaff 100%)',
            boxShadow: '0 4px 24px #ff7a0030, 0 2px 12px #00eaff18',
          }}>
          START SESSION
        </button>
      </div>
    </div>
  );
}
