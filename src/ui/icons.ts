import type { LevelChoice, SettingKey } from '../balance/difficulty';

/**
 * Icons drawn for this game on a 32 by 32 grid. `g` is gold, `l` a gold line, `d` a dark line cut into it,
 * and `flame` burns while its row is chosen.
 */
const DRAWINGS = {
  // Levels
  book: '<path class="g" d="M2.5 7.2C6.8 5 12 5.4 15.2 8v18.6C12 24 6.8 23.6 2.5 25.6ZM29.5 7.2C25.2 5 20 5.4 16.8 8v18.6c3.2-2.6 8.4-3 12.7-1Z"/><path class="d" d="M5.4 10.6c2.6-.8 5-.6 7 .4M5.4 14.6c2.6-.8 5-.6 7 .4M5.4 18.6c2.6-.8 5-.6 7 .4M26.6 10.6c-2.6-.8-5-.6-7 .4M26.6 14.6c-2.6-.8-5-.6-7 .4M26.6 18.6c-2.6-.8-5-.6-7 .4"/>',
  lantern: '<path class="l" d="M9.5 10C9.5 4.6 12 2 16 2s6.500 2.600 6.500 8M8.500 24V13.500M23.500 24V13.500"/><path class="g" d="M12.500 6.500h7l2.500 4.500H10ZM8 25h16l1.500 5h-19Z"/><path class="l" d="M12 11.500c-2.200 4-2.200 8.500 0 13M20 11.500c2.200 4 2.200 8.500 0 13"/><path class="g flame" d="M16 12.500c2.800 3.200 3.600 5.200 3.600 7.200a3.600 3.600 0 0 1-7.200 0c0-1.600.9-2.600 1.700-3.700.4 1 .8 1.300 1.300 1.500-.2-1.800 0-3.400.6-5Z"/>',
  shield: '<path class="g" d="M16 1.800c4 2.600 8 3.700 12.200 3.900.5 11-3.200 19.400-12.200 24.500C7 25.100 3.300 16.700 3.800 5.700 8 5.500 12 4.400 16 1.800Z"/><path class="d" d="M16 4.800c3.200 1.900 6.200 2.800 9.600 3.100.1 8.700-2.800 15-9.600 19.200C9.200 22.900 6.300 16.600 6.400 7.900 9.800 7.600 12.800 6.700 16 4.800Z"/><path class="c flame" d="M18.600 7.500 10.800 17h4.400l-2 8 8-10.300h-4.500Z"/>',
  candle: '<path class="g flame" d="M15.700 1.500c2.700 3 3.500 4.700 3.500 6.500a3.400 3.400 0 0 1-6.800 0c0-2.200 2.200-3.400 3.300-6.500Z"/><path class="g" d="M11.500 13.200c1.200-.9 7.300-.9 8.500 0v11.300h-8.500ZM5 25h21.500c-.8 3-3.600 5-7 5h-7.500C8.600 30 5.800 28 5 25Z"/><path class="l" d="M15.800 10.500v3M25.500 26.500c3.800.6 5-1.200 4.500-2.900-.5-1.500-2.700-1.500-3.100 0"/><path class="d" d="M14 16v5"/>',
  gears: '<path class="g" fill-rule="evenodd" d="m9.300 1.500.6 2.300 2 .8 2-1.200 1.900 1.900-1.200 2 .8 2 2.300.6v2.600l-2.300.6-.8 2 1.200 2-1.900 1.900-2-1.200-2 .8-.6 2.300H6.700l-.6-2.300-2-.8-2 1.200L.2 17.100l1.200-2-.8-2V8.500l.8-1.200-1-2L2.300 3.400l2 1.200 1.800-.8.600-2.300ZM8 7.600a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7Z"/><path class="g" d="m28.500 2 1.800 1.800-1.500 3.200-3.300 2-13 13.500.5 2.200-6 5.900-4.200-4.200 5.900-6 2.200.5L24.200 7.600l1.300-3.900Z"/><path class="g" fill-rule="evenodd" d="m22.900 17.500.4 1.700 1.500.6 1.500-.9 1.600 1.600-.9 1.500.6 1.500 1.700.4v2.200l-1.700.4-.6 1.500.9 1.500-1.600 1.500-1.500-.9-1.500.6-.4 1.700h-2.200l-.4-1.700-1.500-.6-1.500.9-1.500-1.500.9-1.500-.6-1.500-1.700-.4v-2.200l1.700-.4.6-1.500-.9-1.500 1.500-1.600 1.500.9 1.500-.6.4-1.700Zm-1.100 5a2.600 2.600 0 1 0 0 5.200 2.600 2.600 0 0 0 0-5.200Z"/>',
  // Settings
  heart: '<path class="g" d="M16 28.500C6.800 21.800 2.500 17 2.500 11.200 2.500 6.800 5.700 4 9.300 4c2.800 0 5.200 1.500 6.700 4.200C17.500 5.500 19.900 4 22.700 4c3.600 0 6.800 2.800 6.800 7.200 0 5.800-4.300 10.600-13.500 17.300Z"/><path class="d" d="M3 15.500h7l2.500-4.500 3.500 9 2.800-6 1.200 1.500h9"/>',
  bed: '<path class="l" d="M3 6v21M29 17.500V27"/><path class="g" d="M3 19h26v4.500H3ZM12.500 11H24a5 5 0 0 1 5 5v1.500H12.500Z"/><circle class="g" cx="7.800" cy="14.200" r="3.200"/>',
  meal: '<path class="g" d="M23 2.500c3.600 2.500 5 6.500 4.500 12.500H25v14.500h-3V2.500Z"/><path class="l" d="M6 3v7.500a4 4 0 0 0 8 0V3M10 3v26"/>',
  backpack: '<path class="l" d="M12 6V4.500A2.500 2.500 0 0 1 14.500 2h3A2.500 2.500 0 0 1 20 4.500V6"/><path class="g" d="M9 13c0-4.800 2.700-8 7-8s7 3.200 7 8v2H9ZM7.500 16.500h17c1 0 1.500.6 1.500 1.500v10c0 1.200-.8 2-2 2H8c-1.200 0-2-.8-2-2V18c0-.9.500-1.500 1.500-1.500ZM2.500 19H5v8.500H4A1.500 1.500 0 0 1 2.500 26ZM27 19h2.500v7a1.500 1.500 0 0 1-1.500 1.500h-1Z"/><path class="d" d="M9.500 22h13M14 20.500v4h4v-4M12.500 10.500h7"/>',
  apple: '<path class="g" d="M16 9.800c2-1.500 4.200-2 6.300-1.400 4 1 6 4.600 5.600 9.200-.5 6-4 12.200-7.900 12.200-1.600 0-2.500-.8-4-.8s-2.400.8-4 .8c-3.900 0-7.400-6.200-7.900-12.200C3.700 13 5.700 9.400 9.700 8.400 11.800 7.800 14 8.300 16 9.800ZM17 7c0-3.300 2-5.300 5.800-5.500C23 5 20.800 7 17 7Z"/><path class="l" d="M16 9.500C16 6.700 15.200 4.800 13.500 3.500"/><path class="d" d="M8 15.500c.1-1.900.9-3.200 2.300-3.800"/>',
  bolt: '<path class="g" d="M19.500 1.500 6 18.200h8L11.500 30.500 26 13h-8.300Z"/>',
  drop: '<path class="g" d="M16 2c5.800 7.600 9 12.700 9 18a9 9 0 0 1-18 0c0-5.300 3.200-10.400 9-18Z"/><path class="d" d="M11 20.500a5 5 0 0 0 3.800 4.600"/>',
  virus: '<circle class="g" cx="16" cy="16" r="8"/><path class="l" d="M16 8V2.500M16 29.500V24M8 16H2.500M29.500 16H24M10.300 10.300 6.500 6.500M25.500 25.500l-3.800-3.800M21.700 10.300l3.800-3.800M6.500 25.500l3.800-3.800"/><path class="d" d="M13.500 14h.1M18.500 13.500h.1M16.500 18.500h.1"/>',
  care: '<path class="g" d="M11.500 3h9v8.500H29v9h-8.500V29h-9v-8.500H3v-9h8.500Z"/>',
  person: '<circle class="g" cx="16" cy="9" r="6"/><path class="g" d="M4 29.500C4 22 9 17.500 16 17.500S28 22 28 29.500Z"/>',
  storm: '<path class="g" d="M8.500 19a6 6 0 0 1-.6-12 8.200 8.200 0 0 1 15.400-.5A6.300 6.300 0 0 1 23.500 19Z"/><path class="l" d="M9.500 22.500 7.500 28M16.500 22.500l-2 5.500M23.500 22.500l-2 5.500"/>',
  // Actions
  play: '<path class="g" d="M8 4.500c0-1.200 1.200-1.900 2.200-1.300l17 11.500a1.600 1.600 0 0 1 0 2.600l-17 11.500c-1 .6-2.200-.1-2.200-1.300Z"/>',
  spark: '<path class="g" d="M16 2c1.500 8 6 12.500 14 14-8 1.500-12.500 6-14 14-1.500-8-6-12.500-14-14 8-1.500 12.500-6 14-14Z"/>',
  folder: '<path class="g" d="M2.500 8A2.500 2.500 0 0 1 5 5.500h7l3.500 4H27a2.500 2.500 0 0 1 2.500 2.500v12.500A2.500 2.500 0 0 1 27 27H5a2.500 2.500 0 0 1-2.500-2.500Z"/><path class="d" d="M3 14h26"/>',
  back: '<path class="l bold" d="M27 16H6M14 7.500 5.500 16l8.500 8.500"/>',
  disk: '<path class="g" d="M4 6.500A2.500 2.500 0 0 1 6.500 4H23l5 5v16.500a2.500 2.500 0 0 1-2.500 2.500h-19A2.500 2.500 0 0 1 4 25.500Z"/><path class="d" d="M10 4.500V11h11V4.500M9 28v-9.500h14V28"/>',
  door: '<path class="g" d="M5 2.500h15v27H5Z"/><path class="d" d="M15.500 16v1.500"/><path class="l" d="M22 16h8M26.500 12l4 4-4 4"/>',
  trash: '<path class="g" d="M6 10h20l-1.800 18.500a1.800 1.800 0 0 1-1.800 1.500H9.600a1.800 1.800 0 0 1-1.800-1.500ZM4 5h8l1-2.500h6L20 5h8v3H4Z"/><path class="d" d="M12.500 14l.7 11.500M19.500 14l-.7 11.500"/>',
  mouse: '<rect class="l" x="8" y="2.500" width="16" height="27" rx="8"/><path class="l bold" d="M16 8v5"/>',
  sound: '<path class="g" d="M3 11.500h5.500L17 4.500v23l-8.500-7H3Z"/><path class="l" d="M21 11.500a6.500 6.500 0 0 1 0 9M25 7.500a12 12 0 0 1 0 17"/>',
  // Phone and inventory
  envelope: '<path class="g" d="M2.500 7h27v18.500h-27Z"/><path class="d" d="M3 8l13 10.500L29 8M3 25l9.500-9.300M29 25l-9.500-9.300"/>',
  missed: '<path class="g" d="M9.500 4.500 13 11l-3 3c1.500 3.400 4.600 6.500 8 8l3-3 6.500 3.500c.3 3.200-2 6-5.500 6C12.500 28 4 19.500 3.500 10c0-3.500 2.800-5.800 6-5.500Z"/><path class="l" d="M19 4l8 8M27 4l-8 8"/>',
  warning: '<path class="g" d="M16 3.500c.8 0 1.400.4 1.800 1.100l12 21.300c.7 1.300-.2 2.600-1.700 2.600H3.900c-1.500 0-2.400-1.300-1.700-2.600l12-21.300c.4-.7 1-1.100 1.800-1.100Z"/><path class="d bold" d="M16 11.500v8M16 24v.2"/>',
  chat: '<path class="g" d="M5.500 4h15A3.500 3.500 0 0 1 24 7.500v8a3.500 3.500 0 0 1-3.500 3.500H11l-5.500 4.500V19A3.500 3.500 0 0 1 2 15.500v-8A3.500 3.500 0 0 1 5.500 4Z"/><path class="l" d="M27.500 11.500c1.300.6 2 1.700 2 3.200v6.800c0 1.800-1 2.900-2.800 3.200v4L21.500 25H16"/><path class="d bold" d="M8.300 11.600h.1M13 11.600h.1M17.700 11.600h.1"/>',
  pocket: '<path class="g" d="M4 11.500h24V20c0 1-.4 1.800-1.200 2.300L16 29.500 5.200 22.300C4.400 21.800 4 21 4 20ZM4 3.500h24v6.300l-12 5-12-5Z"/><path class="d" d="M4.500 10.600 16 15.500l11.500-4.900M7.500 15v4.300L16 25l8.500-5.700V15"/><circle class="d" cx="16" cy="11.500" r="1"/>',
  target: '<circle class="l" cx="16" cy="16" r="10.500"/><path class="l" d="M16 1.500v8M16 22.500v8M1.500 16h8M22.500 16h8"/><path class="g" d="m20.500 11.500-3 6-6 3 3-6Z"/>',
  moon: '<path class="g" d="M13 3.500a13 13 0 1 0 15.500 17.300A11.300 11.300 0 0 1 13 3.500Z"/><path class="l" d="M20.500 6.500h6.500l-6.500 7.500H27"/>',
  packOutline: '<path class="dash" d="M12 6V4.500A2.500 2.500 0 0 1 14.500 2h3A2.500 2.500 0 0 1 20 4.500V6M9 13c0-4.800 2.700-8 7-8s7 3.200 7 8v3H9ZM7.500 16.500h17c1 0 1.500.6 1.500 1.500v10c0 1.200-.8 2-2 2H8c-1.200 0-2-.8-2-2V18c0-.9.500-1.500 1.500-1.500ZM5.500 19H4a1.500 1.500 0 0 0-1.500 1.500V26A1.500 1.500 0 0 0 4 27.500h1.500M26.500 19H28a1.500 1.500 0 0 1 1.500 1.500V26a1.500 1.500 0 0 1-1.500 1.500h-1.500M10 22h12M14 20.500v4h4v-4M12.500 10.500h7"/>',
  note: '<path class="g" d="M11 5.500 27 2.500v18.300a4.500 4 0 1 1-3-3.700V9.400L14 11.300v13a4.500 4 0 1 1-3-3.700Z"/>',
  eye: '<path class="l" d="M2.500 16C6 9.500 10.600 6.500 16 6.500S26 9.500 29.500 16C26 22.500 21.400 25.500 16 25.500S6 22.500 2.500 16Z"/><circle class="g" cx="16" cy="16" r="4.600"/>',
  thermometer: '<path class="l" d="M12 18.500V6a4 4 0 0 1 8 0v12.500a7 7 0 1 1-8 0Z"/><circle class="g" cx="16" cy="24" r="4"/><path class="l bold" d="M16 23V11"/><path class="l" d="M24 7h4M24 12h3"/>',
  lungs: '<path class="l" d="M16 3v12M16 15l-4 3.500M16 15l4 3.500"/><path class="g" d="M12.500 8.500v14c0 4-2.200 6.500-5.500 6.500-3 0-4.500-2-4.500-5.500 0-6 4-15 10-15ZM19.500 8.500v14c0 4 2.200 6.500 5.500 6.500 3 0 4.500-2 4.500-5.500 0-6-4-15-10-15Z"/>',
  swap: '<path class="l bold" d="M4 11h22M20 5l6 6-6 6M28 22H6M12 16l-6 6 6 6"/>',
  left: '<path class="l bold" d="M20 7l-9 9 9 9"/>',
  right: '<path class="l bold" d="M12 7l9 9-9 9"/>',
} as const;
export type IconName = keyof typeof DRAWINGS;

