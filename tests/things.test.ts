import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { choicesFor, createProfile } from '../src/balance/difficulty';
import { Run } from '../src/core/Run';
import { Lamp, Openable } from '../src/world/apartment/interactables';
import { createRoomLight, plainMaterials } from '../src/world/apartment/materials';
import { dayLightAt } from '../src/world/dayLight';
import { lookAt, run, thing, wait, walkTo } from './apartmentHelpers';

describe('things in the apartment', () => {
  it('opens and closes everything completely', () => {
    const openables = run.apartment.things.filter((t): t is Openable => t instanceof Openable);
    expect(openables.length).toBeGreaterThan(25);
    for (const t of openables) {
      const start = t.openness;
      t.use(run.player); wait(1.2);
      expect(t.openness, `${t.id} first`).toBe(1 - start);
      t.use(run.player); wait(1.2);
      expect(t.openness, `${t.id} second`).toBe(start);
    }
  }, 30_000);

  it('can be used by looking at it: switches, notes, fridge, drawers', () => {
    walkTo(2.62, 1.2);
    expect(lookAt(1.9, 1.5, 0.1)).toBe('bedroom-curtains');
    walkTo(2.62, 3.5);
    expect(lookAt(2.62, 1.12, 4.19)).toBe('bedroom-light');
    expect(lookAt(1.0, 0.7, 3.74)).toBe('dresser-drawer-3');
    thing('bedroom-door').use(run.player); wait(1);
    walkTo(3.25, 3.7); walkTo(3.25, 5.1); walkTo(5.62, 5.1);
    expect(lookAt(6.72, 1.5, 4.31)).toBe('building-notice');
    thing('living-door').use(run.player); wait(1);
    walkTo(5.62, 3.3); walkTo(7.4, 2.7); walkTo(9, 2.3);
    expect(lookAt(9.8, 1.3, 2.1)).toBe('fridge-door');
    walkTo(9.75, 2.85);
    expect(lookAt(10.02, 1.35, 2.45)).toBe('shopping-list');
    walkTo(9.1, 2.2); walkTo(9, 1.2);
    expect(lookAt(8.9, 0.75, 0.58)).toBe('kitchen-drawer-3');
    expect(lookAt(10.05, 1.8, 1.5)).toBe('wall-cupboard-2');
  }, 20_000);

  it('does not reach through walls', () => {
    // The hall light switch is just behind this bedroom wall.
    for (const t of ['hall-light', 'living-light']) {
      walkTo(3.4, 3.4);
      expect(lookAt(4.55, 1.12, 4.3)).not.toBe(t);
    }
  });

  it('gets darker at night, and lamps change only the light they own', () => {
    const light = createRoomLight(new THREE.Vector3());
    const home = new Run(createProfile(choicesFor('survivor')), plainMaterials(), light);
    home.apartment.relight(dayLightAt(12), '12:00');
    const noon = light.uRoom.value.map((v) => v.y);
    home.apartment.relight(dayLightAt(1), '01:00');
    const night = light.uRoom.value.map((v) => v.y);
    expect(night[1]).toBeLessThan(noon[1]! / 4);
    const kitchen = home.apartment.things.find((t) => t.id === 'kitchen-light') as Lamp;
    kitchen.use();
    home.apartment.relight(dayLightAt(1), '01:00');
    expect(light.uRoom.value[2]!.y).toBeGreaterThan(night[2]! * 2);
    expect(light.uRoom.value[3]!.y).toBeCloseTo(night[3]!, 5);
  });
});
