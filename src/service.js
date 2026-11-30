// -----------------------------------------------------------------------------
// The FamilyWall service: reads the account, publishes it to Gladys.
//
// One refresh reads everything at once (family, lists and their items,
// calendar of the coming days) into a SNAPSHOT, then:
//   1. publishes the device states that changed (publishChangedStates);
//   2. compares it with the previous snapshot and fires the scene triggers
//      (item added, item ticked off, event coming up);
//   3. re-publishes the discovered devices when a list appeared or vanished;
//   4. reports the connection status, and nudges the widgets when the data
//      they show changed.
//
// The refreshes run on the integration's own timer (`poll_frequency`, in
// seconds), not on Gladys' device polling: one cycle reads the whole account
// in a handful of requests, whatever the number of lists.
//
// Every operation runs one at a time (a scene action arriving during a
// refresh waits for it), so two snapshots are never built in parallel.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { ERROR_KINDS, FamilyWallClient, FamilyWallError } from './familywall.js';
import { hasCredentials, normalizeConfig } from './config.js';
import { TEXTS } from './i18n.js';
import { buildDiscoveredDevices, buildStates } from './devices/index.js';
import { agenda, todayBounds } from './devices/agenda.js';
import { list, openItems } from './devices/list.js';

const logger = createLogger({ name: 'familywall' });

// Re-send an unchanged state every 30 minutes, so it stays recently dated.
const STATE_HEARTBEAT_MS = 30 * 60 * 1000;

const DAY_MS = 24 * 3600 * 1000;

function validTimeZone(timeZone) {
  if (!timeZone) {
    return undefined;
  }
  try {
    new Intl.DateTimeFormat('en', { timeZone });
    return timeZone;
  } catch {
    return undefined;
  }
}

