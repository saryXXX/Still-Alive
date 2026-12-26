import * as THREE from 'three';
import { en } from '../../i18n/en';
import { PHONE } from './phoneSize';

export type PhoneFace = 'messages' | 'incoming' | 'talking' | 'ended';
/** A message as it is seen for the moment in which the phone moves. */
export interface Card { heading: string; text: string; alert: boolean; }

const W = 560, H = Math.round((W * PHONE.screenH) / PHONE.screenW);
const TITLE = 'Candara, Optima, "Palatino Linotype", serif', TEXT = 'Bahnschrift, "Arial Narrow", sans-serif';

function rounded(w: number, h: number, r: number): THREE.Shape {
  return new THREE.Shape().moveTo(-w + r, -h).lineTo(w - r, -h).absarc(w - r, -h + r, r, -Math.PI / 2, 0, false)
    .lineTo(w, h - r).absarc(w - r, h - r, r, 0, Math.PI / 2, false).lineTo(-w + r, h).absarc(-w + r, h - r, r, Math.PI / 2, Math.PI, false)
    .lineTo(-w, -h + r).absarc(-w + r, -h + r, r, Math.PI, Math.PI * 1.5, false);
}

/** The player's phone in the hand: a metal frame, black glass, and a screen that is drawn while it moves or rings. */
export class PhoneModel {
  readonly object = new THREE.Group();
  private readonly canvas = document.createElement('canvas');
  private readonly texture = new THREE.CanvasTexture(this.canvas);
  private shown = '';

  constructor() {
    this.canvas.width = W;
    this.canvas.height = H;
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;
    const { w, h, r, screenW, screenH, screenR, front } = PHONE;
    const metal = new THREE.MeshPhysicalMaterial({ color: '#cdbda6', roughness: 0.36, metalness: 0.35, clearcoat: 0.35 });
    const body = new THREE.ExtrudeGeometry(rounded(w - 0.0012, h - 0.0012, r), { depth: 0.0056, bevelSize: 0.0012, bevelThickness: 0.0012, bevelSegments: 5, curveSegments: 16 }).translate(0, 0, -0.0028);
    const glass = new THREE.Mesh(new THREE.ShapeGeometry(rounded(w - 0.0019, h - 0.0019, r - 0.0012), 16), new THREE.MeshBasicMaterial({ color: '#030507' }));
    glass.position.z = front - 0.0002;
    const face = new THREE.ShapeGeometry(rounded(screenW, screenH, screenR), 16);
    const at = face.getAttribute('position'), uv = face.getAttribute('uv');
    for (let i = 0; i < at.count; i++) uv.setXY(i, at.getX(i) / (2 * screenW) + 0.5, at.getY(i) / (2 * screenH) + 0.5);
    const screen = new THREE.Mesh(face, new THREE.MeshBasicMaterial({ map: this.texture, toneMapped: false }));
    screen.position.z = front;
    this.object.add(new THREE.Mesh(body, metal), glass, screen);
    // Volume and mute on the left, power on the right.
    for (const [x, y, long] of [[-w, 0.047, 0.0045], [-w, 0.032, 0.009], [-w, 0.018, 0.009], [w, 0.027, 0.014]] as const) {
      const key = new THREE.Mesh(new THREE.CapsuleGeometry(0.0011, long, 4, 8), metal);
      key.position.set(x, y, 0);
      this.object.add(key);
    }
    this.show('messages', 0, []);
  }

  show(face: PhoneFace, seconds: number, cards: readonly Card[]): void {
    const clock = `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
    const key = `${face} ${face === 'talking' ? clock : cards.map((card) => card.text).join()}`;
    if (key === this.shown) return;
    this.shown = key;
    const c = this.canvas.getContext('2d')!;
    const font = (size: number, family = TEXT, weight = 400) => { c.font = `${weight} ${size}px ${family}`; };
    const back = c.createLinearGradient(0, 0, W * 0.35, H);
    back.addColorStop(0, '#1b2733'); back.addColorStop(0.4, '#0f1b28'); back.addColorStop(1, '#0a1420');
    c.fillStyle = back; c.fillRect(0, 0, W, H);
    c.fillStyle = '#04070a'; c.beginPath(); c.roundRect(W / 2 - 72, 24, 144, 42, 21); c.fill();
    if (face === 'messages') {
      c.textAlign = 'left'; c.fillStyle = '#f4e6cf'; font(46, TITLE, 700);
      c.fillText(en.phone.title, 40, 150);
      let y = 190;
      for (const { heading, text, alert } of cards) {
        font(27);
        const lines: string[] = [];
        for (const part of text.split('\n\n')) {
          let line = '';
          for (const word of part.split(' ')) {
            const longer = line ? `${line} ${word}` : word;
            if (c.measureText(longer).width > W - 110) { lines.push(line); line = word; } else line = longer;
          }
          lines.push(line);
        }
        const high = 72 + lines.length * 36;
        c.fillStyle = alert ? '#5c2423' : '#1d2b38'; c.strokeStyle = alert ? '#a4503f' : '#465463'; c.lineWidth = 2;
        c.beginPath(); c.roundRect(28, y, W - 56, high, 16); c.fill(); c.stroke();
        c.fillStyle = '#d9b98c'; font(23); c.fillText(heading, 54, y + 38);
        c.fillStyle = '#f0f1ee'; font(27);
        lines.forEach((line, i) => c.fillText(line, 54, y + 78 + i * 36));
        y += high + 20;
      }
    } else {
      c.textAlign = 'center';
      c.fillStyle = '#2c3d4c'; c.strokeStyle = '#d9a866'; c.lineWidth = 4;
      c.beginPath(); c.arc(W / 2, 330, 105, 0, 7); c.fill(); c.stroke();
      c.fillStyle = '#f4e6cf'; font(120, TITLE, 700); c.fillText(en.call.name[0]!, W / 2, 370);
      font(72, TITLE, 700); c.fillText(en.call.name, W / 2, 540);
      c.fillStyle = '#c9b796'; font(38);
      c.fillText(face === 'incoming' ? en.call.incoming : face === 'ended' ? en.call.ended : clock, W / 2, 606);
      const low = H - 170;
      const round = (x: number, colour: string, turn: number) => {
        c.fillStyle = colour; c.beginPath(); c.arc(x, low, 68, 0, 7); c.fill();
        // A handset: two ends and a curved grip.
        c.save(); c.translate(x, low); c.rotate(turn); c.strokeStyle = c.fillStyle = '#ffffff'; c.lineWidth = 15;
        c.beginPath(); c.arc(0, 26, 42, Math.PI * 1.17, Math.PI * 1.83); c.stroke();
        for (const s of [-1, 1]) { c.beginPath(); c.roundRect(s * 34 - 13, -4, 26, 28, 7); c.fill(); }
        c.restore();
      };
      if (face === 'incoming') { round(140, '#b8432f', 0); round(W - 140, '#3c8a5a', -2.3); }
      if (face === 'talking') round(W / 2, '#b8432f', 0);
    }
    this.texture.needsUpdate = true;
  }

  dispose(): void {
    this.texture.dispose();
    this.object.traverse((child) => { if (child instanceof THREE.Mesh) { child.geometry.dispose(); for (const material of [child.material].flat() as THREE.Material[]) material.dispose(); } });
  }
}
