import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { Maximize } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useGameStore } from "@/lib/store";
import { globalAudio } from "@/lib/audio";
import { TRACKS, SectionType } from "@/lib/tracks";
import { useCreateSession } from "@/hooks/use-sessions";

const C_ORANGE = "#ff7a00";
const C_CYAN   = "#00eaff";
const C_DARK   = "#EEF2F7";

// Arrow polygon size — uniform square bounding box for all 4 rotations
const S = 66;

// Standard DDR lane directions: ← ↓ ↑ →
// direction 0=UP 1=RIGHT 2=DOWN 3=LEFT
const LANE_DIRECTIONS = [3, 2, 0, 1]; // lane 0→left, 1→down, 2→up, 3→right

// ─── Draw the shared DDR polygon ─────────────────────────────────────────────
// All 4 rotations use the same path — visual weight is identical
// scale > 1.0 briefly enlarges the arrow when near the hit zone
function drawArrow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  direction: number,
  color: string,
  alpha = 1,
  glowRadius = 0,
  scale = 1.0
) {
  const sw = S * 0.29;
  const ny = -S * 0.15;

  ctx.save();
  ctx.translate(x, y);
  if (scale !== 1.0) ctx.scale(scale, scale);
  ctx.rotate((direction * Math.PI) / 2);
  ctx.globalAlpha = alpha;

  if (glowRadius > 0) {
    ctx.shadowColor = color;
    ctx.shadowBlur  = glowRadius;
  }

  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0,       -S * 0.5);
  ctx.lineTo( S * 0.5, ny);
  ctx.lineTo( sw,      ny);
  ctx.lineTo( sw,      S * 0.5);
  ctx.lineTo(-sw,      S * 0.5);
  ctx.lineTo(-sw,      ny);
  ctx.lineTo(-S * 0.5, ny);
  ctx.closePath();
  ctx.fill();

  ctx.shadowBlur  = 0;
  ctx.globalAlpha = 1;
  ctx.restore();
}

// ─── Arrow object ─────────────────────────────────────────────────────────────
class Arrow {
  y       = -S;
  wasHit  = false;
  constructor(
    public lane:         number,
    public targetTime:   number,
    public color:        string,
    public holdDuration: number = 0, // seconds; 0 = tap note
  ) {}

  update(currentTime: number, timingY: number, pps: number) {
    const timeToTarget = this.targetTime - currentTime;
    this.y = timingY - timeToTarget * pps;
  }
}

// ─── Floating feedback message ────────────────────────────────────────────────
interface FeedbackMsg {
  text: string;
  x: number;
  y: number;
  alpha: number;
  vy: number; // upward drift
}

const ENCOURAGEMENTS = [
  'Nice timing!', 'Keep going!', "You're doing great!", 'Great job!',
  'Keep it up!', 'Awesome!', 'Looking good!', 'Stay focused!',
];

// ─── Chart generation: pattern library ────────────────────────────────────────
// Lanes: 0=Left  1=Down  2=Up  3=Right  (matches LANE_DIRECTIONS = [3,2,0,1])
//
// Notes are placed on a 16th-note grid within a bar (0-15).
//   quarter note   = every 4  (offsets 0, 4, 8, 12)
//   eighth note    = every 2  (offsets 0, 2, 4, 6 ...)
//   half note      = every 8  (offsets 0, 8)
//
// Each PatternBlock is one bar of choreography. The engine picks a new block at
// every bar boundary (beatNumber === 0) based on difficulty + musical section.

interface NoteEvent {
  offset: number;  // 16th-note offset from bar start (0-15)
  lane:   number;  // 0=L, 1=D, 2=U, 3=R
  hold?:  number;  // hold duration in 16th notes (undefined/0 = tap)
}

type PatternCategory = 'single' | 'alternating' | 'run' | 'run8th' | 'dense' | 'hold' | 'repeated' | 'doubles';

interface PatternBlock { name: string; cat: PatternCategory; notes: NoteEvent[]; }

// n() shorthand
const n = (offset: number, lane: number, hold?: number): NoteEvent =>
  hold ? { offset, lane, hold } : { offset, lane };

