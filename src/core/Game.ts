import { COOKING, GLASS, recipeOf } from '../balance/cooking';
import { fareOf } from '../world/items/pot';
import { CAMP, FIREWOOD } from '../world/items/campfire';
import { bookScreen } from '../ui/BookScreen';
import { cookScreen, type CookView } from '../ui/CookScreen';
import type { Heat, Order } from './Kitchen';
import { Flames, flicker } from '../world/flames';
import { candleHeight } from '../world/items/candle';
import { BlockStream } from '../stream/BlockStream';
import { CUTTING } from '../balance/barrier';
import { strandAt } from '../world/district/barrier';
import { GAP } from '../world/district/layout';
import { clipAt } from '../world/meals/clip';
import { Warmer } from '../world/warm';
import { Crowd } from '../people/Crowd';
import { OwnBody, STANDING } from '../people/OwnBody';
import { Figure } from '../ui/Figure';
import { GLOVES, JACKET, makeSleeve } from '../world/meals/Hand';
import { TORCH } from '../world/torch';

import * as THREE from 'three';
import { DEFAULT_LEVEL, canLower, choicesFor, type Choices, type DifficultyProfile } from '../balance/difficulty';
import { Input } from '../player/Input';
import { NO_INPUT } from '../player/PlayerController';
import { en } from '../i18n/en';
import { el, type Screen } from '../ui/dom';
import type { MealRefusal, Refusal } from '../inventory/Belongings';
import { SLEEP } from '../balance/needs';
import { MINUTES_PER_DAY } from './GameClock';
import { ITEMS, ITEM_KINDS, type ItemKind } from '../balance/items';
import { BENCH, BENCH_SPOT, RECIPES, WORK_SCREEN, type RecipeId } from '../balance/crafting';
import type { Ghost } from '../world/items/Ghost';
import { isPerformed, type Folding, type HandAt, type Performed } from '../world/items/folding';
import { craftScreen, type CraftView } from '../ui/CraftScreen';
import { inventoryScreen, type InventoryView } from '../ui/InventoryScreen';
import { MealView } from '../world/meals/MealView';
import { Physics } from '../physics/Physics';
import { loadShapes } from '../world/meals/shapes';
import { HandShape, loadHand, makeSkin } from '../world/meals/Hand';
import { ItemIcons } from '../ui/ItemIcons';
import { newGameScreen } from '../ui/NewGameScreen';
import { AudioManager, NEWS_VOICES } from '../audio/AudioManager';
import { LoadingScreen } from '../ui/LoadingScreen';
import { FILES } from './download';
import { MenuAmbience } from '../audio/MenuAmbience';
import { soundScreen } from '../ui/SoundPanel';
import { NewsSound } from '../audio/NewsSound';
import { NEWS_SECONDS, newsAt } from '../story/news';
import { NewsScreen } from '../ui/NewsScreen';
import { FOOTAGE_FILES, NewsFootage, fetchFootage } from '../world/news/NewsFootage';
import { Soundscape } from '../audio/Soundscape';
import { phoneScreen, type PhoneView } from '../ui/PhoneScreen';
import { WEAPONS } from '../balance/weapons';
import { GARAGE_BENCH } from './Workshop';
import { type Forced, type Grip, type Interactable, isForced, type Wire, Tap, type UseResult, type Workbench } from '../world/apartment/interactables';
import { infoOf, type Stack } from '../inventory/Store';
import { ItemThing } from '../world/items/ItemViews';
import { GAIT } from '../balance/movement';
import { BEDSIDE, OPENING_SECONDS, eyelids, openingPose } from './Opening';
import { browserFiles } from '../save/browserFiles';
import { SaveError, type RunState } from '../save/RunState';
import { SaveBook, type Entry, type Slot } from '../save/SaveBook';
import { brokenSaveScreen, deathScreen, loadScreen } from '../ui/SavesScreen';
import { darkScreen, sleepScreen } from '../ui/SleepScreen';
import { RunScreen, noteScreen, pauseScreen } from '../ui/RunScreen';
import { loadSettings } from '../ui/settings';
import { creditsScreen } from '../ui/CreditsScreen';
import { titleScreen } from '../ui/TitleScreen';
import { DISTRICT_FILES } from '../world/apartment/models';
import { about, districtAt, isOpen } from '../geo/places';
import { createMaterials, createRoomLight, loadLibrary, type Library, type Materials } from '../world/apartment/materials';
import { APARTMENT_ORIGIN, ARRIVAL } from '../world/apartment/Apartment';
import { CityBackdrop } from '../world/CityBackdrop';
import { asEquinox, dayLightAt, throughWeather, type DayLight } from '../world/dayLight';
import { Airborne } from '../world/airborne';
import { Flashes, Precipitation } from '../world/Precipitation';
import { daylightAt } from './Weather';
import { MENU_LIGHT, MenuRoom } from '../world/MenuRoom';
import { AdaptiveResolution } from './AdaptiveResolution';
import { below, chipName, levelFor, QUALITY, type QualityLevel } from './quality';
import { beamAt, SunShadows } from '../world/sun';
import { drawWorld, markSolid } from '../world/solid';
import { beamsIn, blurFor, Finish, gradeFor } from '../world/finish';
import { GameLoop } from './GameLoop';
import { Run, type NoFire, type NoSpot, type Waking } from './Run';
import type { Site } from '../world/apartment/Site';
import type { Job, WorkEnd } from './Workshop';
import type { Vec3 } from '../physics/Physics';
import type { Cause } from '../player/Needs';

// Film-like curve, with deeper shadows and slightly richer colour than the built-in one.
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(
  'vec3 CustomToneMapping( vec3 color ) { return color; }',
  `vec3 CustomToneMapping( vec3 color ) {
    color = pow(AgXToneMapping(color), vec3(1.24)) * 1.2;
    return saturate(mix(vec3(dot(color, vec3(0.2126, 0.7152, 0.0722))), color, 1.16));
  }`);

/** Everything the rooms need, and nothing that can come later. */
const ROOM_FILES = Object.keys(FILES).filter((file) => file.startsWith('world/') && !DISTRICT_FILES.includes(file));
const NEWS_FILES = [...FOOTAGE_FILES, ...ROOM_FILES.filter((file) => file.startsWith('world/city_')), ...NEWS_VOICES];
/** Share of city windows still lit during a run. */
const CITY_POWER = 0.2;
const CITY_GAIN = 1.65;

/** Connects the loop, the current run, the 3D view and the screens. */
export class Game {
  run: Run | null = null;
  paused = false;
  readonly renderer: THREE.WebGLRenderer;
  readonly input: Input;
  readonly eyes = new THREE.PerspectiveCamera(70, 1, 0.07, 900);
  private readonly settings = loadSettings();
  private readonly backdrop = new CityBackdrop();
  private readonly menuRoom = new MenuRoom();
  private readonly loop = new GameLoop((step) => this.update(step), (seconds) => this.render(seconds));
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  private readonly roomLight = createRoomLight(new THREE.Vector3(...APARTMENT_ORIGIN));
  private materials: Materials | null = null;
  private readonly audio = new AudioManager();
  /** The news and the city come first, so the story can begin while the apartment is still on its way. */
  private readonly broadcast = Promise.all([this.backdrop.ready, this.audio.fetchRecordings(true)]);
  /** People and cars for the news. Without them it is shown all the same. */
  private readonly footage = this.broadcast.then(fetchFootage).then(() => {}, console.error);
  private readonly library = this.broadcast.then(loadLibrary);
  private readonly physics = this.broadcast.then(() => Physics.load());
  /** Sculpted in the background while the title is on screen. */
  private readonly shapes = loadShapes();
  private readonly hand = this.broadcast.then(loadHand);
  private waiting: THREE.Texture[] = [];
  private loading = false;
  /** Why the streets could not be loaded. Told when the player steps out, because the flat does not need them. */
  private missing: unknown = null;
  private readonly resolution = new AdaptiveResolution();
  /** Name of the graphics chip, or nothing when the browser keeps it to itself. */
  private readonly chip: string;
  /** What this computer can do. Goes down when even the smallest picture comes too slowly. */
  private able: QualityLevel;
  private readonly sunShadows = new SunShadows();
  private readonly sunlit = new THREE.Vector3();
  private finish: Finish | null = null;
  private get level(): QualityLevel { return this.settings.quality === 'auto' ? this.able : this.settings.quality; }
  private screen: Screen | null = null;
  private runView: RunScreen | null = null;
  /** Closes the note or inventory on screen. Game time keeps running behind it. */
  private overlay: { keys: readonly string[]; close: () => void } | null = null;
  private bag: InventoryView | null = null;
  /** The messages, lying on the glass of the phone in the hand. */
  private phoneFace: PhoneView | null = null;
  /** The storm around the menus. Its lightning lights the window. */
  private readonly storm = new MenuAmbience(this.audio, { onLightning: (strength) => { if (!this.reducedMotion.matches) this.menuRoom.flash(strength); } });
  private stormAt = 0;
  private sounds: Soundscape | null = null;
  private heardCough = false;
  /** The broadcast of the night before, while it is shown. */
  private news: { seconds: number; /** Real time of the last picture, in milliseconds. */ at: number; sound: NewsSound; footage: NewsFootage; screen: NewsScreen; done: () => void } | null = null;
  /** Seconds since the player began to wake up, while the opening plays. */
  private opening: { seconds: number; lids: [HTMLElement, HTMLElement] } | null = null;
  /** The sleep question or the dark screen, whose clock has to keep up. */
  private night: { element: HTMLElement; onEscape?: () => void; refresh(): void } | null = null;
  /** What the city lost while the player slept. */
  private readonly saves = new SaveBook(browserFiles());
  /** An hour passed and the difficulty saves by itself. Written between two steps, never in the middle of one. */
  private saveDue = false;
  private lostInSleep: 'power' | 'water' | null = null;
  private readonly icons: ItemIcons;
  private meal: MealView | null = null;
  private falling: Precipitation | null = null;
  private airborne: Airborne | null = null;
  private warmer: Warmer | null = null;
  /** Brings in the street behind the barrier. */
  private beyond: BlockStream | null = null;
  private readonly flashes = new Flashes();
  private flash = 0;
  private cityPower = CITY_POWER;
  private lastChoices: Choices = choicesFor(DEFAULT_LEVEL);
  /** Seconds on the title screen. Windows across the city slowly go dark. */
  private titleSeconds = 0;
  private pausedAt = 0;
  /** 1 when the head moves with every step, 0 when it stays level. */
  private get movement(): number { return this.reducedMotion.matches || !this.settings.headMovement ? 0 : 1; }
  private crowd: Crowd | null = null;
  private body: OwnBody | null = null;
  private figure: Figure | null = null;
  private readonly before = new THREE.Vector3();
  /** The eyes without the movement of the steps. */
  private readonly standing = new THREE.Vector3();
  private readonly now = new THREE.Vector3();
  private blend = 0;

