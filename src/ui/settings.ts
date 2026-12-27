import { LEVELS_OF_QUALITY, type QualityChoice } from '../core/quality';

/** Player preferences, kept between visits. Not part of a save. */
const KEY = 'still-alive.settings';
/** Loudness from 0 to 1. The first applies to all the others. */
export interface Levels { master: number; music: number; ambience: number; effects: number; }
export const LEVELS = ['master', 'music', 'ambience', 'effects'] as const satisfies readonly (keyof Levels)[];
export interface Settings { sensitivity: number; levels: Levels; /** The gauges for body and time are on screen. */ gauges: boolean; /** Show what could be done next. */ goals: boolean; /** The view moves with every step. */ headMovement: boolean; /** Fast movement smears a little. */ motionBlur: boolean; /** How much the graphics chip has to do. */ quality: QualityChoice; }
const DEFAULTS: Settings = { sensitivity: 1, levels: { master: 0.8, music: 0.7, ambience: 0.9, effects: 0.9 }, gauges: true, goals: true, headMovement: true, motionBlur: true, quality: 'auto' };

export function loadSettings(): Settings {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings> & { volume?: number };
    const s = Number(stored.sensitivity);
    const share = (value: unknown, otherwise: number) => (typeof value === 'number' && value >= 0 && value <= 1 ? value : otherwise);
    // Until version 0.8 there was one loudness for everything.
    const old: Partial<Levels> = stored.levels ?? { master: stored.volume };
    return {
      sensitivity: s >= 0.2 && s <= 3 ? s : DEFAULTS.sensitivity,
      levels: Object.fromEntries(LEVELS.map((name) => [name, share(old[name], DEFAULTS.levels[name])])) as unknown as Levels,
      gauges: stored.gauges !== false,
      goals: stored.goals !== false,
      headMovement: stored.headMovement !== false,
      motionBlur: stored.motionBlur !== false,
      quality: LEVELS_OF_QUALITY.find((level) => level === stored.quality) ?? 'auto',
    };
  } catch {
    return structuredClone(DEFAULTS);
  }
}

export function storeSettings(settings: Settings): void {
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* Private windows may refuse. */ }
}

/** Letters printed on this keyboard for the movement keys: WASD, or ZQSD on a French one. */
export let moveKeys = 'W A S D';
type LayoutMap = { get(code: string): string | undefined };
const keyboard = (globalThis.navigator as (Navigator & { keyboard?: { getLayoutMap?: () => Promise<LayoutMap> } }) | undefined)?.keyboard;
keyboard?.getLayoutMap?.().then((map) => {
  const letters = ['KeyW', 'KeyA', 'KeyS', 'KeyD'].map((code) => map.get(code)?.toUpperCase());
  if (letters.every(Boolean)) moveKeys = letters.join(' ');
}).catch(() => {});
