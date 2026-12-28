import {
  LEVELS, SETTINGS, allowedSaving, canChangeDuringRun, choicesFor, createProfile, visibleSettings, withChoice,
  type Choices, type DifficultyProfile, type LevelChoice, type SettingKey,
} from '../balance/difficulty';
import { en } from '../i18n/en';
import { el, type Screen } from './dom';
import { LEVEL_ICONS, SETTING_ICONS, icon } from './icons';
import { stepper, type Stepper } from './stepper';

interface Options {
  initial: Choices;
  development: boolean;
  onBack: () => void;
  onBegin: (profile: DifficultyProfile) => void;
  /** A run that has begun: only what is easier than this can be chosen. */
  below?: DifficultyProfile;
}

export function newGameScreen({ initial, development, onBack, onBegin, below }: Options): Screen {
  let choices = initial;

  const radios = new Map<LevelChoice, HTMLInputElement>();
  const levelRow = (level: LevelChoice) => {
    const input = el('input', { type: 'radio', name: 'level', value: level, disabled: !!below && level !== 'custom' && level !== below.level && !canChangeDuringRun(below, createProfile(choicesFor(level))) });
    input.addEventListener('change', () => {
      if (level !== 'custom') choices = choicesFor(level);
      show(level);
    });
    radios.set(level, input);
    return el('label', { className: 'level' }, input, icon(LEVEL_ICONS[level]),
      el('span', { className: 'level-name' }, en.levels[level].name),
      level === below?.level ? el('span', { className: 'level-note' }, en.lower.now) : level === 'survivor' && !below ? el('span', { className: 'level-note' }, en.recommended) : null);
  };

  const summary = el('p', { className: 'summary' });
  const death = el('p', { className: 'death' });
  const rule = el('p', { className: 'rule' });
  const saving = el('p', { className: 'rule' });

  /** Steps of a setting that are not harder than in the run. */
  const easier = (key: SettingKey, steps: readonly number[] = SETTINGS[key].options.map((_, i) => i)) => (below ? steps.filter((i) => i <= below.choices[key]) : steps);
  const begin = el('button', { type: 'submit', className: 'button primary' }, icon('play'), below ? en.lower.change : en.begin);

  const steppers = new Map<SettingKey, Stepper>();
  const settingRow = (key: SettingKey) => {
    const text = en.settings[key];
    const steps = stepper(`setting-${key}`, text.label, text.options, (value) => {
      choices = withChoice(choices, key, value);
      show(createProfile(choices).level);
    });
    steppers.set(key, steps);
    return el('div', { className: 'setting' }, icon(SETTING_ICONS[key]), el('span', {}, text.label), steps.element);
  };

  const about = el('div', { className: 'about', ariaLive: 'polite' }, summary, el('h2', {}, en.ifYouDie), death, rule, saving);

  /** Draws the current choices. `selected` keeps Custom selected before anything is changed. */
  function show(selected: LevelChoice): void {
    const before = death.textContent;
    radios.get(selected)!.checked = true;
    summary.textContent = en.levels[selected].summary;
    death.textContent = en.death[choices.death]!;
    rule.textContent = SETTINGS.death.options[choices.death] === 'permadeath' ? en.lockedRule : '';
    rule.hidden = !rule.textContent;
    saving.textContent = en.savingRules[choices.saving]!;
    const allowed = allowedSaving(choices.death);
    for (const [key, steps] of steppers) steps.set(choices[key], key === 'saving' ? easier(key, allowed) : easier(key));
    begin.disabled = !!below && !canChangeDuringRun(below, createProfile(choices));
    if (before && before !== death.textContent && !matchMedia('(prefers-reduced-motion: reduce)').matches)
      about.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
  }

  const keys = visibleSettings(development);
  const working = keys.filter((key) => SETTINGS[key].status === 'active');
  const unfinished = keys.filter((key) => SETTINGS[key].status === 'next');
  const group = (list: SettingKey[]) => el('div', { className: 'settings' }, ...list.map(settingRow));

  const form = el('form', { className: 'new-game' },
    el('fieldset', { className: 'levels' },
      el('legend', { className: 'visually-hidden' }, en.chooseDifficulty),
      ...LEVELS.map(levelRow),
      keys.length ? levelRow('custom') : null),
    el('div', { className: 'detail panel' },
      about,
      keys.length ? el('div', { className: 'divider' }) : null,
      keys.length ? el('p', { className: 'hint' }, below ? en.lower.rule : en.customize) : null,
      working.length ? group(working) : null,
      unfinished.length ? el('p', { className: 'preview-note' }, en.notWorkingYet) : null,
      unfinished.length ? group(unfinished) : null),
    el('div', { className: 'actions' },
      el('button', { type: 'button', className: 'button', onclick: onBack }, icon('back'), en.back),
      begin),
  );
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!begin.disabled) onBegin(createProfile(choices));
  });

  const level = createProfile(choices).level;
  show(level);
  const element = el('main', { className: 'screen new-game-screen' }, el('h1', {}, below ? en.lower.title : en.chooseDifficulty), form);
  return { element, focus: radios.get(level)!, onEscape: onBack };
}
