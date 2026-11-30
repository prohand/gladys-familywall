import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { SCENE_ACTIONS } from '../src/scenes.js';
import { ITEM_ADDED_TRIGGER, ITEM_COMPLETED_TRIGGER } from '../src/devices/list.js';
import { EVENT_UPCOMING_TRIGGER } from '../src/devices/agenda.js';
import { SHOPPING_LIST_ID, addItemElsewhere } from './helpers/fake-familywall.js';
import { setup } from './helpers/setup.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);

const SHOPPING_DEVICE = 'ext:test-integration:list:101';
const CALENDAR_DEVICE = 'ext:test-integration:agenda:1234567';

const declarationOf = (list, key) => manifest[list].find((entry) => entry.key === key);
const keysOf = (list) => (list ?? []).map((entry) => entry.key);

// Every key of a scene event must be a declared filter or variable: the core
// drops the others.
function assertDeclared(event) {
  const declaration = declarationOf('scene_triggers', event.key);
  const declared = [...keysOf(declaration.fields), ...keysOf(declaration.variables)];
  for (const key of Object.keys(event.data)) {
    assert.ok(declared.includes(key), `${event.key}: "${key}" is not declared`);
  }
}

// --- Triggers ----------------------------------------------------------------

test('an item added in the FamilyWall app fires list_item_added', async () => {
  const { gladys, familyWall, service } = await setup();
  addItemElsewhere(familyWall, SHOPPING_LIST_ID, 'Beurre');
  await service.refresh();
  assert.deepEqual(gladys.fake.sceneEvents, [
    {
      key: ITEM_ADDED_TRIGGER,
      data: { device: SHOPPING_DEVICE, list: 'Courses', remaining: 3, item: 'Beurre' },
    },
  ]);
  assertDeclared(gladys.fake.sceneEvents[0]);
  await service.refresh();
  assert.equal(gladys.fake.sceneEvents.length, 1, 'one event per change');
});

test('an item ticked off in the FamilyWall app fires list_item_completed', async () => {
  const { gladys, familyWall, service } = await setup();
  familyWall.list(SHOPPING_LIST_ID).items[1].complete = 'true';
  await service.refresh();
  assert.deepEqual(gladys.fake.sceneEvents, [
    {
      key: ITEM_COMPLETED_TRIGGER,
      data: { device: SHOPPING_DEVICE, list: 'Courses', remaining: 1, item: 'Œufs (12)' },
    },
  ]);
  assertDeclared(gladys.fake.sceneEvents[0]);
});

test('an item added already ticked off, or a new list, fires nothing', async () => {
  const { gladys, familyWall, service } = await setup();
  addItemElsewhere(familyWall, SHOPPING_LIST_ID, 'Sel').complete = 'true';
  familyWall.data.lists.push({
    metaId: 'taskList/103',
    name: 'Cadeaux',
    items: [{ metaId: 'task/900', text: 'Livre', complete: 'false' }],
  });
  await service.refresh();
  assert.equal(gladys.fake.sceneEvents.length, 0);
});

test('event_upcoming fires once, reminder_minutes before a timed event', async () => {
  const { gladys, service, advance } = await setup();
  // 10:00 in Paris; the dentist is at 14:30, the reminder 15 minutes before.
  advance(4 * 60 + 10); // 14:10: too early
  await service.refresh();
  assert.equal(gladys.fake.sceneEvents.length, 0);

  advance(6); // 14:16
  await service.refresh();
  assert.deepEqual(gladys.fake.sceneEvents, [
    {
      key: EVENT_UPCOMING_TRIGGER,
      data: {
        kind: 'timed',
        event: 'Dentiste',
        location: 'Cabinet du Dr Roux',
        start_time: '14:30',
        minutes_until: 14,
      },
    },
  ]);
  assertDeclared(gladys.fake.sceneEvents[0]);

  advance(5);
  await service.refresh();
  assert.equal(gladys.fake.sceneEvents.length, 1, 'not twice');
});

test('event_upcoming fires at midnight for an all-day event', async () => {
  const { gladys, service, clock } = await setup();
  clock.now = new Date('2026-12-01T23:02:00.000Z'); // 00:02 on 2 December in Paris
  await service.refresh();
  const event = gladys.fake.sceneEvents.find((entry) => entry.data.event === 'Anniversaire de Léa');
  assert.equal(event.data.kind, 'all_day');
  assert.equal(event.data.minutes_until, 0);
});

