import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEVICE_FEATURE_CATEGORIES } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { buildDiscoveredDevices, buildStates, DEVICE_TYPES } from '../src/devices/index.js';
import { agenda, describeNextEvent, eventsToday, upcomingEvents } from '../src/devices/agenda.js';
import { describeOpenItems, list, listPlatformId } from '../src/devices/list.js';
import { normalizeConfig } from '../src/config.js';
import { NOW } from './helpers/fake-familywall.js';
import { setup } from './helpers/setup.js';

const config = normalizeConfig();

// A snapshot read from the fake FamilyWall.
async function readSnapshot() {
  const { service } = await setup();
  return service.snapshot;
}

test('every device type exposes the required shape', () => {
  for (const type of DEVICE_TYPES) {
    assert.equal(typeof type.key, 'string');
    assert.equal(typeof type.buildDevices, 'function');
    assert.equal(typeof type.buildStates, 'function');
  }
});

test('Gladys accepts the discovery payload: one calendar, one device per list', async () => {
  const snapshot = await readSnapshot();
  const gladys = createFakeGladys();
  const devices = buildDiscoveredDevices(gladys, snapshot, config);
  // The fake refuses what the host API refuses (prefix, category, type...).
  await gladys.publishDiscoveredDevices(devices);
  assert.equal(gladys.fake.discoveredDevices.length, 1 + snapshot.lists.length);
});

test('every feature carries the columns Gladys needs to create it', async () => {
  const snapshot = await readSnapshot();
  for (const device of buildDiscoveredDevices(createFakeGladys(), snapshot, config)) {
    for (const feature of device.features) {
      const where = `${device.name} / ${feature.name ?? feature.external_id}`;
      assert.ok(typeof feature.name === 'string' && feature.name.length > 0, `${where}: name`);
      assert.ok(Number.isFinite(feature.min), `${where}: min must be a finite number`);
      assert.ok(Number.isFinite(feature.max), `${where}: max must be a finite number`);
      assert.ok(feature.min <= feature.max, `${where}: min must not exceed max`);
      assert.equal(typeof feature.read_only, 'boolean', `${where}: read_only`);
      assert.equal(typeof feature.has_feedback, 'boolean', `${where}: has_feedback`);
    }
  }
});

test('no device is polled by Gladys: the integration refreshes on its own timer', async () => {
  const snapshot = await readSnapshot();
  for (const device of buildDiscoveredDevices(createFakeGladys(), snapshot, config)) {
    assert.equal(device.poll_frequency, undefined, device.name);
  }
});

test('external ids come from FamilyWall ids, never from names', async () => {
  const snapshot = await readSnapshot();
  const gladys = createFakeGladys();
  assert.equal(agenda.deviceExternalId(gladys, snapshot), 'ext:test-integration:agenda:1234567');
  assert.equal(list.deviceExternalId(gladys, snapshot.lists[0]), 'ext:test-integration:list:101');
  assert.equal(listPlatformId('taskList/987'), '987');

  const renamed = {
    ...snapshot,
    familyName: 'Autre nom',
    lists: snapshot.lists.map((entry) => ({ ...entry, name: 'Renommée' })),
  };
  const ids = (snap) =>
    buildDiscoveredDevices(gladys, snap, config).flatMap((device) => [
      device.external_id,
      ...device.features.map((feature) => feature.external_id),
    ]);
  assert.deepEqual(ids(renamed), ids(snapshot), 'renaming changes no id');
  assert.equal(new Set(ids(snapshot)).size, ids(snapshot).length, 'ids are unique');
});

test('device and feature names follow the language of the configuration', async () => {
  const snapshot = await readSnapshot();
  const gladys = createFakeGladys();
  const [calendar] = buildDiscoveredDevices(gladys, snapshot, normalizeConfig({ language: 'en' }));
  assert.equal(calendar.name, 'Calendar Famille Martin');
  assert.deepEqual(
    calendar.features.map((feature) => feature.name),
    ['Events today', 'Upcoming events', 'Next event'],
  );
  const [kalender] = buildDiscoveredDevices(gladys, snapshot, normalizeConfig({ language: 'de' }));
  assert.equal(kalender.name, 'Kalender Famille Martin');
});

test('the calendar counts today, the coming days, and names the next event', async () => {
  const snapshot = await readSnapshot();
  // Today: the swimming pool (this morning, over) and the dentist (14:30).
  assert.deepEqual(
    eventsToday(snapshot, NOW).map((event) => event.name),
    ['Piscine', 'Dentiste'],
  );
  // Coming up: the dentist and the birthday (all day, Wednesday).
  assert.deepEqual(
    upcomingEvents(snapshot, NOW, 7).map((event) => event.name),
    ['Dentiste', 'Anniversaire de Léa'],
  );
  assert.deepEqual(
    upcomingEvents(snapshot, NOW, 1).map((event) => event.name),
    ['Dentiste'],
    'the horizon applies',
  );
  assert.equal(
    describeNextEvent(snapshot, { now: NOW, days: 7, language: 'fr' }),
    '14:30 · Dentiste',
  );

  const evening = new Date('2026-11-30T20:00:00.000Z');
  assert.equal(
    describeNextEvent(snapshot, { now: evening, days: 7, language: 'en' }),
    'Wed, Dec 2 · Anniversaire de Léa',
  );
  const later = new Date('2026-12-10T00:00:00.000Z');
  assert.equal(
    describeNextEvent(snapshot, { now: later, days: 7, language: 'de' }),
    'Kein anstehender Termin',
  );
});

test('a list publishes what is left to do', async () => {
  const snapshot = await readSnapshot();
  const [shopping, todo] = snapshot.lists;
  assert.equal(describeOpenItems(shopping, 'fr'), 'Lait, Œufs (12)');
  assert.equal(describeOpenItems(todo, 'fr'), 'Plus rien');
  assert.equal(describeOpenItems(todo, 'es'), 'Nada pendiente');

  const long = {
    ...shopping,
    items: Array.from({ length: 80 }, (_, i) => ({
      id: `t${i}`,
      text: `Article ${i}`,
      completed: false,
    })),
  };
  const text = describeOpenItems(long, 'fr');
  assert.ok(text.length <= 250 && text.endsWith('…'), 'a long list is cut');
});

test('the states cover every feature published', async () => {
  const snapshot = await readSnapshot();
  const gladys = createFakeGladys();
  const featureIds = buildDiscoveredDevices(gladys, snapshot, config).flatMap((device) =>
    device.features.map((feature) => feature.external_id),
  );
  const states = buildStates(gladys, snapshot, { config, now: NOW });
  assert.deepEqual(
    states.map((state) => state.device_feature_external_id).sort(),
    [...featureIds].sort(),
  );
  // Text features publish `text`, the others a number.
  const textFeatures = new Set(
    buildDiscoveredDevices(gladys, snapshot, config)
      .flatMap((device) => device.features)
      .filter((feature) => feature.category === DEVICE_FEATURE_CATEGORIES.TEXT)
      .map((feature) => feature.external_id),
  );
  for (const state of states) {
    if (textFeatures.has(state.device_feature_external_id)) {
      assert.equal(typeof state.text, 'string');
    } else {
      assert.ok(Number.isInteger(state.state));
    }
  }
  await gladys.publishStates(states);
});
