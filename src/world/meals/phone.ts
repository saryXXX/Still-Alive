import * as THREE from 'three';
import { en } from '../../i18n/en';

export type PhoneFace = 'messages' | 'incoming' | 'talking' | 'ended';
const W = 512, H = 1080;

/** The player's phone in the hand, with a screen that is drawn while it is used. */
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
    const shape = new THREE.Shape(), w = 0.0355, h = 0.0735, r = 0.009;
    shape.moveTo(-w + r, -h).lineTo(w - r, -h).quadraticCurveTo(w, -h, w, -h + r).lineTo(w, h - r).quadraticCurveTo(w, h, w - r, h).lineTo(-w + r, h).quadraticCurveTo(-w, h, -w, h - r).lineTo(-w, -h + r).quadraticCurveTo(-w, -h, -w + r, -h);
    const body = new THREE.ExtrudeGeometry(shape, { depth: 0.0056, bevelSize: 0.0012, bevelThickness: 0.0012, bevelSegments: 4, curveSegments: 10 }).translate(0, 0, -0.0028);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.0665, 0.1405), new THREE.MeshBasicMaterial({ map: this.texture, toneMapped: false }));
    screen.position.z = 0.0042;
    this.object.add(new THREE.Mesh(body, new THREE.MeshPhysicalMaterial({ color: '#15171b', roughness: 0.25, metalness: 0.35, clearcoat: 0.6 })), screen);
    this.show('messages', 0, 0);
  }

  show(face: PhoneFace, seconds: number, unread: number): void {
    const clock = `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
    const key = `${face} ${face === 'talking' ? clock : unread}`;
    if (key === this.shown) return;
    this.shown = key;
    const c = this.canvas.getContext('2d')!;
    const font = (size: number) => { c.font = `600 ${size}px Bahnschrift, "Arial Narrow", sans-serif`; };
    const back = c.createLinearGradient(0, 0, 0, H);
    back.addColorStop(0, '#22394a'); back.addColorStop(1, '#0e1720');
    c.fillStyle = back; c.fillRect(0, 0, W, H);
    c.textAlign = 'center';
    if (face === 'messages') {
      c.textAlign = 'left'; c.fillStyle = '#edf1f2'; font(58);
      c.fillText(en.phone.title, 40, 130);
      for (let i = 0; i < 5; i++) {
        c.fillStyle = i === 1 ? '#7a3728' : i < unread ? '#3a5162' : '#26333e';
        c.beginPath(); c.roundRect(32, 180 + i * 165, W - 64, 145, 24); c.fill();
        c.fillStyle = 'rgb(237 241 242 / 0.75)';
        c.fillRect(60, 212 + i * 165, 150, 15); c.fillRect(60, 250 + i * 165, 380, 11); c.fillRect(60, 278 + i * 165, 320 - i * 22, 11);
      }
    } else {
      c.fillStyle = '#4a6a7d'; c.beginPath(); c.arc(W / 2, 330, 105, 0, 7); c.fill();
      c.fillStyle = '#edf1f2'; font(120); c.fillText(en.call.name[0]!, W / 2, 373);
      font(76); c.fillText(en.call.name, W / 2, 540);
      c.fillStyle = 'rgb(237 241 242 / 0.72)'; font(42);
      c.fillText(face === 'incoming' ? en.call.incoming : face === 'ended' ? en.call.ended : clock, W / 2, 610);
      const round = (x: number, colour: string, turn: number) => {
        c.fillStyle = colour; c.beginPath(); c.arc(x, 880, 68, 0, 7); c.fill();
        // A handset: two ends and a curved grip.
        c.save(); c.translate(x, 880); c.rotate(turn); c.strokeStyle = c.fillStyle = '#ffffff'; c.lineWidth = 15;
        c.beginPath(); c.arc(0, 26, 42, Math.PI * 1.17, Math.PI * 1.83); c.stroke();
        for (const s of [-1, 1]) { c.beginPath(); c.roundRect(s * 34 - 13, -4, 26, 28, 7); c.fill(); }
        c.restore();
      };
      if (face === 'incoming') { round(130, '#b8432f', 0); round(W - 130, '#3c8a5a', -2.3); }
      if (face === 'talking') round(W / 2, '#b8432f', 0);
    }
    this.texture.needsUpdate = true;
  }

  dispose(): void { this.texture.dispose(); }
}
