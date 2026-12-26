import type { Run } from '../core/Run';
import { en } from '../i18n/en';
import type { NoteName } from '../world/apartment/interactables';
import { el, type Screen } from './dom';
import { NeedsPanel } from './NeedsPanel';
import { moveKeys, storeSettings, type Settings } from './settings';

const HINT_SECONDS = 14;
const MESSAGE_SECONDS = 4.5;

/** What the player sees while walking around. */
export class RunScreen implements Screen {
  readonly element: HTMLElement;
  onEscape: () => void;
  private readonly prompt = el('p', { className: 'prompt' });
  private readonly dot = el('div', { className: 'dot' });
  private readonly time = el('p', { className: 'time' });
  private readonly message = el('p', { className: 'message', role: 'status' });
  private readonly hint = controls('hint');
  private readonly breath = el('div', { className: 'breath', role: 'meter', ariaLabel: en.breath, ariaValueMin: '0', ariaValueMax: '100' });
  private readonly needs: NeedsPanel;
  private shownBreath = -1;
  private shownWeak = -1;
  private messageLeft = 0;
  private hintLeft = HINT_SECONDS;
  private shown = '';

  constructor(private readonly run: Run, onPause: () => void) {
    this.onEscape = onPause;
    this.needs = new NeedsPanel(run.needs);
    this.element = el('main', { className: 'screen run-screen' }, this.dot, this.breath, this.prompt, this.message,
      el('div', { className: 'condition' }, this.needs.element, this.time), this.hint);
  }

  say(text: string): void {
    this.message.textContent = text;
    this.messageLeft = MESSAGE_SECONDS;
  }

  refresh(seconds: number, locked: boolean): void {
    const { focus, clock } = this.run;
    this.refreshCondition();
    const prompt = !locked ? en.clickToLook : focus ? `E  ${focus.verb} ${focus.label}` : '';
    const search = !locked ? '' : focus?.storage ? `Tab  ${en.search}` : this.run.canFill ? `F  ${en.fill}` : '';
    const time = `${en.day} ${clock.day}, ${clock.label}`;
    // A message that arrives behind the inventory waits until it can be read.
    if (this.messageLeft > 0 && this.element.isConnected && (this.messageLeft -= seconds) <= 0) this.message.textContent = '';
    if (this.hintLeft > 0 && locked && (this.hintLeft -= seconds) <= 0) this.hint.remove();
    if (this.shown === prompt + search + time) return;
    this.shown = prompt + search + time;
    this.prompt.textContent = search ? `${prompt}\n${search}` : prompt;
    this.dot.classList.toggle('active', locked && focus !== null);
    this.time.textContent = time;
  }

  private refreshCondition(): void {
    this.needs.refresh();
    const { stamina, winded, mostStamina, health } = this.run.needs;
    const breath = Math.round(stamina * 100);
    if (breath !== this.shownBreath) {
      this.shownBreath = breath;
      this.breath.style.setProperty('--left', String(stamina));
      this.breath.ariaValueNow = String(breath);
    }
    // Shown only while there is something to see.
    this.breath.classList.toggle('shown', stamina < mostStamina - 0.01);
    this.breath.classList.toggle('winded', winded);
    // The edges of the view close in as health runs out.
    const weak = Math.round(Math.max(0, 1 - health / 0.5) * 50) / 50;
    if (weak !== this.shownWeak) this.element.style.setProperty('--weak', String(this.shownWeak = weak));
  }
}

function controls(className: string): HTMLElement {
  const { move, look, use, run, crouch, bag, pause } = en.controlList;
  const rows = [[moveKeys, move], [en.mouse, look], [`E ${en.orClick}`, use], ['Shift', run], ['C', crouch], ['Tab', bag], ['Esc', pause]];
  return el('dl', { className: `controls ${className}` }, ...rows.map(([key, text]) => el('div', {}, el('dt', {}, key!), el('dd', {}, text!))));
}

export function noteScreen(note: NoteName, onClose: () => void): Screen {
  const { heading, body, signature } = en.notes[note];
  const close = el('button', { type: 'button', className: 'button', onclick: onClose }, `${en.putBack} (E)`);
  const element = el('main', { className: 'screen note-screen' },
    el('article', { className: 'note' },
      el('h1', {}, heading),
      ...body.split('\n\n').map((text) => el('p', {}, text)),
      signature ? el('p', { className: 'signature' }, signature) : null),
    close);
  return { element, focus: close, onEscape: onClose };
}

interface PauseOptions {
  settings: Settings;
  onResume: () => void;
  /** Given only where the difficulty allows saving at any time. */
  onSave: (() => Promise<boolean>) | null;
  /** Saves, then leaves. Resolves to false when saving failed and the player is still here. */
  onQuit: () => Promise<boolean>;
  onLeave: () => void;
}

export function pauseScreen({ settings, onResume, onSave, onQuit, onLeave }: PauseOptions): Screen {
  const resume = el('button', { type: 'button', className: 'button primary', onclick: onResume }, en.resume);
  const slider = el('input', { type: 'range', id: 'sensitivity', min: '0.2', max: '3', step: '0.1' });
  slider.value = String(settings.sensitivity);
  const value = el('output', {}, settings.sensitivity.toFixed(1));
  slider.addEventListener('input', () => {
    settings.sensitivity = Number(slider.value);
    value.textContent = settings.sensitivity.toFixed(1);
    storeSettings(settings);
  });
  const status = el('p', { className: 'pause-status', role: 'status' });
  const save = onSave && el('button', { type: 'button', className: 'button' }, en.saves.save);
  save?.addEventListener('click', () => {
    save.disabled = true;
    status.textContent = '';
    void onSave!().then((ok) => { save.disabled = false; status.textContent = ok ? en.saves.saved : en.saves.failed; save.focus(); });
  });
  const quit = el('button', { type: 'button', className: 'button' }, en.quit);
  let failed = false;
  quit.addEventListener('click', () => {
    if (failed) return onLeave();
    quit.disabled = true;
    void onQuit().then((ok) => {
      if (ok) return;
      failed = true;
      quit.disabled = false;
      quit.textContent = en.saves.quitAnyway;
      status.textContent = en.saves.failed;
    });
  });
  const element = el('main', { className: 'screen pause-screen' },
    el('h1', {}, en.paused),
    el('div', { className: 'slider' }, el('label', { htmlFor: slider.id }, en.sensitivity), slider, value),
    el('h2', {}, en.controls),
    controls('list'),
    el('p', {}, en.savedOnQuit),
    el('div', { className: 'actions' }, resume, save, quit),
    status);
  return { element, focus: resume, onEscape: onResume };
}
