/** Player preferences, kept between visits. Not part of a save. */
const KEY = 'still-alive.settings';
export interface Settings { sensitivity: number; /** 0 to 1 */ volume: number; /** Show what could be done next. */ goals: boolean; }
const DEFAULTS: Settings = { sensitivity: 1, volume: 0.8, goals: true };

export function loadSettings(): Settings {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>;
    const s = Number(stored.sensitivity);
    const v = stored.volume;
    return {
      sensitivity: s >= 0.2 && s <= 3 ? s : DEFAULTS.sensitivity,
      volume: typeof v === 'number' && v >= 0 && v <= 1 ? v : DEFAULTS.volume,
      goals: stored.goals !== false,
    };
  } catch {
    return { ...DEFAULTS };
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
