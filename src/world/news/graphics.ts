import { COUNTRY, REPORTS, type Report } from '../../balance/outbreak';
import { seeded } from '../../core/random';
import { en } from '../../i18n/en';
import type { Moment } from '../../story/news';

export const PICTURE = { width: 1280, height: 720 } as const;
const { width: W, height: H } = PICTURE;
const FONT = "Bahnschrift, 'DIN Alternate', 'Roboto Condensed', 'Arial Narrow', sans-serif";
const NAVY = '#0a1826', RED = '#b3261e', GOLD = '#e9b573', INK = '#f2f1ec', SOFT = '#b9c4cd';
const number = (value: number) => Math.round(value).toLocaleString('en-US');
const ease = (t: number) => 1 - (1 - Math.max(0, Math.min(1, t))) ** 3;

type Point = readonly [number, number];
interface Region { shape: Point[]; middle: Point; }

/** A made-up country: a coastline, cut into regions by the distance to twelve towns. */
function country(): { regions: Region[]; towns: Point[] } {
  const random = seeded(77), coast: Point[] = [];
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    const r = 1 + 0.13 * Math.sin(a * 2 + 0.6) + 0.1 * Math.sin(a * 3 + 2) + 0.05 * Math.sin(a * 7 + 1) + 0.035 * (random() - 0.5);
    coast.push([400 + Math.cos(a) * 235 * r, 330 + Math.sin(a) * 190 * r]);
  }
  const centres: Point[] = [];
  for (let tries = 0; centres.length < COUNTRY.regions && tries < 4000; tries++) {
    const a = random() * 6.283, r = Math.sqrt(random()), p: Point = [400 + Math.cos(a) * 215 * r, 330 + Math.sin(a) * 172 * r];
    if (centres.every(([x, y]) => Math.hypot(x - p[0], y - p[1]) > 84)) centres.push(p);
  }
  const regions = centres.map((c): Region => {
    let shape = coast;
    for (const other of centres) {
      if (other === c) continue;
      const nx = other[0] - c[0], ny = other[1] - c[1], limit = (nx * (other[0] + c[0]) + ny * (other[1] + c[1])) / 2;
      const inside = ([x, y]: Point) => nx * x + ny * y - limit;
      shape = shape.flatMap((p, i): Point[] => {
        const q = shape[(i + 1) % shape.length]!, a = inside(p), b = inside(q), k = a / (a - b);
        const cut: Point = [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
        return a <= 0 ? (b <= 0 ? [p] : [p, cut]) : b <= 0 ? [cut] : [];
      });
    }
    return { shape, middle: c };
  });
  // The outbreak spreads from the first region outwards.
  regions.sort((a, b) => Math.hypot(a.middle[0] - 330, a.middle[1] - 390) - Math.hypot(b.middle[0] - 330, b.middle[1] - 390));
  const towns = Array.from({ length: 31 }, (_, i): Point => {
    const { middle } = regions[i < 5 ? i % 2 : i < 14 ? i % 5 : i % regions.length]!, a = random() * 6.283, r = 8 + random() * 30;
    return [middle[0] + Math.cos(a) * r, middle[1] + Math.sin(a) * r];
  });
  return { regions, towns };
}

/** Draws what a news station lays over its pictures. It becomes part of the picture, so interference hits it too. */
export class NewsGraphics {
  readonly canvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
  private readonly c = this.canvas.getContext('2d')!;
  private readonly land = country();

  draw(moment: Moment): void {
    const { c } = this, { beat, into, seconds } = moment;
    c.clearRect(0, 0, W, H);
    c.textBaseline = 'alphabetic';
    if (beat.shot === 'dark') return;
    if (beat.shot === 'warning') return this.warning(into);
    if (beat.shot === 'lost') return this.lost(into);
    if (beat.shot === 'opener') return this.opener(moment);
    if (beat.shot === 'map') this.map(moment);
    if (beat.shot === 'hospital') this.camera(moment);
    this.banner(moment);
    this.ticker(beat.report, seconds, moment.clock);
  }

