import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FamilyWallService, findOpenItem, normalizeText } from '../src/service.js';
import { TEXTS } from '../src/i18n.js';
import { SHOPPING_LIST_ID, createFakeFamilyWall } from './helpers/fake-familywall.js';
import { CREDENTIALS, setup } from './helpers/setup.js';

test('on connection: devices, states and connection status are published', async () => {
  const { gladys } = await setup();
  assert.deepEqual(
    gladys.fake.discoveredDevices.map((device) => device.external_id),
    [
      'ext:test-integration:agenda:1234567',
      'ext:test-integration:list:101',
      'ext:test-integration:list:102',
    ],
  );
  assert.deepEqual(gladys.fake.connectionStatus, { connected: true });
  assert.equal(gladys.fake.lastState('ext:test-integration:agenda:1234567:events-today'), 2);
  assert.equal(gladys.fake.lastState('ext:test-integration:list:101:remaining'), 2);
  assert.equal(gladys.fake.sceneEvents.length, 0, 'the first read is a baseline');
});

test('without credentials: no request, and the status says what to fill in', async () => {
  const familyWall = createFakeFamilyWall();
  const { gladys } = await setup({ config: {}, familywall: familyWall });
  assert.equal(familyWall.requests.length, 0);
  assert.deepEqual(gladys.fake.connectionStatus, {
    connected: false,
    message: TEXTS.missingCredentials,
  });
  assert.equal(gladys.fake.discoveredDevices.length, 0);
});

test('a wrong password shows in the connection status', async () => {
  const { gladys } = await setup({ config: { ...CREDENTIALS, password: 'wrong' } });
  assert.deepEqual(gladys.fake.connectionStatus, { connected: false, message: TEXTS.authFailed });
});

test('FamilyWall unreachable: the status says so, and comes back with the service', async () => {
  const { gladys, familyWall, service } = await setup();
  familyWall.unreachable = true;
  await assert.rejects(service.refresh());
  assert.deepEqual(gladys.fake.connectionStatus, { connected: false, message: TEXTS.unreachable });
  familyWall.unreachable = false;
  await service.refresh();
  assert.deepEqual(gladys.fake.connectionStatus, { connected: true });
});

test('the connection status is sent only when it changes', async () => {
  const { gladys, service } = await setup();
  await service.refresh();
  await service.refresh();
  assert.equal(gladys.fake.connectionStatuses.length, 1);
});

test('unchanged states are not sent again', async () => {
  const { gladys, service } = await setup();
  const before = gladys.fake.states.length;
  await service.refresh();
  assert.equal(gladys.fake.states.length, before);
});

test('a new list in FamilyWall is published to the Discovery screen', async () => {
  const { gladys, familyWall, service } = await setup();
  familyWall.data.lists.push({ metaId: 'taskList/103', name: 'Cadeaux', items: [] });
  await service.refresh();
  assert.equal(gladys.fake.discoveredDevices.length, 4);
  assert.equal(gladys.fake.discoveredDevices[3].name, 'FamilyWall Cadeaux');
});

test('a scan request reads FamilyWall again', async () => {
  const { gladys, familyWall } = await setup();
  const before = familyWall.endpoints('taskgettasklists').length;
  await gladys.fake.scanRequest();
  assert.equal(familyWall.endpoints('taskgettasklists').length, before + 1);
});

test('a device created by the user gets its states right away', async () => {
  const { gladys } = await setup();
  const [calendar] = gladys.fake.discoveredDevices;
  const before = gladys.fake.states.length;
  await gladys.fake.deviceCreated({ ...calendar });
  assert.ok(gladys.fake.states.length > before, 'the forgotten states are sent again');
});

test('another account in the configuration starts from scratch', async () => {
  const { gladys, service } = await setup();
  await gladys.fake.configUpdated({ email: 'bob@example.com', password: 'secret' });
  assert.equal(service.snapshot, null, 'nothing kept from the previous account');
  assert.deepEqual(gladys.fake.connectionStatus, { connected: false, message: TEXTS.authFailed });
});

test('the refresh timer follows the configured interval', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const familyWall = createFakeFamilyWall();
  const { gladys } = await setup({
    config: { ...CREDENTIALS, poll_frequency: 120 },
    connect: false,
  });
  const service = new FamilyWallService(gladys, { fetch: familyWall.fetch });
  service.setConfig({ ...CREDENTIALS, poll_frequency: 120 });
  service.start();
  try {
    t.mock.timers.tick(119_000);
    assert.equal(familyWall.requests.length, 0);
    t.mock.timers.tick(1_000);
    await service.queue;
    assert.ok(familyWall.endpoints('taskgettasklists').length === 1, 'read once at 120 s');
  } finally {
    service.stop();
  }
});

test('the disconnection stops the timer', async () => {
  const { gladys, service } = await setup();
  service.start();
  await gladys.disconnect();
  assert.equal(service.timer, null);
});

test('items are found without minding case and accents', () => {
  assert.equal(normalizeText('  ŒUFS Frais '), 'oeufs frais');
  const shopping = {
    items: [
      { id: '1', text: 'Lait demi-écrémé', completed: false },
      { id: '2', text: 'Lait', completed: false },
      { id: '3', text: 'Café', completed: true },
    ],
  };
  assert.equal(findOpenItem(shopping, 'lait').id, '2', 'the same text first');
  assert.equal(findOpenItem(shopping, 'ecreme').id, '1', 'else a part of it');
  assert.equal(findOpenItem(shopping, 'cafe'), undefined, 'ticked off already');
  assert.equal(findOpenItem(shopping, '  '), undefined);
});

test('the shopping list is read from the right FamilyWall list', async () => {
  const { service } = await setup();
  const shopping = service.snapshot.lists.find((entry) => entry.id === SHOPPING_LIST_ID);
  assert.equal(shopping.type, 'shopping');
  assert.equal(shopping.items.length, 3);
});
