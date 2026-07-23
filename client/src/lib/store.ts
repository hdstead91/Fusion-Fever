import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type Difficulty = 'starter' | 'easy' | 'normal' | 'medium' | 'hard';
export type SessionMode = 'practice' | 'dance';

export interface GameConfig {
  mode:          SessionMode;
  difficulty:    Difficulty;
  song:          string;
  bpm:           number;
  duration:      number;
  hitWindowMs:   number;   // "good" timing window (ms); accepted = hitWindowMs + 150ms
  trackAccuracy: boolean;
}

interface GameState {
  config: GameConfig | null;
  setConfig: (config: GameConfig) => void;
  clearConfig: () => void;
}

export const useGameStore = create<GameState>()(
  persist(
    (set) => ({
      config: null,
      setConfig: (config) => set({ config }),
      clearConfig: () => set({ config: null }),
    }),
    { name: 'fusion-fever-storage' }
  )
);
