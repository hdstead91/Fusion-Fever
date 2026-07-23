export type SectionType = 'intro' | 'verse' | 'build' | 'drop' | 'breakdown' | 'outro';
export type MarkerType  = 'dropStart' | 'accent' | 'transition' | 'vocalHit' | 'downbeat';

export interface Section {
  start: number; // seconds into the song
  end:   number;
  type:  SectionType;
}

export interface Marker {
  time: number; // seconds into the song
  type: MarkerType;
}

export interface Track {
  id:        string;
  title:     string;
  artist?:   string;
  bpm:       number;
  offsetMs:  number;
  genre:     'pop' | 'synthwave' | 'groove' | 'funk' | 'electronic' | 'bouncy' | 'disco' | 'lofi' | 'swing' | 'eurodance' | 'edm' | 'rock' | 'blues';
  file?:     string;       // URL path to audio file (served from client/public/music/)
  sections?: Section[];    // musical sections for chart generation
  markers?:  Marker[];     // emphasis markers for visual/chart events
}

// ─── Track library — sorted by BPM ascending ──────────────────────────────────
// BPMs without a file are placeholder estimates — update when real audio arrives
// and add sections/markers to lock arrow timing to the actual beats.
export const TRACKS: Track[] = [
  // 75 BPM
  {
    id:       'smooth-pursuit',
    title:    'Smooth Pursuit',
    bpm:      75,
    offsetMs: 0,
    genre:    'lofi',
    file:     '/music/smooth-pursuit.mp3',
  },
  // 87 BPM
  {
    id:       'focus-flow',
    title:    'Focus Flow',
    bpm:      87,
    offsetMs: 0,
    genre:    'synthwave',
    file:     '/music/focus-flow.mp3',
  },
  // 90 BPM
  {
    id:       'fusion-funk',
    title:    'Fusion Funk',
    bpm:      90,
    offsetMs: 0,
    genre:    'funk',
    file:     '/music/fusion-funk.mp3',
  },
  // 95 BPM
  {
    id:       'binocular-bounce',
    title:    'Binocular Blues',
    bpm:      95,
    offsetMs: 0,
    genre:    'blues',
    file:     '/music/binocular-bounce.mp3',
  },
  // 100 BPM
  {
    id:       'eye-spy',
    title:    'Eye Spy',
    bpm:      100,
    offsetMs: 0,
    genre:    'synthwave',
    file:     '/music/eye-spy.mp3',
  },
  // 105 BPM
  {
    id:       'prism-party',
    title:    'Prism Party',
    bpm:      105,
    offsetMs: 0,
    genre:    'pop',
    file:     '/music/prism-party.mp3',
  },
  // 112 BPM
  {
    id:       'stereo-vision',
    title:    'Stereo Vision',
    bpm:      112,
    offsetMs: 0,
    genre:    'rock',
    file:     '/music/stereo-vision.mp3',
  },
  // 124 BPM
  {
    id:       'diplopia-disco',
    title:    'Diplopia Disco',
    bpm:      124,
    offsetMs: 0,
    genre:    'disco',
    file:     '/music/diplopia-disco.mp3',
  },
  // 125 BPM
  {
    id:       'saccade-swing',
    title:    'Saccade Swing',
    bpm:      125,
    offsetMs: 0,
    genre:    'swing',
    file:     '/music/saccade-swing.mp3',
  },
  // 128 BPM
  {
    id:       'convergence-club',
    title:    'Convergence Club',
    bpm:      128,
    offsetMs: 0,
    genre:    'edm',
    file:     '/music/convergence-club.mp3',
  },
  // 143 BPM
  {
    id:       'fusion-finale',
    title:    'Fusion Finale',
    bpm:      143,
    offsetMs: 0,
    genre:    'eurodance',
    file:     '/music/fusion-finale.mp3',
  },
  // 149 BPM
  {
    id:       'brock-string-banger',
    title:    'Brock String Banger',
    bpm:      149,
    offsetMs: 0,
    genre:    'eurodance',
    file:     '/music/brock-string-banger.mp3',
  },
];
