// -----------------------------------------------------------------------------
// Device type: FAMILYWALL LIST (shopping list, to-do list...)
//
// One device per FamilyWall list, keyed on the list id FamilyWall gives it
// (`taskList/<n>`, the `<n>` part). It carries:
//   - the number of items left to do (counter);
//   - the total number of items (counter);
//   - the items left, as a short text ("Milk, Bread (2), Eggs").
//
// Between two refreshes it compares the items and fires the scene triggers
// `list_item_added` (a new item to do) and `list_item_completed` (an item
// ticked off), wherever the change was made: phone, web, Alexa...
// -----------------------------------------------------------------------------

import { DEVICE_FEATURE_CATEGORIES, DEVICE_FEATURE_TYPES } from '@gladysassistant/integration-sdk';
import { TEXTS, pick, truncate } from '../i18n.js';

const DEVICE_TYPE = 'list';

const FEATURE = {
  REMAINING: 'remaining',
  TOTAL: 'total',
  ITEMS: 'items',
};

// Scene trigger keys, as declared in the manifest. Keys are forever.
export const ITEM_ADDED_TRIGGER = 'list_item_added';
export const ITEM_COMPLETED_TRIGGER = 'list_item_completed';

const NAMES = {
  remaining: { en: 'Items left', fr: 'Articles restants', de: 'Offene Einträge', es: 'Pendientes' },
  total: { en: 'Items in total', fr: "Total d'articles", de: 'Einträge gesamt', es: 'Total' },
  items: { en: 'Items to do', fr: 'Articles à faire', de: 'Offene Liste', es: 'Lista pendiente' },
};

/** The `<n>` of `taskList/<n>`: stable, and free of a slash. */
export function listPlatformId(listId) {
  return listId.replace(/^taskList\//, '');
}

export const openItems = (list) => list.items.filter((item) => !item.completed);

const itemLabel = (item) => (item.quantity ? `${item.text} (${item.quantity})` : item.text);

/** "Milk, Bread (2), Eggs", or the "nothing left" text. */
export function describeOpenItems(list, language) {
  const open = openItems(list);
  if (open.length === 0) {
    return pick(TEXTS.listDone, language);
  }
  return truncate(open.map(itemLabel).join(', '), 250);
}

export const list = {
  key: DEVICE_TYPE,

  // Scene triggers this device type fires (checked against the manifest by the tests).
  sceneTriggers: [ITEM_ADDED_TRIGGER, ITEM_COMPLETED_TRIGGER],

  ids(gladys, familyList) {
    return gladys.externalIds(DEVICE_TYPE, listPlatformId(familyList.id));
  },

  deviceExternalId(gladys, familyList) {
    return this.ids(gladys, familyList).device;
  },

  /** The list behind a device external_id, or undefined. */
  findList(gladys, snapshot, externalId) {
    return snapshot?.lists.find((entry) => this.deviceExternalId(gladys, entry) === externalId);
  },

  buildDevices(gladys, snapshot, config) {
    const name = (text) => pick(text, config.language);
    return snapshot.lists.map((familyList) => {
      const ids = this.ids(gladys, familyList);
      const counter = (key, label) => ({
        name: name(label),
        external_id: ids.feature(key),
        category: DEVICE_FEATURE_CATEGORIES.COUNTER_SENSOR,
        type: DEVICE_FEATURE_TYPES.SENSOR.INTEGER,
        min: 0,
        max: 10000,
        read_only: true,
        has_feedback: false,
        keep_history: true,
      });
      return {
        name: `FamilyWall ${familyList.name}`.trim(),
        external_id: ids.device,
        features: [
          counter(FEATURE.REMAINING, NAMES.remaining),
          counter(FEATURE.TOTAL, NAMES.total),
          {
            name: name(NAMES.items),
            external_id: ids.feature(FEATURE.ITEMS),
            category: DEVICE_FEATURE_CATEGORIES.TEXT,
            type: DEVICE_FEATURE_TYPES.TEXT.TEXT,
            min: 0,
            max: 0,
            read_only: true,
            has_feedback: false,
            keep_history: false,
          },
        ],
      };
    });
  },

  buildStates(gladys, snapshot, { config }) {
    return snapshot.lists.flatMap((familyList) => {
      const ids = this.ids(gladys, familyList);
      return [
        {
          device_feature_external_id: ids.feature(FEATURE.REMAINING),
          state: openItems(familyList).length,
        },
        { device_feature_external_id: ids.feature(FEATURE.TOTAL), state: familyList.items.length },
        {
          device_feature_external_id: ids.feature(FEATURE.ITEMS),
          text: describeOpenItems(familyList, config.language),
        },
      ];
    });
  },

  /**
   * The scene events between two snapshots: items added (new and not done)
   * and items ticked off. A list seen for the first time is a baseline, and
   * the lists in `quietLists` (changed by the integration itself, from a
   * scene action or a widget) fire nothing: a scene reacting to the event
   * would otherwise loop through the integration.
   */
  diffSceneEvents(gladys, previous, next, { quietLists = new Set() } = {}) {
    const events = [];
    for (const familyList of next.lists) {
      const before = previous.lists.find((entry) => entry.id === familyList.id);
      if (!before || quietLists.has(familyList.id)) {
        continue;
      }
      const beforeItems = new Map(before.items.map((item) => [item.id, item]));
      const base = {
        device: this.deviceExternalId(gladys, familyList),
        list: familyList.name,
        remaining: openItems(familyList).length,
      };
      for (const item of familyList.items) {
        const old = beforeItems.get(item.id);
        if (!old && !item.completed) {
          events.push({ key: ITEM_ADDED_TRIGGER, data: { ...base, item: itemLabel(item) } });
        } else if (old && !old.completed && item.completed) {
          events.push({ key: ITEM_COMPLETED_TRIGGER, data: { ...base, item: itemLabel(item) } });
        }
      }
    }
    return events;
  },
};