  private text(text: string, x: number, y: number, size: number, colour = INK, weight = 400, align: CanvasTextAlign = 'left', most?: number): number {
    const { c } = this;
    c.font = `${weight} ${size}px ${FONT}`;
    c.fillStyle = colour;
    c.textAlign = align;
    c.fillText(text, x, y, most);
    return c.measureText(text).width;
  }

  /** A falcon in the air, as three strokes. */
  private bird(x: number, y: number, size: number, colour: string): void {
    const { c } = this;
    c.save();
    c.translate(x, y);
    c.scale(size, size);
    c.fillStyle = colour;
    c.beginPath();
    c.moveTo(0, 0.18); c.quadraticCurveTo(-0.3, -0.34, -1, -0.3); c.quadraticCurveTo(-0.5, -0.12, -0.3, 0.1); c.quadraticCurveTo(-0.16, 0.24, -0.1, 0.62);
    c.lineTo(0, 0.4); c.lineTo(0.1, 0.62); c.quadraticCurveTo(0.16, 0.24, 0.3, 0.1); c.quadraticCurveTo(0.5, -0.12, 1, -0.3); c.quadraticCurveTo(0.3, -0.34, 0, 0.18);
    c.fill();
    c.restore();
  }

  private warning(into: number): void {
    const { c } = this, { title, from, points } = en.news.warning;
    c.fillStyle = '#160908'; c.fillRect(0, 0, W, H);
    c.fillStyle = '#8f1d17'; c.fillRect(0, 120, W, 130);
    c.fillStyle = '#d9b44a'; c.fillRect(0, 112, W, 8); c.fillRect(0, 250, W, 8);
    this.text(title, W / 2, 212, 84, '#fff6e6', 700, 'center');
    this.text(from, W / 2, 318, 36, '#f0c9a6', 400, 'center');
    points.forEach((point, i) => {
      const seen = ease((into - 1.9 - i * 1.5) / 0.4);
      c.globalAlpha = seen;
      c.fillStyle = '#d9b44a'; c.fillRect(270, 392 + i * 74, 16, 16);
      this.text(point, 312, 412 + i * 74, 40, INK, 400, 'left', 760);
      c.globalAlpha = 1;
    });
    this.text(en.news.fiction, W / 2, 684, 22, '#b89a8a', 400, 'center');
  }

