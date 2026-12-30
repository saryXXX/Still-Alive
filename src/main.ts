import './ui/style.css';
import { Game } from './core/Game';
import { en } from './i18n/en';
import { el } from './ui/dom';

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const ui = document.querySelector<HTMLElement>('#ui')!;

try {
  // Grey blocks instead of the game, to see how smoothly the world of docs/WORLD_PLAN.md loads on this computer.
  if (new URLSearchParams(location.search).get('test') === 'world') void import('./worldtest/WorldTest').then(({ WorldTest }) => new WorldTest(canvas, ui).start());
  else {
    const game = new Game(canvas, ui);
    game.start();
    if (import.meta.env.DEV) Object.assign(window, { game }); // For inspection while developing.
  }
} catch (error) {
  console.error(error);
  ui.replaceChildren(el('main', { className: 'screen' }, el('h1', {}, en.title), el('p', { role: 'alert' }, en.noWebgl)));
}
