// -----------------------------------------------------------------------------
// Manifest actions: the buttons of the Configuration screen (manifest
// `actions`). The resolved message is shown under the button.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { upcomingEvents } from './devices/agenda.js';
import { errorMessage } from './service.js';
import { TEXTS } from './i18n.js';

const logger = createLogger({ name: 'actions' });

export const ACTIONS = {
  // Log in, read the account, and say what was found. Also re-publishes the
  // devices, so a list created a moment ago shows up in Discovery.
  async test_connection(service) {
    logger.info('Action test_connection');
    let snapshot;
    try {
      snapshot = await service.refresh({ forceDevices: true });
    } catch (err) {
      return errorMessage(err);
    }
    if (!snapshot) {
      return TEXTS.missingCredentials;
    }
    const name = snapshot.familyName;
    const lists = snapshot.lists.length;
    const events = upcomingEvents(snapshot, service.now(), service.config.upcoming_days).length;
    return {
      en: `Connected to "${name}": ${lists} list(s), ${events} upcoming event(s).`,
      fr: `Connecté à « ${name} » : ${lists} liste(s), ${events} événement(s) à venir.`,
      de: `Verbunden mit „${name}“: ${lists} Liste(n), ${events} anstehende(r) Termin(e).`,
      es: `Conectado a «${name}»: ${lists} lista(s), ${events} evento(s) próximo(s).`,
    };
  },
};
