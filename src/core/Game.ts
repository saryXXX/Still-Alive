import * as THREE from 'three';
import { DEFAULT_LEVEL, choicesFor, type Choices, type DifficultyProfile } from '../balance/difficulty';
import { Input } from '../player/Input';
import { NO_INPUT } from '../player/PlayerController';
import { en } from '../i18n/en';
import { el, type Screen } from '../ui/dom';
import { newGameScreen } from '../ui/NewGameScreen';
import { RunScreen, noteScreen, pauseScreen } from '../ui/RunScreen';
import { loadSettings } from '../ui/settings';
import { titleScreen } from '../ui/TitleScreen';
import { createMaterials, createRoomLight, loadLibrary, type Library, type Materials } from '../world/apartment/materials';
import { APARTMENT_ORIGIN } from '../world/apartment/Apartment';
import { CityBackdrop } from '../world/CityBackdrop';
import { dayLightAt } from '../world/dayLight';
import { AdaptiveResolution } from './AdaptiveResolution';
import { GameLoop } from './GameLoop';
import { Run } from './Run';

// Film-like curve, with deeper shadows and slightly richer colour than the built-in one.
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(
  'vec3 CustomToneMapping( vec3 color ) { return color; }',
  `vec3 CustomToneMapping( vec3 color ) {
    color = pow(AgXToneMapping(color), vec3(1.24)) * 1.2;
    return saturate(mix(vec3(dot(color, vec3(0.2126, 0.7152, 0.0722))), color, 1.16));
  }`);

const TITLE_HOUR = 5.35;
/** Share of city windows still lit during a run. */
const CITY_POWER = 0.2;
const CITY_GAIN = 1.65;

/** Connects the loop, the current run, the 3D view and the screens. */
export class Game {
  run: Run | null = null;
  paused = false;
  readonly renderer: THREE.WebGLRenderer;
  readonly input: Input;
  readonly eyes = new THREE.PerspectiveCamera(70, 1, 0.04, 900);
  private readonly settings = loadSettings();
  private readonly backdrop = new CityBackdrop();
  private readonly loop = new GameLoop((step) => this.update(step), (seconds) => this.render(seconds));
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  private readonly roomLight = createRoomLight(new THREE.Vector3(...APARTMENT_ORIGIN));
  private materials: Materials | null = null;
  private readonly library = loadLibrary();
  private waiting: THREE.Texture[] = [];
  private loading = false;
  private readonly resolution = new AdaptiveResolution();
  private screen: Screen | null = null;
  private runView: RunScreen | null = null;
  private reading = false;
  private lastChoices: Choices = choicesFor(DEFAULT_LEVEL);
  /** Seconds on the title screen. Windows across the city slowly go dark. */
  private titleSeconds = 0;
  private pausedAt = 0;
  private stride = 0;
  private sway = 0;
  private readonly before = new THREE.Vector3();
  private readonly now = new THREE.Vector3();
  private blend = 0;

