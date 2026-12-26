import { NEEDS } from '../balance/needs';
import { MINUTES_PER_DAY } from '../core/GameClock';
import type { Run } from '../core/Run';
import { en } from '../i18n/en';
import type { Cause } from '../player/Needs';
import { el, type Screen } from './dom';

const pad = (n: number) => String(n).padStart(2, '0');

/** Asks how long to sleep. Time keeps running, so the waking time is worked out again as it does. */
export function sleepScreen(run: Run, onSleep: (hours: number) => void, onClose: () => void): Screen & { refresh(): void } {
  const most = run.needs.hoursToRest;
  const slider = el('input', { type: 'range', id: 'sleep-hours', min: '1', max: String(most), step: '1' });
  slider.value = String(most);
  const hours = el('output', {});
  const until = el('p', { ariaLive: 'polite' });
  const refresh = () => {
    const at = Math.floor(run.clock.totalMinutes + Number(slider.value) * 60);
    const minute = at % MINUTES_PER_DAY;
    const text = en.sleep.until(Math.floor(at / MINUTES_PER_DAY) + 1, `${pad(Math.floor(minute / 60))}:${pad(minute % 60)}`);
    if (until.textContent !== text) until.textContent = text;
    hours.textContent = slider.value;
  };
  slider.addEventListener('input', refresh);
  refresh();
  const confirm = el('button', { type: 'submit', className: 'button primary' }, en.sleep.confirm);
  const form = el('form', { className: 'sleep-form' },
    el('h1', {}, en.sleep.title),
    el('div', { className: 'slider' }, el('label', { htmlFor: slider.id }, en.sleep.hours), slider, hours),
    until,
    run.needs.water < NEEDS.low ? el('p', { className: 'warning' }, en.sleep.thirst) : null,
    el('div', { className: 'actions' }, confirm, el('button', { type: 'button', className: 'button', onclick: onClose }, en.sleep.cancel)));
  form.addEventListener('submit', (event) => { event.preventDefault(); onSleep(Number(slider.value)); });
  return { element: el('main', { className: 'screen sleep-screen' }, form), focus: confirm, onEscape: onClose, refresh };
}

/** Darkness with a clock, while the hours pass. */
export function darkScreen(run: Run, onWake: () => void, canWake: boolean): Screen & { refresh(): void } {
  const time = el('p', { className: 'dark-time' });
  const refresh = () => { time.textContent = `${en.day} ${run.clock.day}, ${run.clock.label}`; };
  refresh();
  const element = el('main', { className: 'screen dark-screen' }, time, el('p', { className: 'dark-hint' }, canWake ? en.sleep.wake : en.sleep.collapsed));
  return { element, refresh, onEscape: canWake ? onWake : () => {} };
}

export function deathScreen(run: Run, cause: Cause, onAgain: () => void, onQuit: () => void): Screen {
  const { title, causes, lasted, again } = en.died;
  const lived = run.clock.totalMinutes - run.startedAt;
  const button = el('button', { type: 'button', className: 'button primary', onclick: onAgain }, again);
  return {
    element: el('main', { className: 'screen death-screen' }, el('h1', {}, title), el('p', {}, causes[cause]),
      el('p', {}, lasted(Math.floor(lived / MINUTES_PER_DAY), Math.floor((lived % MINUTES_PER_DAY) / 60))),
      el('p', { className: 'rule' }, en.noSavesYet),
      el('div', { className: 'actions' }, button, el('button', { type: 'button', className: 'button', onclick: onQuit }, en.quit))),
    focus: button,
  };
}
