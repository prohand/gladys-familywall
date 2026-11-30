import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ERROR_KINDS,
  FamilyWallClient,
  normalizeListType,
  parseEnvelope,
  parseEvents,
  parseFamily,
  parseListItems,
  parseLists,
  zonedMidnight,
} from '../src/familywall.js';
import { FAMILY_ID, SHOPPING_LIST_ID, createFakeFamilyWall } from './helpers/fake-familywall.js';

const newClient = (fake, password = 'secret') =>
  new FamilyWallClient({ email: 'alice@example.com', password, fetch: fake.fetch });

test('login opens a session, then every call carries its cookie and CSRF token', async () => {
  const fake = createFakeFamilyWall();
  const client = newClient(fake);
  const family = await client.getFamily();
  assert.equal(family.familyId, FAMILY_ID);
  assert.deepEqual(
    fake.requests.map((request) => request.endpoint),
    ['log2in', 'accgetallfamily'],
  );
  const [login, call] = fake.requests;
  assert.equal(login.fields.partnerScope, 'Family');
  assert.equal(login.fields.a00identifier, 'alice@example.com');
  assert.equal(login.headers.cookie, undefined, 'no session before the login');
  assert.equal(call.headers.cookie, 'JSESSIONID=session-1');
  assert.equal(call.headers.tokencsrf, 'csrf-1');
});

test('a wrong password is an authentication error', async () => {
  const fake = createFakeFamilyWall();
  await assert.rejects(newClient(fake, 'wrong').getLists(), (err) => {
    assert.equal(err.kind, ERROR_KINDS.AUTH);
    assert.ok(!err.message.includes('wrong'), 'the password is never in a message');
    return true;
  });
});

test('missing credentials fail before any request', async () => {
  const fake = createFakeFamilyWall();
  const client = new FamilyWallClient({ email: '', password: '', fetch: fake.fetch });
  await assert.rejects(client.getLists(), { kind: ERROR_KINDS.AUTH });
  assert.equal(fake.requests.length, 0);
});

test('an expired session is renewed once, transparently', async () => {
  const fake = createFakeFamilyWall();
  const client = newClient(fake);
  await client.getLists();
  fake.expireSession();
  const lists = await client.getLists();
  assert.equal(lists.length, 2);
  assert.equal(fake.endpoints('log2in').length, 2, 'logged in again');
});

test('a network failure is reported as such', async () => {
  const fake = createFakeFamilyWall();
  fake.unreachable = true;
  await assert.rejects(newClient(fake).getLists(), { kind: ERROR_KINDS.NETWORK });
});

test('an HTTP error is reported as a network error', async () => {
  const client = new FamilyWallClient({
    email: 'a@b.c',
    password: 'x',
    fetch: async () => new Response('Bad gateway', { status: 502 }),
  });
  await assert.rejects(client.login(), { kind: ERROR_KINDS.NETWORK });
});

test('parseEnvelope unwraps a result and classifies the errors', () => {
  assert.deepEqual(parseEnvelope('{"a00":{"r":{"r":[1,2]}}}', 'x'), [1, 2]);
  assert.throws(() => parseEnvelope('<html>login</html>', 'x'), { kind: ERROR_KINDS.SESSION });
  assert.throws(() => parseEnvelope('not json', 'x'), { kind: ERROR_KINDS.API });
  assert.throws(() => parseEnvelope('{"b":1}', 'x'), { kind: ERROR_KINDS.API });
  assert.throws(
    () => parseEnvelope('{"a00":{"un":{"un":{"FiZClassId":"501","message":"NOAUTHENT"}}}}', 'x'),
    { kind: ERROR_KINDS.SESSION },
  );
  assert.throws(() => parseEnvelope('{"a00":{"un":{"un":{"FiZClassId":"502"}}}}', 'x'), {
    kind: ERROR_KINDS.API,
  });
  assert.throws(() => parseEnvelope('{"a00":{"ex":{"ex":{}}}}', 'log2in'), {
    kind: ERROR_KINDS.AUTH,
  });
  assert.throws(() => parseEnvelope('{"a00":{"ex":{"ex":{}}}}', 'tasklist'), {
    kind: ERROR_KINDS.API,
  });
  assert.throws(() => parseEnvelope('{"a00":{"r":{}}}', 'x'), { kind: ERROR_KINDS.API });
});

test('parseFamily reads the family, its members and the time zone of the account', () => {
  const family = parseFamily([
    {
      family_id: '42',
      name: 'Les Dupont',
      members: [
        { accountId: 'a', firstName: 'Paul', timeZone: 'America/Montreal' },
        { accountId: 'b', firstName: 'Zoé', timeZone: 'Europe/Paris', isloggedaccount: 'true' },
        { firstName: 'no id' },
      ],
    },
  ]);
  assert.equal(family.familyId, '42');
  assert.equal(family.name, 'Les Dupont');
  assert.equal(family.timeZone, 'Europe/Paris', 'the logged account wins');
  assert.deepEqual(
    family.members.map((member) => member.accountId),
    ['a', 'b'],
  );
  assert.throws(() => parseFamily({ name: 'no id' }), { kind: ERROR_KINDS.API });
  assert.throws(() => parseFamily(null), { kind: ERROR_KINDS.API });
});

