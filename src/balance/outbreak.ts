/**
 * What the authorities of the game's own country report on the night before the first morning.
 * One table for speech, graphics and ticker, so the broadcast never contradicts itself.
 */
export interface Report {
  /** Clock on the evening before day 1. After midnight it is day 1 itself. */
  time: string;
  infected: number; deaths: number; hospitalised: number; cities: number;
  /** Regions closed off, and hospitals that take nobody any more. */
  regions: number; fullHospitals: number;
}
export const COUNTRY = { regions: 12, hospitals: 140 } as const;
export const REPORTS = [
  { time: '19:00', infected: 4_180, deaths: 61, hospitalised: 1_920, cities: 5, regions: 1, fullHospitals: 9 },
  { time: '23:10', infected: 19_600, deaths: 870, hospitalised: 9_400, cities: 14, regions: 4, fullHospitals: 58 },
  { time: '02:36', infected: 83_000, deaths: 6_200, hospitalised: 27_500, cities: 31, regions: 11, fullHospitals: 140 },
] as const satisfies readonly Report[];
