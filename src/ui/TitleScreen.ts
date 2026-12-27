import { en } from '../i18n/en';
import { el, type Screen } from './dom';
import { icon } from './icons';
import type { Entry } from '../save/SaveBook';
import { describe } from './SavesScreen';
import { sickAir } from './SickAir';

interface Options {
  onNewGame: () => void;
  /** Saves that exist, once they are known. */
  entries: Promise<Entry[]>;
  onContinue: (entry: Entry) => void;
  onLoad: (entries: Entry[]) => void;
  onSound: () => void;
  onCredits: () => void;
}

export function titleScreen({ onNewGame, entries, onContinue, onLoad, onSound, onCredits }: Options): Screen {
  const start = el('button', { type: 'button', className: 'button primary', onclick: onNewGame }, icon('spark'), en.newGame);
  const sound = el('button', { type: 'button', className: 'button', onclick: onSound }, icon('sound'), en.sound.title);
  const credits = el('button', { type: 'button', className: 'button', onclick: onCredits }, icon('book'), en.credits.title);
  const actions = el('div', { className: 'title-actions' }, start, sound, credits);
  // Without readable saves the title simply offers a new game.
  entries.then((list) => {
    const [newest] = list;
    if (!newest) return;
    const resume = el('button', { type: 'button', className: 'button primary', onclick: () => onContinue(newest) }, icon('play'), en.continueGame);
    start.classList.remove('primary');
    actions.replaceChildren(resume, start, el('button', { type: 'button', className: 'button', onclick: () => onLoad(list) }, icon('folder'), en.saves.title), sound, credits,
      el('p', { className: 'title-save' }, describe(newest)));
    if (actions.isConnected) resume.focus({ preventScroll: true });
  }, () => {});
  const air = el('canvas', { ariaHidden: 'true' });
  // The picture is complete without it, so nothing is lost with reduced motion.
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) sickAir(air);
  const element = el('main', { className: 'screen title-screen' },
    el('div', { className: 'title-scrim' }),
    el('h1', { className: 'logo' }, el('img', { src: `${import.meta.env.BASE_URL}logo.webp`, width: 1488, height: 1320, alt: en.logo }), air),
    el('p', { className: 'tagline' }, en.tagline),
    actions,
  );
  return { element, focus: start };
}