const PATTERN_LIBRARY: PatternBlock[] = [
  // ── Singles / sparse (1 note per bar) ────────────────────────────────────
  { name: 'single-L',       cat: 'single',      notes: [n(0,0)] },
  { name: 'single-R',       cat: 'single',      notes: [n(0,3)] },
  { name: 'single-D',       cat: 'single',      notes: [n(0,1)] },
  { name: 'single-U',       cat: 'single',      notes: [n(0,2)] },

  // ── Half-note pairs (2 per bar at offsets 0+8) — the easy DDR pool ────────
  // Same-lane jacks
  { name: 'rep-L',          cat: 'repeated',    notes: [n(0,0), n(8,0)] },
  { name: 'rep-R',          cat: 'repeated',    notes: [n(0,3), n(8,3)] },
  { name: 'rep-D',          cat: 'repeated',    notes: [n(0,1), n(8,1)] },
  { name: 'rep-U',          cat: 'repeated',    notes: [n(0,2), n(8,2)] },
  // Side-to-side steps
  { name: 'half-L-R',       cat: 'repeated',    notes: [n(0,0), n(8,3)] },
  { name: 'half-R-L',       cat: 'repeated',    notes: [n(0,3), n(8,0)] },
  // Up-down steps
  { name: 'half-D-U',       cat: 'repeated',    notes: [n(0,1), n(8,2)] },
  { name: 'half-U-D',       cat: 'repeated',    notes: [n(0,2), n(8,1)] },
  // Cross-body diagonals
  { name: 'half-L-U',       cat: 'repeated',    notes: [n(0,0), n(8,2)] },
  { name: 'half-U-L',       cat: 'repeated',    notes: [n(0,2), n(8,0)] },
  { name: 'half-R-D',       cat: 'repeated',    notes: [n(0,3), n(8,1)] },
  { name: 'half-D-R',       cat: 'repeated',    notes: [n(0,1), n(8,3)] },
  { name: 'half-L-D',       cat: 'repeated',    notes: [n(0,0), n(8,1)] },
  { name: 'half-D-L',       cat: 'repeated',    notes: [n(0,1), n(8,0)] },
  { name: 'half-R-U',       cat: 'repeated',    notes: [n(0,3), n(8,2)] },
  { name: 'half-U-R',       cat: 'repeated',    notes: [n(0,2), n(8,3)] },
  { name: 'rep3-L',         cat: 'run',         notes: [n(0,0), n(8,0), n(12,3)] },
  { name: 'rep3-R',         cat: 'run',         notes: [n(0,3), n(8,3), n(12,0)] },

  // ── Alternating pairs (quarter notes, 4 per bar) ──────────────────────────
  { name: 'alt-LR',         cat: 'alternating', notes: [n(0,0),n(4,3),n(8,0),n(12,3)] },
  { name: 'alt-RL',         cat: 'alternating', notes: [n(0,3),n(4,0),n(8,3),n(12,0)] },
  { name: 'alt-DU',         cat: 'alternating', notes: [n(0,1),n(4,2),n(8,1),n(12,2)] },
  { name: 'alt-UD',         cat: 'alternating', notes: [n(0,2),n(4,1),n(8,2),n(12,1)] },
  { name: 'alt-LU',         cat: 'alternating', notes: [n(0,0),n(4,2),n(8,0),n(12,2)] },
  { name: 'alt-RD',         cat: 'alternating', notes: [n(0,3),n(4,1),n(8,3),n(12,1)] },
  { name: 'alt-LD',         cat: 'alternating', notes: [n(0,0),n(4,1),n(8,0),n(12,1)] },
  { name: 'alt-RU',         cat: 'alternating', notes: [n(0,3),n(4,2),n(8,3),n(12,2)] },

  // ── 4-note runs (quarter notes, sweeping across lanes) ────────────────────
  { name: 'run-asc',        cat: 'run',         notes: [n(0,0),n(4,1),n(8,2),n(12,3)] },
  { name: 'run-desc',       cat: 'run',         notes: [n(0,3),n(4,2),n(8,1),n(12,0)] },
  { name: 'run-box',        cat: 'run',         notes: [n(0,0),n(4,1),n(8,3),n(12,2)] },
  { name: 'run-rbox',       cat: 'run',         notes: [n(0,3),n(4,2),n(8,0),n(12,1)] },
  { name: 'run-cross',      cat: 'run',         notes: [n(0,0),n(4,3),n(8,1),n(12,2)] },
  { name: 'run-rcross',     cat: 'run',         notes: [n(0,3),n(4,0),n(8,2),n(12,1)] },
  { name: 'run-zigL',       cat: 'run',         notes: [n(0,0),n(4,2),n(8,1),n(12,3)] },
  { name: 'run-zigR',       cat: 'run',         notes: [n(0,3),n(4,1),n(8,2),n(12,0)] },
  { name: 'run-split',      cat: 'run',         notes: [n(0,0),n(4,3),n(8,3),n(12,0)] },
  { name: 'run-gallop',     cat: 'run',         notes: [n(0,0),n(4,1),n(8,0),n(12,3)] },
  { name: 'run-rgallop',    cat: 'run',         notes: [n(0,3),n(4,2),n(8,3),n(12,0)] },
  // Half-bar stair (3 notes, nice with next pattern)
  { name: 'run-h-asc',      cat: 'run',         notes: [n(0,0),n(4,1),n(8,2),n(12,2)] },
  { name: 'run-h-desc',     cat: 'run',         notes: [n(0,3),n(4,2),n(8,1),n(12,1)] },
  // Clockwise / counter-clockwise spins (DDR staple)
  { name: 'run-spin-cw',    cat: 'run',         notes: [n(0,3),n(4,2),n(8,0),n(12,1)] }, // R U L D
  { name: 'run-spin-ccw',   cat: 'run',         notes: [n(0,0),n(4,1),n(8,3),n(12,2)] }, // L D R U
  // Jack patterns — same panel twice with a change in-between
  { name: 'run-jack-L',     cat: 'run',         notes: [n(0,0),n(4,3),n(8,0),n(12,2)] }, // L R L U
  { name: 'run-jack-R',     cat: 'run',         notes: [n(0,3),n(4,0),n(8,3),n(12,1)] }, // R L R D
  { name: 'run-jack-D',     cat: 'run',         notes: [n(0,1),n(4,2),n(8,1),n(12,3)] }, // D U D R
  { name: 'run-jack-U',     cat: 'run',         notes: [n(0,2),n(4,1),n(8,2),n(12,0)] }, // U D U L
  // Wave patterns — smooth arcs across the pad
  { name: 'run-wave-out',   cat: 'run',         notes: [n(0,1),n(4,0),n(8,3),n(12,2)] }, // D L R U
  { name: 'run-wave-in',    cat: 'run',         notes: [n(0,0),n(4,2),n(8,1),n(12,3)] }, // L U D R
  // Diagonal hops (skip over adjacent panels)
  { name: 'run-diag-a',     cat: 'run',         notes: [n(0,0),n(4,2),n(8,3),n(12,1)] }, // L U R D
  { name: 'run-diag-b',     cat: 'run',         notes: [n(0,3),n(4,1),n(8,0),n(12,2)] }, // R D L U
  // Stutter-step (one direction repeated before continuing)
  { name: 'run-stutter-L',  cat: 'run',         notes: [n(0,0),n(4,0),n(8,3),n(12,2)] }, // L L R U
  { name: 'run-stutter-R',  cat: 'run',         notes: [n(0,3),n(4,3),n(8,0),n(12,1)] }, // R R L D

  // ── Dense: quarter notes + 1–2 eighth-note fills (for Medium) ────────────
  // 5-note patterns — one extra eighth note sprinkled between beats
  { name: 'dense-asc',      cat: 'dense', notes: [n(0,0),n(4,1),n(6,2),n(8,3),n(12,0)] },
  { name: 'dense-desc',     cat: 'dense', notes: [n(0,3),n(4,2),n(6,1),n(8,0),n(12,3)] },
  { name: 'dense-LR',       cat: 'dense', notes: [n(0,0),n(4,3),n(6,0),n(8,1),n(12,2)] },
  { name: 'dense-RL',       cat: 'dense', notes: [n(0,3),n(4,0),n(6,3),n(8,2),n(12,1)] },
  { name: 'dense-DU',       cat: 'dense', notes: [n(0,1),n(4,2),n(6,1),n(8,0),n(12,3)] },
  { name: 'dense-UD',       cat: 'dense', notes: [n(0,2),n(4,1),n(6,2),n(8,3),n(12,0)] },
  { name: 'dense-end-asc',  cat: 'dense', notes: [n(0,0),n(4,1),n(8,2),n(10,3),n(12,0)] },
  { name: 'dense-end-desc', cat: 'dense', notes: [n(0,3),n(4,2),n(8,1),n(10,0),n(12,3)] },
  { name: 'dense-end-LR',   cat: 'dense', notes: [n(0,0),n(4,3),n(8,0),n(10,3),n(12,1)] },
  { name: 'dense-end-RL',   cat: 'dense', notes: [n(0,3),n(4,0),n(8,3),n(10,0),n(12,2)] },
  // 6-note patterns — two extra eighth notes
  { name: 'dense6-mid',     cat: 'dense', notes: [n(0,0),n(4,1),n(6,2),n(8,3),n(10,2),n(12,1)] },
  { name: 'dense6-rev',     cat: 'dense', notes: [n(0,3),n(4,2),n(6,1),n(8,0),n(10,1),n(12,2)] },
  { name: 'dense6-cross',   cat: 'dense', notes: [n(0,0),n(4,3),n(6,1),n(8,2),n(10,0),n(12,3)] },
  { name: 'dense6-late',    cat: 'dense', notes: [n(0,0),n(4,1),n(8,0),n(10,3),n(12,2),n(14,1)] },

  // ── 8th-note runs (denser; hard drop sections) ────────────────────────────
  { name: 'run8-asc',       cat: 'run8th',      notes: [n(0,0),n(2,1),n(4,2),n(6,3),n(8,2),n(10,1),n(12,0),n(14,1)] },
  { name: 'run8-desc',      cat: 'run8th',      notes: [n(0,3),n(2,2),n(4,1),n(6,0),n(8,1),n(10,2),n(12,3),n(14,2)] },
  { name: 'run8-alt-LR',    cat: 'run8th',      notes: [n(0,0),n(2,3),n(4,0),n(6,3),n(8,1),n(10,2),n(12,1),n(14,2)] },
  { name: 'run8-cross',     cat: 'run8th',      notes: [n(0,0),n(2,3),n(4,1),n(6,2),n(8,0),n(10,3),n(12,1),n(14,2)] },
  // Half-bar 8th then quarter rest
  { name: 'run8-first',     cat: 'run8th',      notes: [n(0,0),n(2,1),n(4,2),n(6,3),n(8,3),n(12,0)] },
  { name: 'run8-last',      cat: 'run8th',      notes: [n(0,0),n(4,3),n(8,0),n(10,1),n(12,2),n(14,3)] },

  // ── Hold notes (arrowhead + tail to hold) ────────────────────────────────
  // hold value = 16th notes to hold (4 = 1 beat, 8 = 2 beats, 12 = 3 beats)
  { name: 'hold-L-s',       cat: 'hold',        notes: [n(0,0,4)] },
  { name: 'hold-R-s',       cat: 'hold',        notes: [n(0,3,4)] },
  { name: 'hold-D-s',       cat: 'hold',        notes: [n(0,1,4)] },
  { name: 'hold-U-s',       cat: 'hold',        notes: [n(0,2,4)] },
  { name: 'hold-L-m',       cat: 'hold',        notes: [n(0,0,8)] },
  { name: 'hold-R-m',       cat: 'hold',        notes: [n(0,3,8)] },
  { name: 'hold-D-m',       cat: 'hold',        notes: [n(0,1,8)] },
  { name: 'hold-U-m',       cat: 'hold',        notes: [n(0,2,8)] },
  // hold + followup tap
  { name: 'hold-L+R',       cat: 'hold',        notes: [n(0,0,6), n(8,3)] },
  { name: 'hold-R+L',       cat: 'hold',        notes: [n(0,3,6), n(8,0)] },
  { name: 'hold-D+U',       cat: 'hold',        notes: [n(0,1,6), n(8,2)] },
  { name: 'hold-U+D',       cat: 'hold',        notes: [n(0,2,6), n(8,1)] },

  // ── Doubles: two arrows land at the same moment ───────────────────────────
  // Two NoteEvents sharing the same offset spawn simultaneously.
  // Only used on Hard. Pairs chosen for foot-friendly readability (no 3- or 4-wide).
  // Simple double pairs (one hit + singles rest of bar)
  { name: 'dbl-LR',         cat: 'doubles',     notes: [n(0,0),n(0,3),n(8,1),n(12,2)] },
  { name: 'dbl-DU',         cat: 'doubles',     notes: [n(0,1),n(0,2),n(8,0),n(12,3)] },
  { name: 'dbl-LD',         cat: 'doubles',     notes: [n(0,0),n(0,1),n(8,3),n(12,2)] },
  { name: 'dbl-RU',         cat: 'doubles',     notes: [n(0,3),n(0,2),n(8,0),n(12,1)] },
  // Double mid-run: stair → double → stair
  { name: 'dbl-run-LR',     cat: 'doubles',     notes: [n(0,0),n(4,1),n(8,0),n(8,3),n(12,2)] },
  { name: 'dbl-run-RL',     cat: 'doubles',     notes: [n(0,3),n(4,2),n(8,3),n(8,0),n(12,1)] },
  { name: 'dbl-run-DU',     cat: 'doubles',     notes: [n(0,1),n(4,0),n(8,1),n(8,2),n(12,3)] },
  { name: 'dbl-run-UD',     cat: 'doubles',     notes: [n(0,2),n(4,3),n(8,2),n(8,1),n(12,0)] },
  // 8th-note runs ending in a double
  { name: 'dbl-run8-LR',    cat: 'doubles',     notes: [n(0,0),n(2,1),n(4,2),n(6,3),n(8,0),n(8,3),n(12,1)] },
  { name: 'dbl-run8-RL',    cat: 'doubles',     notes: [n(0,3),n(2,2),n(4,1),n(6,0),n(8,3),n(8,0),n(12,2)] },
  // Double at beat 3, preceded by singles
  { name: 'dbl-late-LR',    cat: 'doubles',     notes: [n(0,0),n(4,3),n(8,1),n(12,0),n(12,3)] },
  { name: 'dbl-late-DU',    cat: 'doubles',     notes: [n(0,1),n(4,2),n(8,0),n(12,1),n(12,2)] },
  // Two doubles per bar (for drop sections only)
  { name: 'dbl-dbl-LRDU',   cat: 'doubles',     notes: [n(0,0),n(0,3),n(8,1),n(8,2)] },
  { name: 'dbl-dbl-DULR',   cat: 'doubles',     notes: [n(0,1),n(0,2),n(8,0),n(8,3)] },
];