  constructor(canvas: HTMLCanvasElement, private readonly ui: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.toneMapping = THREE.CustomToneMapping;
    this.renderer.toneMappingExposure = 1.55;
    const gl = this.renderer.getContext(), names = gl.getExtension('WEBGL_debug_renderer_info');
    this.chip = chipName(String(gl.getParameter(names ? names.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? ''));
    this.able = levelFor(this.chip);
    this.eyes.rotation.order = 'YXZ';
    this.input = new Input(ui);
    this.icons = new ItemIcons(this.renderer, this.roomLight);
    this.input.onUse = () => { if (this.placing) this.buildHere(); else this.use(); };
    this.input.onClick = () => { if (this.placing) this.buildHere(); else this.click(); };
    this.input.onBag = () => { if (this.labour) return; this.stopPlacing(); this.openBag(); };
    this.input.onPhone = () => { if (this.labour) return; this.stopPlacing(); this.usePhone(); };
    this.input.onGauges = () => this.runView?.toggleGauges();
    this.input.onBelt = (place) => { if (!this.placing) this.takeTool(() => this.run!.belongings.hold(place)); };
    this.input.onNextTool = (step) => { if (this.placing) this.turnPlaced(step); else this.takeTool(() => this.run!.belongings.holdNext(step)); };
    this.input.onTurn = () => this.turnPlaced(1);
    this.input.onFill = () => {
      if (this.placing) return;
      if (this.run?.canFill) this.fill(); else this.useCandle();
    };
    this.input.onSetDown = () => { if (!this.placing) this.setDown(); };
    this.input.onPack = () => { if (this.labour) { this.run?.workshop.stop(); this.run?.kitchen.stop(); } else if (!this.placing) this.packHere(); };
    this.input.onCraft = () => { if (this.labour) return; this.stopPlacing(); this.openCraft(); };
    this.input.onLockChange = (locked) => {
      // Releasing the mouse with Esc means the player wants out.
      if (!locked && this.run && !this.paused && this.input.active) this.pause();
    };
    // A failure is shown when a run starts, see `begin`.
    this.library.then((library) => this.prepare(library)).catch(console.error);
    // Reported when the player starts; until then it only must not count as unhandled.
    for (const file of [this.shapes, this.hand, this.physics]) file.catch(() => {});
    // The other recordings are heard much later.
    Promise.all([this.library, this.hand, this.physics]).then(() => this.audio.fetchRecordings(false), () => {});
    this.audio.mix(this.settings.levels);
    for (const act of ['pointerdown', 'keydown'] as const) addEventListener(act, () => this.audio.wake(), { capture: true });
    this.draw();
    addEventListener('resize', () => this.resize());
    addEventListener('keydown', (event) => {
      if (event.repeat) return;
      if (this.news && ['KeyE', 'Space', 'Enter', 'Escape'].includes(event.code)) {
        event.preventDefault();
        this.endNews();
      }
      else if (this.opening && ['KeyE', 'Space', 'Enter', 'Escape'].includes(event.code)) {
        event.preventDefault();
        this.getUp();
      }
      else if (this.overlay?.keys.includes(event.code)) {
        event.preventDefault();
        this.overlay.close();
      }
      // One Esc can both release the mouse and arrive as a key. It must not undo its own pause.
      else if (event.key === 'Escape' && performance.now() - this.pausedAt > 300) this.screen?.onEscape?.();
    });
    // Time must not pass while the player cannot see the game.
    document.addEventListener('visibilitychange', () => {
      if (this.news) { if (document.hidden) this.news.sound.pause(); return; }
      if (document.hidden && this.run && !this.paused && !this.loading) this.pause();
    });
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
    this.leaveRun();
    this.titleSeconds = 0;
    this.show(titleScreen({
      onNewGame: () => this.showNewGame(),
      entries: this.saves.entries(),
      onContinue: (entry) => this.load(entry),
      onLoad: (entries) => this.showSaves(entries),
      onSound: () => this.show(soundScreen(this.settings, () => this.audio.mix(this.settings.levels), () => this.showTitle())),
      onCredits: () => this.show(creditsScreen(() => this.showTitle())),
    }));
  }

  private showSaves(entries: Entry[]): void {
    this.show(loadScreen(entries, (entry) => this.load(entry), (entry) => this.saves.remove(entry), () => this.showTitle()));
  }

  /** Takes the current run off the stage. Its saves stay. */
  private leaveRun(): void {
    this.stopPlacing();
    this.endLabour();
    this.labour = null;
    this.closeNews();
    this.sounds?.dispose();
    this.sounds = null;
    this.opening = null;
    this.audio.hush(1);
    this.input.active = false;
    this.input.release();
    if (this.run) {
      this.crowd?.dispose();
      this.body?.dispose();
      this.figure?.dispose();
      this.body = this.figure = null;
      this.crowd = null;
      this.beyond?.dispose();
      this.beyond = null;
      this.cut = null;
      this.backdrop.scene.remove(this.run.apartment.root, this.run.district.root);
      this.backdrop.open(false);
      SunShadows.rest();
      this.roomLight.uAway.value.w = 0;
      this.meal?.dispose();
      if (this.falling) this.backdrop.scene.remove(this.falling.root);
      this.falling?.dispose();
      if (this.airborne) this.backdrop.scene.remove(this.airborne.root);
      if (this.flames) this.backdrop.scene.remove(this.flames.root);
      this.flames?.dispose();
      this.flames = this.toLight = null;
      this.airborne?.dispose();
      this.airborne = null;
      this.warmer = null;
      this.backdrop.weather(null);
      this.run.dispose();
    }
    this.falling = null;
    this.meal = null;
    this.run = null;
    this.runView = null;
    this.lostInSleep = null;
    this.filling = null;
    this.clearOverlay();
    this.saveDue = false;
    this.paused = false;
  }

  private showNewGame(): void {
    this.show(newGameScreen({
      initial: this.lastChoices,
      development: import.meta.env.DEV,
      onBack: () => this.showTitle(),
      onBegin: (profile) => this.begin(profile),
    }));
  }

  private begin(profile: DifficultyProfile): void {
    this.lastChoices = { ...profile.choices };
    void this.launch(async (materials) => {
      const run = new Run(profile, materials, this.roomLight, Math.floor(Math.random() * 2 ** 32));
      // For trying out later days: /?day=60. Development only.
      const day = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get('day')) : 0;
      if (day > 1) run.clock.advanceMinutes((day - 1) * MINUTES_PER_DAY);
      run.startedAt = run.clock.totalMinutes;
      const [x, y, z] = BEDSIDE.at;
      run.player.stand([x + APARTMENT_ORIGIN[0], y + APARTMENT_ORIGIN[1] + 0.02, z + APARTMENT_ORIGIN[2]]);
      this.input.reset(BEDSIDE.yaw, BEDSIDE.pitch);
      return run;
    }, ['current', 'sleep'], true);
  }

  private load(entry: Entry): void { this.continueFrom(() => this.saves.load(entry.id)); }

  private continueFrom(read: () => Promise<RunState>): void {
    void this.launch(async (materials, progress) => {
      const state = await read(), { at } = state.player;
      // Whoever stopped outside must not come back to a street without its pictures.
      if (districtAt([at[0] - APARTMENT_ORIGIN[0], at[1] - APARTMENT_ORIGIN[1], at[2] - APARTMENT_ORIGIN[2]])) {
        await progress.begin('street');
        await (await this.library).district;
        await progress.begin('rooms');
      }
      const run = Run.from(state, materials, this.roomLight);
      const { yaw, pitch, crouch } = state.player;
      this.input.reset(yaw, pitch, crouch);
      return run;
    }, ['current']);
  }

  /** Loads what is needed, puts a run on the stage and saves it into these slots. */
  private async launch(make: (materials: Materials, progress: LoadingScreen) => Promise<Run>, slots: Slot[], wakesUp = false): Promise<void> {
    if (this.loading) return;
    try { await this.stage(make, slots, wakesUp); } catch (error) {
      this.loading = false;
      this.leaveRun();
      if (error instanceof SaveError) this.show(brokenSaveScreen(error.reason, error.message, () => this.showTitle()));
      else this.showFailure(error);
    }
  }

  private async stage(make: (materials: Materials, progress: LoadingScreen) => Promise<Run>, slots: Slot[], wakesUp: boolean): Promise<void> {
    this.loading = true;
    this.storm.leave();
    // Asked for now, because browsers only allow it right after a click or key press.
    this.input.lock();
    if (wakesUp) await this.watchNews();
    const progress = new LoadingScreen('rooms', ROOM_FILES);
    this.show(progress);
    try { await this.build(progress, make); } finally { progress.close(); }
    this.loading = false;
    if (wakesUp) this.wakeFirst(); else this.resume();
    void this.save(...slots);
  }