export const LEVEL_ICONS: Record<LevelChoice, IconName> = { story: 'book', survivor: 'lantern', harsh: 'shield', stillAlive: 'candle', custom: 'gears' };
export const SETTING_ICONS: Record<SettingKey, IconName> = {
  death: 'heart', saving: 'bed', needsRate: 'meal', startingLoot: 'backpack', itemCondition: 'apple', powerOff: 'bolt', waterOff: 'drop',
  infectionRisk: 'virus', recoveryChance: 'care', symptomNoise: 'virus', infectedPeople: 'person', lootTaken: 'person', severeWeather: 'storm', stormWarning: 'storm',
  clanAggression: 'shield', trustGain: 'person', trustLoss: 'person', earliestRaid: 'shield',
};

/** The gold of the icons. It has to be in the page once, outside the screens that come and go. */
function addGold(): void {
  if (document.getElementById('gold')) return;
  document.body.insertAdjacentHTML('beforeend', `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
    <linearGradient id="gold" gradientUnits="userSpaceOnUse" x1="8" y1="1" x2="22" y2="31"><stop offset="0" stop-color="#ffe9bf"/><stop offset=".45" stop-color="#e9b573"/><stop offset="1" stop-color="#b17a3e"/></linearGradient>
  </defs></svg>`);
}

/** Decoration only: the words beside an icon carry the meaning. */
export function icon(name: IconName): SVGSVGElement {
  addGold();
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 32 32');
  svg.setAttribute('class', `icon icon-${name}`);
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = DRAWINGS[name];
  return svg;
}