// ── Section → allowed pattern categories ──────────────────────────────────────
// Sections add musical flavour; the DIFF_PALETTE is the true density gatekeeper.
// Verse (the practice-mode default) must include all categories so medium/hard
// get their fills even when no song sections are detected.
const SECTION_PALETTES: Record<SectionType, PatternCategory[]> = {
  intro:     ['single', 'repeated'],
  verse:     ['single', 'repeated', 'alternating', 'run', 'dense', 'run8th', 'doubles'],
  build:     ['alternating', 'run', 'dense', 'run8th', 'doubles'],
  drop:      ['run', 'dense', 'run8th', 'doubles', 'alternating'],
  breakdown: ['single', 'repeated', 'alternating'],
  outro:     ['single', 'repeated', 'alternating'],
};

// ── Difficulty constraints ────────────────────────────────────────────────────
// Each level's palette GUARANTEES the correct note density:
//   starter  → 1–2 half notes per bar  (1 arrow every 2–3 beats)
//   easy     → exactly 2 half notes    (1 arrow every 2 beats)
//   normal   → exactly 4 quarter notes (1 arrow every beat)
//   medium   → 4–6 notes  (quarter notes + occasional 8th fills via 'dense')
//   hard     → 5–8 notes  (dense fills + full 8th runs + doubles)
const DIFF_PALETTE: Record<string, PatternCategory[]> = {
  // starter : 1 note every 2–4 beats — single mixes 1-note and 2-note-per-bar entries
  starter: ['single'],
  // easy    : half-note pairs (varied lanes) + occasional single-note rest bars
  easy:    ['repeated', 'single'],
  // normal  : 1 note every beat — pure quarter-note patterns
  normal:  ['alternating', 'run'],
  // medium  : quarter notes + occasional 8th fills — no hold (hold drops density to 1-2/bar)
  medium:  ['alternating', 'run', 'dense'],
  // hard    : dense 8th runs + doubles — no hold to keep density high
  hard:    ['run8th', 'dense', 'run', 'doubles'],
};
const DIFF_HOLD_MAX: Record<string, number> = {
  starter: 0, easy: 0, normal: 0, medium: 0, hard: 0,
};