  private async build(progress: LoadingScreen, make: (materials: Materials, progress: LoadingScreen) => Promise<Run>): Promise<void> {
    const [library, shapes, hand] = await Promise.all([this.library, this.shapes, this.hand, this.physics]);
    await progress.begin('rooms');
    this.prepare(library);
    if (this.run) this.leaveRun();
    this.run = await make(this.materials!, progress);
    this.run.apartment.items.prepare();
    this.menuRoom.rest();
    // Explores the district now, not during the first moments of play.
    this.run.people.prepare();
    this.crowd = new Crowd(this.run);
    this.body = new OwnBody(this.run, this.roomLight);
    this.backdrop.scene.add(this.run.apartment.root, this.run.district.root, this.crowd.root, this.body.root);
    markSolid(this.run.apartment.root);
    markSolid(this.run.district.root);
    this.backdrop.open(true);
    const near = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get('near')) : 0, { street } = this.run.district;
    this.beyond = new BlockStream(this.run.district, this.backdrop, this.run.seed, (west, north) => street.groundBeyond(west, north), near ? { near, keep: near / 4 } : {});
    // Whoever stopped in the street must not come back to one without its ground.
    if (about(this.run.here)?.overlooks) { const { x, z } = this.run.player.position; await this.beyond.settle(x, z); }
    this.now.set(...this.run.eye);
    this.before.copy(this.now);
    this.runView = new RunScreen(this.run, this.settings, () => this.pause(), (kind) => this.icon(kind));
    const day = this.daylight(this.run);
    const falling = this.falling = new Precipitation(this.run.district.outdoors, this.run.district.lamps);
    this.backdrop.scene.add(falling.root);
    this.airborne = new Airborne(this.run.district.outdoors, this.run.district.lamps, [this.run.district.block, this.run.district.avenue, this.run.district.park].map(({ light }) => light));
    this.backdrop.scene.add(this.airborne.root);
    this.flames = new Flames();
    this.backdrop.scene.add(this.flames.root);
    this.cityPower = this.run.utilities.power ? CITY_POWER : 0;
    this.backdrop.relight(day, this.cityPower, CITY_GAIN);
    this.run.apartment.relight(day, this.run.clock.label);
    this.run.district.brighten(CITY_GAIN);
    this.run.district.relight(day);
    const { runView, run } = this;
    run.bus.on('weather:lightning', ({ near }) => { if (!this.reducedMotion.matches) this.flashes.strike(near); });
    run.bus.on('step', ({ fall }) => {
      if (!isOpen(run.here) || run.sky.cover < 0.25) return;
      const { x, y, z } = run.player.position;
      falling.print(x, y, z, this.input.yaw, fall.foot);
    });
    run.bus.on('city:cut', ({ what }) => { if (run.sleeping) this.lostInSleep = what; else runView.say(en.cuts[what]); });
    run.bus.on('player:need', ({ need, state }) => {
      const text = en.needs[need][state];
      if (text && !run.sleeping) runView.say(text);
    });
    const pick = (texts: readonly string[]) => texts[Math.floor(Math.random() * texts.length)]!;
    run.bus.on('player:sign', ({ sign }) => {
      if (run.sleeping) return;
      const advice = run.difficulty.values.symptomNoise === 0 ? ` ${en.signAdvice[Math.min(2, Math.floor(run.illness.felt))]}` : '';
      runView.say(pick(en.feelings[sign]) + advice);
    });
    let quietUntil = 0;
    run.bus.on('person:cough', ({ at }) => {
      const near = run.placeAt(at) === run.here && Math.hypot(...run.at.map((v, i) => v - at[i]!)) < 5, now = performance.now();
      if (!near || now < quietUntil) return;
      quietUntil = now + 90_000;
      runView.say(en.people.cough);
    });
    run.bus.on('air:stale', () => { if (!run.sleeping) runView.say(pick(en.stale)); });
    run.bus.on('weather:turn', ({ name }) => { if (!run.sleeping) runView.say(en.weather.turns[name]); });
    run.bus.on('weather:signs', ({ name }) => { if (!run.sleeping && name in en.weather.signs) runView.say(en.weather.signs[name as keyof typeof en.weather.signs]); });
    run.bus.on('torch:empty', () => runView.say(en.torchEmpty));
    run.bus.on('recipe:learned', ({ id, how }) => { if (!run.sleeping) runView.say(en.book.learned[how](en.cook.dishes[id])); });
    run.bus.on('tool:worn', ({ kind }) => runView.say(en.toolWorn(en.items[kind].name)));
    run.bus.on('dish', ({ id, state, on }) => { const [x, y, z] = run.at, [a, b, c] = run.kitchen.heatOf(on)?.at ?? run.kitchen.hob.at; if (!run.sleeping && !this.cook && Math.abs(y - b) < 2 && Math.hypot(x - a, z - c) < 13) runView.say(en.cook.told[state](en.cook.dishes[id])); });
    run.bus.on('flame:out', ({ why }) => { if (run.sleeping) return; runView.say(en.candle.out[why]); if (why !== 'burned') run.bus.emit('sound', { name: 'puff', at: null }); });
    run.bus.on('heat:out', ({ kind, why, at }) => {
      const [x, y, z] = run.at;
      if (run.sleeping || Math.abs(y - at[1]) > 2 || Math.hypot(x - at[0], z - at[2]) > 13) return;
      runView.say(en.hearth.out[kind][why]);
      if (why === 'weather') run.bus.emit('sound', { name: 'puff', at });
    });
    run.bus.on('water:cloudy', () => { if (!run.sleeping) runView.say(en.cloudy.began); });
    run.bus.on('player:upset', () => { if (!run.sleeping) runView.say(en.cloudy.upset); });
    run.bus.on('person:trust', ({ why }) => { if (!run.sleeping) runView.say(en.people.why[why]); });
    run.bus.on('phone:message', () => { if (!run.sleeping) runView.say(en.newMessage); });
    this.heardCough = run.clock.totalMinutes > run.startedAt + 240;
    run.bus.on('clock:hour', () => { this.saveDue ||= run.difficulty.values.saving === 'autoOnly'; });
    const { skin, matte: food } = this.materials!;
    const sleeve = makeSleeve(food as THREE.MeshStandardMaterial);
    this.meal = new MealView(this.backdrop.scene, this.run.apartment.items, shapes, { skins: [makeSkin(skin as THREE.MeshStandardMaterial, hand), makeSkin(skin as THREE.MeshStandardMaterial, hand)], food, sleeve }, new HandShape(hand), () => this.reducedMotion.matches);
    this.meal.fit(innerWidth, innerHeight);
    this.meal.onMouthful = (drink) => run.bus.emit('sound', { name: drink ? 'gulp' : 'bite', at: null, gain: 0.5 });
    await progress.begin('light');
    falling.warm(true);
    this.airborne?.warm();
    this.flames.warm(true);
    await this.renderer.compileAsync(this.backdrop.scene, this.eyes);
    falling.warm(false);
    this.flames?.warm(false);
    await progress.begin('hands');
    this.meal.prepare(this.renderer, this.eyes);
    for (const kind of ITEM_KINDS) this.icon(kind);
    // Its pictures and models may still be on their way.
    this.warmer = null;
    library.district.then(() => { if (this.run === run) { this.warmer = new Warmer([run.district.root, ...(this.body ? [this.body.models] : [])], run.district.late.flatMap((rooms) => rooms.roots)); if (this.beyond) this.beyond.warmer = this.warmer; } }, () => {});
    this.sounds = new Soundscape(run, this.audio, {
      onCough: () => { if (!this.heardCough) { this.heardCough = true; runView.say(en.coughing); } },
    });
  }

  /** A warning and three reports, before anyone wakes up. Any key ends them. The apartment goes on loading behind. */
  private async watchNews(): Promise<void> {
    this.leaveRun();
    const progress = new LoadingScreen('news', NEWS_FILES);
    this.show(progress);
    let footage: NewsFootage;
    try {
      await this.broadcast;
      await this.footage;
      await progress.begin('signal');
      // No slow fade out of the haze: the city is in the news at once.
      this.backdrop.follow(this.backdrop.camera, 2);
      footage = new NewsFootage(this.backdrop);
      footage.prepare(this.renderer);
    } finally { progress.close(); }
    await new Promise<void>((resolve) => {
      const screen = new NewsScreen(() => this.endNews());
      this.news = { seconds: 0, at: performance.now(), sound: new NewsSound(this.audio), footage, screen, done: resolve };
      this.loading = false;
      this.show(screen);
    });
    this.loading = true;
  }

  private closeNews(): void {
    this.news?.sound.stop();
    this.news?.footage.dispose();
    this.news = null;
  }

  private endNews(): void {
    if (!this.news) return;
    const { done } = this.news;
    this.closeNews();
    this.loading = true;
    // Asked for now, because browsers only allow it right after a click or key press.
    this.input.lock();
    done();
  }

  /** The first morning: darkness, a phone, a ceiling. Any key gets up at once. */
  private wakeFirst(): void {
    this.paused = false;
    this.input.active = false;
    const lids: [HTMLElement, HTMLElement] = [el('div', { className: 'lid top' }), el('div', { className: 'lid bottom' })];
    this.opening = { seconds: 0, lids };
    this.show({ element: el('main', { className: 'screen opening-screen', onclick: () => this.getUp() }, ...lids, el('p', { className: 'opening-hint' }, en.skipOpening)) });
    if (!this.input.locked) this.input.lock();
  }

  private getUp(): void {
    if (!this.opening) return;
    this.opening = null;
    this.now.set(...this.run!.eye);
    this.before.copy(this.now);
    this.resume();
    // The first thing anyone does is look at what is buzzing.
    this.usePhone();
  }

  /** Loading stopped. Says so and offers a fresh start, which fetches everything again. */
  private showFailure(error: unknown): void {
    console.error(error);
    this.input.release();
    const { title, text, retry } = en.loadFailed;
    const again = el('button', { type: 'button', className: 'button primary', onclick: () => location.reload() }, retry);
    this.show({
      element: el('main', { className: 'screen failed-screen', role: 'alert' }, el('h1', {}, title), el('p', {}, text),
        el('p', { className: 'detail' }, error instanceof Error ? error.message : String(error)), again),
      focus: again,
    });
  }

  /** Builds the shared materials once, and lines up their textures for the graphics card. */
  private prepare(library: Library): void {
    if (this.materials) return;
    library.district.catch((error: unknown) => { this.missing = error; });
    this.materials = createMaterials(this.roomLight, library);
    this.backdrop.addFixtures(library.models);
    library.district.finally(() => this.backdrop.loadSkies()).catch(() => {});
    this.menuRoom.furnish(library.surfaces.wood, library.surfaces.wall);
    const all = [...Object.values(library.models).flat().map((part) => part.material), ...Object.values(this.materials)]
      .filter((material) => material instanceof THREE.MeshStandardMaterial);
    this.waiting = [...new Set(all.flatMap((m) => [m.map, m.normalMap, m.roughnessMap]))].filter((texture) => texture !== null);
  }

  /** Sends one texture per frame while the title or the news shows, so starting a run is quick. */
  private warmUp(): void {
    this.audio.prepare();
    const next = this.waiting.pop();
    if (next) this.renderer.initTexture(next);
  }

  private pause(): void {
    this.opening = null;
    this.sounds?.pause();
    this.audio.hush(0);
    this.input.active = false;
    this.paused = true;
    this.clearOverlay();
    this.pausedAt = performance.now();
    this.input.release();
    // Also covers closing the page: the browser reports it hidden first, and that pauses the game.
    void this.save('current');
    const leave = () => this.showTitle();
    this.show(pauseScreen({
      settings: this.settings,
      onResume: () => this.resume(),
      onVolume: () => this.audio.mix(this.settings.levels),
      picture: { chip: this.chip, automatic: () => this.able, choose: () => { this.resolution.reset(); this.draw(); } },
      onSave: this.run!.difficulty.values.saving === 'anytime' ? () => this.save('manual') : null,
      onLower: canLower(this.run!.difficulty) ? () => this.offerEasier() : null,
      onQuit: async () => {
        const saved = await this.save('current');
        if (saved) leave();
        return saved;
      },
      onLeave: leave,
    }));
  }

  /** The run goes on from exactly here with an easier difficulty. Everything that has happened stays. */
  private offerEasier(): void {
    const { difficulty } = this.run!, back = () => { if (this.run) this.pause(); };
    this.show(newGameScreen({
      initial: { ...difficulty.choices }, development: false, below: difficulty, onBack: back,
      onBegin: ({ choices }) => { void this.lower({ ...choices }); },
    }));
  }
  private async lower(choices: Choices): Promise<void> {
    const { run } = this;
    // The mouse may only be caught right after the click.
    this.input.lock();
    if (!run || !(await this.save('current'))) return;
    try { await this.saves.lower(run.id, choices); } catch (error) { console.error(error); return; }
    if (this.run === run) this.continueFrom(() => this.saves.load(`${run.id}:current`));
  }

  /** Writes this moment. Resolves to false when the browser refused. */
  private async save(...slots: Slot[]): Promise<boolean> {
    const { run, input } = this;
    if (!run || run.needs.died) return false;
    this.saveDue = false;
    const state = run.save({ yaw: input.yaw, pitch: input.pitch, crouch: input.crouching });
    try {
      await this.saves.keep(state, ...slots);
      return true;
    } catch (error) {
      console.error(error);
      this.runView?.say(en.saves.failed);
      return false;
    }
  }

  private resume(): void {
    this.paused = false;
    this.audio.hush(this.run?.sleeping ? 0.12 : 1);
    this.input.sensitivity = this.settings.sensitivity;
    if (this.run?.sleeping) {
      this.goDark();
      return;
    }
    if (this.runView) this.show(this.runView);
    this.input.active = true;
    if (!this.input.locked) this.input.lock();
  }

  /** P: answer, hang up, or take the phone out of the pocket and read. */
  private usePhone(): void {
    const { run, meal } = this;
    if (!run || !meal) return;
    const { call, story } = run;
    if (call.active) return call.hangUp();
    if (meal.busy) return;
    if (!story.state.phone) return this.runView?.say(en.phone.none);
    run.bus.emit('sound', { name: 'cloth', at: null, gain: 0.35 });
    if (call.phase === 'ringing') { call.answer(); meal.takePhone('call'); return; }
    meal.takePhone('look');
    this.phoneFace = phoneScreen(run, () => this.closeOverlay(), (cards) => meal.showPhone('messages', 0, cards));
    this.showOver(this.phoneFace, ['KeyP', 'KeyE']);
  }

  /** Keeps the phone in the hand in step with the call and the message list. */
  private holdPhone(): void {
    const { call } = this.run!, meal = this.meal!;
    if (meal.phoneUse !== 'call') return;
    // The tap comes 1.2 seconds after the hand began to move.
    meal.showPhone(call.phase === 'answering' && call.time < 1.2 ? 'incoming' : call.active ? 'talking' : 'ended', call.phase === 'talking' ? call.time + 0.8 : 0);
    if (!call.active) meal.putAway();
  }

  /** The hands on the edge while the player climbs, as the eyes see it now. */
  private grab(run: Run, seconds: number): void {
    const { eyes, meal } = this, { climbing, position, eyeHeight } = run.player;
    if (!climbing) { this.grabbing = false; return meal?.climb(null, seconds); }
    if (!this.grabbing) { this.grabbing = true; run.bus.emit('sound', { name: 'cloth', at: null, gain: 0.55 }); }
    const { edge, apart, yaw, time } = climbing, back = eyes.quaternion.clone().invert(), aside = [Math.cos(yaw), -Math.sin(yaw)] as const;
    const at = [-apart, apart].map((side) => new THREE.Vector3(edge[0] - position.x + aside[0] * side, edge[1] - position.y - eyeHeight, edge[2] - position.z + aside[1] * side).add(this.now).sub(eyes.position).applyQuaternion(back));
    meal?.climb({ at: [at[0]!, at[1]!], turn: back.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw)), done: time, below: Math.atan2(position.y + eyeHeight - edge[1], Math.max(0.25, Math.hypot(edge[0] - position.x, edge[2] - position.z))) + this.input.pitch }, seconds);
  }
  private grabbing = false;

  private takeTool(change: () => unknown): void {
    const { run, meal } = this;
    if (!run || meal?.busy || run.sleeping) return;
    const before = run.belongings.inHand;
    change();
    const now = run.belongings.inHand;
    if (now === before) return;
    run.bus.emit('sound', { name: 'draw', at: null, gain: 0.5 });
    if (now && ITEMS[now.kind].shines && !now.left) this.runView?.say(en.torchOff);
  }

  /** Puts what is in the hand where the player looks. A candle keeps burning. */
  private setDown(): void {
    const { run, meal } = this;
    if (!run?.belongings.inHand || run.sleeping || this.forcing || run.cutting || meal?.busy) return;
    this.toLight = null;
    if (run.setDown(this.input.yaw, this.input.pitch)) run.bus.emit('sound', { name: 'transfer', at: null, gain: 0.5 });
  }

  /** Lights the candle in view or in the hand, or blows it out. */
  private useCandle(): void {
    const { run } = this, hearth = run?.hearth, candle = run?.candle;
    if (run && hearth) return this.tendFire(hearth);
    if (!run || !candle || run.sleeping || this.tied) return;
    if (!candle.lit) return this.kindle(candle.uid);
    run.belongings.snuff(candle.uid);
    run.bus.emit('sound', { name: 'puff', at: null });
  }

  /** Lights the fire in view, or puts a board on it. */
  private tendFire(stack: Stack): void {
    const { run } = this;
    if (!run || run.sleeping || this.tied || this.meal?.busy || ITEMS[stack.kind].heats !== 'fire') return;
    if (!stack.lit && stack.left) return this.kindle(stack.uid);
    if (run.belongings.feed(stack.uid)) { run.bus.emit('sound', { name: 'putDown', at: null, gain: 0.6 }); return this.runView?.say(en.hearth.fed(stack.left!)); }
    this.runView?.say(run.belongings.amount('planks', []) ? en.hearth.full : en.hearth.noBoards);
  }

  /** A candle in the hand that is lit as soon as the hand is up. */
  private toLight: number | null = null;
  private kindle(uid: number): void {
    const { run, meal } = this, { belongings } = run!, loose = belongings.loose.get(uid);
    if (!belongings.matches) return this.runView?.say(en.candle.noMatches);
    if (!meal || this.reducedMotion.matches) return this.catchFire(uid);
    if (loose) {
      this.eyes.updateMatrixWorld();
      const [x, y, z] = loose.at, [a, b, c] = APARTMENT_ORIGIN;
      this.strikeMatch(uid, this.eyes.worldToLocal(new THREE.Vector3(x + a, y + b + (ITEMS[loose.stack.kind].heats ? 0.12 : candleHeight(loose.stack)), z + c)));
      return;
    }
    if (belongings.inHand?.uid !== uid) {
      const result = belongings.sling(uid), held = belongings.belt.stacks.find(({ kind }) => ITEMS[kind].burns);
      if (typeof result !== 'number' || !held) return this.runView?.say(result === 'noRoom' ? en.candle.noSpot : en.refusals[result as Refusal]);
      if (belongings.heldPlace !== held.x) belongings.hold(held.x);
      uid = held.uid;
    }
    this.toLight = uid;
  }
  private strikeMatch(uid: number, at: THREE.Vector3): void {
    const { run } = this;
    this.meal!.kindle(at, () => run!.bus.emit('sound', { name: 'match', at: null }), () => { if (this.run === run) this.catchFire(uid); });
  }
  private catchFire(uid: number): void {
    const result = this.run!.kindle(uid);
    if (typeof result !== 'string') return;
    const fire = !!ITEMS[this.run!.belongings.find(uid)?.stack.kind ?? 'candle'].heats;
    if (result === 'blownOut') this.run!.bus.emit('sound', { name: 'puff', at: null });
    this.runView?.say(result === 'blownOut' && fire ? en.hearth.tooWet : result === 'noMatches' || result === 'blownOut' ? en.candle[result] : en.refusals[result]);
  }

  /** The candle in the hand, the match, and the light of every flame. */
  private burn(run: Run): void {
    const { meal, eyes } = this, { inHand } = run.belongings, still = this.reducedMotion.matches, time = performance.now() / 1000;
    if (this.toLight !== null) {
      if (inHand?.uid !== this.toLight) this.toLight = null;
      else if (meal!.wick && meal!.aiming > 0.95 && !this.overlay) { const uid = this.toLight; this.toLight = null; this.strikeMatch(uid, meal!.wick); }
    }
    const glow = inHand?.lit ? flicker(0, time, inHand.left!, still) : 0;
    if (inHand && ITEMS[inHand.kind].burns) meal?.candle(inHand.left!, glow, time, still);
    eyes.updateMatrixWorld();
    const wick = glow ? meal?.wick : null, match = meal?.match, at = wick ?? match;
    this.flames?.update(run, eyes.position, time, still, at ? { at: at.applyMatrix4(eyes.matrixWorld), glow: wick ? glow * meal!.aiming : 0.45 } : null);
  }
  private flames: Flames | null = null;

  /** The tool in the hand, the sleeves and gloves, and the beam of the torch. */
  private carry(run: Run): void {
    const { meal, eyes } = this, { belongings } = run, beam = TORCH.uTorchAt.value;
    meal?.carry(belongings.inHand?.kind ?? null);
    const outfit = this.body?.outfit;
    if (outfit) {
      const { sleeves, gloves } = outfit;
      for (const [cover, colour] of [[JACKET, sleeves], [GLOVES, gloves]] as const) if (colour) cover.value.set(colour.r, colour.g, colour.b, 1); else cover.value.w = 0;
    }
    const left = belongings.light, lift = meal?.aiming ?? 0;
    // The last minutes flicker.
    const weak = left > 12 ? 1 : 0.55 + 0.25 * Math.sin(performance.now() * 0.011) * Math.sin(performance.now() * 0.0037);
    beam.w = left && lift > 0.3 ? lift * weak : 0;
    if (!beam.w) return;
    eyes.updateMatrixWorld();
    const at = new THREE.Vector3(0.17, -0.13, -0.42).applyMatrix4(eyes.matrixWorld), to = new THREE.Vector3(-0.15, 0.02, -6).applyMatrix4(eyes.matrixWorld);
    beam.set(at.x, at.y, at.z, beam.w);
    TORCH.uTorchTo.value.copy(to.sub(at).normalize());
  }

  /** The hand goes there first, and things happen when it arrives. */
  private use(): void {
    const { run, meal } = this;
    const focus = run?.focus;
    if (!run || !focus || this.tied) return;
    const { touch } = focus;
    if (focus.verb === en.verbs.pry) { if (isForced(focus)) return this.force(focus); if (meal && !meal.busy) { meal.heave(); return this.act(focus); } }
    if (!touch || !meal || meal.busy || this.reducedMotion.matches) return this.act(focus);
    const kind = focus instanceof ItemThing ? focus.kind : null;
    const reached = meal.reach(touch, run.focusDistance, () => {
      // The player may have opened something or died in between. Looking away does not stop the hand.
      if (this.run !== run || this.overlay || !this.input.active) return null;
      const before = run.belongings.weight;
      this.act(focus);
      return kind && run.belongings.weight > before ? kind : null;
    });
    if (reached) this.runView?.press();
  }

  /** Somebody with a weapon in the hand hits what a blow can break, or the air. Everything else is used, as with E. */
  private click(): void {
    const { run, meal } = this, focus = run?.focus ?? null, tool = run?.belongings.inHand, weapon = tool && WEAPONS[tool.kind];
    if (!run || this.tied || this.filling) return;
    if (!weapon || (focus && !focus.strikes)) return this.use();
    if (run.needs.winded || run.player.climbing) return;
    const lands = () => { if (this.run !== run || this.overlay) return false; const result = run.hit(focus); if (result) this.answer(result); return !!result; };
    if (!meal || this.reducedMotion.matches) { lands(); return; }
    if (meal.strike(weapon.class, lands)) run.bus.emit('sound', { name: 'swing', at: null });
  }

  /** Forces something open: the player braces before it, and it takes the time it takes. */
  private force(boot: Interactable & Forced): void {
    const { run, meal } = this;
    if (!run || meal?.busy || run.player.climbing) return;
    const grip = boot.grip(run.player.position);
    if (!grip) return this.runView?.say(boot.refusal);
    if (!meal || this.reducedMotion.matches) return this.act(boot);
    this.forcing = { boot, grip };
    meal.pry((name) => boot.noise(name), () => { if (this.run === run) this.act(boot); }, () => { boot.bend(0); boot.rock?.(0); this.forcing = null; });
    this.runView?.press();
  }
  private forcing: { boot: Forced; grip: Grip } | null = null;

  /** Bends the player over the lock, and tells the hands where it is. */
  private brace(): void {
    const { eyes, meal, forcing } = this, now = meal?.effort;
    if (!forcing || !meal || !now) return;
    const { at, turn, lip, roll = 0 } = forcing.grip, upright = roll ? 1 : 0, up = new THREE.Vector3(0, 1, 0), facing = new THREE.Quaternion().setFromAxisAngle(up, turn);
    const from = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyQuaternion(facing).add(new THREE.Vector3(...at));
    const gap = from(lip[0], lip[1] - 0.06 * (1 - upright), lip[2]), k = now.lean;
    // Weight goes down with every heave, and back when it gives.
    const spot = from(lip[0] - 0.05 + 0.1 * Math.sign(roll), (upright ? lip[1] + 0.52 : 1.3) - 0.15 * now.push * now.effort + 0.06 * now.jolt, lip[2] - 0.56 - 0.04 * upright - 0.2 * now.jolt - 0.1 * (now.push > 0.8 ? 1 : 0));
    const look = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.8 + 0.12 * upright - 0.05 * now.push + 0.24 * now.jolt, turn + Math.PI, 0.03 * now.effort * Math.sin(now.push * 90) + 0.05 * now.jolt, 'YXZ'));
    eyes.position.lerp(spot, k);
    eyes.quaternion.slerp(look, k);
    forcing.boot.bend(now.lid);
    forcing.boot.rock?.(now.rock);
    if (k === 1) this.keepLooking();
    const back = eyes.quaternion.clone().invert();
    meal.aim(gap.sub(eyes.position).applyQuaternion(back), back.multiply(facing), roll);
  }

  /** Which way the eyes look, as an angle close to this one. */
  private facing(near: number): number {
    const { x, z } = new THREE.Vector3(0, 0, -1).applyQuaternion(this.eyes.quaternion), yaw = Math.atan2(-x, -z);
    return yaw + 2 * Math.PI * Math.round((near - yaw) / (2 * Math.PI));
  }
  /** What the mouse did meanwhile is forgotten: afterwards the player still looks at their work. */
  private keepLooking(): void {
    this.input.yaw = this.facing(this.input.yaw);
    this.input.pitch = THREE.MathUtils.clamp(new THREE.Vector3(0, 0, -1).applyQuaternion(this.eyes.quaternion).y, -0.9, 0.9);
  }

  /** Where the bolt cutters are now, for the hands and the eyes. */
  private cut: { wire: Wire; y: number; from: number } | null = null;
  /** Leans to the wire that is cut and lets both hands work. */
  private snip(seconds: number): void {
    const { run, eyes, meal } = this, cutting = run?.cutting ?? null;
    if (!run || !cutting) {
      if (!this.cut) return;
      const { wire } = this.cut;
      this.cut = null;
      meal?.clip(null, null);
      if (!run?.needs.died) this.runView?.say(wire.open ? en.wire.through : en.wire.stopped(wire.strands));
      return;
    }
    const { wire, time, first } = cutting, gone = CUTTING.strands - wire.strands, now = clipAt(time, first), after = time >= CUTTING.snap ? 1 : 0, high = strandAt(gone - after);
    this.cut ??= { wire, y: high, from: 0 };
    if (this.reducedMotion.matches || !meal) return;
    this.cut.y += (high - this.cut.y) * (1 - Math.exp(-seconds * 9));
    this.cut.from = Math.min(1, this.cut.from + seconds * 2.5);
    const { y } = this.cut, [z0, z1] = GAP.z, z = Math.max(z0 + 0.5, Math.min(z1 - 0.5, eyes.position.z)), at = new THREE.Vector3(GAP.wire, y, z), side = Math.sign(eyes.position.x - GAP.wire) || 1, k = THREE.MathUtils.smoothstep(this.cut.from, 0, 1);
    const spot = new THREE.Vector3(GAP.wire + side * 0.84, THREE.MathUtils.clamp(y + 0.42, 1.1, 1.66), z + 0.05);
    const look = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(spot, at.clone().setY(y - 0.04), new THREE.Vector3(0, 1, 0)));
    eyes.position.lerp(spot, k);
    eyes.quaternion.slerp(look, k).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.02 * now.jolt + 0.003 * now.effort * Math.sin(time * 41), 0, 0.012 * now.jolt)));
    eyes.updateMatrixWorld();
    meal.clip(eyes.worldToLocal(at), now);
    if (k === 1) this.keepLooking();
  }

  private act(focus: Interactable): void {
    const result = this.run?.use(focus);
    if (result) this.answer(result);
  }

  private answer(result: NonNullable<UseResult>): void {
    if ('say' in result) return this.runView?.say(result.say);
    if ('sleep' in result) return this.askSleep();
    if ('search' in result) return this.openBag();
    if ('cook' in result) return this.openCook(result.cook);
    if ('cut' in result) { this.run!.startCutting(result.cut); this.runView?.press(); return; }
    if ('sip' in result) {
      const { run, meal } = this;
      if (meal) meal.murky = run!.utilities.cloudy;
      if (meal?.play('tap', () => run!.sip(run!.glasses))) result.sip.run(1.3);
      return;
    }
    this.showOver(noteScreen(result.note, () => this.closeOverlay()), ['KeyE']);
  }

  private askSleep(): void {
    const { run } = this;
    if (run!.call.active) return this.runView?.say(en.call.finishFirst);
    if (!run!.needs.tired) return this.runView?.say(en.sleep.notTired);
    const screen = sleepScreen(run!, (hours) => { run!.sleep(hours); this.goDark(); }, () => this.closeOverlay());
    this.showOver(screen, ['KeyE']);
    this.night = screen;
  }

  /** The screen goes black and the hours pass. */
  private goDark(): void {
    const { run } = this;
    this.input.active = false;
    this.audio.hush(0.12, 1.5);
    this.clearOverlay();
    const inBed = run!.sleeping!.quality === 1;
    const wake = () => { if (run!.sleeping) { run!.wake(); this.wakeUp('rested'); } };
    const screen = darkScreen(run!, wake, inBed);
    this.show(screen);
    this.night = screen;
    if (inBed) setTimeout(() => { if (this.night === screen) this.overlay = { keys: ['KeyE'], close: wake }; });
  }

  private wakeUp(how: Waking): void {
    const cut = this.lostInSleep;
    this.lostInSleep = null;
    this.clearOverlay();
    this.now.set(...this.run!.eye);
    this.before.copy(this.now);
    // The body's own alarm matters more than the lights.
    this.runView?.say(how === 'rested' && cut ? en.sleep.cuts[cut] : en.sleep.outcome[how]);
    this.resume();
    void this.save('current', 'sleep');
  }

  private die(cause: Cause): void {
    this.stopPlacing();
    this.endLabour();
    this.labour = null;
    this.input.active = false;
    this.paused = true;
    this.sounds?.pause();
    this.audio.hush(0, 2.5);
    this.clearOverlay();
    this.input.release();
    const run = this.run!;
    const { death: rule } = run.difficulty.values;
    const lived = run.clock.totalMinutes - run.startedAt;
    let successor: RunState | null = null;
    if (rule === 'newSurvivor') {
      run.succeed();
      this.lostInSleep = null;
      this.saveDue = false;
      this.input.reset(ARRIVAL.yaw);
      this.now.set(...run.eye);
      this.before.copy(this.now);
      successor = run.save({ yaw: ARRIVAL.yaw, pitch: 0, crouch: false });
    }
    const settled = this.saves.died(run.id, run.difficulty, successor).then(() => true, (error: unknown) => { console.error(error); return false; });
    this.show(deathScreen({
      cause, rule, settled,
      days: Math.floor(lived / MINUTES_PER_DAY), hours: Math.floor((lived % MINUTES_PER_DAY) / 60),
      entries: this.saves.entries().then((all) => all.filter((entry) => entry.run === run.id)),
      onLoad: (entry) => this.load(entry),
      onSleep: () => this.continueFrom(() => this.saves.lastSleep(run.id)),
      onSuccessor: () => { this.runView?.say(en.arrivedBody); this.resume(); },
      onAgain: () => { this.showTitle(); this.showNewGame(); },
      onQuit: () => this.showTitle(),
    }));
  }

  /** Pictures that are taken on the screen of the game, before the next one is drawn over them. */
  private readonly photos = new Set<() => void>();
  private openBag(): void {
    this.run?.stopCutting();
    const { run } = this;
    if (!run || this.tied) return;
    const storage = run.search();
    this.bag = inventoryScreen({
      run, storage,
      icon: (kind) => this.icon(kind),
      onTransfer: () => run.bus.emit('sound', { name: 'transfer', at: null, gain: 0.55 }),
      consume: (uid, portions) => this.eat(uid, portions),
      figure: (turn, width, height) => (this.figure ??= new Figure(this.icons, this.roomLight, run.belongings, (kind) => run.apartment.items.shape(kind))).draw(this.backdrop.scene, turn, width, height),
      beforePicture: (take) => { this.photos.add(take); return () => { this.photos.delete(take); }; },
      drop: (uid) => { run.drop(uid, this.input.yaw, this.input.pitch); },
      onClose: () => this.closeOverlay(),
      fill: (uid) => { this.closeOverlay(); this.fill(uid); },
      kindle: (uid) => { this.closeOverlay(); this.kindle(uid); },
      craft: () => { this.clearOverlay(); this.openCraft(); },
      packUp: () => { run.workshop.meant = storage; if (!this.perform('packUp')) { this.clearOverlay(); this.openCraft({ id: 'packUp' }); } },
      setUp: () => this.startPlacing('setUp'),
      stand: (uid) => { this.closeOverlay(); this.standStove(uid); },
    });
    this.showOver(this.bag, ['Tab', 'KeyI']);
  }

  /** What can be made and repaired here, with what is at hand. */
  private openCraft(first?: Job): void {
    const { run } = this, no = !run || this.tied || this.meal?.busy ? en.craft.busy : run.call.active ? en.craft.onCall : null;
    if (!run) return;
    if (no) { this.runView?.say(no); if (this.screen !== this.runView) this.closeOverlay(); return; }
    this.craft = craftScreen({
      run, first, onBook: () => { this.clearOverlay(); this.openBook(); }, onPlace: (id) => this.startPlacing(id), onPerform: (id) => this.perform(id), icon: (kind) => this.icon(kind), onStart: () => { this.workHeard = 0; }, onClose: () => this.closeOverlay(),
    });
    this.showOver(this.craft, ['KeyB', 'Tab']);
  }
  private craft: CraftView | null = null;
  private book: ReturnType<typeof bookScreen> | null = null;
  /** Everything the player knows how to cook. It can be read anywhere. */
  private openBook(): void {
    const { run } = this;
    if (!run) return;
    this.book = bookScreen({ run, icon: (kind) => this.icon(kind), onCraft: () => { this.clearOverlay(); this.openCraft(); }, onClose: () => this.closeOverlay() });
    this.showOver(this.book, ['KeyB', 'Tab']);
  }

  /** The workbench that is about to be built, moved by looking around. `no` is why it cannot stand there. */
  private placing: { id: RecipeId; ghost: Ghost; turn: number; at: Vec3; no: NoSpot | NoFire | null } | null = null;
  private startPlacing(id: RecipeId): void {
    const { run } = this, quarter = Math.PI / 2;
    this.closeOverlay();
    if (!run) return;
    // Square to the room at first, with its front to the player.
    const outside = RECIPES[id].makes === 'campfire';
    this.placing = { id, ghost: outside ? run.siteAt(run.at).items.ghost('campfire') : run.apartment.items.ghost('workbench'), turn: Math.round(this.input.yaw / quarter) * quarter, at: [0, 0, 0], no: 'noRoom' };
    this.movePlaced();
  }
  /** The same place in the coordinates of that part of the world. */
  private within(site: Site, [x, y, z]: Vec3): Vec3 { const [a, b, c] = APARTMENT_ORIGIN, [u, v, w] = site.origin; return [x + a - u, y + b - v, z + c - w]; }
  private stopPlacing(): void {
    this.placing?.ghost.dispose();
    this.placing = null;
    if (this.runView) this.runView.guide = null;
  }
  private turnPlaced(step: 1 | -1): void { if (this.placing) { this.placing.turn += step * BENCH_SPOT.turn; this.movePlaced(); } }
  private movePlaced(): void {
    const { run, placing, input } = this;
    if (!run || !placing) return;
    if (run.call.active || run.needs.died) return this.stopPlacing();
    const fire = placing.id === 'fire';
    // A fire always has its front to whoever lays it.
    if (fire) placing.turn = input.yaw;
    Object.assign(placing, fire ? run.aimFire(input.yaw, input.pitch) : run.aimBench(input.yaw, input.pitch, placing.turn));
    placing.ghost.show(fire ? this.within(run.siteAt(run.at), placing.at) : placing.at, placing.turn, !placing.no);
    // Nothing else is offered meanwhile.
    run.focus = null;
    if (this.runView) this.runView.guide = [placing.no ? [null, en.craft.trouble[placing.no]] : ['E', en.craft.build], ...(fire ? [] : [['R', en.craft.turn] as [string, string]]), ['B', en.craft.back]];
  }
  private buildHere(): void {
    const { run, placing } = this;
    if (!run || !placing || placing.no) return;
    run.workshop.plan = { at: placing.at, turn: placing.turn };
    this.stopPlacing();
    if (!this.perform(placing.id)) this.openCraft({ id: placing.id });
  }

  /** X: packs up the bench in view, or sets up the packed one that lies there. */
  private packHere(): void {
    const { run } = this, focus = run?.focus;
    if (!run || this.tied || this.meal?.busy || run.sleeping) return;
    const { hearth, belongings } = run;
    if (hearth) return this.packHearth(hearth);
    if (focus?.storage === GARAGE_BENCH) return this.runView?.say(en.garage.bolted);
    if (!focus || !run.workshop.isBench(focus.storage)) {
      const stove = [...belongings.bags].flatMap(({ stacks }) => stacks).find(({ kind }) => kind === 'campStove');
      if (stove && !(focus instanceof ItemThing && focus.kind === 'benchKit') && !(run.benchRoom && belongings.amount('benchKit', []))) return this.standStove(stove.uid);
      if (!(focus instanceof ItemThing && focus.kind === 'benchKit') && !run.belongings.amount('benchKit', [])) return;
      return run.benchRoom ? this.startPlacing('setUp') : this.runView?.say(en.craft.trouble.notHere);
    }
    if (run.call.active) return this.runView?.say(en.craft.onCall);
    if (run.belongings.store(focus.storage!).stacks.length) return this.runView?.say(en.bag.packFull);
    run.workshop.meant = focus.storage;
    if (!this.perform('packUp')) this.openCraft({ id: 'packUp' });
  }

  /** Takes a small stove along, or a fire apart that is out. */
  private packHearth({ uid, kind, lit }: Stack): void {
    const { run } = this, { belongings } = run!, camp = ITEMS[kind].heats === 'camp';
    if (belongings.contents(uid).length) return this.runView?.say(en.hearth.potFirst);
    if (!camp && lit) return this.runView?.say(en.hearth.stillBurns);
    if (!camp) { if (belongings.clearFire(uid)) { run!.bus.emit('sound', { name: 'cloth', at: null, gain: 0.6 }); this.runView?.say(en.hearth.cleared); } return; }
    const result = belongings.take(uid);
    if (typeof result === 'number') run!.bus.emit('sound', { name: 'transfer', at: null, gain: 0.6 });
    this.runView?.say(typeof result === 'number' ? en.hearth.packed : result === 'noRoom' && !belongings.pack ? en.refusals.noRoomPockets : en.refusals[result]);
  }
  /** Puts the small stove down where the player looks. */
  private standStove(uid: number): void {
    const { run, input } = this;
    if (!run || !run.drop(uid, input.yaw, Math.min(input.pitch, -0.35))) return;
    run.bus.emit('sound', { name: 'putDown', at: null, gain: 0.7 });
    this.runView?.say(en.hearth.stands);
  }

  /** A bench that is packed up, set up, built or taken apart before the player's eyes, each kind in its own way. */
  private labour: { id: Performed | 'cook'; bench: Folding; back: boolean; clear: boolean; done: number; heard: number; lean: number; over: boolean; /** On the ground: the player's own knees stay out of the way of the eyes. */ kneels?: boolean; /** Where the part of the world begins in which it stands. */ origin: Vec3; show: () => void; stir: () => void } | null = null;
  /** The hands are at something that cannot be left for something else. */
  private get tied(): boolean { return this.forcing !== null || this.labour !== null || this.run?.cutting != null; }

  /** False when this work is not shown: then it is done on the screen for making things. */
  private perform(id: RecipeId): boolean {
    const { run, meal } = this;
    if (!run || !meal || meal.busy || this.labour || run.call.active || this.reducedMotion.matches || !isPerformed(id)) return false;
    const { workshop, apartment } = run, { plan } = workshop;
    if (this.screen !== this.runView) this.closeOverlay();
    workshop.plan = plan;
    const old = workshop.benchFor(id), where = old ?? plan;
    if (!where || !workshop.begin({ id })) return false;
    const site = id === 'fire' ? run.siteAt(where.at) : apartment;
    const keepers = old?.uid === null ? run.thing(BENCH.store) as Workbench : null, kit = id === 'setUp' && !run.belongings.amount('benchKit', []) ? workshop.kitHere : null;
    const bench = keepers?.folding?.() ?? site.items.folding(id === 'fire' ? 'fire' : id === 'packUp' || id === 'setUp' ? 'fold' : 'build'), stands = this.within(site, where.at);
    bench.root.position.set(...stands);
    bench.root.rotation.y = where.turn;
    keepers?.show(false);
    const hidden = old?.uid ?? kit?.uid, unveil = hidden ? apartment.items.veil(hidden) : () => {};
    const [px, py, pz] = run.at, c = Math.cos(where.turn), s = Math.sin(where.turn), back = !keepers && (px - where.at[0]) * s + (pz - where.at[2]) * c < 0;
    this.labour = {
      id, bench, back, origin: site.origin, clear: true, done: 0, heard: -1, lean: 0, over: false,
      show: () => { bench.root.removeFromParent(); keepers?.show(true); unveil(); },
      stir: () => { if (keepers) keepers.show(false); else site.items.stir(stands); },
    };
    const { x, z } = this.stanceAt(bench.stance(this.folded(this.labour), back).eye), [a, b, d] = APARTMENT_ORIGIN;
    this.labour.clear = run.physics.isOpen([px + a, py + b + 1.3, pz + d], [x, py + b + 1.3, z]);
    run.focus = null;
    this.before.copy(this.now);
    if (this.runView) this.runView.guide = [['X', en.craft.stop]];
    return true;
  }
  /** How far the bench is folded, or built, at this moment. */
  private folded({ id, done }: { id: Performed | 'cook'; done: number }): number { return id === 'setUp' || id === 'unbench' ? 1 - done : done; }

  /** A point of the bench where it stands in the world, on the side of the player. */
  private stanceAt([x, y, z]: Vec3): THREE.Vector3 {
    const { bench: { root }, back, origin: [a, b, d] } = this.labour!;
    return new THREE.Vector3(x, y, back ? -z : z).applyEuler(root.rotation).add(root.position).add(new THREE.Vector3(a, b, d));
  }

  /** The work goes on: what is heard at this moment, and what happens when it is finished or left. */
  private advanceLabour(how: WorkEnd | null): void {
    const { run, labour } = this;
    if (!run || !labour) return;
    const { current } = run.workshop, { kitchen } = run, look = labour.id === 'cook' ? kitchen.current && { spent: kitchen.spent, minutes: recipeOf(kitchen.current.id).prepare } : current && run.workshop.outlook(current);
    if (look) {
      labour.done = Math.min(1, look.spent / look.minutes);
      const p = this.folded(labour);
      if (labour.heard >= 0) for (const [at, name, gain] of labour.bench.heard) if (Math.min(labour.heard, p) < at && Math.max(labour.heard, p) >= at) run.bus.emit('sound', { name, at: null, gain });
      labour.heard = p;
      return;
    }
    this.endLabour();
    if (labour.id === 'cook') return this.runView?.say(how === 'done' ? en.cook.began : how === 'missing' ? en.cook.missing : how ? en.cook.body : en.cook.stopped);
    const carried = labour.id === 'packUp' && run.belongings.amount('benchKit', []) > 0 && !run.workshop.kitHere;
    if (labour.id === 'fire' && how === 'done') return;
    this.runView?.say(how === 'done' ? en.craft.performed[carried ? 'carried' : labour.id] : how === 'missing' ? en.craft.missing : how ? en.craft.body : en.craft.stopped);
  }
  /** What is in the room again is the real thing. The player straightens up meanwhile. */
  private endLabour(): void {
    const { labour, run } = this;
    if (!labour || labour.over) return;
    labour.over = true;
    labour.show();
    if (run) { run.workshop.stop(); run.workshop.plan = null; run.kitchen.stop(); }
    if (this.runView) this.runView.guide = null;
  }

  /** Every picture: the pieces where they are now, and the player bent over them. */
  private bendOver(seconds: number): void {
    const { labour, eyes } = this;
    if (!labour) return;
    labour.lean = Math.max(0, Math.min(1, labour.lean + (labour.over ? -seconds / 0.8 : seconds / 0.75)));
    if (labour.over && !labour.lean) { this.labour = null; return this.lightLaid(); }
    const p = this.folded(labour), { bench, back } = labour;
    if (!labour.over) { bench.pose(p); if (seconds) labour.stir(); }
    const { eye, look } = bench.stance(p, back), k = THREE.MathUtils.smootherstep(labour.lean, 0, 1), spot = this.stanceAt(eye), at = this.stanceAt(look);
    if (!labour.clear) { spot.x = eyes.position.x; spot.z = eyes.position.z; }
    eyes.position.lerp(spot, k);
    if (labour.kneels) { const { yaw } = this.input, away = 0.6 * k; this.standing.x += Math.sin(yaw) * away; this.standing.z += Math.cos(yaw) * away; }
    const to = at.sub(eyes.position), wanted = new THREE.Euler(Math.max(-1.25, Math.atan2(to.y, Math.hypot(to.x, to.z))), Math.atan2(-to.x, -to.z), 0, 'YXZ');
    eyes.quaternion.slerp(new THREE.Quaternion().setFromEuler(wanted), k);
  }
  /** The boards are laid: now the match. */
  private lightLaid(): void {
    const { run } = this, uid = run?.workshop.laid ?? null;
    if (!run || uid === null) return;
    run.workshop.laid = null;
    if (run.belongings.loose.has(uid) && !run.needs.died) this.kindle(uid);
  }
  /** Tells the hands where to be, after the eyes are where they are. */
  private handle(seconds: number): void {
    const { labour, eyes, meal } = this;
    if (!labour || labour.over) return meal?.work(null, false, seconds);
    const { bench, back, origin: [a, b, d] } = labour, p = this.folded(labour), { root } = bench;
    eyes.updateMatrixWorld();
    const see = ({ at, ...hand }: HandAt): HandAt => ({ ...hand, at: eyes.worldToLocal(at.clone().applyEuler(root.rotation).add(root.position).add(new THREE.Vector3(a, b, d))) });
    const [left, right] = bench.hands(p, back), facing = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), root.rotation.y + (back ? Math.PI : 0));
    meal?.work({ hands: [see(left), see(right)], turn: eyes.quaternion.clone().invert().multiply(facing) }, bench.hammer, seconds);
  }
  /** Seconds until the work is heard again. */
  private workHeard = 0;

  /** Time runs faster while the hands are busy. */
  private work(step: number): void {
    const { run, craft } = this, { workshop } = run!, job = workshop.current!, { minutes } = workshop.workOf(job) ?? { minutes: 1 };
    const { least, most, perSecond } = WORK_SCREEN, seconds = this.labour ? this.labour.bench.seconds : Math.min(most, Math.max(least, minutes / perSecond));
    if (!this.labour && (this.workHeard -= step) <= 0) {
      const { tools = [] } = workshop.workOf(job) ?? {}, tool = tools[Math.floor(Math.random() * tools.length)], name = tool === 'hammer' ? 'hammering' : tool === 'saw' ? 'sawing' : tool === 'blade' ? 'snip' : 'cloth';
      run!.bus.emit('sound', { name, at: null, gain: 0.7 });
      this.workHeard = tool === 'saw' ? 1.15 : 0.75 + Math.random() * 0.5;
    }
    const how = run!.workOn((step * minutes) / seconds);
    if (run!.needs.died) return this.die(run!.needs.died);
    if (this.labour) { this.meal?.update(step); this.before.copy(this.now); this.advanceLabour(how); }
    if (!how) return;
    craft?.ended(how);
    if (!this.labour && run!.workshop.laid !== null) { this.closeOverlay(); this.lightLaid(); }
    void this.save('current');
  }

  // ---------------------------------------------------------------- cooking

  private cook: CookView | null = null;
  /** Minutes that the player has decided to wait beside the pot. */
  private waits = 1;
  private openCook(place: string): void {
    const { run } = this;
    if (run) run.kitchen.place = place;
    const no = !run || this.tied || this.meal?.busy ? en.cook.busy : run.call.active ? en.cook.onCall : !run.kitchen.atHeat ? en.cook.tooFar : null;
    if (!run) return;
    if (no) return this.runView?.say(no);
    this.cook = cookScreen({
      run, icon: (kind) => this.icon(kind), onClose: () => this.closeOverlay(), consume: (uid, portions) => this.eat(uid, portions),
      onCook: (order) => { if (this.cookIt(order)) return true; this.workHeard = 0; run.kitchen.begin(order); return false; },
      onWait: () => { this.waits = Math.max(1, run.kitchen.untilDone ?? 1); },
    });
    this.showOver(this.cook, ['Tab', 'KeyE']);
  }

  /** Prepares a meal before the player's eyes. False when that is not shown: then it is done on the screen. */
  private cookIt(order: Order): boolean {
    const { run, meal } = this;
    if (!run || !meal || meal.busy || this.labour || this.reducedMotion.matches) return false;
    const { kitchen } = run, look = kitchen.outlook(order), { heat, pot } = kitchen, where = heat && look.ready ? run.mealSpot(heat) : null;
    if (!heat || !where) return false;
    const brings = look.pot !== pot, clears = brings && pot ? pot.kind : null;
    run.siteAt(heat.at).items.facing.set(heat.id, where.turn);
    this.closeOverlay();
    if (!kitchen.begin(order)) return false;
    const used = look.takes.flatMap(({ chosen }) => chosen.map(({ kind }) => kind)), { gives, water } = look;
    const site = run.siteAt(heat.at), stands = this.within(site, where.at), unveil = brings ? site.items.veil((look.pot as Stack).uid) : () => {};
    const on = heat.kind === 'stove' ? undefined : { rise: (heat.kind === 'camp' ? CAMP.size[1] : FIREWOOD[1]), knob: heat.kind === 'camp' ? this.knobOf(heat, where.turn) : null, low: Math.abs(heat.at[1] - run.at[1]) < 0.3 };
    const bench = site.items.cooking({ on, brings, clears, fare: { id: order.id, of: [...new Set(used)], state: 'raw' }, used, from: water?.from ?? null, ml: gives.portions * (gives.ml || 200) + (recipeOf(order.id).drains ? water!.need * GLASS : 0) });
    bench.root.position.set(...stands);
    bench.root.rotation.y = where.turn;
    this.labour = { id: 'cook', bench, back: false, origin: site.origin, clear: true, done: 0, heard: -1, lean: 0, over: false, kneels: !!on?.low, show: () => { bench.root.removeFromParent(); unveil(); }, stir: () => site.items.stir(stands) };
    run.focus = null;
    this.before.copy(this.now);
    if (this.runView) this.runView.guide = [['X', en.craft.stop]];
    return true;
  }

  /** Where the knob of a small stove is from the foot of the pot, for the hands. */
  private knobOf({ turn }: Heat, to: number): Vec3 {
    const [x, y, z] = CAMP.knob, c = Math.cos(turn - to), s = Math.sin(turn - to);
    return [x * c + z * s, y - CAMP.size[1], z * c - x * s];
  }

  /** Time runs faster while a meal is prepared, or while the player waits for it. */
  private heat(step: number): void {
    const run = this.run!, { kitchen } = run, { current } = kitchen, { least, most, perSecond } = COOKING.wait;
    const minutes = current ? recipeOf(current.id).prepare : this.waits, seconds = this.labour ? this.labour.bench.seconds : Math.min(most, Math.max(least, minutes / perSecond));
    if (current && !this.labour && (this.workHeard -= step) <= 0) {
      run.bus.emit('sound', { name: recipeOf(current.id).tools?.includes('blade') ?? true ? 'chop' : 'transfer', at: null, gain: 0.6 });
      this.workHeard = 0.45 + Math.random() * 0.2;
    }
    const how = run.cookOn((step * minutes) / seconds);
    if (run.needs.died) return this.die(run.needs.died);
    if (this.labour) { this.meal?.update(step); this.before.copy(this.now); this.advanceLabour(how); }
    if (!how) return;
    kitchen.stop();
    this.cook?.ended(how);
    void this.save('current');
  }

  private icon(kind: ItemKind): string {
    return this.icons.get(kind, this.backdrop.scene, () => this.run!.apartment.items.shape(kind));
  }

  /** Holds every bottle and jug under the tap in view, one after the other, or only one of them. */
  private fill(only?: number): void {
    const { run, meal } = this, tap = run?.focus;
    if (!run?.canFill || !(tap instanceof Tap) || this.filling || meal?.busy) return;
    if (!run.toFill(only).length) return this.runView?.say(en.refusals.tooHeavy);
    if (!meal || this.reducedMotion.matches) return this.runView?.say(en.filled((run.fill(only) / 1000).toFixed(2)));
    this.filling = { tap, only, ml: 0, away: 0 };
    this.fillNext();
  }
  private filling: { tap: Tap; only: number | undefined; ml: number; /** Seconds in which the tap was out of sight. */ away: number } | null = null;

  private fillNext(): void {
    const { run, meal, filling } = this, stack = filling && run?.toFill(filling.only)[0];
    if (!stack || !run) return this.endFill();
    const portions = infoOf(stack).portions!, room = run.belongings.roomIn(stack);
    // Goes on until it is full, or too heavy for whoever holds it.
    meal!.murky = run.utilities.cloudy || !!stack.cloudy;
    const seconds = meal!.fill(stack.kind, stack.left! / portions, (stack.left! + room) / portions, room, () => { filling.ml += run.belongings.refill(stack.uid, 1, run.utilities.cloudy); }, () => { if (this.filling === filling) this.fillNext(); });
    if (!seconds) return this.endFill();
    setTimeout(() => { if (this.filling === filling && this.run === run) filling.tap.run(seconds); }, 300);
  }

  private endFill(): void {
    const { filling } = this;
    this.filling = null;
    if (filling?.ml) this.runView?.say(en.filled((filling.ml / 1000).toFixed(2)));
  }

  /** Whoever walks off or looks away takes the bottle with them, as full as it is. */
  private watchFill(step: number, wants: boolean): void {
    const { filling, run } = this;
    if (!filling) return;
    filling.away = run!.focus === filling.tap ? 0 : filling.away + step;
    if (!wants && filling.away < 0.5 && !filling.tap.dry) return;
    this.meal?.stop();
    filling.tap.stop();
    this.endFill();
  }

  /** Plays the movement, then uses up the portion. */
  private eat(uid: number, portions = 1): Promise<MealRefusal | null> {
    const { run, meal } = this;
    const refusal = run!.belongings.mealRefusal(uid);
    if (refusal) return Promise.resolve(refusal);
    if (meal!.busy) return Promise.resolve(null);
    return new Promise((resolve) => {
      const { kind, dish } = run!.belongings.find(uid)!.stack;
      // The pot stays where it is. Only a portion of it goes into the mug.
      const putBack = dish ? () => {} : run!.hold(uid);
      meal!.play(kind, () => {
        const result = run!.consume(uid, portions);
        // Gives the hands time to go down before the inventory returns.
        setTimeout(() => { putBack(); resolve(typeof result === 'string' ? result : null); }, 320);
      }, dish && fareOf(dish));
    });
  }

  /** Shows a screen on top of the running game. */
  private showOver(screen: Screen, keys: readonly string[]): void {
    this.input.active = false;
    this.input.release();
    // Set on the next tick, so the key press that opened it does not close it.
    setTimeout(() => { if (this.screen === screen) this.overlay = { keys, close: () => this.closeOverlay() }; });
    this.show(screen);
  }

  private clearOverlay(): void {
    this.phoneFace = null;
    if (this.meal?.phoneUse === 'look') this.meal.putAway();
    this.overlay = null;
    this.bag?.dispose();
    this.bag = null;
    this.craft?.dispose();
    this.craft = null;
    this.cook?.dispose();
    this.cook = null;
    this.book?.dispose();
    this.book = null;
    this.night = null;
  }

  private closeOverlay(): void {
    this.clearOverlay();
    setTimeout(() => { if (this.run && !this.paused && !this.run.sleeping) this.resume(); });
  }

  private update(step: number): void {
    const { run, input } = this;
    if (this.news) return;
    if (!run) { this.titleSeconds += step; return; }
    if (this.paused || this.loading) return;
    this.sounds?.update(step);
    if (this.opening) {
      this.opening.seconds += step;
      run.update(step, NO_INPUT, BEDSIDE.yaw, BEDSIDE.pitch);
      if (this.opening.seconds >= (this.reducedMotion.matches ? 5.8 : OPENING_SECONDS)) this.getUp();
      return;
    }
    if (run.sleeping) {
      const { hours } = run.sleeping;
      const how = run.sleepOn((step * hours * 60) / (SLEEP.screenSeconds.base + SLEEP.screenSeconds.perHour * hours));
      if (run.needs.died) this.die(run.needs.died);
      else if (how) this.wakeUp(how);
      return;
    }
    if (run.workshop.current) return this.work(step);
    if (run.kitchen.current || run.kitchen.waiting) return this.heat(step);
    // Put aside with the key.
    if (this.labour && !this.labour.over) this.advanceLabour(null);
    // A meal in the hands is finished first.
    if (run.exhausted && !this.meal?.busy) {
      run.collapse();
      this.goDark();
      return;
    }
    this.before.copy(this.now);
    // Whoever crouches stays down while a screen is open.
    run.update(step, input.active && !this.forcing ? input.move : { ...NO_INPUT, crouch: input.crouching }, input.yaw, input.pitch);
    // Both hands are busy, so nothing else is offered.
    if (this.forcing || run.cutting) run.focus = null;
    const { forward, side } = input.move;
    this.watchFill(step, input.active && (forward !== 0 || side !== 0));
    if (this.filling) run.focus = null;
    this.movePlaced();
    if (run.needs.died) return this.die(run.needs.died);
    if (this.saveDue) void this.save('current');
    this.holdPhone();
    this.meal?.update(step);
    this.now.set(...run.eye);
    // A lift arrives at once, not through all the floors between.
    if (Math.abs(this.now.y - this.before.y) > 1.5) this.before.copy(this.now);
    this.blend = 0;
  }

  private renderNews(seconds: number): void {
    const news = this.news!, now = performance.now();
    // By the real clock, as the voice is: on a slow computer the two would drift apart. A page that was hidden goes on where it was.
    news.seconds += Math.min(1.2, (now - news.at) / 1000);
    news.at = now;
    if (news.seconds >= NEWS_SECONDS) return this.endNews();
    const moment = newsAt(news.seconds);
    news.sound.update(seconds, moment);
    news.screen.refresh(moment);
    this.warmUp();
    news.footage.render(this.renderer, moment, this.reducedMotion.matches);
  }

  private render(seconds: number): void {
    const { run, backdrop, renderer, eyes } = this;
    if (this.loading) return;
    if (this.photos.size) { const all = [...this.photos]; this.photos.clear(); for (const take of all) take(); }
    if (this.news) return this.renderNews(seconds);
    if (!run) {
      backdrop.relight(MENU_LIGHT, 0.08 + 0.3 * Math.exp(-this.titleSeconds / 45), 1, 1);
      backdrop.drift(this.reducedMotion.matches ? 0 : seconds);
      backdrop.follow(backdrop.camera, seconds);
      this.warmUp();
      this.audio.listen([0, 0, 0], 0, 0);
      // By the real clock: chords must not wait for slow pictures.
      const now = performance.now();
      this.storm.update(Math.min(2, (now - this.stormAt) / 1000));
      this.stormAt = now;
      this.menuRoom.render(renderer, backdrop, seconds, this.reducedMotion.matches);
      return;
    }
    if (this.missing && districtAt(run.at)) {
      const error = this.missing;
      this.missing = null;
      void this.save('current').finally(() => { this.leaveRun(); this.showFailure(error); });
      return;
    }
    if (!this.paused && this.resolution.frame(seconds)) this.resize();
    if (this.resolution.struggling > 6 && this.settings.quality === 'auto' && this.able !== 'low') {
      this.able = below(this.able);
      this.resolution.reset();
      this.draw();
    }
    run.apartment.refreshShadows();
    this.bag?.needs.refresh();
    this.night?.refresh();
    if (this.run?.workshop.current) this.craft?.refresh();
    this.cook?.refresh();
    this.runView?.refresh(this.paused ? 0 : seconds, this.input.locked);
    const passed = this.paused ? 0 : seconds;
    this.flash = this.flashes.update(passed);
    const day = this.daylight(run);
    this.cityPower += ((run.utilities.power ? CITY_POWER : 0) - this.cityPower) * (1 - Math.exp(-seconds * 1.4));
    backdrop.relight(day, this.cityPower, CITY_GAIN);
    // Clouds stand still for whoever asked for less movement.
    backdrop.weather(run.sky, this.reducedMotion.matches ? 0 : passed, asEquinox(run.clock.hours, daylightAt(run.clock.totalMinutes)));
    run.district.weather(run.sky, passed, run.here);
    run.apartment.visible = run.district.look(run.at, run.frontDoor);
    run.apartment.relight(day, run.clock.label);
    run.district.relight(day);
    this.crowd?.refresh(passed);
    const away = run.district.shineOn(run.at, this.eyes.position);
    if (away) this.roomLight.uAway.value.set(away.x, away.y, away.z, 1); else this.roomLight.uAway.value.w = 0;

    // Between two simulation steps, draw the point in between.
    if (!this.paused) this.blend = this.loop.between;
    eyes.position.lerpVectors(this.before, this.now, this.blend);
    this.standing.copy(eyes.position);
    const { yaw, pitch } = this.input, head = run.gait.at(this.blend), { effort } = head, k = this.movement;
    eyes.position.x += (Math.cos(yaw) * head.side - Math.sin(yaw) * head.forward) * k;
    eyes.position.y += head.up * k;
    eyes.position.z += (-Math.sin(yaw) * head.side - Math.cos(yaw) * head.forward) * k;
    // What the arm hits is felt up to the eyes.
    const jolt = this.meal?.jolt ?? 0;
    eyes.rotation.set(pitch + head.pitch * k + (this.meal?.headTilt ?? 0) - 0.022 * jolt, yaw + head.yaw * k, head.roll * k + 0.012 * jolt);
    this.brace();
    this.snip(passed);
    this.bendOver(passed);
    if (this.filling) { eyes.updateMatrixWorld(); const [x, y, z] = this.filling.tap.at, [a, b, c] = this.filling.tap.origin; this.meal?.under(eyes.worldToLocal(new THREE.Vector3(x + a, y + b, z + c))); }
    if (!this.paused) this.meal?.swing(head.steps, k * Math.max(0, effort - 1), k * Math.min(1, effort) * THREE.MathUtils.smoothstep(pitch, -0.5, -0.24));
    // Running widens the view a little.
    const view = 70 + GAIT.runView * Math.max(0, effort - 1) * k;
    if (Math.abs(view - eyes.fov) > 0.01) { eyes.fov = view; eyes.updateProjectionMatrix(); }
    // Bent over a lock or a wire, the body stands where the eyes are and faces what they see.
    const braced = !this.reducedMotion.matches && (this.cut !== null || this.forcing !== null), facing = braced ? this.facing(yaw) : yaw;
    if (braced) this.standing.copy(eyes.position);
    this.body?.refresh(passed, this.standing, facing, this.blend, this.meal?.handsSeen ?? { left: false, right: false }, !this.opening, braced ? STANDING - (eyes.position.y - run.player.position.y) : 0);
    this.carry(run);
    this.burn(run);
    if (!this.paused) this.grab(run, passed);
    if (!this.paused) this.handle(passed);
    if (this.opening) this.lookFromBed();
    this.audio.listen(eyes.position.toArray(), eyes.rotation.y, eyes.rotation.x);
    backdrop.follow(eyes, seconds);
    this.falling?.update(run.sky, eyes.position, passed, isOpen(run.here), this.reducedMotion.matches);
    if (this.crowd) this.crowd.root.visible = run.district.glimpse(eyes, run.here);
    const quality = QUALITY[this.level], still = this.reducedMotion.matches, { streetSeen } = run.district, beam = beamAt(run.clock.hours, daylightAt(run.clock.totalMinutes));
    this.airborne?.update(run.sky, eyes.position, { days: run.clock.totalMinutes / 1440 + 1, night: Math.max(0, 1 - day.ambient[1] / 0.09), streetSeen, home: !run.here, daylight: this.sunlit.set(...day.horizon).multiplyScalar(0.8) }, passed, still);
    if (streetSeen) run.district.lookAt(eyes);
    if (run.district.wire.open) this.airborne?.untie(run.district.wire.left);
    if (streetSeen) this.sunShadows.update(renderer, backdrop.scene, beam, seconds, quality.peopleShadows, [eyes.position.x, eyes.position.z]);
    if (this.warmer && this.beyond && !this.paused) { const { x, z } = run.player.position, step = 60; this.beyond.update(x, z, (this.now.x - this.before.x) * step, (this.now.z - this.before.z) * step); }
    if (this.warmer) for (const rooms of run.district.late) rooms.approach(run.player.position, this.warmer);
    if (this.warmer && this.crowd?.fresh.length) this.warmer.add(this.crowd.fresh.splice(0));
    if (!this.paused && this.warmer && !this.warmer.done) this.warmer.step(renderer, backdrop.scene, this.finish?.picture ?? null);
    if (this.finish) this.finish.render(renderer, backdrop.scene, eyes, gradeFor(day, run.sky, !isOpen(run.here)), {
      fog: isOpen(run.here) ? Math.min(1, run.sky.fog + run.sky.snow * 0.5) : 0,
      beams: isOpen(run.here) ? beamsIn(run.sky, beam.to[1], beam.strength) : 0, beamColour: day.sun,
      blur: this.settings.motionBlur && !still && !this.paused ? blurFor(seconds) : 0,
    });
    else drawWorld(renderer, backdrop.scene, eyes);
    this.meal?.render(renderer, eyes);
    if (this.phoneFace) { this.phoneFace.refresh(); this.meal?.dress(this.phoneFace.face, eyes); }
  }

  /** Light of this hour, season and weather. */
  private daylight({ clock, sky }: Run): DayLight {
    return throughWeather(dayLightAt(asEquinox(clock.hours, daylightAt(clock.totalMinutes))), sky, this.flash);
  }

  private lookFromBed(): void {
    const { seconds, lids } = this.opening!, open = eyelids(seconds);
    lids[0].style.transform = `translateY(${-open * 135}%)`;
    lids[1].style.transform = `translateY(${open * 135}%)`;
    // With reduced motion the player is already up, and only the eyes open.
    if (this.reducedMotion.matches) return;
    const { at, yaw, pitch, roll } = openingPose(seconds);
    this.eyes.position.set(at[0] + APARTMENT_ORIGIN[0], at[1] + APARTMENT_ORIGIN[1], at[2] + APARTMENT_ORIGIN[2]);
    this.eyes.rotation.set(pitch, yaw, roll);
  }

  /** Sets up everything that depends on the level. */
  private draw(): void {
    const { sunMap, soft, finish, samples } = QUALITY[this.level];
    this.sunShadows.resize(sunMap, soft);
    if (!finish || this.finish?.samples !== samples) { this.finish?.dispose(); this.finish = finish ? new Finish(samples) : null; }
    this.resize();
  }

  private resize(): void {
    // Screens full of things are drawn smaller in small windows, instead of scrolling.
    document.documentElement.style.setProperty('--fit', Math.min(1, innerWidth / 1240, innerHeight / 700).toFixed(3));
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, QUALITY[this.level].sharpest) * this.resolution.scale);
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.backdrop.resize(innerWidth / innerHeight);
    this.menuRoom.resize(innerWidth, innerHeight, this.renderer.getPixelRatio());
    this.meal?.fit(innerWidth, innerHeight);
    this.eyes.aspect = innerWidth / innerHeight;
    this.eyes.updateProjectionMatrix();
  }
}
