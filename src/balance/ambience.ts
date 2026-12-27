/** What the city sounds like. The people fall silent before the machines do. */
export interface Ambience {
  /** Loudness of distant traffic and machines. */
  city: number;
  wind: number;
  /** Average minutes of real time between two sounds, or null when they no longer happen. */
  sirenEvery: number | null;
  coughEvery: number | null;
}

/** Days after which each sound is gone. */
export const FADES = { city: 24, sirens: 18, neighbour: 6 } as const;

/** What rain and storm do to it. Rain covers coughs, and snow swallows the city. */
export const WEATHER_SOUND = { rain: 0.62, glass: 0.4, wind: 0.5, gustEvery: [7, 22], hides: 0.65, snowMutes: 0.5, thunderDelay: [0.4, 7] } as const;

export function ambienceAt(day: number, hour: number, power: boolean): Ambience {
  const night = hour < 6 || hour >= 22;
  const left = (until: number) => Math.max(0, 1 - (day - 1) / until);
  return {
    // Quiet enough that a voice behind two doors can still be heard.
    city: 0.12 * left(FADES.city) * (night ? 0.55 : 1) * (power ? 1 : 0.4),
    wind: 0.1 + 0.12 * (1 - left(FADES.city)) + (night ? 0.03 : 0),
    sirenEvery: day > FADES.sirens ? null : 2.5 + day * 0.7,
    coughEvery: day > FADES.neighbour ? null : night ? 2.2 : 4,
  };
}
