import { progressOf } from '../core/download';
import { en } from '../i18n/en';
import { el, type Screen } from './dom';

/** Downloads fill this much of the bar. The rest is work on this computer. */
const DOWNLOADS = 0.85;
/** What is waited for, and the work on this computer that follows the last file. */
export const LOADS = { news: ['signal'], rooms: ['street', 'rooms', 'light', 'hands'] } as const;
export type Load = keyof typeof LOADS;
export type Step = (typeof LOADS)[Load][number];

/** Shows what has really arrived, and then what is being built. */
export class LoadingScreen implements Screen {
  private readonly text = el('p', { className: 'loading-text' });
  private readonly fill = el('div', { className: 'loading-fill' });
  private readonly bar = el('div', { className: 'loading-bar', role: 'progressbar', ariaLabel: en.loading.label, ariaValueMin: '0', ariaValueMax: '100' }, this.fill);
  private readonly hint = el('p', { className: 'loading-hint', hidden: true }, en.loading.first);
  readonly element = el('main', { className: 'screen loading-screen' }, el('p', { className: 'loading-title', role: 'status' }), this.bar, this.text, this.hint);
  private readonly timer = setInterval(() => this.count(), 150);
  private step: Step | null = null;

  constructor(private readonly load: Load, private readonly files: readonly string[]) {
    this.element.firstElementChild!.textContent = en.loading.titles[load];
    this.count();
  }

  private count(): void {
    if (this.step) return;
    const { done, total } = progressOf(this.files), all = done >= total;
    this.show(DOWNLOADS * (total ? done / total : 1), all ? en.loading.unpacking : en.loading.megabytes[this.load]((done / 1e6).toFixed(1), (total / 1e6).toFixed(1)));
    if (!all) this.hint.hidden = false;
  }

  /** Names the next piece of work, and lets the browser draw it before that work blocks the page. */
  begin(step: Step): Promise<void> {
    this.step = step;
    this.hint.hidden = true;
    const steps: readonly Step[] = LOADS[this.load];
    this.show(DOWNLOADS + (1 - DOWNLOADS) * ((steps.indexOf(step) + 0.5) / steps.length), en.loading.steps[step]);
    return new Promise((resolve) => setTimeout(resolve, 60));
  }

  private show(share: number, text: string): void {
    this.fill.style.transform = `scaleX(${share.toFixed(4)})`;
    this.bar.ariaValueNow = String(Math.round(share * 100));
    this.bar.ariaValueText = text;
    if (this.text.textContent !== text) this.text.textContent = text;
  }

  close(): void { clearInterval(this.timer); }
}
