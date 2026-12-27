// -----------------------------------------------------------------------------
// FamilyWall cloud client.
//
// FamilyWall publishes no official API: this client speaks the protocol of its
// web app (https://api.familywall.com/api/<endpoint>), as documented by the
// open-source projects `familywall-api` (Node.js) and `familywall-mcp`
// (Python). Every call is a form-encoded POST; every answer is a JSON envelope
// `{ a00: { r: { r: <result> } } }`, or `{ a00: { ex: ... } }` for an error and
// `{ a00: { un: ... } }` when the session is no longer valid.
//
// The session lives in memory only (the container rootfs is read-only and
// nothing here is worth persisting): a JSESSIONID cookie plus a CSRF token,
// renewed by logging in again when FamilyWall says the session expired.
//
// Never log the password, the session cookie or the CSRF token.
// -----------------------------------------------------------------------------

import { dateFormatter } from './dateFormatter.js';

export const FAMILYWALL_API_URL = 'https://api.familywall.com/api';

const REQUEST_TIMEOUT_MS = 15_000;

// Error kinds, so the callers can tell the user what to do.
export const ERROR_KINDS = {
  AUTH: 'auth', // wrong e-mail or password
  SESSION: 'session', // the session expired (handled here by logging in again)
  NETWORK: 'network', // FamilyWall unreachable, timeout, HTTP error
  API: 'api', // FamilyWall refused the request or answered something unexpected
};

export class FamilyWallError extends Error {
  constructor(message, kind, endpoint) {
    super(message);
    this.name = 'FamilyWallError';
    this.kind = kind;
    this.endpoint = endpoint;
  }
}

const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

function pickString(record, keys) {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim() !== '') {
      return value.trim();
    }
    if (typeof value === 'number' && Number.isFinite(value)) {
      return String(value);
    }
  }
  return undefined;
}

// FamilyWall sends booleans as "true"/"false" strings most of the time.
export function toBoolean(value) {
  if (typeof value === 'string') {
    return ['true', '1', 'yes'].includes(value.toLowerCase());
  }
  return value === true || value === 1;
}

// The list types seen in the wild: SHOPPING, SHOPPING_LIST, TODO, TODOS...
export function normalizeListType(raw) {
  const type = String(raw ?? '').toUpperCase();
  if (type.includes('SHOP')) {
    return 'shopping';
  }
  if (type.startsWith('TODO')) {
    return 'todo';
  }
  return 'other';
}

// A collection may come bare or wrapped under one of these keys.
function extractArray(value, keys) {
  if (Array.isArray(value)) {
    return value;
  }
  if (isRecord(value)) {
    for (const key of keys) {
      if (Array.isArray(value[key])) {
        return value[key];
      }
    }
  }
  return undefined;
}

/**
 * Parse one envelope entry (`a00` by default) of a FamilyWall answer.
 * @returns the result (`a00.r.r`)
 */
export function parseEnvelope(text, endpoint) {
  // An HTML page instead of JSON: the session was bounced to the login page.
  if (text.trimStart().startsWith('<')) {
    throw new FamilyWallError('FamilyWall session expired', ERROR_KINDS.SESSION, endpoint);
  }
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new FamilyWallError('FamilyWall returned invalid JSON', ERROR_KINDS.API, endpoint);
  }
  const call = isRecord(json) ? json.a00 : undefined;
  if (!isRecord(call)) {
    throw new FamilyWallError('FamilyWall returned an unknown envelope', ERROR_KINDS.API, endpoint);
  }
  if ('un' in call) {
    // NOAUTHENT (class 501): not logged in any more. Anything else: refused.
    const detail = isRecord(call.un) && isRecord(call.un.un) ? call.un.un : {};
    const expired =
      String(detail.FiZClassId) === '501' || String(detail.message ?? '').includes('NOAUTHENT');
    throw new FamilyWallError(
      expired ? 'FamilyWall session expired' : 'FamilyWall refused the request',
      expired ? ERROR_KINDS.SESSION : ERROR_KINDS.API,
      endpoint,
    );
  }
  if ('ex' in call) {
    throw new FamilyWallError(
      endpoint === 'log2in'
        ? 'FamilyWall refused the e-mail or the password'
        : 'FamilyWall refused the request',
      endpoint === 'log2in' ? ERROR_KINDS.AUTH : ERROR_KINDS.API,
      endpoint,
    );
  }
  if (!isRecord(call.r) || !('r' in call.r)) {
    throw new FamilyWallError('FamilyWall returned no result', ERROR_KINDS.API, endpoint);
  }
  return call.r.r;
}

// --- Payload parsers (exported for the tests) --------------------------------

