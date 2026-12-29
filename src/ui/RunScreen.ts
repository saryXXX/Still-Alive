import { ItemThing } from '../world/items/ItemViews';
import type { Run } from '../core/Run';
import { ITEMS, type ItemKind } from '../balance/items';
import { WEAPONS } from '../balance/weapons';
import { en } from '../i18n/en';
import type { NoteName } from '../world/apartment/interactables';
import { isBuiltIn, LEVELS_OF_QUALITY, type QualityChoice, type QualityLevel } from '../core/quality';
import { el, keycap, type Screen } from './dom';
import { icon } from './icons';
import { Person } from '../people/Person';
import { trustLevel } from '../balance/trust';
import { ConditionPanel } from './ConditionPanel';
import { soundSliders } from './SoundPanel';
import { moveKeys, storeSettings, type Settings } from './settings';

const HINT_SECONDS = 14;
const MESSAGE_SECONDS = 4.5;

/** What the player sees while walking around. */
export class RunScreen implements Screen {
  readonly element: HTMLElement;
  onEscape: () => void;
  private readonly prompt = el('p', { className: 'prompt' });
  private readonly dot = el('div', { className: 'dot' });
  private readonly message = el('p', { className: 'message', role: 'status' });
  private readonly hint = controls('hint');
  private readonly goal = el('p', { className: 'goal', role: 'status' });
  private readonly caption = el('p', { className: 'caption' });
  /** What the person in view thinks of the player, or whoever has just changed their mind. */
  private readonly trust = el('div', { className: 'trust', role: 'meter', ariaValueMin: '-100', ariaValueMax: '100', hidden: true }, el('span', {}), el('i', {}));
  private shownTrust = '';
  /** The tools on the belt, each with its key. */
  private readonly belt = el('div', { className: 'belt-bar', hidden: true });
  private shownBelt = '';
  private readonly breath = el('div', { className: 'breath', role: 'meter', ariaLabel: en.breath, ariaValueMin: '0', ariaValueMax: '100' });
  /** Sight fails from the edges inwards. */
  private readonly haze = el('div', { className: 'haze', ariaHidden: 'true' });
  private shownHaze = -1;
  private readonly condition: ConditionPanel;
  private shownBreath = -1;
  private shownWeak = -1;
  private messageLeft = 0;
  private hintLeft = HINT_SECONDS;
  private shown = '';
  /** Keys and what they do now, in place of what is in view. Without a key it says what is wrong. */
  guide: readonly (readonly [key: string | null, text: string])[] | null = null;

  constructor(private readonly run: Run, private readonly settings: Settings, onPause: () => void, private readonly picture: (kind: ItemKind) => string) {
    this.onEscape = onPause;
    this.condition = new ConditionPanel(run, () => this.toggleGauges());
    this.element = el('main', { className: 'screen run-screen' }, this.haze, this.goal, this.dot, this.breath, this.prompt, this.trust, this.message, this.caption, this.belt,
      this.condition.element, this.hint);
  }

  /** H, or the button. The choice is kept. */
  toggleGauges(): void {
    this.settings.gauges = !this.settings.gauges;
    storeSettings(this.settings);
  }

  say(text: string): void {
    this.message.textContent = text;
    this.messageLeft = MESSAGE_SECONDS;
  }

  /** Answers a press of the key at once, while the hand is still on its way. */
  press(): void {
    this.dot.animate([{ scale: 1 }, { scale: 1.7 }, { scale: 1 }], { duration: 240, easing: 'ease-out' });
    // The words make room for the hand.
    this.prompt.animate([{ opacity: 1, scale: 1 }, { opacity: 0.15, scale: 0.96, offset: 0.3 }, { opacity: 0.15, offset: 0.65 }, { opacity: 1, scale: 1 }], { duration: 620, easing: 'ease-out' });
  }

