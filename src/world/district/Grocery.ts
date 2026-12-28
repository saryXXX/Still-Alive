import type { Vec3 } from '../../physics/Physics';
import { en } from '../../i18n/en';
import type { Shelf } from '../apartment/Frame';
import { Reply } from '../apartment/interactables';
import { DOOR_TOP, gloss, matte, metal } from '../apartment/Site';
import { GROCERY as G, KERB } from './layout';
import { letters, weather, type PlaceParts } from './Place';
import { gilded } from './fronts';
import { SHELF_DEEP, Shop } from './Shop';

/** The corner market below the flat. Emptied by its own customers within a week. */
export class Grocery extends Shop {
  constructor(parts: PlaceParts) {
    super(parts, { name: 'grocery', x: G.x, z: G.z, high: G.top - KERB, door: G.door, windows: [[-13.1, -7.2], [-4.2, -2.5]], out: -1, paint: '#b9bda6', floor: '#a59f8f', frame: '#1d4735', panes: ['#7fa889', '#d0a95f'] });
    this.windows();
    this.aisles();
    this.till();
    this.coolers();
    this.produce();
    this.walls();
    this.strips([[-11.6, 2.6], [-8.0, 2.6], [-11.6, 6.6], [-6.2, 6.0], [-4.0, 2.4]], 'z');
    this.litter(70, 3);
    this.settle([G.x[0], G.z[0], G.x[1], G.z[1]], 56);
  }

  /** Wax fruit, bottles and tins, arranged by somebody who loved doing it. */
  private windows(): void {
    const [wide, small] = [[-13.1, -7.2], [-4.2, -2.5]] as const, reds = ['#8f2a1d', '#a53a21', '#7d2219'], greens = ['#6f8a34', '#86963d'], oranges = ['#c4701f', '#b9611a'], lemons = ['#c9a732', '#bd9a2a'];
    this.stage(wide, '#d8cdb2'); this.stage(small, '#d8cdb2');
    [[-12.72, 0.2, 0.15, reds, 0.038], [-12.1, 0.2, 0.15, lemons, 0.033], [-11.42, 0.19, 0.16, oranges, 0.04], [-10.1, 0.2, 0.15, greens, 0.038], [-7.72, 0.2, 0.16, reds, 0.038]].forEach(([x, d, r, what, size], i) => { this.basket(x as number, d as number, r as number, what as string[], size as number, i === 1 ? 1.25 : 1); this.card((x as number) + 0.21, 0.09); });
    // Bread, tins, and wine at the back.
    this.basket(-9.38, 0.2, 0.16, ['#a86f35', '#94602c'], 0.045, 2);
    for (const [i, x] of [-12.85, -12.74, -12.63, -12.52, -12.41, -12.3].entries()) this.bottle(x, 0.47, ['#1d3323', '#3d1416', '#2b3a1c'][i % 3]!, 0.32);
    for (const [i, x] of [-8.75, -8.63, -8.51, -8.39, -8.27, -8.15].entries()) this.bottle(x, 0.47, ['#6d4a14', '#203a2a', '#7a5a1a'][i % 3]!, 0.29, 0.034, '#8a2a20');
    this.pile(-11.55, 0.47, [0.11, 0.13, 0.075], 5, ['#a8332a', '#e6d9b8']); this.pile(-9.5, 0.47, [0.1, 0.14, 0.07], 5, ['#28506b', '#e3c56a']); this.pile(-8.62, 0.19, [0.12, 0.08, 0.1], 3, ['#c99b3c', '#5c2018']);
    this.poster(-10.52, 1.18, 0.62, 0.86, (c, w, h) => {
      const sky = c.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#e9b04a'); sky.addColorStop(0.6, '#e8cf93'); sky.addColorStop(1, '#6f8a45'); c.fillStyle = sky; c.fillRect(0, 0, w, h);
      c.fillStyle = '#f7e6a8'; c.beginPath(); c.arc(w * 0.7, h * 0.22, w * 0.14, 0, 7); c.fill();
      for (const [x, y, r, colour] of [[0.3, 0.7, 0.17, '#b5361f'], [0.55, 0.74, 0.18, '#cf7a1c'], [0.76, 0.69, 0.14, '#8fa03c'], [0.42, 0.85, 0.16, '#c9a22c'], [0.66, 0.87, 0.15, '#9c2a1c']] as const) { const g = c.createRadialGradient(w * (x - 0.05), h * y - w * 0.06, 2, w * x, h * y, w * r); g.addColorStop(0, '#fff0c8'); g.addColorStop(0.25, colour); g.addColorStop(1, '#3a1408'); c.fillStyle = g; c.beginPath(); c.arc(w * x, h * y, w * r, 0, 7); c.fill(); }
      en.signs.posters.grocery.forEach((line, i) => gilded(c, line, w * 0.42, h * (0.36 + i * 0.12), h * 0.105, '#7b2a18', '"Segoe Script", "Brush Script MT", cursive', w * 0.78));
    });
    this.onGlass(-12.1, 1.72, 1.35, en.signs.glass.grocery as [string, string]);
    // Beside the till: cheese that is plaster, jars and a plant.
    this.pile(-3.86, 0.47, [0.1, 0.12, 0.07], 4, ['#3f6b45', '#e6d9b8']); this.basket(-3.45, 0.2, 0.15, greens, 0.037); this.card(-3.2, 0.1); this.basket(-2.85, 0.2, 0.14, oranges, 0.038);
    for (const [i, x] of [-3.2, -3.08, -2.96, -2.84, -2.72].entries()) this.bottle(x, 0.47, ['#7a2c1a', '#8a6a1e'][i % 2]!, 0.2, 0.045, '#c9b88f');
    // Garlic and peppers hang from a rail.
    for (const [a, c] of [[-12.95, -7.35], [-4.08, -2.62]] as const) {
      this.b.tube('metal', '#b58d45', [(a + c) / 2, 2.32, 0.3], c - a, 0.01, 0.01, { touch: false, turn: [0, 0, Math.PI / 2], segments: 8 });
      for (let x = a + 0.35, i = 0; x < c - 0.2; x += 0.62, i++) for (let k = 0; k < 9; k++) this.b.ball('gloss', i % 2 ? ['#3a0c08', '#2c0906'][k % 2]! : ['#57513f', '#4b4436'][k % 2]!, [x + Math.sin(k * 2.4) * 0.026, 2.26 - k * 0.042, 0.3 + Math.cos(k * 2.4) * 0.026], i % 2 ? [0.015, 0.034, 0.015] : [0.024, 0.026, 0.024]);
    }
  }

