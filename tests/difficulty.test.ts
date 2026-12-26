import { describe, expect, it } from 'vitest';
import {
  LEVELS, SETTINGS, SETTING_KEYS, allowedSaving, canChangeDuringRun, choicesFor, createProfile, visibleSettings, withChoice,
} from '../src/balance/difficulty';
import { en } from '../src/i18n/en';

const profile = (level: (typeof LEVELS)[number]) => createProfile(choicesFor(level));

describe('difficulty data', () => {
  it('has a valid option for every level, never easier than the level before', () => {
    for (const key of SETTING_KEYS) {
      const { levels, options } = SETTINGS[key];
      levels.forEach((option, i) => {
        expect(options[option], `${key} level ${i}`).toBeDefined();
        if (i) expect(option, key).toBeGreaterThanOrEqual(levels[i - 1]!);
      });
    }
  });

  it('orders number options steadily from easiest to hardest', () => {
    for (const key of SETTING_KEYS) {
      const numbers = SETTINGS[key].options.filter((o) => typeof o === 'number');
      if (!numbers.length) continue;
      const up = numbers.every((n, i) => !i || n > numbers[i - 1]!);
      const down = numbers.every((n, i) => !i || n < numbers[i - 1]!);
      expect(up || down, key).toBe(true);
    }
  });

  it('has text for every option', () => {
    for (const key of SETTING_KEYS) expect(en.settings[key].options, key).toHaveLength(SETTINGS[key].options.length);
    expect(en.death).toHaveLength(SETTINGS.death.options.length);
  });

  it('keeps the promises that hold on every level', () => {
    for (const level of LEVELS) {
      const { values } = profile(level);
      expect(values.recoveryChance).toBeLessThan(1);
      expect(values.infectionRisk).toBeGreaterThan(0);
      expect(values.startingLoot).toBeGreaterThan(0);
    }
  });
});

describe('profiles', () => {
  it('names each level and gives its values', () => {
    for (const level of LEVELS) expect(profile(level).level).toBe(level);
    expect(profile('survivor').values).toMatchObject({ death: 'lastSleep', saving: 'onSleep', needsRate: 1, infectionRisk: 1 });
    expect(profile('stillAlive').values).toMatchObject({ death: 'permadeath', saving: 'autoOnly', earliestRaid: 10 });
  });

  it('is custom after a change and gets its name back when undone', () => {
    const changed = withChoice(choicesFor('survivor'), 'needsRate', 3);
    expect(createProfile(changed).level).toBe('custom');
    expect(createProfile(withChoice(changed, 'needsRate', 1)).level).toBe('survivor');
  });

  it('cannot be edited during a run', () => {
    expect(() => { (profile('harsh').values as { needsRate: number }).needsRate = 0; }).toThrow(TypeError);
  });

  it('rejects broken choices, such as from a damaged save', () => {
    expect(() => createProfile({ ...choicesFor('story'), needsRate: 9 })).toThrow(RangeError);
    expect(() => createProfile({ ...choicesFor('stillAlive'), saving: 0 })).toThrow(RangeError);
  });
});

describe('rules', () => {
  it('keeps the saving rule consistent with every death rule', () => {
    SETTINGS.death.options.forEach((_, death) => {
      const next = withChoice(choicesFor('story'), 'death', death);
      expect(allowedSaving(death)).toContain(next.saving);
      expect(() => createProfile(next)).not.toThrow();
    });
  });

  it('allows lowering, never raising, and locks permadeath', () => {
    expect(canChangeDuringRun(profile('harsh'), profile('survivor'))).toBe(true);
    expect(canChangeDuringRun(profile('survivor'), profile('harsh'))).toBe(false);
    expect(canChangeDuringRun(profile('survivor'), profile('survivor'))).toBe(false);
    expect(canChangeDuringRun(profile('stillAlive'), profile('story'))).toBe(false);
    const mixed = createProfile(withChoice(choicesFor('story'), 'needsRate', 3));
    expect(canChangeDuringRun(profile('survivor'), mixed)).toBe(false);
  });

  it('shows players only settings that work', () => {
    for (const key of visibleSettings(false)) expect(SETTINGS[key].status).toBe('active');
    for (const key of visibleSettings(true)) expect(SETTINGS[key].status).not.toBe('later');
  });
});
