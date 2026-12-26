import './ui/style.css';
import { Game } from './core/Game';
import { en } from './i18n/en';
import { Physics } from './physics/Physics';
import { el } from './ui/dom';

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const ui = document.querySelector<HTMLElement>('#ui')!;

try {
  await Physics.load();
  const game = new Game(canvas, ui);
  game.start();
  if (import.meta.env.DEV) Object.assign(window, { game }); // For inspection while developing.
} catch (error) {
  console.error(error);
  ui.replaceChildren(el('main', { className: 'screen' }, el('h1', {}, en.title), el('p', { role: 'alert' }, en.noWebgl)));
}