  private aisles(): void {
    // Two double rows. Some boards still hold what nobody wanted, or nobody saw.
    let n = 0;
    for (const x of [-11.0, -8.4]) for (let i = 0; i < 4; i++) {
      const z = 2.1 + i * 1.03;
      this.rack(x - SHELF_DEEP / 2 - 0.01, z, 'west', i % 2 ? `grocery-shelf-${++n}` : undefined);
      this.rack(x + SHELF_DEEP / 2 + 0.01, z, 'east', i % 2 ? undefined : `grocery-shelf-${++n}`);
    }
    const { b } = this;
    for (const [x, z, turn] of [[-9.7, 5.7, 0.7], [-7.2, 3.0, 2.3], [-12.4, 1.6, 1.1]] as const) { b.model('box', [x, 0, z], turn); b.solid(...b.boxOf('box', [x, 0, z], turn)); }
    b.model('trashbag', [-7.35, 0, 1.1], 1.2, { scale: 0.8 }); b.solid(...b.boxOf('trashbag', [-7.35, 0, 1.1], 1.2, 0.8));
  }

  private till(): void {
    const { b } = this, f = this.frame(-3.3, 1.15, 'west'), green = matte('#5d7363');
    // Counter with its open back toward the wall, where the cashier stood.
    b.box('matte', green.colour, [-4.12, 0, 1.1], [-4.06, 0.92, 3.7]);
    b.box('matte', green.colour, [-4.06, 0, 1.1], [-3.5, 0.92, 1.16]); b.box('matte', green.colour, [-4.06, 0, 3.64], [-3.5, 0.92, 3.7]);
    b.box('wood', '#8a6b4a', [-4.18, 0.92, 1.05], [-3.45, 0.96, 3.75], { round: 0.006 });
    b.box('matte', '#b9b3a2', [-4.06, 0.46, 1.16], [-3.52, 0.48, 3.64]); b.box('matte', '#8d8878', [-4.06, 0, 1.16], [-3.52, 0.08, 3.64]);
    b.box('matte', '#46443f', [-4.0, 0.962, 2.5], [-3.6, 0.97, 3.7], { touch: false });
    b.solid([-4.18, 0, 1.05], [-3.45, 0.96, 3.75]);
    const under = (y: number, clear: number): Shelf => ({ corner: [-4.03, y, 3.4], across: [0, -2.1], forward: [0.45, 0], clear, part: null });
    this.shelving('grocery-counter', 'counter', [-3.6, 0.5, 2.4], 8, 2, [under(0.082, 0.36), under(0.482, 0.4)]);
    b.model('register', [-3.85, 0.96, 1.75], Math.PI / 2);
    // A sheet of plastic, screwed on in the first week.
    b.box('glass', '#cfd8d6', [-4.13, 1.0, 1.15], [-4.125, 1.95, 3.0]); for (const z of [1.15, 3.0]) b.box('metal', '#8f918f', [-4.15, 0.96, z - 0.015], [-4.11, 1.97, z + 0.015]);
    this.paper('market-notice', 'notice', 'market', [-4.14, 1.42, 2.65], [0, -Math.PI / 2, 0.03], 0.26, 0.36, '#e9e0c4');
    this.chair(-2.85, 2.2, -Math.PI / 2 + 0.4, '#5a4636');
    // Tobacco and batteries hung behind the cashier. Nothing is left on the hooks.
    f.box(metal('#77756d'), [0.1, 1.1, -0.98], [2.4, 2.1, -0.96], { touch: false });
    for (let u = 0.2; u < 2.3; u += 0.21) for (const y of [1.3, 1.55, 1.8]) b.tube('metal', '#9a988f', f.at(u, y, -0.93), 0.08, 0.003, 0.003, { touch: false, turn: [0, 0, Math.PI / 2], segments: 6 });
  }

