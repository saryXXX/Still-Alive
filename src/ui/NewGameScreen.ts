import {
  LEVELS, SETTINGS, allowedSaving, choicesFor, createProfile, visibleSettings, withChoice,
  type Choices, type DifficultyProfile, type LevelChoice, type SettingKey,
} from '../balance/difficulty';
import { en } from '../i18n/en';
import { el, type Screen } from './dom';

interface Options {
  initial: Choices;
  development: boolean;
  onBack: () => void;
  onBegin: (profile: DifficultyProfile) => void;
}

export function newGameScreen({ initial, development, onBack, onBegin }: Options): Screen {
  let choices = initial;

  const radios = new Map<LevelChoice, HTMLInputElement>();
  const levelRow = (level: LevelChoice) => {
    const input = el('input', { type: 'radio', name: 'level', value: level });
    input.addEventListener('change', () => {
      if (level !== 'custom') choices = choicesFor(level);
      show(level);
    });
    radios.set(level, input);
    return el('label', { className: 'level' }, input,
      el('span', { className: 'level-name' }, en.levels[level].name),
      level === 'survivor' ? el('span', { className: 'level-note' }, en.recommended) : null);
  };

  const summary = el('p', { className: 'summary' });
  const death = el('p', { className: 'death' });
  const rule = el('p', { className: 'rule' });
  const saving = el('p', { className: 'rule' });

  const selects = new Map<SettingKey, HTMLSelectElement>();
  const settingRow = (key: SettingKey) => {
    const text = en.settings[key];
    const select = el('select', { id: `setting-${key}` }, ...text.options.map((label, i) => el('option', { value: String(i) }, label)));
    select.addEventListener('change', () => {
      choices = withChoice(choices, key, Number(select.value));
      show(createProfile(choices).level);
    });
    selects.set(key, select);
    return el('div', { className: 'setting' }, el('label', { htmlFor: select.id }, text.label), select);
  };

  /** Draws the current choices. `selected` keeps Custom selected before anything is changed. */
  function show(selected: LevelChoice): void {
    radios.get(selected)!.checked = true;
    summary.textContent = en.levels[selected].summary;
    death.textContent = en.death[choices.death]!;
    rule.textContent = SETTINGS.death.options[choices.death] === 'permadeath' ? en.lockedRule : '';
    rule.hidden = !rule.textContent;
    saving.textContent = en.savingRules[choices.saving]!;
    const allowed = allowedSaving(choices.death);
    for (const [key, select] of selects) {
      select.value = String(choices[key]);
      if (key === 'saving') [...select.options].forEach((option, i) => { option.disabled = !allowed.includes(i); });
    }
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
    el('div', { className: 'detail' },
      el('div', { ariaLive: 'polite' },
        summary,
        el('h2', {}, en.ifYouDie),
        death,
        rule,
        saving),
      keys.length ? el('p', { className: 'hint' }, en.customize) : null,
      working.length ? group(working) : null,
      unfinished.length ? el('p', { className: 'preview-note' }, en.notWorkingYet) : null,
      unfinished.length ? group(unfinished) : null),
    el('div', { className: 'actions' },
      el('button', { type: 'button', className: 'button', onclick: onBack }, en.back),
      el('button', { type: 'submit', className: 'button primary' }, en.begin)),
  );
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    onBegin(createProfile(choices));
  });

  const level = createProfile(choices).level;
  show(level);
  const element = el('main', { className: 'screen new-game-screen' }, el('h1', {}, en.chooseDifficulty), form);
  return { element, focus: radios.get(level)!, onEscape: onBack };
}
