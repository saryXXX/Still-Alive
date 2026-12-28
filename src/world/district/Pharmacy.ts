import type { Vec3 } from '../../physics/Physics';
import { en } from '../../i18n/en';
import type { Shelf } from '../apartment/Frame';
import { gloss, matte } from '../apartment/Site';
import { KERB, PHARMACY as P } from './layout';
import { letters, weather, type PlaceParts } from './Place';
import { gilded } from './fronts';
import { SHELF_DEEP, Shop } from './Shop';

/** Across the street. The first place that ran out of everything. */
export class Pharmacy extends Shop {
  constructor(parts: PlaceParts) {
    super(parts, { name: 'pharmacy', x: P.x, z: P.z, high: P.top - KERB, door: P.door, store: { door: [20.36, 21.26], x: [18.3, 21.4], deep: 2.4 }, windows: [[13.3, 15.7], [18.3, 20.8]], out: 1, paint: '#ccd3cb', floor: '#c3c2b8', frame: '#1c3347', panes: ['#8fb2c4', '#d9d2b0'] });
    this.windows();
    const { b } = this, [x0, x1] = P.x, [z0] = P.z;
    const pale = matte('#c9cdc4');
    // Counter across the room. The flap at its east end stands open.
    b.box('matte', '#5f8a78', [x0, 0, -31.6], [19.9, 0.98, -31.54]); b.box('gloss', '#d7d8d0', [x0, 0.98, -32.15], [19.95, 1.02, -31.5], { round: 0.006 });
    b.box('matte', pale.colour, [x0, 0.5, -32.1], [19.88, 0.52, -31.6]); b.box('matte', pale.colour, [19.84, 0, -32.1], [19.9, 0.98, -31.6]); b.box('matte', '#8d8f86', [x0, 0, -32.1], [19.84, 0.09, -31.6]);
    b.solid([x0, 0, -32.15], [19.95, 1.02, -31.5]);
    const under = (y: number, clear: number): Shelf => ({ corner: [16.9, y, -31.64], across: [-2.0, 0], forward: [0, -0.42], clear, part: null });
    this.shelving('pharmacy-counter', 'counter', [15.9, 0.5, -32.0], 8, 2, [under(0.092, 0.38), under(0.522, 0.42)]);
    // Keys and drawer face the pharmacist behind the counter.
    b.model('register', [18.6, 1.02, -31.85], Math.PI);
    // Broken plastic screen, held by tape.
    for (const [a, c] of [[13.05, 15.3], [16.7, 19.9]] as const) { b.box('glass', '#cfd8d6', [a, 1.03, -31.56], [c, 2.1, -31.555]); for (const x of [a, c]) b.box('metal', '#8f918f', [x - 0.015, 1.02, -31.575], [x + 0.015, 2.12, -31.54]); }
    // Tall drawers for medicine on the back wall.
    const f = this.frame(13.2, z0 + 0.02, 'south'), white = gloss('#cfd2ca');
    for (let i = 0; i < 6; i++) {
      const u = i * 0.72;
      f.carcass(white, [u, 0.05], [u + 0.7, 1.95], 0.5);
      f.solid([u, 0, 0], [u + 0.7, 1.95, 0.52]);
      // Rails between the drawers, so nobody looks through the gaps into the cabinet.
      for (let k = 0; k <= 7; k++) f.box(matte('#4d504b'), [u + 0.018, 0.052 + k * 0.268, 0.44], [u + 0.682, 0.086 + k * 0.268, 0.494], { touch: false });
      for (let k = 0; k < 7; k++) {
        const y = 0.07 + k * 0.268, id = k === 3 && i < 5 && i % 2 === 0 ? `pharmacy-drawer-${i / 2 + 1}` : null;
        const label = () => f.box({ material: 'cloth', colour: '#e2dccb' }, [u + 0.05, y + 0.18, 0.5205], [u + 0.2, y + 0.22, 0.5215], { touch: false });
        // The label is glued to the front, so it moves with it.
        if (id) { const slide = f.drawer(id, white, matte('#e8e6dc'), [u + 0.01, y], [u + 0.69, y + 0.262], 0.5, { contents: label }); this.storage(slide, 5, 2, [f.shelf([u + 0.05, y + 0.036, 0.08], [u + 0.65, 0.47], 0.18, slide.part)]); }
        else { label(); f.box(white, [u + 0.012, y + 0.003, 0.5], [u + 0.688, y + 0.259, 0.52], { round: 0.003 }); f.box({ material: 'metal', colour: '#8f918f' }, [u + 0.29, y + 0.15, 0.538], [u + 0.41, y + 0.162, 0.548], { touch: false }); }
      }
    }
    this.rack(18.7, z0 + SHELF_DEEP / 2 + 0.02, 'south', 'pharmacy-shelf-1');
    this.rack(19.75, z0 + SHELF_DEEP / 2 + 0.02, 'south');
    // The shop floor: shelves along both walls, and a waiting corner.
    this.rack(x0 + SHELF_DEEP / 2 + 0.02, -29.9, 'east', 'pharmacy-shelf-2'); this.rack(x0 + SHELF_DEEP / 2 + 0.02, -28.85, 'east');
    this.rack(x1 - SHELF_DEEP / 2 - 0.02, -30.6, 'west'); this.rack(x1 - SHELF_DEEP / 2 - 0.02, -29.55, 'west', 'pharmacy-shelf-3');
    for (const z of [-28.4, -27.85]) this.chair(20.95, z, Math.PI / 2, '#6f7f78');
    b.model('wheelchair', [14.9, 0, -29.0], 0.9); b.solid(...b.boxOf('wheelchair', [14.9, 0, -29.0], 0.9));
    b.model('plant-large', [18.05, 0, -27.65], 0.4, { scale: 0.75 }); b.solid(...b.boxOf('plant-large', [18.05, 0, -27.65], 0.4, 0.75));
    b.model('box', [21.05, 0, -32.75], 0.3); b.solid(...b.boxOf('box', [21.05, 0, -32.75], 0.3)); b.model('box', [21.02, 0.34, -32.77], 0.5, { scale: 0.8 });
    // First-aid box on the counter, forgotten under a newspaper.
    const kit: Vec3 = [17.55, 1.02, -31.86];
    b.model('medical-box', kit, 0.25, { touch: false });
    const kitBox = this.container('pharmacy-first-aid', 'firstAid', kit, 4, 2);
    b.owned({ thing: kitBox }, () => b.touch(...b.boxOf('medical-box', kit, 0.25)));
    // Marks on the floor, two metres apart.
    for (const z of [-30.9, -29.3]) { b.box('matte', '#c9b23c', [16.6, 0.002, z - 0.04], [17.8, 0.004, z + 0.04], { touch: false }); }
    this.paper('pharmacy-notice', 'notice', 'pharmacy', [16.0, 1.5, -31.47], [0, 0, -0.02], 0.3, 0.4, '#e6eadf');
    this.board([16.1, 2.5, z0 + 0.012], 0, 3.0, 0.62, (c, w, h) => { c.fillStyle = '#1f6b4a'; c.fillRect(0, 0, w, h); letters(c, en.signs.pharmacy[0]!, w / 2, h * 0.54, h * 0.52, '#e6eadf', { fit: w * 0.9 }); weather(c, w, h, 0.4, 7); });
    this.board([x0 + 0.012, 1.7, -31.0], Math.PI / 2, 0.5, 0.66, (c, w, h) => { c.fillStyle = '#e9e4d2'; c.fillRect(0, 0, w, h); en.signs.soldOut.forEach((line, i) => letters(c, line, w / 2, h * (0.25 + i * 0.25), h * 0.15, '#8f2f22', { fit: w * 0.88 })); weather(c, w, h, 0.4, 2); }, { pixels: 256 });
    this.strips([[15.2, -29.4], [19.2, -29.4], [15.2, -33.5], [19.2, -33.5]], 'x');
    this.litter(46, 11);
    this.settle([x0, z0, x1, P.z[1]], 56);
  }

