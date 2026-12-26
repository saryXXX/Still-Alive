import { en } from '../i18n/en';
import { stateOf, type Gauge, type Needs } from '../player/Needs';
import { el } from './dom';

const GAUGES = ['health', 'food', 'water', 'rest'] as const;

/** Four thin gauges. They stay quiet until something runs low. */
export class NeedsPanel {
  readonly element = el('div', { className: 'needs' });
  private readonly rows = new Map<Gauge, { row: HTMLElement; shown: number }>();

  constructor(private readonly needs: Needs) {
    for (const name of GAUGES) {
      const row = el('div', { className: 'need', role: 'meter', ariaLabel: en.gauges[name], ariaValueMin: '0', ariaValueMax: '100' },
        el('span', {}, en.gauges[name]), el('i', {}));
      this.rows.set(name, { row, shown: -1 });
      this.element.append(row);
    }
    this.refresh();
  }

  refresh(): void {
    for (const [name, entry] of this.rows) {
      const value = this.needs[name];
      // Rounded up, so a gauge looks empty only when it is.
      const percent = Math.ceil(value * 100);
      if (percent === entry.shown) continue;
      entry.shown = percent;
      entry.row.ariaValueNow = String(percent);
      entry.row.dataset.state = stateOf(value);
      entry.row.style.setProperty('--left', String(percent / 100));
    }
  }
}