  private coolers(): void {
    const { b } = this, f = this.frame(-13.3, 9.38, 'north'), white = gloss('#cfd0c8');
    for (let i = 0; i < 4; i++) {
      const u = i * 0.92;
      f.carcass(white, [u, 0.12], [u + 0.9, 2.05], 0.62, [0.6, 1.08, 1.56]);
      f.box(matte('#2b2f2d'), [u, 0, 0.05], [u + 0.9, 0.12, 0.58]);
      f.box(gloss('#3d6a78'), [u, 2.05, 0], [u + 0.9, 2.3, 0.66], { round: 0.01 });
      f.solid([u, 0, 0], [u + 0.9, 2.3, 0.68]);
      const door = f.door(`grocery-cooler-${i + 1}`, 'cooler', { material: 'glass', colour: '#c3d3d6' }, [u + 0.02, 0.14], [u + 0.88, 2.03], 0.62, {
        hinge: i % 2 ? 'end' : 'start', thick: 0.03, angle: 1.5, pushes: true,
        extra: () => { for (const [a0, y0, a1, y1] of [[u + 0.02, 0.14, u + 0.07, 2.03], [u + 0.83, 0.14, u + 0.88, 2.03], [u + 0.07, 0.14, u + 0.83, 0.2], [u + 0.07, 1.97, u + 0.83, 2.03]] as const) f.box(metal('#4a4d4b'), [a0, y0, 0.618], [a1, y1, 0.652], { round: 0.004 }); },
      });
      this.storage(door, 5, 2, [f.shelf([u + 0.05, 0.62, 0.08], [u + 0.85, 0.54], 0.4), f.shelf([u + 0.05, 1.1, 0.08], [u + 0.85, 0.54], 0.4)], 'fridge');
    }
    // The door to the yard, blocked from behind.
    const [d0, d1] = [-8.4, -7.5], back = this.add(new Reply('grocery-back-door', 'neighbourDoor', en.neighbourDoors[1]!));
    back.at = [-7.95, 1, 9.4];
    b.owned({ thing: back }, () => { b.box('metal', '#6d736b', [d0, 0, 9.36], [d1, DOOR_TOP, 9.4], { grain: 1 }); b.box('metal', '#a19a8c', [d0 + 0.08, 1, 9.31], [d0 + 0.2, 1.02, 9.36]); });
    for (const x of [d0 - 0.06, d1]) b.box('matte', '#8f8975', [x, 0, 9.35], [x + 0.06, DOOR_TOP + 0.06, 9.4]);
  }

