import type { Run } from '../core/Run';
import { BODY } from '../balance/climate';
import { partOfSeason, seasonAt } from '../core/Weather';
import { en } from '../i18n/en';
import { stateOf } from '../player/Needs';
import { el, keycap } from './dom';
import { icon } from './icons';
import { NeedsPanel } from './NeedsPanel';

export type BodyState = keyof typeof en.condition.states;

/** What matters most about the body right now. Only things the game really simulates. */
export function bodyState({ needs, belongings, illness }: Pick<Run, 'needs' | 'belongings' | 'illness'>): BodyState {
  if (needs.health < 0.35) return 'failing';
  if (needs.warmth <= 0) return 'freezing';
  if (needs.water <= 0) return 'dehydrated';
  if (needs.food <= 0) return 'starving';
  if (illness.severity >= 2.7) return 'collapsing';
  if (stateOf(needs.warmth) === 'critical') return 'cold';
  if (stateOf(needs.water) === 'critical') return 'thirsty';
  if (stateOf(needs.food) === 'critical') return 'hungry';
  if (needs.winded) return 'winded';
  if (stateOf(needs.rest) === 'critical') return 'exhausted';
  if (illness.felt >= 1.5) return 'sick';
  if (needs.queasy) return 'queasy';
  if (needs.wet >= BODY.soaked) return 'soaked';
  if (belongings.overloaded) return 'overloaded';
  if (stateOf(needs.warmth) !== 'fine') return 'chilly';
  if (needs.heat > 0.15) return 'hot';
  if (illness.felt >= 0.3) return 'unwell';
  if (needs.wet >= BODY.damp) return 'damp';
  if (needs.health < 0.75) return 'weak';
  return [needs.food, needs.water, needs.rest].some((value) => stateOf(value) !== 'fine') ? 'worn' : 'fine';
}

/** Gauges, the state of the body and the time, in the corner of the view. They can be put away; dangers still show. */
export class ConditionPanel {
  readonly element: HTMLElement;
  private readonly needs: NeedsPanel;
  /** The same gauges once more. Only those in danger show, and only while the panel is away. */
  private readonly dangers: NeedsPanel;
  private readonly state = el('p', { className: 'body-state' });
  private readonly time = el('p', { className: 'time' });
  private readonly panel: HTMLElement;
  private readonly toggle: HTMLButtonElement;
  private readonly label = el('span', {});
  private shown = '';

  constructor(private readonly run: Run, onToggle: () => void) {
    this.needs = new NeedsPanel(run.needs, true);
    this.dangers = new NeedsPanel(run.needs);
    this.dangers.element.classList.add('dangers');
    this.panel = el('div', { className: 'condition-panel' }, this.needs.element, this.state, this.time);
    this.toggle = el('button', { type: 'button', className: 'condition-toggle', onclick: onToggle }, icon('eye'), this.label, keycap('H'));
    // A click on the button must not catch the mouse as a click on the view does.
    this.toggle.addEventListener('mousedown', (event) => event.stopPropagation());
    this.element = el('div', { className: 'condition' }, this.panel, this.dangers.element, this.toggle);
  }

  /** `visible` is what the player chose. The body goes on in either case. */
  refresh(visible: boolean): void {
    this.needs.refresh();
    this.dangers.refresh();
    const { clock } = this.run, state = bodyState(this.run), time = `${en.day} ${clock.day}, ${clock.label}  \u00b7  ${en.season.label(partOfSeason(clock.totalMinutes), en.season.names[seasonAt(clock.totalMinutes)])}`;
    const key = `${visible} ${state} ${time}`;
    if (key === this.shown) return;
    this.shown = key;
    this.state.textContent = en.condition.states[state];
    this.state.dataset.state = state;
    this.time.textContent = time;
    this.element.classList.toggle('away', !visible);
    this.panel.inert = !visible;
    this.label.textContent = visible ? en.condition.hide : en.condition.show;
    this.toggle.ariaPressed = String(visible);
  }
}
