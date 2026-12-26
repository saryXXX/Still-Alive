import { el } from './dom';
import { icon } from './icons';

export interface Stepper { element: HTMLElement; set(value: number, allowed?: readonly number[]): void; }

/** A choice between a few steps, with an arrow on each side. Works with the mouse and with the arrow keys. */
export function stepper(id: string, label: string, options: readonly string[], onChange: (value: number) => void): Stepper {
  let value = 0, allowed: readonly number[] = options.map((_, i) => i);
  const text = el('span', { className: 'stepper-text' });
  const marks = el('span', { className: 'stepper-marks', ariaHidden: 'true' }, ...options.map(() => el('i')));
  const middle = el('div', { id, className: 'stepper-value', role: 'slider', tabIndex: 0, ariaLabel: label, ariaValueMin: '0', ariaValueMax: String(options.length - 1) }, text, marks);
  /** The next step in a direction that may be chosen. */
  const next = (way: 1 | -1) => (way > 0 ? allowed.find((i) => i > value) : [...allowed].reverse().find((i) => i < value));
  const go = (to: number | undefined) => {
    if (to === undefined || to === value) return;
    const way = to > value ? 1 : -1;
    onChange(to);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    text.animate([{ opacity: 0, transform: `translateX(${way * 14}px)` }, { opacity: 1, transform: 'none' }], { duration: 180, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
  };
  // The middle takes the focus, so the arrows need no stop of their own.
  const arrow = (way: 1 | -1) => el('button', { type: 'button', className: 'stepper-arrow', tabIndex: -1, ariaHidden: 'true', onclick: () => { go(next(way)); middle.focus({ preventScroll: true }); } }, icon(way > 0 ? 'right' : 'left'));
  const less = arrow(-1), more = arrow(1);
  middle.addEventListener('keydown', (event) => {
    const to = { ArrowRight: next(1), ArrowUp: next(1), ArrowLeft: next(-1), ArrowDown: next(-1), Home: allowed[0], End: allowed.at(-1) }[event.key];
    if (!['ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    go(to);
  });
  return {
    element: el('div', { className: 'stepper' }, less, middle, more),
    set(to, may = allowed) {
      value = to;
      allowed = may;
      text.textContent = options[to]!;
      middle.ariaValueNow = String(to);
      middle.ariaValueText = options[to]!;
      [...marks.children].forEach((mark, i) => { mark.className = i === to ? 'on' : allowed.includes(i) ? '' : 'off'; });
      less.disabled = next(-1) === undefined;
      more.disabled = next(1) === undefined;
    },
  };
}
