import { en } from '../i18n/en';
import { el, type Screen } from './dom';
import { sickAir } from './SickAir';

export function titleScreen(onNewGame: () => void): Screen {
  const start = el('button', { type: 'button', className: 'button primary', onclick: onNewGame }, en.newGame);
  const air = el('canvas', { ariaHidden: 'true' });
  // The picture is complete without it, so nothing is lost with reduced motion.
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) sickAir(air);
  const element = el('main', { className: 'screen title-screen' },
    el('div', { className: 'title-scrim' }),
    el('h1', { className: 'logo' }, el('img', { src: `${import.meta.env.BASE_URL}logo.webp`, width: 1488, height: 1320, alt: en.logo }), air),
    el('p', { className: 'tagline' }, en.tagline),
    start,
  );
  return { element, focus: start };
}