/** The family the account belongs to (the first one when there are several). */
export function parseFamily(payload) {
  const family = Array.isArray(payload) ? payload[0] : payload;
  if (!isRecord(family)) {
    throw new FamilyWallError('FamilyWall returned no family', ERROR_KINDS.API, 'accgetallfamily');
  }
  const familyId = pickString(family, ['family_id', 'familyId']);
  if (!familyId) {
    throw new FamilyWallError(
      'FamilyWall returned a family without identifier',
      ERROR_KINDS.API,
      'accgetallfamily',
    );
  }
  const members = (Array.isArray(family.members) ? family.members : [])
    .filter(isRecord)
    .map((member) => ({
      accountId: pickString(member, ['accountId']),
      name: pickString(member, ['firstName', 'name']) ?? '',
      timeZone: pickString(member, ['timeZone']),
      isMe: toBoolean(member.isloggedaccount),
    }))
    .filter((member) => member.accountId);
  const me = members.find((member) => member.isMe);
  return {
    familyId,
    name: pickString(family, ['name']) ?? 'FamilyWall',
    timeZone: me?.timeZone ?? members.find((member) => member.timeZone)?.timeZone,
    members,
  };
}

export function parseLists(payload) {
  const entries = extractArray(payload, ['lists', 'taskLists', 'tasklists', 'results']);
  if (!entries) {
    throw new FamilyWallError(
      'FamilyWall returned a malformed list collection',
      ERROR_KINDS.API,
      'taskgettasklists',
    );
  }
  return entries
    .filter(isRecord)
    .map((entry) => ({
      id: pickString(entry, ['metaId', 'taskListId', 'listId', 'id']),
      name: pickString(entry, ['name', 'title']) ?? '',
      type: normalizeListType(entry.taskListType ?? entry.type),
    }))
    .filter((list) => list.id);
}

export function parseListItems(payload) {
  let entries = extractArray(payload, ['items', 'tasks', 'listItems']);
  if (!entries && isRecord(payload)) {
    const inner = isRecord(payload.list) ? payload.list : payload.taskList;
    entries = isRecord(inner) ? extractArray(inner, ['items', 'tasks', 'listItems']) : undefined;
  }
  if (!entries) {
    throw new FamilyWallError('FamilyWall returned a malformed list', ERROR_KINDS.API, 'tasklist');
  }
  return entries
    .filter(isRecord)
    .map((entry) => {
      const quantity = pickString(entry, ['quantity']);
      return {
        id: pickString(entry, ['metaId', 'taskId', 'id']),
        text: pickString(entry, ['text', 'name', 'title']),
        completed: toBoolean(entry.complete ?? entry.completed ?? entry.checked),
        ...(quantity === undefined ? {} : { quantity }),
      };
    })
    .filter((item) => item.id && item.text);
}

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})/;

