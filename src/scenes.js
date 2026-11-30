// -----------------------------------------------------------------------------
// Scene actions (manifest `scene_actions`).
//
// Each handler receives the RESOLVED fields (scene variables substituted,
// defaults applied, validated by the core; a `"source": "devices"` field is the
// chosen device external_id) and resolves the declared `outputs`. Throwing
// fails this action only: the scene logs it and continues.
//
// The scene TRIGGERS are fired by the refreshes (src/service.js); a change made
// here never fires one (no loop through the integration).
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { describeNextEvent, eventsToday, upcomingEvents } from './devices/agenda.js';

const logger = createLogger({ name: 'scenes' });

export const SCENE_ACTIONS = {
  // Add an item to a list ("Milk" to the shopping list).
  async add_list_item(service, { fields }) {
    logger.info('Scene action add_list_item');
    const { itemId, remaining } = await service.addItem(fields.list, fields.item);
    return { item_id: itemId, remaining };
  },

  // Tick off the item of a list a text designates (case and accents ignored).
  async complete_list_item(service, { fields }) {
    logger.info('Scene action complete_list_item');
    const { completed, item, remaining } = await service.completeItem(fields.list, fields.item);
    return { completed, item, remaining };
  },

  // Read FamilyWall now, and hand the calendar summary to the scene.
  async refresh(service) {
    logger.info('Scene action refresh');
    const snapshot = await service.refresh();
    if (!snapshot) {
      throw new Error('FamilyWall is not configured: fill in the e-mail and the password');
    }
    const { config } = service;
    const now = service.now();
    return {
      events_today: eventsToday(snapshot, now).length,
      upcoming_events: upcomingEvents(snapshot, now, config.upcoming_days).length,
      next_event: describeNextEvent(snapshot, {
        now,
        days: config.upcoming_days,
        language: config.language,
      }),
    };
  },
};