  refresh(seconds: number, locked: boolean): void {
    const { focus } = this.run, haze = Math.round(this.run.illness.sight * 20) / 20;
    if (haze !== this.shownHaze) {
      this.shownHaze = haze;
      this.haze.hidden = haze === 0;
      this.haze.style.setProperty('--haze', String(haze));
    }
    this.refreshCondition();
    this.refreshTrust();
    this.refreshBelt();
    this.element.classList.toggle('free', !locked);
    const { call, story } = this.run, next = this.settings.goals ? story.goal : null, errand = this.settings.goals ? this.run.errand : null;
    const goal = call.phase === 'ringing' ? en.call.ringing : call.active ? en.call.talking : errand ? en.errands[errand] : next ? en.goals[next] : '';
    if (this.goal.textContent !== goal) this.goal.textContent = goal;
    const nadia = call.speaking;
    const someone = this.run.people.speaker;
    const caption = nadia ? `${en.call.name}: ${nadia.text}` : call.active ? '' : someone ? `${someone.known ?? en.people.voices[someone.traits.voice]}: ${someone.speaking!.text}` : this.run.hearsTelevision ? this.run.apartment.tv.text ?? '' : '';
    if (this.caption.textContent !== caption) this.caption.textContent = caption;
    const prompt = !locked ? en.clickToLook : focus ? `${focus.verb} ${focus.label}` : '';
    const blow = focus?.strikes && this.run.belongings.inHand && WEAPONS[this.run.belongings.inHand.kind] ? focus.strikes : null;
    const more = !locked ? null : blow ? [en.click, en.strike[blow]] as const : this.run.workshop.isBench(focus?.storage) ? ['B', en.craft.open] as const : this.run.hearth ? this.offerFire() : focus?.storage ? ['Tab', en.search] as const : this.run.canFill ? ['F', en.fill] as const : this.offerCandle();
    const pack = !locked || blow ? null : this.run.hearth ? this.packsFire() : this.run.workshop.isBench(focus?.storage) ? en.bag.packUp : focus instanceof ItemThing && focus.kind === 'benchKit' && this.run.benchRoom ? en.bag.setUp : null;
    // A message that arrives behind the inventory waits until it can be read.
    if (this.messageLeft > 0 && this.element.isConnected && (this.messageLeft -= seconds) <= 0) this.message.textContent = '';
    if (this.hintLeft > 0 && locked && (this.hintLeft -= seconds) <= 0) this.hint.remove();
    const guide = locked ? this.guide : null;
    const key = guide ? guide.map(([, text]) => text).join() : `${locked} ${prompt} ${more?.[1]} ${pack}`;
    if (this.shown === key) return;
    this.shown = key;
    if (guide) return this.prompt.replaceChildren(...guide.map(([name, text]) => el('span', {}, ...(name ? [keycap(name)] : []), text)));
    this.prompt.replaceChildren(
      ...(prompt ? [el('span', {}, ...(locked ? [keycap('E')] : []), prompt)] : []),
      ...(more ? [el('span', {}, keycap(more[0]), more[1])] : []),
      ...(pack ? [el('span', {}, keycap('X'), pack)] : []));
    this.dot.classList.toggle('active', locked && focus !== null);
  }

  /** What can be done with a small stove or a fire. */
  private offerFire(): readonly [string, string] | null {
    const { hearth, belongings, focus } = this.run;
    if (!hearth) return null;
    if (ITEMS[hearth.kind].heats === 'fire') {
      if (!hearth.lit && hearth.left && belongings.matches) return ['F', en.hearth.light];
      if (belongings.canFeed(hearth.uid)) return ['F', en.hearth.feed];
    }
    return focus instanceof ItemThing && focus.uid !== hearth.uid ? ['Tab', en.search] : null;
  }
  private packsFire(): string | null {
    const { hearth, belongings } = this.run;
    if (!hearth || belongings.contents(hearth.uid).length) return null;
    return ITEMS[hearth.kind].heats === 'camp' ? en.hearth.packUp : hearth.lit ? null : en.hearth.clear;
  }

  /** What can be done with a candle now. */
  private offerCandle(): readonly [string, string] | null {
    const { candle, belongings } = this.run, inHand = candle !== null && candle === belongings.inHand;
    if (!candle) return null;
    if (candle.lit) return inHand ? ['G', en.candle.setDown] : ['F', en.candle.putOut];
    return belongings.matches ? ['F', inHand ? en.candle.lightHeld : en.candle.light] : null;
  }

