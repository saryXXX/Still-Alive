/** Where the light sits inside the logo picture, as a share of its width and height. */
const LIGHT = [0.5685, 0.4258] as const;
/** The foot of the city, where the haze gathers. */
const LOW = 0.36;

interface Mote { x: number; y: number; depth: number; phase: number; }
interface Bank { x: number; y: number; size: number; speed: number; alpha: number; sprite: HTMLCanvasElement; }

/** One bank of haze: uneven noise that thins out toward its edge. */
function hazeSprite(): HTMLCanvasElement {
  const size = 160, sprite = document.createElement('canvas');
  sprite.width = sprite.height = size;
  const c = sprite.getContext('2d')!, image = c.createImageData(size, size);
  const lattice = Array.from({ length: 33 * 33 }, () => Math.random());
  const ease = (t: number) => t * t * (3 - 2 * t);
  const noise = (x: number, y: number) => {
    const i = Math.floor(x), j = Math.floor(y), u = ease(x - i), v = ease(y - j);
    const at = (a: number, b: number) => lattice[(a % 33) + (b % 33) * 33]!;
    return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
  };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size;
    let n = 0;
    for (let octave = 0, gain = 0.53, scale = 3; octave < 4; octave++, gain *= 0.52, scale *= 2) n += noise(u * scale, v * scale * 1.6) * gain;
    const edge = Math.max(0, 1 - Math.hypot(u - 0.5, v - 0.5) * 2);
    image.data.set([122, 142, 129, 255 * Math.max(0, Math.min(1, (n - 0.34) * 2.4)) * ease(edge)], (x + y * size) * 4);
  }
  c.putImageData(image, 0, 0);
  return sprite;
}

/** Drifting haze, floating dust and an unsteady light over the logo. Nothing gets close to the light. Stops by itself once it leaves the page. */
export function sickAir(canvas: HTMLCanvasElement): void {
  const c = canvas.getContext('2d')!;
  const banks: Bank[] = Array.from({ length: 6 }, (_, i) => ({
    x: Math.random(), y: LOW + (Math.random() - 0.5) * 0.12, size: 0.5 + Math.random() * 0.4,
    speed: (i % 2 ? 1 : -1) * (0.008 + Math.random() * 0.012), alpha: 0.16 + Math.random() * 0.14, sprite: hazeSprite(),
  }));
  const motes: Mote[] = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random() * 0.74, depth: Math.random() ** 2, phase: Math.random() * 7 }));
  let last = performance.now(), glow = 0.6;

  const frame = (now: number) => {
    if (!canvas.isConnected) return;
    requestAnimationFrame(frame);
    const seconds = Math.min(0.1, (now - last) / 1000), t = now / 1000;
    last = now;
    const scale = Math.min(2, devicePixelRatio), w = Math.round(canvas.clientWidth * scale), h = Math.round(canvas.clientHeight * scale);
    if (!w || !h) return;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const [lx, ly] = [LIGHT[0] * w, LIGHT[1] * h];
    c.clearRect(0, 0, w, h);

    for (const bank of banks) {
      bank.x += bank.speed * seconds;
      const x = ((bank.x % 1) + 1) % 1, size = bank.size * w;
      // Fades at both ends of its way, so it never pops in or out.
      c.globalAlpha = bank.alpha * Math.sin(x * Math.PI) ** 1.2;
      c.drawImage(bank.sprite, x * w - size / 2, bank.y * h - size * 0.2, size, size * 0.4);
    }
    // The light holds the air back.
    c.globalCompositeOperation = 'destination-out';
    c.globalAlpha = 1;
    const clear = c.createRadialGradient(lx, ly, 0, lx, ly, w * 0.13);
    clear.addColorStop(0, 'rgb(0 0 0 / 1)'); clear.addColorStop(0.35, 'rgb(0 0 0 / 0.8)'); clear.addColorStop(1, 'rgb(0 0 0 / 0)');
    c.fillStyle = clear;
    c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'source-over';

    for (const mote of motes) {
      const speed = 0.006 + mote.depth * 0.02;
      mote.x += (speed + Math.sin(t * 0.4 + mote.phase) * 0.006) * seconds;
      mote.y += (Math.sin(t * 0.3 + mote.phase * 2) * 0.008 - 0.003) * seconds;
      if (mote.x > 1) mote.x -= 1;
      if (mote.y < 0) mote.y += 0.74;
      const x = mote.x * w, y = mote.y * h, near = Math.hypot(x - lx, y - ly) / w;
      const fade = Math.min(1, near / 0.09) * Math.min(1, mote.x * 8, (1 - mote.x) * 8) * Math.min(1, mote.y * 8, (0.74 - mote.y) * 8);
      if (fade <= 0) continue;
      c.globalAlpha = fade * (0.22 + 0.34 * mote.depth) * (0.7 + 0.3 * Math.sin(t * 0.9 + mote.phase * 3));
      c.fillStyle = near < 0.2 ? '#d9a878' : '#a9b7ac';
      c.beginPath();
      c.arc(x, y, (0.5 + mote.depth * 1.3) * scale, 0, 7);
      c.fill();
    }

    // Like a flame in moving air: mostly steady, now and then it nearly gives up.
    const wish = 0.62 + Math.sin(t * 1.7) * 0.07 + Math.sin(t * 5.3 + 1) * 0.05 - Math.max(0, Math.sin(t * 0.47) - 0.9) * 4.2;
    glow += (wish - glow) * Math.min(1, seconds * 9);
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = Math.max(0, glow);
    const light = c.createRadialGradient(lx, ly, 0, lx, ly, w * 0.15);
    light.addColorStop(0, 'rgb(255 168 74 / 0.75)'); light.addColorStop(0.12, 'rgb(255 140 50 / 0.34)'); light.addColorStop(0.4, 'rgb(226 112 36 / 0.1)'); light.addColorStop(1, 'rgb(200 90 30 / 0)');
    c.fillStyle = light;
    c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;
  };
  requestAnimationFrame(frame);
}