// Case and accents do not matter when a scene names an item: "oeufs" finds "Œufs".
export function normalizeText(text) {
  return String(text)
    .normalize('NFKD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/œ/gi, 'oe')
    .toLocaleLowerCase()
    .trim();
}

/** The open item a text designates: same text first, else the first containing it. */
export function findOpenItem(familyList, text) {
  const needle = normalizeText(text);
  if (!needle) {
    return undefined;
  }
  const open = openItems(familyList);
  return (
    open.find((item) => normalizeText(item.text) === needle) ??
    open.find((item) => normalizeText(item.text).includes(needle))
  );
}

/** Turn an error into the multi-language message the user sees. */
export function errorMessage(err) {
  if (err instanceof FamilyWallError && err.kind === ERROR_KINDS.AUTH) {
    return TEXTS.authFailed;
  }
  return TEXTS.unreachable;
}

export class FamilyWallService {
  /**
   * @param {import('@gladysassistant/integration-sdk').GladysIntegration} gladys
   * @param {{ fetch?: typeof fetch, now?: () => Date, onChange?: () => void }} options
   */
  constructor(gladys, { fetch = globalThis.fetch, now = () => new Date(), onChange } = {}) {
    this.gladys = gladys;
    this.fetch = fetch;
    this.now = now;
    this.onChange = onChange ?? (() => {});
    this.config = normalizeConfig();
    this.client = null;
    this.snapshot = null;
    this.firedReminders = new Set();
    this.timer = null;
    this.queue = Promise.resolve();
    this.lastStatus = undefined;
    this.lastDigest = undefined;
  }

  // --- Configuration and lifecycle -------------------------------------------

  setConfig(raw) {
    const config = normalizeConfig(raw);
    if (config.email !== this.config.email || config.password !== this.config.password) {
      // Another account (or a new password): new session, and nothing from the
      // previous account may be compared with the next one.
      this.client = null;
      this.snapshot = null;
      this.firedReminders.clear();
    }
    this.config = config;
    if (this.timer) {
      this.start();
    }
  }

  /** (Re)start the refresh timer, at the configured interval. */
  start() {
    this.stop();
    this.timer = setInterval(() => {
      this.refresh().catch((err) => logger.error('Scheduled refresh failed', err));
    }, this.config.poll_frequency * 1000);
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  /** Forget what was reported to Gladys: after a reconnection, say it again. */
  resetReported() {
    this.lastStatus = undefined;
  }

  // Run `fn` after the operations already queued, one at a time.
  exclusive(fn) {
    const run = this.queue.then(fn);
    this.queue = run.catch(() => {});
    return run;
  }

  getClient() {
    if (!this.client) {
      this.client = new FamilyWallClient({
        email: this.config.email,
        password: this.config.password,
        fetch: this.fetch,
      });
    }
    return this.client;
  }

  // --- Reading FamilyWall -----------------------------------------------------

  async fetchSnapshot() {
    const client = this.getClient();
    const family = await client.getFamily();
    const timeZone =
      validTimeZone(family.timeZone) ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
    const lists = [];
    for (const summary of await client.getLists()) {
      lists.push({ ...summary, items: await client.getListItems(summary.id) });
    }
    const now = this.now();
    const events = await client.getEvents(
      family.familyId,
      todayBounds(now, timeZone).start,
      new Date(now.getTime() + this.config.upcoming_days * DAY_MS),
      timeZone,
    );
    return {
      familyId: family.familyId,
      familyName: family.name,
      timeZone,
      members: family.members,
      lists,
      events,
      fetchedAt: now,
    };
  }

  /**
   * Read FamilyWall and publish everything. Resolves the snapshot, or null
   * when the account is not configured. FamilyWall errors are reported in the
   * connection status, then thrown.
   */
  refresh(options) {
    return this.exclusive(() => this.doRefresh(options));
  }

  async doRefresh({ quietLists = new Set(), forceDevices = false } = {}) {
    if (!hasCredentials(this.config)) {
      await this.reportStatus(false, TEXTS.missingCredentials);
      return null;
    }
    let next;
    try {
      next = await this.fetchSnapshot();
    } catch (err) {
      logger.warn(`FamilyWall refresh failed: ${err.message}`);
      await this.reportStatus(false, errorMessage(err));
      throw err;
    }
    const previous = this.snapshot;
    this.snapshot = next;
    await this.reportStatus(true);

    const now = this.now();
    if (
      forceDevices ||
      !previous ||
      this.deviceSignature(previous) !== this.deviceSignature(next)
    ) {
      await this.publishDevices();
    }
    await this.publishStates();

    const sceneEvents = [
      ...(previous ? list.diffSceneEvents(this.gladys, previous, next, { quietLists }) : []),
      ...agenda.dueSceneEvents(this.gladys, next, {
        config: this.config,
        now,
        fired: this.firedReminders,
      }),
    ];
    for (const { key, data } of sceneEvents) {
      try {
        await this.gladys.publishSceneEvent(key, data);
      } catch (err) {
        logger.error(`Scene event ${key} refused`, err);
      }
    }

    const digest = JSON.stringify([next.familyName, next.lists, next.events]);
    if (digest !== this.lastDigest) {
      this.lastDigest = digest;
      this.onChange();
    }
    return next;
  }

  deviceSignature(snapshot) {
    return JSON.stringify(
      buildDiscoveredDevices(this.gladys, snapshot, this.config).map((device) => [
        device.external_id,
        device.name,
      ]),
    );
  }

  /** Publish the discovered devices (no-op before the first snapshot). */
  async publishDevices() {
    if (!this.snapshot) {
      return;
    }
    try {
      await this.gladys.publishDiscoveredDevices(
        buildDiscoveredDevices(this.gladys, this.snapshot, this.config),
      );
    } catch (err) {
      logger.error('Device publication refused', err);
    }
  }

  /** Publish the states that changed (all of them after a device creation). */
  async publishStates() {
    if (!this.snapshot) {
      return;
    }
    try {
      await this.gladys.publishChangedStates(
        buildStates(this.gladys, this.snapshot, { config: this.config, now: this.now() }),
        { heartbeat: STATE_HEARTBEAT_MS },
      );
    } catch (err) {
      logger.error('State publication refused', err);
    }
  }

  async reportStatus(connected, message) {
    const key = JSON.stringify([connected, message ?? null]);
    if (key === this.lastStatus) {
      return;
    }
    this.lastStatus = key;
    try {
      if (connected) {
        await this.gladys.setConnectionStatus(true);
      } else {
        await this.gladys.setConnectionStatus(false, message);
      }
    } catch (err) {
      this.lastStatus = undefined;
      logger.error('Connection status refused', err);
    }
  }

  // --- Commands (scene actions, widget buttons) -------------------------------

  // The snapshot to act on: the current one, or a fresh one.
  async currentSnapshot() {
    const snapshot = this.snapshot ?? (await this.doRefresh());
    if (!snapshot) {
      throw new Error('FamilyWall is not configured: fill in the e-mail and the password');
    }
    return snapshot;
  }

  async targetList(listExternalId) {
    const snapshot = await this.currentSnapshot();
    const target = list.findList(this.gladys, snapshot, listExternalId);
    if (!target) {
      throw new Error(`${listExternalId} is not a FamilyWall list`);
    }
    return target;
  }

  remainingIn(listId) {
    const familyList = this.snapshot?.lists.find((entry) => entry.id === listId);
    return familyList ? openItems(familyList).length : 0;
  }

  /** Add an item to a list. Resolves `{ itemId, remaining }`. */
  addItem(listExternalId, text) {
    return this.exclusive(async () => {
      const item = String(text ?? '').trim();
      if (!item) {
        throw new Error('The item to add is empty');
      }
      const target = await this.targetList(listExternalId);
      const itemId = await this.getClient().addListItem(
        target.id,
        item,
        this.snapshot.members.map((member) => member.accountId),
      );
      logger.info(`Item added to list ${target.id}`);
      // Read it back, without firing `list_item_added` for our own change.
      await this.doRefresh({ quietLists: new Set([target.id]) });
      return { itemId: itemId ?? '', remaining: this.remainingIn(target.id) };
    });
  }

  /** Tick off the open item a text designates. Resolves `{ completed, item, remaining }`. */
  completeItem(listExternalId, text) {
    return this.exclusive(async () => {
      const target = await this.targetList(listExternalId);
      const item = findOpenItem(target, text);
      if (!item) {
        return { completed: false, item: '', remaining: openItems(target).length };
      }
      await this.getClient().setItemCompleted(item.id, true);
      logger.info(`Item ticked off in list ${target.id}`);
      await this.doRefresh({ quietLists: new Set([target.id]) });
      return { completed: true, item: item.text, remaining: this.remainingIn(target.id) };
    });
  }
}