  private refreshBelt(): void {
    const { belt, heldPlace, inHand } = this.run.belongings, charge = inHand && (ITEMS[inHand.kind].shines || ITEMS[inHand.kind].burns || ITEMS[inHand.kind].wears) ? Math.ceil(((inHand.left ?? 0) / ITEMS[inHand.kind].portions!) * 20) / 20 : null;
    const key = `${belt.width} ${heldPlace} ${charge} ${belt.stacks.map(({ uid, x }) => `${uid}:${x}`).join()}`;
    if (key === this.shownBelt) return;
    this.shownBelt = key;
    this.belt.hidden = !belt.stacks.length;
    this.belt.replaceChildren(...Array.from({ length: belt.width }, (_, x) => {
      const stack = belt.at(x, 0), place = el('div', { className: `belt-spot${heldPlace === x ? ' held' : ''}` }, keycap(String(x + 1)), stack ? el('img', { src: this.picture(stack.kind), alt: en.items[stack.kind].name }) : null);
      if (heldPlace === x && charge !== null) { const bar = el('span', { className: 'portions' }); bar.style.setProperty('--left', String(charge)); place.append(bar); }
      return place;
    }));
  }

  private refreshTrust(): void {
    const { focus, people } = this.run, person = focus instanceof Person ? focus : people.all.find((one) => one.sinceChange < 5) ?? null;
    const value = person ? Math.round(person.trust) : 0, key = person ? `${person.life.id} ${value}` : '';
    if (key === this.shownTrust) return;
    const same = !!person && this.shownTrust.startsWith(`${person.life.id} `);
    this.shownTrust = key;
    this.trust.hidden = !person;
    if (!person) return;
    const level = trustLevel(value), name = en.people.levels[level];
    Object.assign(this.trust, { ariaLabel: en.people.trust, ariaValueNow: String(value), ariaValueText: en.people.trustMeter(name, value) });
    this.trust.dataset.level = level;
    this.trust.firstChild!.textContent = `${person.known ? `${person.known}: ` : ''}${name}`;
    this.trust.style.setProperty('--at', String(value / 100));
    if (same) this.trust.animate([{ filter: 'brightness(1.8)' }, { filter: 'none' }], { duration: 700, easing: 'ease-out' });
  }

  private refreshCondition(): void {
    this.condition.refresh(this.settings.gauges);
    const { stamina, winded, mostStamina, health } = this.run.needs;
    const breath = Math.round(stamina * 100);
    if (breath !== this.shownBreath) {
      this.shownBreath = breath;
      this.breath.style.setProperty('--left', String(stamina));
      this.breath.ariaValueNow = String(breath);
    }
    // Shown only while there is something to see.
    this.breath.classList.toggle('shown', !this.settings.gauges && stamina < mostStamina - 0.01);
    this.breath.classList.toggle('winded', winded);
    // The edges of the view close in as health runs out.
    const weak = Math.round(Math.max(0, 1 - health / 0.5) * 50) / 50;
    if (weak !== this.shownWeak) this.element.style.setProperty('--weak', String(this.shownWeak = weak));
  }
}

/** `W A S D` becomes four keys, `E or click` one key and words. */
const keysOf = (text: string): (Node | string)[] => (text === en.mouse ? [text] : text.split(' ').map((part) => (/^[a-z]/.test(part) ? ` ${part}` : keycap(part))));

function controls(className: string): HTMLElement {
  const { move, look, use, run, crouch, jump, bag, flame, setDown, craft, pack, phone, gauges, belt, pause } = en.controlList;
  const rows = [[moveKeys, move], [en.mouse, look], [`E ${en.orClick}`, use], ['Shift', run], ['C', crouch], [en.space, jump], ['Tab', bag], ['F', flame], ['G', setDown], ['B', craft], ['X', pack], ['P', phone], ['H', gauges], ['1 2 3', belt], ['Esc', pause]];
  return el('dl', { className: `controls ${className}` }, ...rows.map(([key, text]) => el('div', {}, el('dt', {}, ...keysOf(key!)), el('dd', {}, text!))));
}

export function noteScreen(note: NoteName, onClose: () => void): Screen {
  const { heading, body, signature } = en.notes[note];
  const close = el('button', { type: 'button', className: 'button', onclick: onClose }, en.putBack, keycap('E'));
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
  onVolume: () => void;
  /** The graphics chip, the level found for it, and what to do when another is chosen. */
  picture: { chip: string; automatic: () => QualityLevel; choose: () => void };
  /** Given only where the difficulty allows saving at any time. */
  onSave: (() => Promise<boolean>) | null;
  /** Given only where the run can still be made easier. */
  onLower: (() => void) | null;
  /** Saves, then leaves. Resolves to false when saving failed and the player is still here. */
  onQuit: () => Promise<boolean>;
  onLeave: () => void;
}

