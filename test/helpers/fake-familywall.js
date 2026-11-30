// -----------------------------------------------------------------------------
// An in-memory FamilyWall, answering the requests of src/familywall.js the way
// api.familywall.com does (form-encoded POST, `{ a00: ... }` envelopes, the
// JSESSIONID cookie). The tests never touch the network: they hand its `fetch`
// to the integration.
//
// This file holds no test; node --test runs it as an empty test file.
// -----------------------------------------------------------------------------

// The instant the tests live in: Monday 30 November 2026, 10:00 in Paris.
export const NOW = new Date('2026-11-30T09:00:00.000Z');

export const FAMILY_ID = '1234567';
export const SHOPPING_LIST_ID = 'taskList/101';
export const TODO_LIST_ID = 'taskList/102';

export function defaultData() {
  return {
    family: {
      family_id: FAMILY_ID,
      metaId: `family/${FAMILY_ID}`,
      name: 'Famille Martin',
      members: [
        {
          accountId: 'acc1',
          firstName: 'Alice',
          name: 'Alice Martin',
          timeZone: 'Europe/Paris',
          isloggedaccount: 'true',
        },
        {
          accountId: 'acc2',
          firstName: 'Bruno',
          name: 'Bruno Martin',
          timeZone: 'Europe/Paris',
          isloggedaccount: 'false',
        },
      ],
    },
    lists: [
      {
        metaId: SHOPPING_LIST_ID,
        name: 'Courses',
        taskListType: 'SHOPPING_LIST',
        items: [
          { metaId: 'task/1', taskListId: SHOPPING_LIST_ID, text: 'Lait', complete: 'false' },
          {
            metaId: 'task/2',
            taskListId: SHOPPING_LIST_ID,
            text: 'Œufs',
            quantity: '12',
            complete: 'false',
          },
          { metaId: 'task/3', taskListId: SHOPPING_LIST_ID, text: 'Pain', complete: 'true' },
        ],
      },
      {
        metaId: TODO_LIST_ID,
        name: 'À faire',
        taskListType: 'TODOS',
        items: [],
      },
    ],
    events: [
      {
        eventId: 'event/1',
        eventMasterId: 'event/1',
        text: 'Piscine',
        startDate: '2026-11-30T07:00:00.000Z',
        endDate: '2026-11-30T08:00:00.000Z',
        allDay: 'false',
        where: '',
      },
      {
        eventId: 'event/2',
        eventMasterId: 'event/2',
        text: 'Dentiste',
        startDate: '2026-11-30T13:30:00.000Z',
        endDate: '2026-11-30T14:30:00.000Z',
        allDay: 'false',
        where: 'Cabinet du Dr Roux',
      },
      {
        eventId: 'event/3',
        eventMasterId: 'event/3',
        text: 'Anniversaire de Léa',
        startDate: '2026-12-02T00:00:00.000Z',
        endDate: '2026-12-02T23:59:59.000Z',
        allDay: 'true',
      },
    ],
  };
}

const json = (body, headers = {}) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json', ...headers },
  });

const ok = (result) => json({ a00: { r: { r: result } } });

/**
 * @param {{ email?: string, password?: string, data?: object }} options
 */
export function createFakeFamilyWall({
  email = 'alice@example.com',
  password = 'secret',
  data = defaultData(),
} = {}) {
  const fake = {
    data,
    // Every request: { endpoint, fields, headers }.
    requests: [],
    session: null,
    sessionCount: 0,
    nextItemId: 100,
    // Set to make the next requests fail at the network level.
    unreachable: false,

    expireSession() {
      fake.session = null;
    },

    list(id) {
      return fake.data.lists.find((entry) => entry.metaId === id);
    },

    endpoints(name) {
      return fake.requests.filter((request) => request.endpoint === name);
    },

    async fetch(url, init) {
      const endpoint = new URL(url).pathname.split('/').pop();
      const fields = Object.fromEntries(new URLSearchParams(init.body));
      fake.requests.push({ endpoint, fields, headers: init.headers });
      if (fake.unreachable) {
        throw new TypeError('fetch failed');
      }
      if (endpoint === 'log2in') {
        if (fields.a00identifier !== email || fields.a00password !== password) {
          return json({ a00: { ex: { ex: { message: 'BADLOGIN' } } } });
        }
        fake.sessionCount += 1;
        fake.session = `session-${fake.sessionCount}`;
        return json(
          { a00: { r: { r: { tokenCsrf: `csrf-${fake.sessionCount}` } } } },
          { 'set-cookie': `JSESSIONID=${fake.session}; Path=/api; Secure; HttpOnly` },
        );
      }
      const authorized =
        fake.session &&
        init.headers.cookie === `JSESSIONID=${fake.session}` &&
        init.headers.tokencsrf === `csrf-${fake.sessionCount}`;
      if (!authorized) {
        return json({ a00: { un: { un: { FiZClassId: '501', message: 'NOAUTHENT' } } } });
      }
      switch (endpoint) {
        case 'accgetallfamily':
          return ok(fake.data.family);
        case 'taskgettasklists':
          return ok(
            fake.data.lists.map(({ items, ...summary }) => ({
              ...summary,
              totalTaskNumber: items.length,
              remainingTaskNumber: items.filter((item) => item.complete !== 'true').length,
            })),
          );
        case 'tasklist': {
          const target = fake.list(fields.a00listId);
          return target ? ok(target.items) : json({ a00: { ex: { ex: { message: 'NOTFOUND' } } } });
        }
        case 'evtlistinterval':
          return ok(fake.data.events);
        case 'taskcreate2': {
          const target = fake.list(fields.taskListId);
          const item = {
            metaId: `task/${(fake.nextItemId += 1)}`,
            taskListId: fields.taskListId,
            text: fields.text,
            complete: 'false',
          };
          target.items.push(item);
          return ok(item);
        }
        case 'taskmark': {
          const item = fake.data.lists
            .flatMap((entry) => entry.items)
            .find((entry) => entry.metaId === fields.a00taskId);
          item.complete = fields.a00complete;
          return ok('true');
        }
        default:
          return json({ a00: { ex: { ex: { message: `unknown endpoint ${endpoint}` } } } });
      }
    },
  };
  fake.fetch = fake.fetch.bind(fake);
  return fake;
}

/** What another family member does in the FamilyWall app. */
export function addItemElsewhere(fake, listId, text) {
  const item = {
    metaId: `task/${(fake.nextItemId += 1)}`,
    taskListId: listId,
    text,
    complete: 'false',
  };
  fake.list(listId).items.push(item);
  return item;
}
