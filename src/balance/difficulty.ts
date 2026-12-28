/**
 * The single source of difficulty numbers (game.md section 30).
 * Systems read values from a run's profile. They never keep their own difficulty numbers.
 * All numbers are starting values, to be tuned in playtests.
 */
export const LEVELS = ['story', 'survivor', 'harsh', 'stillAlive'] as const;
export type Level = (typeof LEVELS)[number];
export type LevelChoice = Level | 'custom';
export const DEFAULT_LEVEL: Level = 'survivor';

/**
 * active: the system works, shown to every player.
 * next:   part of the current milestone but not working yet. Shown in development builds only, labelled as such.
 * later:  designed for a later milestone. Never shown.
 * Change a status only when the system behind it has been tested.
 */
export type SettingStatus = 'active' | 'next' | 'later';

interface Setting<T> {
  status: SettingStatus;
  /** Ordered from easiest to hardest. Labels are in i18n, in the same order. */
  options: readonly T[];
  /** Option index used by each level, in the order of LEVELS. */
  levels: readonly [number, number, number, number];
}

const setting = <const T>(status: SettingStatus, options: readonly T[], levels: Setting<T>['levels'] = [0, 1, 2, 3]): Setting<T> =>
  ({ status, options, levels });

export const SETTINGS = {
  /** What happens when the character dies. */
  death: setting('active', ['reload', 'lastSleep', 'newSurvivor', 'permadeath']),
  /** When the game can be saved. */
  saving: setting('active', ['anytime', 'onSleep', 'autoOnly'], [0, 1, 1, 2]),
  /** Multiplier on hunger, thirst and fatigue. */
  needsRate: setting('active', [0.6, 1, 1.25, 1.5]),
  /** Multiplier on the chance that exposure becomes infection. */
  infectionRisk: setting('active', [0.5, 1, 1.3, 1.6]),
  /** Chance, 0 to 1, of surviving the main disease with good care. Never 1. */
  recoveryChance: setting('active', [0.6, 0.4, 0.2, 0.08]),
  /** How clearly symptoms are reported. Higher means more false alarms. */
  symptomNoise: setting('active', [0, 0.15, 0.3, 0.45]),
  /** Multiplier on the number of infected people. */
  infectedPeople: setting('active', [0.5, 1, 1.6], [0, 1, 2, 2]),
  /** Multiplier on loot placed when the world is created. Loot never respawns. */
  startingLoot: setting('active', [1.5, 1, 0.7, 0.5]),
  /** Multiplier on how fast other people empty unsearched places. */
  lootTaken: setting('active', [0.4, 1, 1.8, 2.6]),
  /** Average freshness of found food, 0 to 1. */
  itemCondition: setting('active', [0.8, 0.6, 0.45, 0.3]),
  /** Day on which the city's electricity stops for good. */
  powerOff: setting('active', [90, 60, 30, 10]),
  /** Day on which running water stops for good. */
  waterOff: setting('active', [100, 70, 40, 10]),
  /** Multiplier on how often severe weather happens. */
  severeWeather: setting('active', [0.5, 1, 1.6], [0, 1, 2, 2]),
  /** Game hours of warning before severe weather. */
  stormWarning: setting('active', [24, 12, 5, 2]),
  /** Multiplier on how readily clans use threats and force. */
  clanAggression: setting('later', [0.6, 1, 1.4, 1.8]),
  trustGain: setting('active', [1.3, 1, 0.9, 0.8]),
  trustLoss: setting('active', [0.7, 1, 1.3, 1.5]),
  /** First day on which the player can be raided. */
  earliestRaid: setting('later', [40, 25, 15, 10]),
};

export type SettingKey = keyof typeof SETTINGS;
export const SETTING_KEYS = Object.keys(SETTINGS) as SettingKey[];

/** Chosen option index for every setting. This is what a save file stores. */
export type Choices = Record<SettingKey, number>;
export type DifficultyValues = { readonly [K in SettingKey]: (typeof SETTINGS)[K]['options'][number] };

export interface DifficultyProfile {
  readonly level: LevelChoice;
  readonly choices: Readonly<Choices>;
  readonly values: DifficultyValues;
}

export function choicesFor(level: Level): Choices {
  const index = LEVELS.indexOf(level);
  return Object.fromEntries(SETTING_KEYS.map((key) => [key, SETTINGS[key].levels[index]])) as Choices;
}

/** Saving rules that fit a death rule. Free saving would cancel out any death worse than a reload. */
export function allowedSaving(death: number): readonly number[] {
  if (death === 0) return [0, 1, 2];
  return SETTINGS.death.options[death] === 'permadeath' ? [2] : [1, 2];
}

/** Changes one choice and corrects the saving rule if it no longer fits. */
export function withChoice(choices: Choices, key: SettingKey, option: number): Choices {
  const next = { ...choices, [key]: option };
  const saving = allowedSaving(next.death);
  if (!saving.includes(next.saving)) next.saving = saving[0]!;
  return next;
}

function assertValid(choices: Choices): void {
  for (const key of SETTING_KEYS) {
    if (!(choices[key] in SETTINGS[key].options)) throw new RangeError(`Invalid difficulty choice for ${key}: ${choices[key]}`);
  }
  if (!allowedSaving(choices.death).includes(choices.saving)) throw new RangeError('This saving rule does not fit the death rule');
}

const sameChoices = (a: Choices, b: Choices) => SETTING_KEYS.every((key) => a[key] === b[key]);

/** Builds the read-only profile a run uses. Choices that match a level are given that level's name. */
export function createProfile(choices: Choices): DifficultyProfile {
  assertValid(choices);
  const level = LEVELS.find((name) => sameChoices(choicesFor(name), choices)) ?? 'custom';
  const values = Object.fromEntries(SETTING_KEYS.map((key) => [key, SETTINGS[key].options[choices[key]]]));
  return Object.freeze({
    level,
    choices: Object.freeze({ ...choices }),
    values: Object.freeze(values) as DifficultyValues,
  });
}

/** During a run, difficulty can go down but never up, and a permadeath run is locked. */
export function canChangeDuringRun(from: DifficultyProfile, to: DifficultyProfile): boolean {
  if (from.values.death === 'permadeath') return false;
  return !sameChoices(from.choices, to.choices) && SETTING_KEYS.every((key) => to.choices[key] <= from.choices[key]);
}

/** Whether anything in this run could still be made easier. */
export const canLower = ({ values, choices }: DifficultyProfile): boolean => values.death !== 'permadeath' && visibleSettings(false).some((key) => choices[key] > 0);

/** Settings the menu may show. `development` also shows the ones still being built. */
export function visibleSettings(development: boolean): SettingKey[] {
  return SETTING_KEYS.filter((key) => {
    const { status } = SETTINGS[key];
    return status === 'active' || (development && status === 'next');
  });
}
