import { en } from '../i18n/en';
import { stateOf, type Needs } from '../player/Needs';
import { el } from './dom';
import { icon, type IconName } from './icons';

const GAUGES = ['health', 'food', 'water', 'rest', 'warmth', 'stamina'] as const;
type Row = (typeof GAUGES)[number];
const ICONS = { health: 'heart', food: 'apple', water: 'drop', rest: 'moon', warmth: 'thermometer', stamina: 'lungs' } as const satisfies Record<Row, IconName>;

/** The gauges of the body, with breath when asked for. They stay quiet until something runs low. */
export class NeedsPanel {
  readonly element = el('div', { className: 'needs' });
  private readonly rows = new Map<Row, { row: HTMLElement; shown: number }>();

  constructor(private readonly needs: Needs, withBreath = false) {
    for (const name of GAUGES) {
      if (name === 'stamina' && !withBreath) continue;
      const row = el('div', { className: 'need', role: 'meter', ariaLabel: en.gauges[name], ariaValueMin: '0', ariaValueMax: '100' },
        icon(ICONS[name]), el('span', {}, en.gauges[name]), el('i', {}));
      this.rows.set(name, { row, shown: -1 });
      this.element.append(row);
    }
    this.refresh();
  }

  refresh(): void {
    for (const [name, entry] of this.rows) {
      // Breath comes back within seconds. It is only marked while it is gone.
      if (name === 'stamina') entry.row.dataset.state = this.needs.winded ? 'critical' : 'fine';
      const value = this.needs[name];
      // Rounded up, so a gauge looks empty only when it is.
      const percent = Math.ceil(value * 100);
      if (percent === entry.shown) continue;
      entry.shown = percent;
      entry.row.ariaValueNow = String(percent);
      if (name !== 'stamina') entry.row.dataset.state = stateOf(value);
      entry.row.style.setProperty('--left', String(percent / 100));
    }
  }
}