test('a refresh long after the reminder time fires nothing (no flood after a restart)', async () => {
  const { gladys, service, advance } = await setup();
  advance(4 * 60 + 40); // 14:40: the dentist has started
  await service.refresh();
  assert.equal(gladys.fake.sceneEvents.length, 0);
});

test('reminder_minutes: 0 fires at the start', async () => {
  const { gladys, service, advance } = await setup({
    config: { email: 'alice@example.com', password: 'secret', reminder_minutes: 0 },
  });
  advance(4 * 60 + 20); // 14:20
  await service.refresh();
  assert.equal(gladys.fake.sceneEvents.length, 0);
  advance(11); // 14:31
  await service.refresh();
  assert.equal(gladys.fake.sceneEvents[0].data.minutes_until, 0);
});

// --- Actions -----------------------------------------------------------------

test('every scene action of the manifest has a handler, and vice versa', () => {
  assert.deepEqual(keysOf(manifest.scene_actions).sort(), Object.keys(SCENE_ACTIONS).sort());
});

test('add_list_item adds the item in FamilyWall and fires no trigger (no loop)', async () => {
  const { gladys, familyWall } = await setup();
  const ack = await gladys.fake.sceneAction('add_list_item', {
    list: SHOPPING_DEVICE,
    item: '  Farine ',
  });
  assert.equal(ack.success, true, ack.error);
  assert.deepEqual(Object.keys(ack.data.outputs).sort(), ['item_id', 'remaining']);
  assert.equal(ack.data.outputs.remaining, 3);
  assert.match(ack.data.outputs.item_id, /^task\//);
  assert.ok(familyWall.list(SHOPPING_LIST_ID).items.some((item) => item.text === 'Farine'));
  assert.equal(gladys.fake.lastState(`${SHOPPING_DEVICE}:remaining`), 3, 'state up to date');
  assert.equal(gladys.fake.sceneEvents.length, 0);
});

test('add_list_item refuses a device that is not a list, and an empty item', async () => {
  const { gladys } = await setup();
  const notAList = await gladys.fake.sceneAction('add_list_item', {
    list: CALENDAR_DEVICE,
    item: 'Farine',
  });
  assert.equal(notAList.success, false);
  const empty = await gladys.fake.sceneAction('add_list_item', {
    list: SHOPPING_DEVICE,
    item: ' ',
  });
  assert.equal(empty.success, false);
});

test('complete_list_item ticks off the named item, without firing the trigger', async () => {
  const { gladys, familyWall } = await setup();
  const ack = await gladys.fake.sceneAction('complete_list_item', {
    list: SHOPPING_DEVICE,
    item: 'oeufs',
  });
  assert.deepEqual(ack.data.outputs, { completed: true, item: 'Œufs', remaining: 1 });
  assert.equal(familyWall.list(SHOPPING_LIST_ID).items[1].complete, 'true');
  assert.equal(gladys.fake.sceneEvents.length, 0);

  const missing = await gladys.fake.sceneAction('complete_list_item', {
    list: SHOPPING_DEVICE,
    item: 'Chocolat',
  });
  assert.deepEqual(missing.data.outputs, { completed: false, item: '', remaining: 1 });
});

test('refresh reads FamilyWall and outputs the calendar summary', async () => {
  const { gladys, familyWall } = await setup();
  const before = familyWall.endpoints('evtlistinterval').length;
  const ack = await gladys.fake.sceneAction('refresh', {});
  assert.equal(familyWall.endpoints('evtlistinterval').length, before + 1);
  assert.deepEqual(ack.data.outputs, {
    events_today: 2,
    upcoming_events: 2,
    next_event: '14:30 · Dentiste',
  });
});

test('every output a handler resolves is declared in the manifest', async () => {
  const { gladys } = await setup();
  const runs = {
    add_list_item: { list: SHOPPING_DEVICE, item: 'Riz' },
    complete_list_item: { list: SHOPPING_DEVICE, item: 'Riz' },
    refresh: {},
  };
  for (const [key, fields] of Object.entries(runs)) {
    const ack = await gladys.fake.sceneAction(key, fields);
    assert.equal(ack.success, true, `${key}: ${ack.error}`);
    assert.deepEqual(
      Object.keys(ack.data.outputs).sort(),
      keysOf(declarationOf('scene_actions', key).outputs).sort(),
      key,
    );
  }
});

test('a scene action on an unconfigured integration fails with a clear message', async () => {
  const { gladys } = await setup({ config: {} });
  const ack = await gladys.fake.sceneAction('refresh', {});
  assert.equal(ack.success, false);
  assert.match(ack.error, /not configured/);
});