/** Offset of `timeZone`'s wall clock against UTC at `instant`, in ms. */
function timeZoneOffsetMs(instant, timeZone) {
  const parts = {};
  for (const part of dateFormatter('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(instant)) {
    parts[part.type] = Number(part.value);
  }
  const asUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  return asUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

/** The instant of midnight, `year-month-day`, in `timeZone`. */
export function zonedMidnight(year, month, day, timeZone) {
  const guess = Date.UTC(year, month - 1, day);
  // Second pass: re-read the offset at the candidate (DST transitions).
  const first = guess - timeZoneOffsetMs(new Date(guess), timeZone);
  return new Date(guess - timeZoneOffsetMs(new Date(first), timeZone));
}

/** The calendar date (`{ year, month, day }`) of `instant` in `timeZone`. */
export function zonedDate(instant, timeZone) {
  const [year, month, day] = dateFormatter('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
    .format(instant)
    .split('-')
    .map(Number);
  return { year, month, day };
}

/**
 * Calendar events. FamilyWall already expands the recurrences. An all-day
 * event is a calendar date (the date part of its UTC timestamps, end
 * inclusive): it becomes the midnights of `timeZone`, end exclusive.
 */
export function parseEvents(payload, timeZone) {
  const entries = extractArray(payload, ['events', 'datas', 'updatedCreated', 'results']);
  if (!entries) {
    throw new FamilyWallError(
      'FamilyWall returned a malformed event collection',
      ERROR_KINDS.API,
      'evtlistinterval',
    );
  }
  const events = [];
  for (const entry of entries.filter(isRecord)) {
    const id = pickString(entry, ['eventId', 'metaId', 'id']);
    const name = pickString(entry, ['text', 'title']) ?? '';
    const rawStart = pickString(entry, ['startDate']);
    const rawEnd = pickString(entry, ['endDate']) ?? rawStart;
    if (!id || !rawStart) {
      continue;
    }
    const allDay = toBoolean(entry.allDay);
    let start;
    let end;
    if (allDay) {
      const s = DATE_ONLY.exec(rawStart);
      const e = DATE_ONLY.exec(rawEnd) ?? s;
      if (!s) {
        continue;
      }
      start = zonedMidnight(Number(s[1]), Number(s[2]), Number(s[3]), timeZone);
      end = zonedMidnight(Number(e[1]), Number(e[2]), Number(e[3]) + 1, timeZone);
    } else {
      start = new Date(rawStart);
      end = new Date(rawEnd);
    }
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      continue;
    }
    events.push({
      id,
      name,
      start,
      end: end < start ? start : end,
      allDay,
      location: pickString(entry, ['where', 'location']) ?? '',
    });
  }
  // The same occurrence can come twice (several calendars): keep one.
  const unique = new Map(events.map((event) => [`${event.id}|${event.start.getTime()}`, event]));
  return [...unique.values()].sort((a, b) => a.start - b.start);
}

// --- The client --------------------------------------------------------------

export class FamilyWallClient {
  /**
   * @param {{ email: string, password: string, fetch?: typeof fetch, baseUrl?: string }} options
   */
  constructor({ email, password, fetch = globalThis.fetch, baseUrl = FAMILYWALL_API_URL }) {
    this.email = email;
    this.password = password;
    this.fetch = fetch;
    this.baseUrl = baseUrl;
    this.session = null; // { jsessionid, csrf }
  }

  async post(endpoint, fields) {
    const headers = {
      accept: 'application/json',
      'content-type': 'application/x-www-form-urlencoded; charset=UTF-8',
    };
    if (this.session) {
      headers.cookie = `JSESSIONID=${this.session.jsessionid}`;
      headers.tokencsrf = this.session.csrf;
    }
    let response;
    try {
      response = await this.fetch(`${this.baseUrl}/${endpoint}`, {
        method: 'POST',
        headers,
        body: new URLSearchParams({ partnerScope: 'Family', ...fields }).toString(),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (err) {
      throw new FamilyWallError(
        `FamilyWall unreachable (${err.name === 'TimeoutError' ? 'timeout' : err.message})`,
        ERROR_KINDS.NETWORK,
        endpoint,
      );
    }
    if (response.status === 401 || response.status === 403) {
      throw new FamilyWallError('FamilyWall session expired', ERROR_KINDS.SESSION, endpoint);
    }
    if (!response.ok) {
      throw new FamilyWallError(
        `FamilyWall answered HTTP ${response.status}`,
        ERROR_KINDS.NETWORK,
        endpoint,
      );
    }
    return { response, result: parseEnvelope(await response.text(), endpoint) };
  }

  async login() {
    this.session = null;
    if (!this.email || !this.password) {
      throw new FamilyWallError('E-mail and password are required', ERROR_KINDS.AUTH, 'log2in');
    }
    const { response, result } = await this.post('log2in', {
      transactional: 'true',
      a00identifier: this.email,
      a00password: this.password,
      a00generateAutologinToken: 'true',
      a01call: 'log2get',
    });
    const cookies = response.headers.getSetCookie?.() ?? [response.headers.get('set-cookie') ?? ''];
    const jsessionid = cookies
      .map((cookie) => /(?:^|[;,]\s*)JSESSIONID=([^;,\s]+)/.exec(cookie)?.[1])
      .find(Boolean);
    if (!jsessionid) {
      throw new FamilyWallError('FamilyWall opened no session', ERROR_KINDS.AUTH, 'log2in');
    }
    const csrf = isRecord(result) ? pickString(result, ['tokenCsrf']) : undefined;
    this.session = { jsessionid, csrf: csrf ?? jsessionid };
  }

  /** An authenticated call; logs in first, and again once if the session expired. */
  async call(endpoint, fields = {}) {
    if (!this.session) {
      await this.login();
    }
    try {
      return (await this.post(endpoint, fields)).result;
    } catch (err) {
      if (err.kind !== ERROR_KINDS.SESSION) {
        throw err;
      }
      await this.login();
      return (await this.post(endpoint, fields)).result;
    }
  }

  async getFamily() {
    return parseFamily(await this.call('accgetallfamily', { a01call: 'prfgetProfiles' }));
  }

  async getLists() {
    return parseLists(await this.call('taskgettasklists'));
  }

  async getListItems(listId) {
    return parseListItems(await this.call('tasklist', { a00listId: listId }));
  }

  async getEvents(familyId, from, to, timeZone) {
    const result = await this.call('evtlistinterval', {
      calendarId: `calendar/${familyId}`,
      a00from: from.toISOString(),
      a00to: to.toISOString(),
    });
    return parseEvents(result, timeZone);
  }

  /** Add an item to a list, shared with the whole family. Resolves its id when known. */
  async addListItem(listId, text, memberIds) {
    const fields = {
      taskListId: listId,
      text,
      taskCategoryId: '',
      dueDate: '$empty',
      picture: '$empty',
      toAll: 'true',
    };
    memberIds.forEach((id, index) => {
      fields[`assignee.${index}`] = id;
    });
    const result = await this.call('taskcreate2', fields);
    if (typeof result === 'string') {
      return result;
    }
    return isRecord(result) ? pickString(result, ['metaId', 'taskId', 'id']) : undefined;
  }

  async setItemCompleted(itemId, completed) {
    await this.call('taskmark', { a00taskId: itemId, a00complete: completed ? 'true' : 'false' });
  }
}
