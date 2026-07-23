import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";

const C_ORANGE = "#ff7a00";
const C_CYAN   = "#00eaff";

type CalEntry =
  | { type: 'keyboard'; code: string }
  | { type: 'gamepad'; btnIndex: number };

export type PadCalMap = {
  left:  CalEntry;
  down:  CalEntry;
  up:    CalEntry;
  right: CalEntry;
};

export const PAD_CAL_KEY = 'ff-pad-calibration';

const STEPS: { dir: keyof PadCalMap; label: string; rotate: number; color: string }[] = [
  { dir: 'left',  label: 'LEFT',  rotate: 270, color: C_ORANGE },
  { dir: 'down',  label: 'DOWN',  rotate: 180, color: C_CYAN   },
  { dir: 'up',    label: 'UP',    rotate: 0,   color: C_ORANGE },
  { dir: 'right', label: 'RIGHT', rotate: 90,  color: C_CYAN   },
];

function BigArrow({ rotate, color }: { rotate: number; color: string }) {
  const S = 120;
  const h = S / 2;
  const sw = S * 0.29;
  const ny = -S * 0.15;
  const pts = [
    `0,${-h}`, `${h},${ny}`, `${sw},${ny}`,
    `${sw},${h}`, `${-sw},${h}`, `${-sw},${ny}`, `${-h},${ny}`,
  ].join(' ');
  return (
    <svg width={S} height={S} viewBox={`${-h} ${-h} ${S} ${S}`}
      style={{ transform: `rotate(${rotate}deg)`, filter: `drop-shadow(0 0 22px ${color})` }}>
      <polygon points={pts} fill={color} />
    </svg>
  );
}

export default function DancePadCalibrate() {
  const [, setLocation] = useLocation();
  const [step, setStep]       = useState(0);
  const [captured, setCaptured] = useState(false);
  const [done, setDone]         = useState(false);
  const partialRef = useRef<Partial<PadCalMap>>({});
  const listenRef  = useRef(true);

  const advance = (entry: CalEntry) => {
    if (!listenRef.current) return;
    listenRef.current = false;
    const dir = STEPS[step].dir;
    partialRef.current[dir] = entry;
    setCaptured(true);

    setTimeout(() => {
      const nextStep = step + 1;
      if (nextStep >= STEPS.length) {
        localStorage.setItem(PAD_CAL_KEY, JSON.stringify(partialRef.current));
        setDone(true);
      } else {
        setStep(nextStep);
        setCaptured(false);
        listenRef.current = true;
      }
    }, 900);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!listenRef.current) return;
      if (['Escape'].includes(e.key)) return;
      e.preventDefault();
      advance({ type: 'keyboard', code: e.code });
    };
    window.addEventListener('keydown', onKeyDown);

    let rafId: number;
    const prevBtns = new Array(32).fill(false);
    const pollGamepad = () => {
      if (listenRef.current) {
        const pads = navigator.getGamepads?.() ?? [];
        for (const gp of pads) {
          if (!gp) continue;
          gp.buttons.forEach((btn, i) => {
            if (btn.pressed && !prevBtns[i]) {
              advance({ type: 'gamepad', btnIndex: i });
            }
            prevBtns[i] = btn.pressed;
          });
        }
      }
      rafId = requestAnimationFrame(pollGamepad);
    };
    rafId = requestAnimationFrame(pollGamepad);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      cancelAnimationFrame(rafId);
    };
  }, [step]);

  const clearAndHome = () => {
    localStorage.removeItem(PAD_CAL_KEY);
    setLocation('/');
  };

  const s = STEPS[step] ?? STEPS[0];

  if (done) return (
    <div className="fixed inset-0 flex flex-col items-center justify-center gap-6"
      style={{ background: '#0a0a12' }}>
      <p className="font-black text-sm uppercase tracking-widest" style={{ color: C_ORANGE }}>
        Fusion Fever
      </p>
      <div className="text-7xl">✅</div>
      <h1 className="text-4xl font-black uppercase" style={{ color: C_CYAN }}>
        Calibration Saved!
      </h1>
      <p className="text-white/50 text-sm max-w-xs text-center">
        All 4 directions mapped. The game will use these settings every session.
      </p>
      <button onClick={() => setLocation('/')}
        className="mt-4 px-10 py-4 rounded-2xl font-black text-xl uppercase"
        style={{ background: C_CYAN, color: '#000' }}>
        BACK TO MENU
      </button>
      <button onClick={clearAndHome}
        className="text-white/25 text-xs font-bold underline">
        Clear calibration &amp; use defaults
      </button>
    </div>
  );

  return (
    <div className="fixed inset-0 flex flex-col items-center justify-center gap-8"
      style={{ background: '#0a0a12' }}>

      <p className="font-black text-sm uppercase tracking-widest" style={{ color: C_ORANGE }}>
        Dance Pad Calibration
      </p>

      {/* Progress dots */}
      <div className="flex gap-3">
        {STEPS.map((st, i) => (
          <div key={i} className="w-3 h-3 rounded-full transition-all"
            style={{
              background: i < step ? C_CYAN : i === step ? st.color : '#333',
              boxShadow: i === step ? `0 0 12px ${st.color}` : 'none',
            }} />
        ))}
      </div>

      {/* Arrow */}
      <div className="transition-all" style={{ opacity: captured ? 0.4 : 1 }}>
        <BigArrow rotate={s.rotate} color={s.color} />
      </div>

      {/* Instruction */}
      {captured ? (
        <div className="text-center">
          <p className="text-3xl font-black" style={{ color: C_CYAN }}>✓ Captured!</p>
          <p className="text-white/40 text-sm mt-1">Next direction loading…</p>
        </div>
      ) : (
        <div className="text-center">
          <p className="text-white/40 text-sm uppercase tracking-widest mb-2">
            Step {step + 1} of {STEPS.length}
          </p>
          <p className="text-white text-2xl font-black">
            Step on the{' '}
            <span style={{ color: s.color }}>{s.label}</span>{' '}
            panel
          </p>
          <p className="text-white/30 text-sm mt-2">
            Any key or button — keyboard or dance pad
          </p>
        </div>
      )}

      <button onClick={() => setLocation('/')}
        className="absolute bottom-8 text-white/20 text-xs font-bold hover:text-white/40 transition-colors">
        ← Cancel — use defaults
      </button>
    </div>
  );
}