  private opener({ beat, into, clock }: Moment): void {
    const { c } = this, open = ease(into / 0.5);
    const sky = c.createLinearGradient(0, 0, W, H);
    sky.addColorStop(0, '#0d2134'); sky.addColorStop(1, beat.report ? '#3a1210' : '#1b2a3a');
    c.fillStyle = sky; c.fillRect(0, 0, W, H);
    c.strokeStyle = 'rgb(233 181 115 / 0.16)'; c.lineWidth = 2;
    for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(W / 2, 330, 90 + i * 74 + into * 26, 0, 7); c.stroke(); }
    c.globalAlpha = open;
    this.bird(W / 2, 214, 128 * (0.94 + 0.06 * open), GOLD);
    c.globalAlpha = 1;
    c.font = `700 104px ${FONT}`;
    this.text(en.news.channel, W / 2, 408, 104, INK, 700, 'center');
    c.fillStyle = beat.report ? RED : '#24516f'; c.fillRect(W / 2 - 260 * open, 440, 520 * open, 62);
    if (open > 0.7) this.text(beat.report ? en.news.breaking : en.news.kind, W / 2, 485, 40, INK, 700, 'center');
    this.text(clock, W / 2, 572, 44, GOLD, 600, 'center');
  }

  private lost(into: number): void {
    const { c } = this;
    if (into < 0.9) return;
    c.fillStyle = 'rgb(8 12 18 / 0.86)'; c.fillRect(W / 2 - 210, H / 2 - 56, 420, 112);
    this.text(en.news.noSignal, W / 2, H / 2 + 19, 54, INK, 600, 'center');
  }

  private camera({ into, clock }: Moment): void {
    const { c } = this;
    c.fillStyle = 'rgb(6 10 14 / 0.6)'; c.fillRect(W - 268, 116, 228, 40);
    c.fillStyle = RED; c.beginPath(); c.arc(W - 246, 136, 7, 0, 7); c.fill();
    this.text(`CAM 04  ${clock}:${String(Math.floor(into) + 12).padStart(2, '0')}`, W - 228, 145, 24, INK);
  }

  private banner({ beat, into, clock }: Moment): void {
    const { c } = this, n = Number(beat.line!.slice(5)), { news } = en;
    // Station, live mark and time.
    c.fillStyle = 'rgb(8 18 29 / 0.88)'; c.fillRect(40, 36, 312, 58);
    this.bird(78, 58, 24, GOLD);
    this.text(news.channel, 114, 76, 30, INK, 700);
    this.text(news.kind, 256, 76, 30, GOLD, 400, 'left', 84);
    c.fillStyle = RED; c.fillRect(352, 36, 74, 58);
    this.text(news.live, 389, 75, 26, INK, 700, 'center');
    c.fillStyle = 'rgb(8 18 29 / 0.88)'; c.fillRect(W - 156, 36, 116, 58);
    this.text(clock, W - 98, 77, 34, INK, 600, 'center');
    const place = news.places[beat.shot as keyof typeof news.places];
    if (beat.shot !== 'map') {
      c.font = `400 24px ${FONT}`;
      c.fillStyle = 'rgb(8 18 29 / 0.74)'; c.fillRect(40, 100, c.measureText(place).width + 36, 40);
      this.text(place, 58, 128, 24, SOFT);
    }
    // The headline slides in from the left.
    const open = ease(into / 0.45), top = 552;
    c.save();
    c.beginPath(); c.rect(0, top - 40, W * open, 170); c.clip();
    c.fillStyle = beat.report ? RED : '#24516f'; c.fillRect(40, top - 36, beat.report ? 214 : 96, 36);
    this.text(beat.report ? news.breaking : news.kind, 54, top - 10, 25, INK, 700);
    c.fillStyle = 'rgb(245 243 236 / 0.96)'; c.fillRect(40, top, W - 80, 62);
    this.text(news.headlines[n]!, 58, top + 45, 40, '#101a24', 700, 'left', W - 120);
    c.fillStyle = 'rgb(8 18 29 / 0.92)'; c.fillRect(40, top + 62, W - 80, 34);
    this.text(news.reporter, 58, top + 86, 22, SOFT);
    this.text(news.source(clock), W - 58, top + 86, 22, SOFT, 400, 'right');
    c.restore();
  }

  private ticker(report: number, seconds: number, clock: string): void {
    const { c } = this, r: Report = REPORTS[report]!, { figures, ofAll, ticker } = en.news;
    const facts = [
      `${figures.infected}: ${number(r.infected)}`, `${figures.deaths}: ${number(r.deaths)}`, `${figures.hospitalised}: ${number(r.hospitalised)}`, `${figures.cities}: ${r.cities}`,
      `${figures.regions}: ${ofAll(r.regions, COUNTRY.regions)}`, `${figures.fullHospitals}: ${ofAll(r.fullHospitals, COUNTRY.hospitals)}`,
    ];
    // Numbers and announcements take turns.
    const parts = facts.flatMap((fact, i) => [fact, ...(ticker[report]![i] ? [ticker[report]![i]!] : [])]);
    c.fillStyle = NAVY; c.fillRect(0, 662, W, 40);
    c.save();
    c.beginPath(); c.rect(150, 662, W - 150, 40); c.clip();
    c.font = `400 25px ${FONT}`;
    const widths = parts.map((part) => c.measureText(part).width + 64), all = widths.reduce((a, b) => a + b, 0);
    let x = 170 - ((seconds * 118) % all);
    for (let i = 0; x < W; i++) {
      const part = i % parts.length;
      if (x + widths[part]! > 150) {
        this.text(parts[part]!, x, 691, 25, INK);
        c.save(); c.translate(x + widths[part]! - 32, 682); c.rotate(Math.PI / 4); c.fillStyle = GOLD; c.fillRect(-5, -5, 10, 10); c.restore();
      }
      x += widths[part]!;
    }
    c.restore();
    c.fillStyle = report ? RED : '#24516f'; c.fillRect(0, 662, 150, 40);
    this.text(clock, 75, 691, 27, INK, 700, 'center');
  }

  private map({ beat, into }: Moment): void {
    const { c } = this, now = REPORTS[beat.report]!, old: Report | undefined = REPORTS[beat.report - 1], { regions, towns } = this.land;
    const sea = c.createLinearGradient(0, 0, 0, H);
    sea.addColorStop(0, '#0c1d2d'); sea.addColorStop(1, '#0a1420');
    c.fillStyle = sea; c.fillRect(0, 0, W, H);
    c.strokeStyle = 'rgb(160 190 214 / 0.07)'; c.lineWidth = 1;
    for (let x = 0; x < W; x += 64) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }
    for (let y = 0; y < H; y += 64) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
    const grown = (at: number) => ease((into - 0.5 - at * 0.16) / 0.6);
    const path = (shape: Point[]) => { c.beginPath(); shape.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };
    regions.forEach(({ shape }, i) => {
      const before = old ? old.regions : 0, closed = i < before ? 1 : i < now.regions ? grown(i - before) : 0;
      path(shape);
      c.fillStyle = '#2b4153'; c.fill();
      if (closed) { c.globalAlpha = closed; c.fillStyle = '#8c2a22'; c.fill(); c.globalAlpha = 1; }
      c.strokeStyle = closed > 0.5 ? '#e08a6c' : '#8ca3b5'; c.lineWidth = 1.6; c.stroke();
    });
    towns.slice(0, now.cities).forEach(([x, y], i) => {
      const k = old && i < old.cities ? 1 : grown((i - (old?.cities ?? 0)) * 0.6);
      const size = (5 + 9 * Math.sqrt(now.infected / 83_000) * (0.55 + ((i * 7) % 10) / 14)) * k;
      c.fillStyle = 'rgb(255 176 96 / 0.24)'; c.beginPath(); c.arc(x, y, size * (1.9 + 0.25 * Math.sin(into * 2.4 + i)), 0, 7); c.fill();
      c.fillStyle = '#ffc98a'; c.beginPath(); c.arc(x, y, size * 0.55, 0, 7); c.fill();
    });
    this.text(en.news.places.map, 40, 140, 26, SOFT);
    // The figures run up from the report before.
    const rows = [['infected', null], ['deaths', null], ['hospitalised', null], ['cities', null], ['regions', COUNTRY.regions], ['fullHospitals', COUNTRY.hospitals]] as const;
    const left = 748;
    c.fillStyle = 'rgb(8 18 29 / 0.8)'; c.fillRect(left - 24, 116, W - left - 16, 376);
    rows.forEach(([name, all], i) => {
      const shown = (old?.[name] ?? 0) + (now[name] - (old?.[name] ?? 0)) * ease((into - 0.35 - i * 0.12) / 1.4), y = 168 + i * 60;
      this.text(en.news.figures[name], left, y, 26, SOFT);
      this.text(all ? en.news.ofAll(Math.round(shown), all) : number(shown), W - 62, y + 3, i < 2 ? 44 : 36, name === 'deaths' ? '#ff9b86' : i === 0 ? '#ffc98a' : INK, 700, 'right');
      if (i) { c.fillStyle = 'rgb(185 196 205 / 0.18)'; c.fillRect(left, y - 41, W - 62 - left, 1); }
    });
  }
}