test('list types are normalized, whatever the FamilyWall version names them', () => {
  assert.equal(normalizeListType('SHOPPING'), 'shopping');
  assert.equal(normalizeListType('SHOPPING_LIST'), 'shopping');
  assert.equal(normalizeListType('TODO'), 'todo');
  assert.equal(normalizeListType('TODOS'), 'todo');
  assert.equal(normalizeListType('WISHLIST'), 'other');
  assert.equal(normalizeListType(undefined), 'other');
});

test('parseLists and parseListItems accept the bare and the wrapped shapes', () => {
  const lists = parseLists({ taskLists: [{ metaId: 'taskList/1', name: 'A', type: 'TODO' }, {}] });
  assert.deepEqual(lists, [{ id: 'taskList/1', name: 'A', type: 'todo' }]);
  assert.throws(() => parseLists('nope'), { kind: ERROR_KINDS.API });

  const items = parseListItems({
    list: {
      items: [
        { metaId: 'task/1', text: 'Lait', complete: 'true' },
        { metaId: 'task/2', text: 'Pain', complete: false, quantity: 2 },
        { metaId: 'task/3' },
      ],
    },
  });
  assert.deepEqual(items, [
    { id: 'task/1', text: 'Lait', completed: true },
    { id: 'task/2', text: 'Pain', completed: false, quantity: '2' },
  ]);
  assert.throws(() => parseListItems(42), { kind: ERROR_KINDS.API });
});

test('an all-day event covers its calendar dates in the family time zone', () => {
  const [event] = parseEvents(
    [
      {
        eventId: 'e',
        text: 'Vacances',
        startDate: '2026-12-21T00:00:00.000Z',
        endDate: '2026-12-23T23:59:59.000Z',
        allDay: 'true',
      },
    ],
    'Europe/Paris',
  );
  assert.equal(event.allDay, true);
  assert.equal(event.start.toISOString(), '2026-12-20T23:00:00.000Z', 'Paris midnight');
  assert.equal(event.end.toISOString(), '2026-12-23T23:00:00.000Z', 'end exclusive');
});

test('timed events are sorted, deduplicated, and the malformed ones skipped', () => {
  const events = parseEvents(
    {
      events: [
        {
          eventId: 'b',
          text: 'B',
          startDate: '2026-12-01T10:00:00Z',
          endDate: '2026-12-01T11:00:00Z',
        },
        { eventId: 'a', text: 'A', startDate: '2026-12-01T08:00:00Z', where: 'École' },
        { eventId: 'a', text: 'A', startDate: '2026-12-01T08:00:00Z', where: 'École' },
        { eventId: 'c', text: 'C', startDate: 'not a date' },
        { text: 'no id', startDate: '2026-12-01T08:00:00Z' },
      ],
    },
    'Europe/Paris',
  );
  assert.deepEqual(
    events.map((event) => [event.id, event.location]),
    [
      ['a', 'École'],
      ['b', ''],
    ],
  );
  assert.equal(events[0].end.getTime(), events[0].start.getTime(), 'no end: a point in time');
  assert.throws(() => parseEvents('nope', 'UTC'), { kind: ERROR_KINDS.API });
});

test('zonedMidnight follows the daylight saving time', () => {
  assert.equal(
    zonedMidnight(2026, 7, 14, 'Europe/Paris').toISOString(),
    '2026-07-13T22:00:00.000Z',
  );
  assert.equal(
    zonedMidnight(2026, 1, 14, 'Europe/Paris').toISOString(),
    '2026-01-13T23:00:00.000Z',
  );
  assert.equal(zonedMidnight(2026, 1, 32, 'UTC').toISOString(), '2026-02-01T00:00:00.000Z');
});

test('getEvents asks the family calendar over the requested window', async () => {
  const fake = createFakeFamilyWall();
  const from = new Date('2026-11-29T23:00:00.000Z');
  const to = new Date('2026-12-07T09:00:00.000Z');
  const events = await newClient(fake).getEvents(FAMILY_ID, from, to, 'Europe/Paris');
  assert.equal(events.length, 3);
  const [request] = fake.endpoints('evtlistinterval');
  assert.equal(request.fields.calendarId, `calendar/${FAMILY_ID}`);
  assert.equal(request.fields.a00from, from.toISOString());
  assert.equal(request.fields.a00to, to.toISOString());
});

test('addListItem shares the item with every member, setItemCompleted ticks it off', async () => {
  const fake = createFakeFamilyWall();
  const client = newClient(fake);
  const id = await client.addListItem(SHOPPING_LIST_ID, 'Beurre', ['acc1', 'acc2']);
  const [create] = fake.endpoints('taskcreate2');
  assert.equal(create.fields.taskListId, SHOPPING_LIST_ID);
  assert.equal(create.fields.text, 'Beurre');
  assert.equal(create.fields.toAll, 'true');
  assert.equal(create.fields['assignee.0'], 'acc1');
  assert.equal(create.fields['assignee.1'], 'acc2');
  assert.match(id, /^task\//);

  await client.setItemCompleted(id, true);
  const item = fake.list(SHOPPING_LIST_ID).items.find((entry) => entry.metaId === id);
  assert.equal(item.complete, 'true');
});
