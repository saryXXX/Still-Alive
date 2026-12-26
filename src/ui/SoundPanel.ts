import { en } from '../i18n/en';
import { el, type Screen } from './dom';
import { icon, type IconName } from './icons';
import { LEVELS, storeSettings, type Settings } from './settings';

const ICONS = { master: 'sound', music: 'note', ambience: 'storm', effects: 'door' } as const satisfies Record<(typeof LEVELS)[number], IconName>;

/** One slider for each kind of sound. Heard at once, and kept between visits. */
export function soundSliders(settings: Settings, onChange: () => void): HTMLElement[] {
  return LEVELS.map((name) => {
    const slider = el('input', { type: 'range', id: `level-${name}`, min: '0', max: '1', step: '0.05' });
    slider.value = String(settings.levels[name]);
    const value = el('output', { htmlFor: slider.id } as object);
    const show = () => { value.textContent = settings.levels[name] ? `${Math.round(settings.levels[name] * 100)}%` : en.sound.off; };
    show();
    slider.addEventListener('input', () => { settings.levels[name] = Number(slider.value); show(); onChange(); storeSettings(settings); });
    return el('div', { className: 'slider' }, icon(ICONS[name]), el('label', { htmlFor: slider.id }, en.sound[name]), slider, value);
  });
}

/** Reached from the title, so the storm can be set while it is heard. */
export function soundScreen(settings: Settings, onChange: () => void, onBack: () => void): Screen {
  const back = el('button', { type: 'button', className: 'button', onclick: onBack }, icon('back'), en.back);
  return {
    element: el('main', { className: 'screen load-screen' }, el('h1', {}, en.sound.title), el('div', { className: 'panel' }, ...soundSliders(settings, onChange)), back),
    focus: back, onEscape: onBack,
  };
}