// ── Pattern picker ────────────────────────────────────────────────────────────
function pickPattern(diff: string, section: SectionType, prevName: string): PatternBlock {
  const secCats  = SECTION_PALETTES[section] ?? ['single'];
  const diffCats = DIFF_PALETTE[diff]        ?? ['single'];
  const holdMax  = DIFF_HOLD_MAX[diff]       ?? 0;

  // Intersection of section + difficulty categories
  const allowed = secCats.filter(c => diffCats.includes(c));
  const cats     = allowed.length > 0 ? allowed : diffCats.slice(0, 2);

  let pool = PATTERN_LIBRARY.filter(p => {
    if (!cats.includes(p.cat)) return false;
    if (p.cat === 'hold') {
      const mx = Math.max(...p.notes.map(e => e.hold ?? 0));
      if (mx > holdMax) return false;
    }
    return true;
  });
  if (pool.length === 0) pool = PATTERN_LIBRARY.filter(p => p.cat === 'single');

  const candidates = pool.filter(p => p.name !== prevName);
  const source     = candidates.length > 0 ? candidates : pool;
  return source[Math.floor(Math.random() * source.length)];
}

export default function Session() {
  const [, setLocation] = useLocation();
  const config    = useGameStore((s) => s.config);
  const clearConfig = useGameStore((s) => s.clearConfig);
  const saveSession = useCreateSession();

  const canvasRef  = useRef<HTMLCanvasElement>(null);
  const requestRef = useRef<number>();
  const arrowsRef  = useRef<Arrow[]>([]);
  const msgsRef    = useRef<FeedbackMsg[]>([]);

  // Refs for values read inside RAF (avoids stale-closure bugs)
  const countdownRef    = useRef<number | null>(null);
  const isPausedRef     = useRef(false);
  const barGlowRef      = useRef(false);
  const isRunningRef    = useRef(false);
  const beatCountRef    = useRef(0);
  const barPatternRef   = useRef<PatternBlock>(PATTERN_LIBRARY[0]);
  const barPatternName  = useRef('');
  const barColorRef     = useRef<string>(C_ORANGE);
  const barIndexRef     = useRef(0);
  const noteIdxInBarRef = useRef(0);

  // Input detection refs
  const laneFlashRef    = useRef<number[]>([0, 0, 0, 0]);
  const inputModeRef    = useRef<'keyboard' | 'gamepad' | 'none'>('none');
  const prevGpBtns      = useRef<boolean[]>(Array(20).fill(false));
  const gpLaneMapRef    = useRef<Record<number,number>>({ 14: 0, 13: 1, 12: 2, 15: 3 });

  // Hold note tracking: lane → { arrow, holdStartTime }
  const heldArrowsRef   = useRef<Map<number, { arrow: Arrow; startTime: number }>>(new Map());

  // Detailed accuracy stats (all zero until session starts)
  const statsRef = useRef({
    presented:    0,
    correct:      0,
    early:        0,
    late:         0,
    missed:       0,
    orangeHits:   0,
    cyanHits:     0,
    totalOrange:  0,
    totalCyan:    0,
    holdStarted:  0,
    holdCompleted:0,
  });

  // React state — drives HTML UI only
  const [timeLeft,   setTimeLeft]   = useState(0);
  const [isFinished, setIsFinished] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  const [inputMode,  setInputMode]  = useState<'keyboard' | 'gamepad' | 'none'>('none');
  const [finalStats, setFinalStats] = useState<typeof statsRef.current | null>(null);
  const [statsOpen,  setStatsOpen]  = useState(false);

  // Schedule a single beep on an existing AudioContext at a precise time
  const scheduleBeep = (
    ac: AudioContext,
    freq: number,
    startTime: number,
    dur: number,
    vol = 0.22
  ) => {
    try {
      const osc = ac.createOscillator();
      const g   = ac.createGain();
      osc.connect(g); g.connect(ac.destination);
      osc.frequency.value = freq;
      g.gain.setValueAtTime(vol, startTime);
      g.gain.exponentialRampToValueAtTime(0.001, startTime + dur);
      osc.start(startTime);
      osc.stop(startTime + dur);
    } catch (_) {}
  };

  const handleExit = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    globalAudio.stop();
    if (requestRef.current) cancelAnimationFrame(requestRef.current);
    clearConfig();
    setLocation('/');
  };

  useEffect(() => {
    if (!config) { setLocation('/'); return; }
    setTimeLeft(config.duration);

    // ── Build lane maps from calibration (or use defaults) ──────────────────
    // Default: ArrowLeft→0, ArrowDown→1, ArrowUp→2, ArrowRight→3
    //          gamepad btn 14→0, 13→1, 12→2, 15→3
    const DEFAULT_KEY_LANE: Record<string, number> = {
      ArrowLeft: 0, ArrowDown: 1, ArrowUp: 2, ArrowRight: 3,
    };
    const DEFAULT_GP_LANE: Record<number, number> = { 14: 0, 13: 1, 12: 2, 15: 3 };

    let keyLaneMap = DEFAULT_KEY_LANE;
    let gpLaneMap  = DEFAULT_GP_LANE;

    try {
      const raw = localStorage.getItem('ff-pad-calibration');
      if (raw) {
        const cal = JSON.parse(raw);
        const kl: Record<string,number> = {};
        const gl: Record<number,number> = {};
        const dirs = ['left','down','up','right'] as const;
        dirs.forEach((dir, lane) => {
          const e = cal[dir];
          if (!e) return;
          if (e.type === 'keyboard') kl[e.code] = lane;
          else if (e.type === 'gamepad') gl[Number(e.btnIndex)] = lane;
        });
        if (Object.keys(kl).length > 0) keyLaneMap = kl;
        if (Object.keys(gl).length > 0) gpLaneMap  = gl;
      }
    } catch (_) {}

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleExit();
      if (e.code === 'Space') {
        e.preventDefault();
        const next = !isPausedRef.current;
        isPausedRef.current = next;
        if (next) globalAudio.stop();
        else if (isRunningRef.current) globalAudio.start();
        return;
      }
      const lane = keyLaneMap[e.code];
      if (lane !== undefined) {
        e.preventDefault();
        if (inputModeRef.current !== 'keyboard') {
          inputModeRef.current = 'keyboard';
          setInputMode('keyboard');
        }
        fireDirection(lane);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const lane = keyLaneMap[e.code];
      if (lane !== undefined) releaseDirection(lane);
    };

    // Store gpLaneMap in a ref so animate() can read it without stale closure
    gpLaneMapRef.current = gpLaneMap;

    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup',   onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup',   onKeyUp);
      globalAudio.stop();
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
  }, []);

  // ─── CANVAS DRAW ────────────────────────────────────────────────────────────
  const draw = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = canvas.width;
    const H = canvas.height;
    const TIMING_Y = H - 110;        // hit zone near the bottom
    const PPS      = 190;            // pixels per second — kid-friendly pace
    const HIT_WIN  = 38;             // glow window around timing line (px)

    ctx.fillStyle = C_DARK;
    ctx.fillRect(0, 0, W, H);

    // Lane dividers
    ctx.strokeStyle = '#C5D0DC';
    ctx.lineWidth   = 2;
    for (let i = 1; i < 4; i++) {
      const lx = (W / 4) * i;
      ctx.beginPath(); ctx.moveTo(lx, 0); ctx.lineTo(lx, H); ctx.stroke();
    }

    const now = globalAudio.getCurrentTime();

    // Lane input flash (shows when player presses a direction)
    laneFlashRef.current.forEach((intensity, lane) => {
      if (intensity <= 0) return;
      const lx = lane * (W / 4);
      ctx.fillStyle = `rgba(0,234,255,${intensity * 0.18})`;
      ctx.fillRect(lx, TIMING_Y - S, W / 4, S * 2);
    });

    // Ghost arrows (target outlines) at hit zone
    for (let lane = 0; lane < 4; lane++) {
      const flash = laneFlashRef.current[lane] > 0;
      drawArrow(ctx, lane * W / 4 + W / 8, TIMING_Y, LANE_DIRECTIONS[lane],
        flash ? C_CYAN : '#8899AA', flash ? 0.75 : 0.22);
    }

    // Hit bar — pulses when any arrow enters the hit window
    const anyNear = arrowsRef.current.some(a => Math.abs(a.y - TIMING_Y) < HIT_WIN);
    const glow    = barGlowRef.current || anyNear;
    ctx.strokeStyle = glow ? C_CYAN : '#A0B4C8';
    ctx.lineWidth   = glow ? 5 : 2;
    if (glow) { ctx.shadowColor = C_CYAN; ctx.shadowBlur = 18; }
    ctx.beginPath(); ctx.moveTo(0, TIMING_Y); ctx.lineTo(W, TIMING_Y); ctx.stroke();
    ctx.shadowBlur = 0;

    // Update + draw arrows; glow + scale-up when entering hit window
    const LANE_W   = W / 4;
    const SHAFT_W  = S * 0.29 * 2; // hold-tail width matches arrow shaft

    arrowsRef.current.forEach(a => {
      a.update(now, TIMING_Y, PPS);
      const cx   = a.lane * LANE_W + LANE_W / 2;
      const dist = Math.abs(a.y - TIMING_Y);
      const near = dist < HIT_WIN;
      const arrowScale = near ? 1.0 + 0.22 * (1 - dist / HIT_WIN) : 1.0;

      // ── Hold tail (drawn below arrowhead, toward the hit zone) ──────────
      if (a.holdDuration > 0) {
        const tailPx     = a.holdDuration * PPS;
        const tailTop    = a.y;                              // tail starts at arrowhead centre
        const tailBot    = Math.min(a.y + tailPx, TIMING_Y + S * 0.25); // clamp at receptor
        const tailHeight = Math.max(0, tailBot - tailTop);

        if (tailHeight > 0) {
          ctx.save();
          ctx.globalAlpha = near ? 0.7 : 0.45;
          // Rounded end-cap at the tail bottom
          ctx.fillStyle = a.color;
          ctx.beginPath();
          ctx.roundRect(cx - SHAFT_W / 2, tailTop, SHAFT_W, tailHeight, 6);
          ctx.fill();
          // Subtle inner highlight stripe
          ctx.globalAlpha *= 0.35;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(cx - SHAFT_W / 6, tailTop, SHAFT_W / 3, tailHeight);
          ctx.restore();
        }
      }

      // ── Arrow head ───────────────────────────────────────────────────────
      drawArrow(ctx, cx, a.y, LANE_DIRECTIONS[a.lane], a.color,
        1, near ? 32 : 0, arrowScale);
    });
    // Draw held arrows at receptor (bright tail to show player is holding)
    const SHAFT_W2 = S * 0.29 * 2;
    heldArrowsRef.current.forEach(({ arrow, startTime }, lane) => {
      const cx      = lane * LANE_W + LANE_W / 2;
      const now2    = globalAudio.getCurrentTime();
      const pct     = Math.min(1, (now2 - startTime) / arrow.holdDuration);
      const tailPx  = arrow.holdDuration * PPS;
      const filled  = tailPx * pct;
      ctx.save();
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = C_CYAN;
      ctx.beginPath();
      ctx.roundRect(cx - SHAFT_W2/2, TIMING_Y - filled, SHAFT_W2, filled + 4, 6);
      ctx.fill();
      ctx.restore();
      drawArrow(ctx, cx, TIMING_Y, LANE_DIRECTIONS[lane], arrow.color, 1, 40);
    });

    // Remove arrows that fell past the bottom; tally misses for accuracy tracking
    arrowsRef.current = arrowsRef.current.filter(a => {
      if (a.y >= H + S) {
        if (config?.trackAccuracy && !a.wasHit) statsRef.current.missed++;
        return false;
      }
      return true;
    });

    // Floating encouragement messages
    msgsRef.current.forEach(m => {
      m.y   += m.vy;
      m.alpha = Math.max(0, m.alpha - 0.008);
      ctx.globalAlpha = m.alpha;
      ctx.fillStyle   = C_CYAN;
      ctx.font        = `700 ${H * 0.035}px sans-serif`;
      ctx.textAlign   = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(m.text, m.x, m.y);
      ctx.globalAlpha = 1;
    });
    msgsRef.current = msgsRef.current.filter(m => m.alpha > 0);

    // ── Countdown overlay (reads ref — never stale) ──────────────────────────
    const cd = countdownRef.current;
    if (cd !== null) {
      ctx.fillStyle = 'rgba(0,0,0,0.85)';
      ctx.fillRect(0, 0, W, H);
      const label = cd === 0 ? 'GO!' : String(cd);
      const color = cd === 0 ? C_CYAN : '#ffffff';
      ctx.textAlign    = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle    = color;
      ctx.font         = `900 ${Math.min(W, H) * 0.40}px sans-serif`;
      ctx.shadowColor  = color;
      ctx.shadowBlur   = 48;
      ctx.fillText(label, W / 2, H / 2);
      ctx.shadowBlur   = 0;
    }

    // ── Paused overlay ───────────────────────────────────────────────────────
    if (isPausedRef.current) {
      ctx.fillStyle = 'rgba(0,0,0,0.68)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle    = '#ffffff';
      ctx.textAlign    = 'center';
      ctx.textBaseline = 'middle';
      ctx.font         = `900 ${Math.min(W, H) * 0.12}px sans-serif`;
      ctx.fillText('PAUSED', W / 2, H / 2);
      ctx.font         = `700 ${Math.min(W, H) * 0.038}px sans-serif`;
      ctx.fillStyle    = 'rgba(255,255,255,0.30)';
      ctx.fillText('SPACE TO RESUME', W / 2, H / 2 + Math.min(W, H) * 0.10);
    }
  };

  const animate = () => {
    // ── Gamepad polling (button + axis, both directions) ─────────────────────
    try {
      const gpMap = gpLaneMapRef.current;
      const gamepads = navigator.getGamepads ? navigator.getGamepads() : [];
      for (const gp of gamepads) {
        if (!gp) continue;

        // Button press/release
        Object.entries(gpMap).forEach(([btnStr, lane]) => {
          const btnIdx = Number(btnStr);
          const pressed = gp.buttons[btnIdx]?.pressed ?? false;
          if (pressed && !prevGpBtns.current[btnIdx]) {
            if (inputModeRef.current !== 'gamepad') {
              inputModeRef.current = 'gamepad';
              setInputMode('gamepad');
            }
            fireDirection(lane);
          }
          if (!pressed && prevGpBtns.current[btnIdx]) {
            releaseDirection(lane);
          }
          prevGpBtns.current[btnIdx] = pressed;
        });

        // Axis fallback (pads that report d-pad as joystick axes)
        const ax = gp.axes[0] ?? 0;
        const ay = gp.axes[1] ?? 0;
        const axLane = ax < -0.5 ? 0 : ax > 0.5 ? 3 : -1;
        const ayLane = ay < -0.5 ? 2 : ay > 0.5 ? 1 : -1;
        [{ l: axLane, key: 100 }, { l: ayLane, key: 101 }].forEach(({ l, key }) => {
          const was = prevGpBtns.current[key + (l === -1 ? 10 : l)];
          if (l !== -1 && !was) {
            if (inputModeRef.current !== 'gamepad') {
              inputModeRef.current = 'gamepad';
              setInputMode('gamepad');
            }
            fireDirection(l);
            prevGpBtns.current[key + l] = true;
          } else if (l === -1) {
            // axis returned to centre — release any held lane in that axis group
            const axisGroup = key === 100 ? [0, 3] : [1, 2];
            axisGroup.forEach(rl => {
              if (prevGpBtns.current[key + rl]) {
                releaseDirection(rl);
                prevGpBtns.current[key + rl] = false;
              }
            });
          }
        });
      }
    } catch (_) {}

    draw();
    requestRef.current = requestAnimationFrame(animate);
  };

  const triggerGlow = () => {
    barGlowRef.current = true;
    setTimeout(() => { barGlowRef.current = false; }, 150);
  };

  // ── Input: direction fired by keyboard or gamepad ────────────────────────────
  const fireDirection = (lane: number) => {
    if (!isRunningRef.current || isPausedRef.current) return;
    const now       = globalAudio.getCurrentTime();
    const goodSec   = (config?.hitWindowMs ?? 350) / 1000;
    const acceptSec = goodSec + 0.15;

    // Find the closest arrow in this lane within the accepted timing window
    const candidates = arrowsRef.current
      .filter(a => a.lane === lane && !a.wasHit && Math.abs(now - a.targetTime) <= acceptSec);

    if (candidates.length > 0) {
      candidates.sort((a, b) => Math.abs(now - a.targetTime) - Math.abs(now - b.targetTime));
      const hit   = candidates[0];
      const delta = now - hit.targetTime; // negative=early, positive=late
      const isGood = Math.abs(delta) <= goodSec;

      if (hit.holdDuration > 0) {
        // Hold note: park it in heldArrows until the player releases
        hit.wasHit = true;
        arrowsRef.current = arrowsRef.current.filter(a => a !== hit);
        heldArrowsRef.current.set(lane, { arrow: hit, startTime: now });
        if (config?.trackAccuracy) {
          statsRef.current.holdStarted++;
          if (isGood) statsRef.current.correct++;
          else if (delta < 0) statsRef.current.early++;
          else statsRef.current.late++;
        }
      } else {
        // Tap note: remove immediately
        hit.wasHit = true;
        arrowsRef.current = arrowsRef.current.filter(a => a !== hit);
        if (config?.trackAccuracy) {
          if (isGood) {
            statsRef.current.correct++;
            if (hit.color === C_ORANGE) statsRef.current.orangeHits++;
            else                        statsRef.current.cyanHits++;
          } else if (delta < 0) statsRef.current.early++;
          else                   statsRef.current.late++;
        }
      }
    }

    // Flash the lane at the receptor (confirms input received regardless of hit/miss)
    laneFlashRef.current[lane] = 1;
    setTimeout(() => { laneFlashRef.current[lane] = 0; }, 180);
  };

  // ── Input released (hold note completion) ────────────────────────────────────
  const releaseDirection = (lane: number) => {
    const held = heldArrowsRef.current.get(lane);
    if (!held) return;
    const now      = globalAudio.getCurrentTime();
    const heldFor  = now - held.startTime;
    const required = held.arrow.holdDuration * 0.5; // 50% of hold = success
    if (config?.trackAccuracy && heldFor >= required) {
      statsRef.current.holdCompleted++;
    }
    heldArrowsRef.current.delete(lane);
  };

  const spawnEncouragement = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const W = canvas.width;
    const H = canvas.height;
    const text = ENCOURAGEMENTS[Math.floor(Math.random() * ENCOURAGEMENTS.length)];
    msgsRef.current.push({
      text,
      x: W / 2 + (Math.random() - 0.5) * W * 0.3,
      y: H * 0.5,
      alpha: 0.9,
      vy: -0.7,
    });
  };

  // ─── COUNTDOWN → GAME ───────────────────────────────────────────────────────
  const startSession = async () => {
    if (!config) return;
    setHasStarted(true);

    // Init AudioContext NOW, during the user gesture — browsers suspend any AC
    // created later (e.g. inside setTimeout). Also prevents hitting Chrome's
    // hard limit of 6 concurrent AudioContexts from repeated sessions.
    globalAudio.init();

    globalAudio.setTrack(config.song);
    globalAudio.setBpm(config.bpm);

    // Only load real audio in dance mode — practice mode always uses the
    // synthetic beat so kids get a steady musical metronome to practice to.
    const track = TRACKS.find(t => t.id === config.song);
    if (config.mode === 'dance' && track?.file) {
      await globalAudio.loadSong(track.file);
    }

    if (canvasRef.current) {
      const r = canvasRef.current.getBoundingClientRect();
      canvasRef.current.width  = r.width;
      canvasRef.current.height = r.height;
    }

    requestRef.current = requestAnimationFrame(animate); // render starts now

    // ── Countdown: reuse globalAudio's AudioContext for beeps ──
    // Never create a standalone AudioContext here — Chrome caps at 6 and
    // abandoned contexts from repeated sessions would exhaust that limit.
    const ac  = globalAudio.getContext()!;
    const t0  = ac.currentTime + 0.05; // tiny lead-in so first beep isn't clipped

    scheduleBeep(ac, 440, t0,       0.12);       // "3"
    scheduleBeep(ac, 440, t0 + 1,   0.12);       // "2"
    scheduleBeep(ac, 440, t0 + 2,   0.12);       // "1"
    scheduleBeep(ac, 900, t0 + 3,   0.22, 0.30); // "GO!" — higher pitch, louder

    countdownRef.current = 3;
    setTimeout(() => { countdownRef.current = 2; },    1000);
    setTimeout(() => { countdownRef.current = 1; },    2000);
    setTimeout(() => { countdownRef.current = 0; },    3000); // show "GO!" flash
    setTimeout(() => { countdownRef.current = null; runGame(); }, 3400); // game starts
  };

  // ─── GAME LOGIC ──────────────────────────────────────────────────────────────
  const runGame = () => {
    if (!config) return;
    isRunningRef.current = true;
    beatCountRef.current = 0;

    // ── Seed the first bar pattern ────────────────────────────────────────
    barPatternRef.current = pickPattern(config.difficulty, 'verse', '');
    barPatternName.current = barPatternRef.current.name;

    // Look up track metadata once for section/marker lookups
    const track = TRACKS.find(t => t.id === config.song);

    // ── travelBeats: dynamic so arrows ALWAYS spawn from the top of the screen ──
    // Fixed travelBeats collapses at high BPMs (short beatDur = short travel
    // distance). Instead we compute how many 16th-note beats it takes to cross
    // the full playfield height at the current PPS, then round up.
    const PPS        = 190;
    const canvasH    = canvasRef.current?.height ?? 700;
    const TIMING_Y_H = canvasH - 110;           // hit-zone Y (mirrors draw code)
    const travelSec  = TIMING_Y_H / PPS;        // seconds to cross the whole field
    const beatDurBpm = 60 / config.bpm;
    const travelBeats = Math.max(Math.ceil(travelSec / beatDurBpm), 3);

    globalAudio.onBeat = (beatNumber, time) => {
      if (isPausedRef.current) return;

      const beatDur = 60 / config.bpm;  // seconds per quarter note
      const diff    = config.difficulty;

      // Beat-level glow + encouragement counter
      if (beatNumber % 4 === 0) {
        triggerGlow();
        beatCountRef.current++;
        if (beatCountRef.current % 8 === 0) spawnEncouragement();
      }

      // ── Section detection ────────────────────────────────────────────────
      const songElapsed = time - globalAudio.songStartTime;
      let sectionType: SectionType = 'verse';
      if (config.mode === 'dance' && track?.sections) {
        const sec = track.sections.find(s => songElapsed >= s.start && songElapsed < s.end);
        if (sec) sectionType = sec.type;
      }

      // ── Marker events ────────────────────────────────────────────────────
      if (config.mode === 'dance' && track?.markers && beatNumber % 4 === 0) {
        const near = track.markers.find(m => Math.abs(m.time - songElapsed) < beatDur * 2);
        if (near) {
          barGlowRef.current = true;
          setTimeout(() => { barGlowRef.current = false; }, 500);
          if (near.type === 'dropStart') spawnEncouragement();
        }
      }

      // ── End-of-song guard ────────────────────────────────────────────────
      const songDuration = globalAudio.getSongDuration();
      if (songElapsed + travelBeats * beatDur >= songDuration) return;

      // ── Bar-boundary: pick a new pattern block + update bar color ────────
      // beatNumber cycles 0–15 (one full bar). At the top of each bar we
      // choose the next choreography block and set the primary bar color.
      if (beatNumber === 0) {
        barIndexRef.current++;
        noteIdxInBarRef.current = 0;
        barPatternRef.current   = pickPattern(diff, sectionType, barPatternName.current);
        barPatternName.current  = barPatternRef.current.name;

        // ── Color swap rules by difficulty ──────────────────────────────
        // Starter  → same color for 2 full bars, then swap (very low cognitive load)
        // Easy     → swap color every bar (predictable phrase-level alternation)
        // Easy+    → swap every bar; per-note alternation handled below
        // Medium   → swap every bar; random per-note flips handled below
        // Hard     → no bar-level color; fully random per note
        if (diff === 'starter') {
          if (barIndexRef.current % 2 === 0)
            barColorRef.current = barColorRef.current === C_ORANGE ? C_CYAN : C_ORANGE;
        } else if (diff === 'easy' || diff === 'normal' || diff === 'medium') {
          barColorRef.current = barColorRef.current === C_ORANGE ? C_CYAN : C_ORANGE;
        }
      }

      // ── Spawn any note events that land on this 16th-note offset ─────────
      const sixteenth16th = beatDur * 0.25; // duration of one 16th note
      for (const event of barPatternRef.current.notes) {
        if (event.offset !== beatNumber) continue;

        const landTime = time + beatDur * travelBeats;

        // ── Per-note color assignment by difficulty ──────────────────────
        // Starter  : entire bar shares one color — pure consistency
        // Easy     : entire bar shares one color — still very readable
        // Easy+    : strict A-B-A-B alternation within the bar
        // Medium   : bar color with a 25% chance of a per-note accent flip
        // Hard     : fully random — anything goes
        let color: string;
        const noteIdx = noteIdxInBarRef.current;
        if (diff === 'starter' || diff === 'easy') {
          color = barColorRef.current;
        } else if (diff === 'normal') {
          color = noteIdx % 2 === 0 ? barColorRef.current
                                    : (barColorRef.current === C_ORANGE ? C_CYAN : C_ORANGE);
        } else if (diff === 'medium') {
          color = Math.random() < 0.25
            ? (barColorRef.current === C_ORANGE ? C_CYAN : C_ORANGE)
            : barColorRef.current;
        } else {
          color = Math.random() > 0.5 ? C_ORANGE : C_CYAN;
        }
        noteIdxInBarRef.current++;

        const holdSeconds = (event.hold ?? 0) * sixteenth16th;
        arrowsRef.current.push(new Arrow(event.lane, landTime, color, holdSeconds));
        if (config.trackAccuracy) {
          statsRef.current.presented++;
          if (color === C_ORANGE) statsRef.current.totalOrange++;
          else                    statsRef.current.totalCyan++;
        }
      }
    };

    if (config.mode === 'dance') {
      // Dance mode: the session ends when the audio file finishes playing.
      // No artificial timer — the song itself is the clock.
      globalAudio.onSongEnd = () => endSession();
      globalAudio.start();
    } else {
      // Practice mode: run for the chosen duration, then end.
      globalAudio.onSongEnd = undefined;
      globalAudio.start();
      const timer = setInterval(() => {
        setTimeLeft(prev => {
          if (prev <= 1) { clearInterval(timer); endSession(); return 0; }
          return prev - 1;
        });
      }, 1000);
    }
  };

  const endSession = () => {
    isRunningRef.current = false;
    globalAudio.stop();
    if (requestRef.current) cancelAnimationFrame(requestRef.current);
    if (config?.trackAccuracy) {
      setFinalStats({ ...statsRef.current });
    }
    setIsFinished(true);
    if (config) saveSession.mutate({ ...config, score: 0 });
  };

  useEffect(() => {
    if (canvasRef.current) {
      const r = canvasRef.current.getBoundingClientRect();
      canvasRef.current.width  = r.width;
      canvasRef.current.height = r.height;
    }
  }, []);

  // ─── SESSION COMPLETE ───────────────────────────────────────────────────────
  if (isFinished) {
    const st  = finalStats;
    const pct = st && st.presented > 0 ? Math.round((st.correct / st.presented) * 100) : null;
    const orangePct = st && st.totalOrange > 0 ? Math.round((st.orangeHits / st.totalOrange) * 100) : null;
    const cyanPct   = st && st.totalCyan   > 0 ? Math.round((st.cyanHits   / st.totalCyan)   * 100) : null;
    return (
      <div className="fixed inset-0 bg-[#EEF2F7] flex flex-col items-center justify-center gap-4 overflow-y-auto py-8">
        <p className="text-[#ff7a00] font-black text-sm uppercase tracking-widest">Fusion Fever</p>
        <h1 className="text-5xl font-black italic uppercase" style={{ color: '#00eaff' }}>
          Session Complete!
        </h1>
        <p className="text-gray-500 font-bold text-sm">Great work today.</p>

        {/* Clinician summary — collapsible, only when trackAccuracy was ON */}
        {st && (
          <div className="w-full max-w-sm">
            <button
              onClick={() => setStatsOpen(v => !v)}
              className="w-full flex items-center justify-between px-5 py-3 rounded-2xl border-2 font-black text-sm uppercase tracking-widest transition-all"
              style={{ borderColor: '#00eaff', background: '#00eaff0e', color: '#0ea5e9' }}>
              📊 Clinician Summary
              <span className="text-lg">{statsOpen ? '▲' : '▼'}</span>
            </button>

            {statsOpen && (
              <div className="mt-2 px-5 py-4 rounded-2xl border border-gray-200 bg-white text-xs text-gray-600 space-y-1.5">
                <p className="text-[9px] font-black uppercase tracking-widest text-gray-400 mb-2">
                  Observational data — not a diagnostic score
                </p>

                <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
                  <div><span className="text-gray-400">Presented:</span> <span className="font-black text-gray-700">{st.presented}</span></div>
                  <div><span className="text-gray-400">Correct:</span> <span className="font-black" style={{ color: '#00eaff' }}>{st.correct} {pct !== null && `(${pct}%)`}</span></div>
                  <div><span className="text-gray-400">Early:</span> <span className="font-black text-gray-700">{st.early}</span></div>
                  <div><span className="text-gray-400">Late:</span> <span className="font-black text-gray-700">{st.late}</span></div>
                  <div><span className="text-gray-400">Missed:</span> <span className="font-black" style={{ color: st.missed > 0 ? '#ff7a00' : '#6B7280' }}>{st.missed}</span></div>
                  {st.holdStarted > 0 && <>
                    <div><span className="text-gray-400">Hold started:</span> <span className="font-black text-gray-700">{st.holdStarted}</span></div>
                    <div className="col-span-2"><span className="text-gray-400">Hold completed:</span> <span className="font-black text-gray-700">{st.holdCompleted} / {st.holdStarted}</span></div>
                  </>}
                </div>

                <div className="border-t border-gray-100 pt-2 mt-2 space-y-1">
                  <p className="text-[9px] font-black uppercase tracking-widest text-gray-400">Color target response</p>
                  <div className="flex gap-6">
                    <div>
                      <span className="inline-block w-2 h-2 rounded-full mr-1" style={{ background: '#ff7a00' }} />
                      <span className="text-gray-500">Orange:</span>{' '}
                      <span className="font-black text-gray-700">
                        {st.orangeHits}/{st.totalOrange}{orangePct !== null && ` (${orangePct}%)`}
                      </span>
                    </div>
                    <div>
                      <span className="inline-block w-2 h-2 rounded-full mr-1" style={{ background: '#00eaff' }} />
                      <span className="text-gray-500">Cyan:</span>{' '}
                      <span className="font-black text-gray-700">
                        {st.cyanHits}/{st.totalCyan}{cyanPct !== null && ` (${cyanPct}%)`}
                      </span>
                    </div>
                  </div>
                </div>

                <p className="text-[8px] text-gray-400 pt-1 border-t border-gray-100 mt-2">
                  {pct !== null && pct >= 80 ? 'Strong engagement — active fusion response observed.' :
                   pct !== null && pct >= 60 ? 'Good effort — continue building fixation stamina.' :
                   'Keep practicing — fusion is developing!'}
                </p>
              </div>
            )}
          </div>
        )}

        <Button size="lg"
          className="mt-2 h-16 px-10 text-xl font-black bg-[#00eaff] text-black rounded-2xl hover:scale-105 transition-transform"
          onClick={handleExit}>
          BACK TO MENU
        </Button>
      </div>
    );
  }

  // ─── GAME SCREEN ─────────────────────────────────────────────────────────────
  const fmtTime = (s: number) =>
    `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, '0')}`;

  return (
    <div className="fixed inset-0 bg-[#EEF2F7] flex flex-col overflow-hidden">
      <button onClick={() => document.documentElement.requestFullscreen()}
        className="absolute top-3 right-3 z-30 text-white/25 hover:text-white/60 transition">
        <Maximize size={18} />
      </button>

      {/* Top HUD */}
      <div className="absolute top-3 inset-x-0 text-center z-10 pointer-events-none">
        <div className="inline-block px-5 py-1.5 rounded-2xl border border-white/[0.08] bg-black/55">
          <p className="text-white font-black text-[10px] uppercase tracking-[0.2em]">
            <span className="text-[#FF4D4D]">🔴 Right Eye — Red</span>
            <span className="text-white/20 mx-2">•</span>
            <span className="text-[#4DFF4D]">🟢 Left Eye — Green</span>
          </p>
        </div>
      </div>

      {/* Timer — hidden in dance mode (song length is the timer) */}
      <div className="absolute top-3 left-3 z-10 text-white/30 font-bold text-xs uppercase tracking-tight">
        {config?.mode === 'practice' ? fmtTime(timeLeft) : (
          <span className="text-white/20 text-[10px] font-bold normal-case tracking-wide">
            {TRACKS.find(t => t.id === config?.song)?.title ?? ''}
          </span>
        )}
        <span className="ml-3 text-white/15 text-[10px]">ESC=exit · SPACE=pause</span>
      </div>

      {/* Difficulty badge */}
      <div className="absolute bottom-3 left-3 z-10 text-white/25 font-bold text-[10px] uppercase tracking-widest">
        {config?.difficulty}
      </div>

      {/* Input status indicator */}
      <div className="absolute bottom-3 right-3 z-10 font-bold text-[10px] uppercase tracking-widest">
        {inputMode === 'keyboard' && (
          <span className="text-white/40">⌨ Keyboard</span>
        )}
        {inputMode === 'gamepad' && (
          <span style={{ color: C_CYAN, opacity: 0.7 }}>🕹 Dance Pad</span>
        )}
        {inputMode === 'none' && (
          <span className="text-white/15">· · ·</span>
        )}
      </div>

      {/* Pre-start overlay */}
      {!hasStarted && (
        <div className="absolute inset-0 flex flex-col items-center justify-center z-20 bg-black/95">
          <h2 className="text-[#ff7a00] font-black italic text-3xl uppercase mb-1">Fusion Fever</h2>
          <p className="text-white/40 text-sm font-bold uppercase tracking-widest mb-1">
            {config?.mode === 'practice' ? '🎛 Practice Mode' : '🎵 Dance Mode'} · {config?.difficulty}
          </p>
          <p className="text-white/25 text-xs mb-2">{config?.bpm} BPM</p>
          <p className="text-white/35 text-xs font-bold mb-2">
            ⌨ Arrow Keys &nbsp;·&nbsp; 🕹 Dance Pad — both supported
          </p>
          {config?.trackAccuracy && (
            <p className="text-[#00eaff]/40 text-[10px] font-black uppercase tracking-widest mb-2">
              📊 Accuracy tracking ON
            </p>
          )}
          <p className="text-white/20 text-xs mb-6">Ready</p>
          <Button size="lg" onClick={startSession}
            className="w-56 h-20 text-3xl font-black uppercase italic rounded-3xl bg-[#00eaff] text-black shadow-2xl hover:scale-105 transition-transform">
            START
          </Button>
        </div>
      )}

      <canvas ref={canvasRef} className="w-full h-full" />
    </div>
  );
}
