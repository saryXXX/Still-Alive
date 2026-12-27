import type { Run } from '../core/Run';
import type { WeatherName } from '../core/Weather';
import { en } from '../i18n/en';

/** Where the needle of the barometer stands in each weather: 1 fair to -1 storm. */
const NEEDLE: Record<WeatherName, number> = { clear: 0.65, heat: 0.9, fog: 0.3, overcast: 0.1, wind: -0.25, rain: -0.4, snow: -0.4, storm: -0.95, snowstorm: -0.95 };

/** The needle moves towards what is coming, some hours ahead of it. */
export function pressure({ sky, outlook }: Pick<Run, 'sky' | 'outlook'>): number {
  return outlook ? NEEDLE[sky.name] * 0.3 + NEEDLE[outlook.name] * 0.7 : NEEDLE[sky.name];
}

/** What someone reads from the thermometers and the barometer in the hall. */
export function forecast({ sky, indoors, outlook }: Pick<Run, 'sky' | 'indoors' | 'outlook'>): string {
  const { degrees, steady, falls, moves, names } = en.weather.barometer, now = degrees(Math.round(sky.temperature), Math.round(indoors));
  if (!outlook) return `${now} ${steady}`;
  // Nobody can tell to the minute.
  const { name } = outlook, hours = Math.max(1, Math.round(outlook.hours * 1.2)), severe = name === 'storm' || name === 'snowstorm';
  return `${now} ${(severe ? falls : moves)(names[name], hours)}`;
}
