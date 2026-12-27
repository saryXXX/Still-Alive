import { en } from '../i18n/en';
import { el, type Screen } from './dom';
import { icon } from './icons';

/** Everybody whose free work is in the game, with where it comes from and under which licence. */
export function creditsScreen(onBack: () => void): Screen {
  const back = el('button', { type: 'button', className: 'button', onclick: onBack }, icon('back'), en.back);
  const lines = en.credits.list.map(({ what, who, licence, url }) => el('li', {}, el('strong', {}, what), el('span', {}, who), el('a', { href: url, target: '_blank', rel: 'noopener' }, licence)));
  return {
    element: el('main', { className: 'screen load-screen' }, el('h1', {}, en.credits.title), el('div', { className: 'panel' }, el('p', {}, en.credits.intro), el('ul', { className: 'credits' }, ...lines)), back),
    focus: back, onEscape: onBack,
  };
}