  constructor(canvas: HTMLCanvasElement, private readonly ui: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.toneMapping = THREE.CustomToneMapping;
    this.renderer.toneMappingExposure = 1.55;
    this.eyes.rotation.order = 'YXZ';
    this.input = new Input(ui);
    this.input.onUse = () => this.use();
    this.input.onLockChange = (locked) => {
      // Releasing the mouse with Esc means the player wants out.
      if (!locked && this.run && !this.paused && this.input.active) this.pause();
    };
    void this.library.then((library) => this.prepare(library));
    this.resize();
    addEventListener('resize', () => this.resize());
    addEventListener('keydown', (event) => {
      if (event.repeat) return;
      if (this.reading && event.code === 'KeyE') this.closeNote();
      // One Esc can both release the mouse and arrive as a key. It must not undo its own pause.
      else if (event.key === 'Escape' && performance.now() - this.pausedAt > 300) this.screen?.onEscape?.();
    });
    // Time must not pass while the player cannot see the game.
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.run && !this.paused && !this.loading) this.pause(); });
  }

  start(): void {
    this.showTitle();
    this.loop.start();
  }

  private show(screen: Screen): void {
    this.screen = screen;
    this.ui.replaceChildren(screen.element);
    screen.focus?.focus({ preventScroll: true });
  }

  private showTitle(): void {
    this.input.active = false;
    this.input.release();
    if (this.run) {
      this.backdrop.scene.remove(this.run.apartment.root);
      this.run.dispose();
    }
    this.run = null;
    this.runView = null;
    this.reading = false;
    this.paused = false;
    this.titleSeconds = 0;
    this.show(titleScreen(() => this.showNewGame()));
  }

  private showNewGame(): void {
    this.show(newGameScreen({
      initial: this.lastChoices,
      development: import.meta.env.DEV,
      onBack: () => this.showTitle(),
      onBegin: (profile) => { void this.begin(profile); },
    }));
  }

  private async begin(profile: DifficultyProfile): Promise<void> {
    if (this.loading) return;
    this.loading = true;
    this.lastChoices = { ...profile.choices };
    // Asked for now, because browsers only allow it right after a click or key press.
    this.input.lock();
    this.show({ element: el('main', { className: 'screen loading-screen', role: 'status' }, el('p', {}, en.loading)) });
    const library = await this.library;
    // Lets the browser draw the loading text before the heavy work.
    await new Promise((resolve) => setTimeout(resolve, 60));
    this.prepare(library);
    if (!this.materials) return;
    this.run = new Run(profile, this.materials, this.roomLight);
    this.backdrop.scene.add(this.run.apartment.root);
    this.input.reset(0);
    this.now.set(...this.run.eye);
    this.before.copy(this.now);
    this.stride = this.sway = 0;
    this.runView = new RunScreen(this.run, () => this.pause());
    const day = dayLightAt(this.run.clock.hours);
    this.backdrop.relight(day, CITY_POWER, CITY_GAIN);
    this.run.apartment.relight(day, this.run.clock.label);
    await this.renderer.compileAsync(this.backdrop.scene, this.eyes);
    this.loading = false;
    this.resume();
  }

  /** Builds the shared materials once, and lines up their textures for the graphics card. */
  private prepare(library: Library): void {
    if (this.materials) return;
    this.materials = createMaterials(this.roomLight, library);
    this.backdrop.addFixtures(library.models);
    const all = [...Object.values(library.models).flat().map((part) => part.material), ...Object.values(this.materials)]
      .filter((material) => material instanceof THREE.MeshStandardMaterial);
    this.waiting = [...new Set(all.flatMap((m) => [m.map, m.normalMap, m.roughnessMap]))].filter((texture) => texture !== null);
  }

  /** Sends one texture per frame while the title shows, so starting a run is quick. */
  private warmUp(): void {
    const next = this.waiting.pop();
    if (next) this.renderer.initTexture(next);
  }

  private pause(): void {
    this.input.active = false;
    this.paused = true;
    this.reading = false;
    this.pausedAt = performance.now();
    this.input.release();
    this.show(pauseScreen(this.settings, () => this.resume(), () => this.showTitle()));
  }

  private resume(): void {
    this.paused = false;
    this.input.sensitivity = this.settings.sensitivity;
    if (this.runView) this.show(this.runView);
    this.input.active = true;
    if (!this.input.locked) this.input.lock();
  }

  private use(): void {
    const result = this.run?.use();
    if (!result) return;
    if ('say' in result) return this.runView?.say(result.say);
    this.input.active = false;
    this.input.release();
    // Set on the next tick, so the key press that opened the note does not close it.
    setTimeout(() => { this.reading = true; });
    this.show(noteScreen(result.note, () => this.closeNote()));
  }

  private closeNote(): void {
    this.reading = false;
    setTimeout(() => { if (this.run && !this.paused) this.resume(); });
  }

  private update(step: number): void {
    const { run, input } = this;
    if (!run) { this.titleSeconds += step; return; }
    if (this.paused || this.loading) return;
    this.before.copy(this.now);
    run.update(step, input.active ? input.move : NO_INPUT, input.yaw, input.pitch);
    this.now.set(...run.eye);
    this.blend = 0;
    // A step is about 75 cm, longer when running.
    const speed = run.player.speed;
    this.stride += (speed * step * Math.PI) / (0.62 + speed * 0.1);
    this.sway += ((this.reducedMotion.matches ? 0 : Math.min(speed / 3.9, 1)) - this.sway) * (1 - Math.exp(-9 * step));
  }

  private render(seconds: number): void {
    const { run, backdrop, renderer, eyes } = this;
    if (this.loading) return;
    if (!run) {
      backdrop.relight(dayLightAt(TITLE_HOUR), 0.08 + 0.3 * Math.exp(-this.titleSeconds / 45));
      backdrop.drift(this.reducedMotion.matches ? 0 : seconds);
      backdrop.follow(backdrop.camera, seconds);
      this.warmUp();
      renderer.render(backdrop.scene, backdrop.camera);
      return;
    }
    if (!this.paused && this.resolution.frame(seconds)) this.resize();
    run.apartment.refreshShadows();
    this.runView?.refresh(this.paused ? 0 : seconds, this.input.locked);
    const day = dayLightAt(run.clock.hours);
    backdrop.relight(day, CITY_POWER, CITY_GAIN);
    run.apartment.relight(day, run.clock.label);

    // Between two simulation steps, draw the point in between.
    if (!this.paused) this.blend = this.loop.between;
    eyes.position.lerpVectors(this.before, this.now, this.blend);
    eyes.position.y += Math.sin(this.stride * 2) * 0.016 * this.sway;
    const side = Math.sin(this.stride) * 0.012 * this.sway;
    eyes.position.x += Math.cos(this.input.yaw) * side;
    eyes.position.z -= Math.sin(this.input.yaw) * side;
    eyes.rotation.set(this.input.pitch, this.input.yaw, 0);
    backdrop.follow(eyes, seconds);
    renderer.render(backdrop.scene, eyes);
  }

  private resize(): void {
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2) * this.resolution.scale);
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.backdrop.resize(innerWidth / innerHeight);
    this.eyes.aspect = innerWidth / innerHeight;
    this.eyes.updateProjectionMatrix();
  }
}