export function pauseScreen({ settings, onResume, onVolume, picture, onSave, onLower, onQuit, onLeave }: PauseOptions): Screen {
  const resume = el('button', { type: 'button', className: 'button primary', onclick: onResume }, icon('play'), en.resume);
  const slider = el('input', { type: 'range', id: 'sensitivity', min: '0.2', max: '3', step: '0.1' });
  slider.value = String(settings.sensitivity);
  const value = el('output', {}, settings.sensitivity.toFixed(1));
  slider.addEventListener('input', () => {
    settings.sensitivity = Number(slider.value);
    value.textContent = settings.sensitivity.toFixed(1);
    storeSettings(settings);
  });
  const goals = el('input', { type: 'checkbox', id: 'goals', checked: settings.goals });
  goals.addEventListener('change', () => { settings.goals = goals.checked; storeSettings(settings); });
  const steps = el('input', { type: 'checkbox', id: 'head-movement', checked: settings.headMovement });
  steps.addEventListener('change', () => { settings.headMovement = steps.checked; storeSettings(settings); });
  const blur = el('input', { type: 'checkbox', id: 'motion-blur', checked: settings.motionBlur });
  blur.addEventListener('change', () => { settings.motionBlur = blur.checked; storeSettings(settings); });
  const gauges = el('input', { type: 'checkbox', id: 'gauges', checked: settings.gauges });
  gauges.addEventListener('change', () => { settings.gauges = gauges.checked; storeSettings(settings); });
  const quality = el('select', { id: 'quality' }), automatic = el('option', { value: 'auto' });
  const label = () => { automatic.textContent = en.picture.auto(en.picture.levels[picture.automatic()]); };
  quality.append(automatic, ...LEVELS_OF_QUALITY.map((level) => el('option', { value: level }, en.picture.levels[level])));
  quality.value = settings.quality;
  label();
  quality.addEventListener('change', () => { settings.quality = quality.value as QualityChoice; storeSettings(settings); picture.choose(); label(); });
  const status = el('p', { className: 'pause-status', role: 'status' });
  const save = onSave && el('button', { type: 'button', className: 'button' }, icon('disk'), en.saves.save);
  save?.addEventListener('click', () => {
    save.disabled = true;
    status.textContent = '';
    void onSave!().then((ok) => { save.disabled = false; status.textContent = ok ? en.saves.saved : en.saves.failed; save.focus(); });
  });
  const leave = el('span', {}, en.quit);
  const quit = el('button', { type: 'button', className: 'button' }, icon('door'), leave);
  let failed = false;
  quit.addEventListener('click', () => {
    if (failed) return onLeave();
    quit.disabled = true;
    void onQuit().then((ok) => {
      if (ok) return;
      failed = true;
      quit.disabled = false;
      leave.textContent = en.saves.quitAnyway;
      status.textContent = en.saves.failed;
    });
  });
  const element = el('main', { className: 'screen pause-screen' },
    el('h1', {}, en.paused),
    el('div', { className: 'panel' },
    el('div', { className: 'sliders' }, el('div', { className: 'slider' }, icon('mouse'), el('label', { htmlFor: slider.id }, en.sensitivity), slider, value), ...soundSliders(settings, onVolume)),
    el('div', { className: 'checks' }, el('label', { className: 'check', htmlFor: goals.id }, goals, en.showGoals), el('label', { className: 'check', htmlFor: steps.id }, steps, en.headMovement), el('label', { className: 'check', htmlFor: blur.id }, blur, en.motionBlur), el('label', { className: 'check', htmlFor: gauges.id }, gauges, en.condition.setting)),
    el('div', { className: 'picture-choice' }, el('label', { htmlFor: quality.id }, en.picture.title), quality,
      picture.chip ? el('p', { className: 'rule' }, `${en.picture.chip(picture.chip)}${isBuiltIn(picture.chip) ? ` ${en.picture.slow}` : ''}`) : null),
    el('h2', {}, en.controls),
    controls('list'),
    el('p', { className: 'rule' }, en.savedOnQuit)),
    el('div', { className: 'actions' }, resume, save, onLower && el('button', { type: 'button', className: 'button', onclick: onLower }, icon('gears'), en.lower.open), quit),
    status);
  return { element, focus: resume, onEscape: onResume };
}
