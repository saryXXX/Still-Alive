import type { Run } from '../core/Run';
import { MINUTES_PER_DAY } from '../core/GameClock';
import { en } from '../i18n/en';
import type { Plan } from '../story/messages';
import { el, type Screen } from './dom';

const pad = (n: number) => String(n).padStart(2, '0');
const time = (minutes: number) => `${en.day} ${Math.floor(minutes / MINUTES_PER_DAY) + 1}, ${pad(Math.floor(minutes / 60) % 24)}:${pad(Math.floor(minutes % 60))}`;

/** The player's phone: everything received, and the answer to Nadia. */
export function phoneScreen(run: Run, onClose: () => void): Screen {
  const { story, clock } = run;
  const fresh = story.state.read;
  story.readPhone();
  const list = el('ol', { className: 'phone-list', tabIndex: 0, ariaLabel: en.phone.title });
  const status = el('p', { className: 'phone-status' }, el('span', {}, clock.label), el('span', {}, story.network ? en.phone.network : en.phone.noNetwork));
  const answers = el('div', { className: 'phone-answers' });
  const close = el('button', { type: 'button', className: 'button', onclick: onClose }, `${en.phone.putAway} (P)`);

  const fill = () => {
    const { plan, plannedAt } = story.state;
    const rows: { at: number; node: HTMLElement }[] = story.inbox.map(({ id, from, at }, i) => ({
      at, node: el('li', { className: `from-${from}${i >= fresh ? ' fresh' : ''}` },
        el('p', { className: 'phone-from' }, `${en.phone.senders[from]}, ${time(at)}`),
        ...en.phone.messages[id].split('\n\n').map((text) => el('p', {}, text))),
    }));
    if (plan) rows.push({ at: plannedAt, node: el('li', { className: 'from-you' }, el('p', { className: 'phone-from' }, `${en.phone.you}, ${time(plannedAt)}`), el('p', {}, en.phone.answers[plan].text)) });
    list.replaceChildren(...rows.sort((a, b) => a.at - b.at).map(({ node }) => node));
    answers.replaceChildren();
    if (story.mayAnswer) {
      answers.append(el('p', {}, en.phone.answerNadia));
      for (const choice of ['stay', 'leave'] as const satisfies readonly Plan[]) {
        answers.append(el('button', { type: 'button', className: 'button', onclick: () => { story.answer(choice); fill(); list.scrollTop = list.scrollHeight; close.focus(); } }, en.phone.answers[choice].label));
      }
    }
  };
  fill();
  // The newest messages are the ones to read.
  requestAnimationFrame(() => { (list.children[Math.max(0, fresh)] as HTMLElement | undefined ?? list.lastElementChild)?.scrollIntoView({ block: 'nearest' }); });
  return {
    element: el('main', { className: 'screen phone-screen' }, el('section', { className: 'phone' }, status, el('h1', {}, en.phone.title), list, answers), close),
    focus: close, onEscape: onClose,
  };
}
