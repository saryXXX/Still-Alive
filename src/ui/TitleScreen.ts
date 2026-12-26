import { en } from '../i18n/en';
import { el, type Screen } from './dom';

export function titleScreen(onNewGame: () => void): Screen {
  const start = el('button', { type: 'button', className: 'button primary', onclick: onNewGame }, en.newGame);
  const element = el('main', { className: 'screen title-screen' },
    el('div', { className: 'title-scrim' }),
    el('h1', {}, en.title),
    el('p', { className: 'tagline' }, en.tagline),
    start,
  );
  return { element, focus: start };
}
