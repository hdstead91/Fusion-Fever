import { TRACKS } from './tracks';

export class AudioEngine {
  private audioContext: AudioContext | null = null;
  private isPlaying = false;
  private current16thNote = 0;
  private nextNoteTime = 0.0;
  private timerWorker: number | null = null;
  private bpm = 85;
  private lookahead = 25.0;
  private scheduleAheadTime = 0.1;

  public onBeat?:    (beatNumber: number, time: number) => void;
  public onSongEnd?: () => void; // fires when the real audio buffer finishes

  private currentTrackIndex = 0;

  // ── Real audio playback ────────────────────────────────────────────────────
  private audioBuffer:  AudioBuffer | null = null;
  private sourceNode:   AudioBufferSourceNode | null = null;
  public  songStartTime = 0; // AudioContext time of beat 1 (= audio start + offsetMs)

  constructor() {}

  public init() {
    if (!this.audioContext) {
      this.audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
  }

  // Returns the AudioContext, creating it if needed.
  // Use this instead of constructing a second AudioContext — browsers cap at 6.
  public getContext(): AudioContext | null {
    this.init();
    return this.audioContext;
  }

  public setTrack(trackId: string) {
    const idx = TRACKS.findIndex(t => t.id === trackId);
    if (idx !== -1) {
      this.currentTrackIndex = idx;
      this.bpm = TRACKS[idx].bpm;
    }
    // Clear any previously loaded audio when switching tracks
    this.audioBuffer = null;
    this.sourceNode  = null;
  }

  public setBpm(newBpm: number) {
    this.bpm = newBpm;
  }

  // ── Load real audio file ────────────────────────────────────────────────────
  // Returns a promise so the caller can await before starting playback.
  public async loadSong(url: string): Promise<void> {
    this.init();
    if (!this.audioContext) return;
    try {
      const response = await fetch(url);
      const arrayBuffer = await response.arrayBuffer();
      this.audioBuffer = await this.audioContext.decodeAudioData(arrayBuffer);
    } catch (e) {
      console.warn('[AudioEngine] Failed to load song:', url, e);
      this.audioBuffer = null;
    }
  }

  private nextNote() {
    const secondsPerBeat = 60.0 / this.bpm;
    this.nextNoteTime += 0.25 * secondsPerBeat; // advance one 16th note
    this.current16thNote = (this.current16thNote + 1) % 16;
  }

  private scheduleNote(beatNumber: number, time: number) {
    if (!this.audioContext) return;
    if (this.onBeat) this.onBeat(beatNumber, time);

    // When a real audio file is playing, skip the synthetic drums/melody
    // so they don't clash with the actual music.
    if (this.audioBuffer) return;

    const genre = TRACKS[this.currentTrackIndex]?.genre ?? 'pop';

    // --- DRUMS ---
    if (beatNumber % 4 === 0) this.playKick(time);
    if (beatNumber === 4 || beatNumber === 12) this.playSnare(time, 0.32);

    if (genre === 'groove' || genre === 'funk') {
      if (beatNumber % 2 === 0) this.playHiHat(time, 0.12);
    } else {
      if (beatNumber % 4 === 0 || beatNumber % 4 === 2) this.playHiHat(time, 0.09);
    }

    // --- BASS + MELODY ---
    // Simple funky 2-note riff — C major, just 3 pitches, lots of space.
    // Short/staccato durations give it a tight groove feel.
    const root  = 130.81;                        // C3 — warm, not childish
    const third = root * Math.pow(2, 4 / 12);   // E3 (major 3rd)
    const fifth = root * Math.pow(2, 7 / 12);   // G3 (perfect 5th)

    // Bass — punchy quarter-notes on beats 1 and 3 only
    if (beatNumber === 0 || beatNumber === 8) {
      this.playSynth(root / 2, time, 0.32, 0.22, 'triangle');
    }

    // Melody riff: G on the ONE, answered by E on beat 3 — one octave up from bass
    if (beatNumber === 0) {
      this.playSynth(fifth, time, 0.12, 0.16, 'triangle');  // "duh"
    }
    if (beatNumber === 8) {
      this.playSynth(third, time, 0.10, 0.16, 'triangle');  // "dah"
    }

    // Single syncopated accent on the "and" of beat 1
    if (beatNumber === 2) {
      this.playSynth(fifth, time, 0.06, 0.10, 'triangle');
    }

    // Soft pad stab on the downbeat — very quiet background colour
    if (beatNumber === 0) {
      this.playSynth(root / 2,  time, 0.018, 1.4, 'sine');
      this.playSynth(root / 2 * Math.pow(2, 7 / 12), time, 0.012, 1.4, 'sine');
    }
  }

  private playKick(time: number) {
    if (!this.audioContext) return;
    const osc  = this.audioContext.createOscillator();
    const gain = this.audioContext.createGain();
    osc.connect(gain); gain.connect(this.audioContext.destination);
    osc.frequency.setValueAtTime(140, time);
    osc.frequency.exponentialRampToValueAtTime(0.01, time + 0.45);
    gain.gain.setValueAtTime(0.65, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.45);
    osc.start(time); osc.stop(time + 0.45);
  }

  private playSnare(time: number, vol: number) {
    if (!this.audioContext) return;
    const bufSz = this.audioContext.sampleRate * 0.1;
    const buf   = this.audioContext.createBuffer(1, bufSz, this.audioContext.sampleRate);
    const data  = buf.getChannelData(0);
    for (let i = 0; i < bufSz; i++) data[i] = Math.random() * 2 - 1;
    const src    = this.audioContext.createBufferSource();
    src.buffer   = buf;
    const filter = this.audioContext.createBiquadFilter();
    filter.type  = 'highpass';
    filter.frequency.value = 1400;
    const gain   = this.audioContext.createGain();
    src.connect(filter); filter.connect(gain); gain.connect(this.audioContext.destination);
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.14);
    src.start(time); src.stop(time + 0.14);
  }

