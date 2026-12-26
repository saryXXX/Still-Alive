import { en } from '../i18n/en';
import type { Moment } from '../story/news';
import { el, keycap, type Screen } from './dom';

/** The words of the broadcast and the way out of it. The picture itself is drawn behind. */
export class NewsScreen implements Screen {
  readonly element: HTMLElement;
  private readonly caption = el('p', { className: 'caption news-caption', role: 'status' });
  readonly focus: HTMLButtonElement;

  constructor(onSkip: () => void) {
    this.focus = el('button', { type: 'button', className: 'button news-skip', onclick: onSkip }, en.news.skip, keycap('E'));
    this.element = el('main', { className: 'screen news-screen' }, this.caption, this.focus);
  }

  refresh({ spoken }: Moment): void {
    const text = spoken?.text ?? '';
    if (this.caption.textContent !== text) this.caption.textContent = text;
  }
}
