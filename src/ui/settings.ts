/** Player preferences, kept between visits. Not part of a save. */
const KEY = 'still-alive.settings';
export interface Settings { sensitivity: number; }

export function loadSettings(): Settings {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>;
    const s = Number(stored.sensitivity);
    return { sensitivity: s >= 0.2 && s <= 3 ? s : 1 };
  } catch {
    return { sensitivity: 1 };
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