  private playHiHat(time: number, vol: number) {
    if (!this.audioContext) return;
    const osc    = this.audioContext.createOscillator();
    osc.type     = 'square';
    osc.frequency.value = 10000;
    const filter = this.audioContext.createBiquadFilter();
    filter.type  = 'highpass';
    filter.frequency.value = 8000;
    const gain   = this.audioContext.createGain();
    osc.connect(filter); filter.connect(gain); gain.connect(this.audioContext.destination);
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.05);
    osc.start(time); osc.stop(time + 0.05);
  }

  private playSynth(freq: number, time: number, vol: number, dur: number, type: OscillatorType) {
    if (!this.audioContext) return;
    const osc  = this.audioContext.createOscillator();
    osc.type   = type;
    osc.frequency.setValueAtTime(freq, time);
    const gain = this.audioContext.createGain();
    osc.connect(gain); gain.connect(this.audioContext.destination);
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.start(time); osc.stop(time + dur);
  }

  private scheduler() {
    while (this.nextNoteTime < this.audioContext!.currentTime + this.scheduleAheadTime) {
      this.scheduleNote(this.current16thNote, this.nextNoteTime);
      this.nextNote();
    }
    this.timerWorker = window.setTimeout(() => this.scheduler(), this.lookahead);
  }

  public start() {
    if (this.isPlaying) return;
    this.init();
    if (!this.audioContext) return;
    if (this.audioContext.state === 'suspended') this.audioContext.resume();

    this.isPlaying = true;
    this.current16thNote = 0;

    const audioStart = this.audioContext.currentTime + 0.05;
    const offsetSec  = (TRACKS[this.currentTrackIndex]?.offsetMs ?? 0) / 1000;

    // songStartTime = the AudioContext moment when beat 1 actually lands.
    // If offsetMs > 0, the audio file starts playing `offsetSec` seconds before
    // the first beat fires, so the beat grid aligns to the music.
    this.songStartTime = audioStart + offsetSec;
    this.nextNoteTime  = this.songStartTime;

    // Play real audio buffer if one is loaded
    if (this.audioBuffer) {
      const src = this.audioContext.createBufferSource();
      src.buffer = this.audioBuffer;
      src.connect(this.audioContext.destination);
      src.start(audioStart); // audio starts, beats follow after offsetSec
      src.onended = () => {
        if (this.isPlaying) this.onSongEnd?.();
      };
      this.sourceNode = src;
    }

    this.scheduler();
  }

  public stop() {
    this.isPlaying = false;
    if (this.timerWorker !== null) {
      window.clearTimeout(this.timerWorker);
      this.timerWorker = null;
    }
    if (this.sourceNode) {
      try { this.sourceNode.stop(); } catch (_) {}
      this.sourceNode = null;
    }
  }

  public getCurrentTime() {
    return this.audioContext?.currentTime ?? 0;
  }

  public hasSong(): boolean {
    return this.audioBuffer !== null;
  }

  // Returns the length of the loaded audio buffer in seconds, or Infinity when
  // no real audio is loaded (synthetic practice mode has no end).
  public getSongDuration(): number {
    return this.audioBuffer?.duration ?? Infinity;
  }
}

export const globalAudio = new AudioEngine();