  /** Perfume, old apothecary jars and towers of packets. */
  private windows(): void {
    const [west, east] = [[13.3, 15.7], [18.3, 20.8]] as const;
    this.stage(west, '#33475c'); this.stage(east, '#33475c');
    for (const [i, x] of [13.55, 13.72, 13.89, 14.06].entries()) this.bottle(x, 0.47, ['#2f6f8f', '#8a4a1c', '#3f7a52', '#7a2b48'][i]!, 0.36, 0.062, '#c39a4b', '#efe8d6');
    this.pile(15.2, 0.47, [0.1, 0.13, 0.06], 5, ['#e9e6da', '#2f7a5c']); this.pile(14.2, 0.19, [0.13, 0.05, 0.09], 4, ['#d8d4c4', '#a5362b']); this.pile(13.65, 0.2, [0.09, 0.09, 0.07], 3, ['#e9e6da', '#33679a']);
    for (const [i, x] of [14.75, 14.88, 15.01, 15.14, 15.27].entries()) this.bottle(x, 0.19, ['#c99a55', '#b86a6a', '#7d9fb0'][i % 3]!, 0.14, 0.036, '#c39a4b', '#f4eedd');
    this.poster(14.58, 1.24, 0.5, 0.84, (c, w, h) => {
      const back = c.createLinearGradient(0, 0, w, h); back.addColorStop(0, '#20384a'); back.addColorStop(1, '#7a6a4a'); c.fillStyle = back; c.fillRect(0, 0, w, h);
      const glow = c.createRadialGradient(w / 2, h * 0.62, 4, w / 2, h * 0.62, w * 0.5); glow.addColorStop(0, '#ffe9b8'); glow.addColorStop(1, 'rgb(255 220 150 / 0)'); c.fillStyle = glow; c.fillRect(0, 0, w, h);
      c.fillStyle = '#d9a648'; c.fillRect(w * 0.44, h * 0.42, w * 0.12, h * 0.07); const g = c.createLinearGradient(w * 0.3, 0, w * 0.7, 0); g.addColorStop(0, '#b87a2a'); g.addColorStop(0.35, '#ffe2a0'); g.addColorStop(1, '#8a5418'); c.fillStyle = g; c.beginPath(); c.roundRect(w * 0.3, h * 0.49, w * 0.4, h * 0.3, w * 0.05); c.fill();
      en.signs.posters.pharmacy.forEach((line, i) => gilded(c, line, w / 2, h * (0.14 + i * 0.12), h * 0.095, '#e0b558', undefined, w * 0.86));
    });
    this.onGlass(19.55, 1.75, 1.3, en.signs.glass.pharmacy as [string, string]);
    // On the other side a pair of brass scales between the jars.
    for (const [i, x] of [18.55, 18.75, 20.35, 20.55].entries()) this.bottle(x, 0.47, ['#3f7a52', '#2f6f8f', '#8a4a1c', '#5b3a72'][i]!, 0.4, 0.068, '#c39a4b', '#efe8d6');
    const { b } = this, [x, y, z] = [19.55, 0.584, P.z[1] - 0.47], brass = '#c39a4b';
    b.tube('metal', brass, [x, y + 0.012, z], 0.024, 0.075, 0.09, { touch: false }); b.tube('metal', brass, [x, y + 0.2, z], 0.36, 0.009, 0.014, { touch: false, segments: 12 }); b.tube('metal', brass, [x, y + 0.36, z], 0.42, 0.007, 0.007, { touch: false, turn: [0, 0, Math.PI / 2 + 0.06], segments: 10 }); b.ball('metal', brass, [x, y + 0.4, z], [0.018, 0.024, 0.018]);
    for (const s of [-1, 1]) {
      const px = x + s * 0.2, top = y + 0.36 - s * 0.012, low = top - 0.2;
      b.tube('metal', brass, [px, low, z], 0.018, 0.07, 0.04, { touch: false, segments: 24 });
      for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2; b.tube('metal', brass, [px + Math.cos(a) * 0.033, (top + low) / 2, z + Math.sin(a) * 0.033], 0.2, 0.0018, 0.0018, { touch: false, turn: [Math.sin(a) * -0.32, 0, Math.cos(a) * 0.32], segments: 5 }); }
    }
    this.pile(19.0, 0.19, [0.1, 0.07, 0.08], 4, ['#c9d8d2', '#1f6b4a']); this.pile(20.15, 0.19, [0.09, 0.12, 0.06], 4, ['#e6dcc6', '#7a2b48']);
    for (const [i, u] of [19.4, 19.52, 19.64, 19.76].entries()) this.bottle(u, 0.18, ['#b86a6a', '#c99a55'][i % 2]!, 0.13, 0.034, brass, '#f4eedd');
  }
}