  private produce(): void {
    const { b } = this;
    // Sloping stand along the west wall, with crates on it.
    b.box('wood', '#8a6b4a', [-13.38, 0, 2.2], [-12.78, 0.62, 6.0]); b.solid([-13.38, 0, 2.2], [-12.78, 0.9, 6.0]);
    for (let i = 0; i < 6; i++) {
      const z = 2.52 + i * 0.63, at: Vec3 = [-13.07, 0.63, z];
      b.model('crate', at, 0, { touch: false, scale: 1.05 });
      const id = i === 1 ? 'grocery-crate-1' : i === 4 ? 'grocery-crate-2' : null;
      if (id) this.shelving(id, 'crate', at, 3, 2, [{ corner: [at[0] - 0.22, 0.66, z + 0.17], across: [0, -0.34], forward: [0.44, 0], clear: 0.5, part: null }]);
      else { b.touch(...b.boxOf('crate', at, 0, 1.05)); if (i % 2) for (let k = 0; k < 5; k++) b.ball('matte', ['#5f5a2f', '#4a3a26', '#6d6a3a'][k % 3]!, [at[0] - 0.12 + k * 0.06, 0.68, z - 0.08 + ((k * 7) % 3) * 0.07], [0.035, 0.025, 0.032]); }
    }
    b.model('crate', [-12.0, 0, 7.6], 0.5); b.solid(...b.boxOf('crate', [-12.0, 0, 7.6], 0.5)); b.model('crate', [-12.05, 0.25, 7.62], 0.7);
    // One shelf along the east wall, behind the till.
    for (let i = 0; i < 3; i++) this.rack(G.x[1] - SHELF_DEEP / 2 - 0.02, 4.9 + i * 1.03, 'west', i === 1 ? 'grocery-shelf-9' : undefined);
    b.model('rack', [-5.6, 0, 9.05], 0); b.solid(...b.boxOf('rack', [-5.6, 0, 9.05], 0));
  }

  private walls(): void {
    const sheet = (at: Vec3, turn: number, w: number, h: number, back: string, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void) =>
      this.board(at, turn, w, h, (c, cw, ch) => { c.fillStyle = back; c.fillRect(0, 0, cw, ch); draw(c, cw, ch); weather(c, cw, ch, 0.6, w); });
    sheet([-13.385, 2.35, 4.1], Math.PI / 2, 3.2, 0.5, '#34593f', (c, w, h) => letters(c, en.signs.fresh, w / 2, h * 0.54, h * 0.6, '#e9dfc2', { fit: w * 0.92 }));
    sheet([-2.215, 2.55, 2.4], -Math.PI / 2, 1.1, 0.34, '#efe6cd', (c, w, h) => letters(c, en.signs.cash, w / 2, h * 0.54, h * 0.62, '#8f2f22', { fit: w * 0.9 }));
    sheet([-6.9, 1.65, 0.004], 0, 0.42, 0.56, '#e9e0c4', (c, w, h) => { letters(c, en.signs.limit[0]!, w / 2, h * 0.36, h * 0.34, '#8f2f22', { fit: w * 0.9 }); letters(c, en.signs.limit[1]!, w / 2, h * 0.7, h * 0.14, '#26231f', { fit: w * 0.9 }); });
  }
}
