import type { Run } from '../core/Run';
import { MINUTES_PER_DAY } from '../core/GameClock';
import { en } from '../i18n/en';
import type { Plan } from '../story/messages';
import type { Card } from '../world/meals/phone';
import { el, keycap, type Screen } from './dom';
import { icon, type IconName } from './icons';

const pad = (n: number) => String(n).padStart(2, '0');
const time = (minutes: number) => `${en.day} ${Math.floor(minutes / MINUTES_PER_DAY) + 1}, ${pad(Math.floor(minutes / 60) % 24)}:${pad(Math.floor(minutes % 60))}`;
const SENDER_ICONS = { nadia: 'person', city: 'warning', calls: 'missed', you: 'chat' } as const satisfies Record<string, IconName>;

export interface PhoneView extends Screen {
  /** Lies on the glass of the phone that the hand holds. */
  readonly face: HTMLElement;
  refresh(): void;
}

/** Everything received, and the answer to Nadia, on the phone in the player's hand. `onCards` gets what is on it when it is put away. */
export function phoneScreen(run: Run, onClose: () => void, onCards: (cards: readonly Card[]) => void): PhoneView {
  const { story, clock } = run;
  const fresh = story.state.read;
  story.readPhone();
  const list = el('ol', { className: 'phone-list', tabIndex: 0, ariaLabel: en.phone.title });
  const now = el('span', { className: 'phone-clock' }), signal = el('span', { className: 'phone-signal' });
  const answers = el('div', { className: 'phone-answers' });
  const close = el('button', { type: 'button', className: 'button phone-close', onclick: onClose }, en.phone.putAway, keycap('P'));

  const fill = () => {
    const { plan, plannedAt } = story.state;
    const all: { at: number; from: keyof typeof SENDER_ICONS; text: string; fresh: boolean }[] = story.inbox.map(({ id, from, at }, i) => ({ at, from, text: en.phone.messages[id], fresh: i >= fresh }));
    if (plan) all.push({ at: plannedAt, from: 'you', text: en.phone.answers[plan].text, fresh: false });
    all.sort((a, b) => a.at - b.at);
    const heading = (row: (typeof all)[number]) => `${row.from === 'you' ? en.phone.you : en.phone.senders[row.from]}, ${time(row.at)}`;
    list.replaceChildren(...all.map((row) => el('li', { className: `from-${row.from}${row.fresh ? ' fresh' : ''}` },
      el('p', { className: 'phone-from' }, icon(SENDER_ICONS[row.from]), heading(row)),
      // A first line in capitals is the headline of a warning.
      ...row.text.split('\n\n').map((text) => el('p', { className: text === text.toUpperCase() ? 'phone-alert' : '' }, text)))));
    onCards(all.slice(-2).map((row) => ({ heading: heading(row), text: row.text, alert: row.from === 'city' })));
    answers.replaceChildren();
    if (!story.mayAnswer) return;
    answers.append(el('div', { className: 'divider' }), el('p', { className: 'phone-ask' }, icon('chat'), en.phone.answerNadia));
    for (const choice of ['stay', 'leave'] as const satisfies readonly Plan[]) {
      answers.append(el('button', { type: 'button', className: 'button', onclick: () => { story.answer(choice); fill(); list.scrollTop = list.scrollHeight; close.focus(); } }, en.phone.answers[choice].label));
    }
  };
  let shown = '';
  const refresh = () => {
    const state = `${clock.label} ${story.network}`;
    if (state === shown) return;
    shown = state;
    now.textContent = clock.label;
    signal.dataset.bars = story.network ? '2' : '0';
    signal.replaceChildren(story.network ? en.phone.network : en.phone.noNetwork, el('i', {}, ...[1, 2, 3, 4].map(() => el('b', {}))));
  };
  fill();
  refresh();
  // The newest messages are the ones to read.
  requestAnimationFrame(() => { (list.children[Math.max(0, fresh)] as HTMLElement | undefined ?? list.lastElementChild)?.scrollIntoView({ block: 'nearest' }); });
  const face = el('section', { className: 'phone' }, el('p', { className: 'phone-status' }, now, signal), el('h1', {}, icon('envelope'), en.phone.title), list, answers);
  return {
    element: el('main', { className: 'screen phone-screen' }, face, close), face, refresh,
    focus: answers.querySelector('button') ?? close, onEscape: onClose,
  };
}
