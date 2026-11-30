// -----------------------------------------------------------------------------
// Dashboard widgets (manifest `widgets`).
//
// `family_overview` shows the family at a glance: how many events today and in
// the coming days, the next events, and one list (the shopping list unless the
// widget settings pick another) with a button to add an item to it.
//
// Each entry of WIDGETS is keyed by the widget `key` and exposes:
//   - get(service, { settings, language }): the content (onWidgetGet);
//   - action(service, { actionKey, params, values }): a tapped button
//     (onWidgetAction). `params` are the ones declared in the content, never
//     user input; `values` the form of a button declaring `fields`.
// The texts are multi-language objects: Gladys picks the viewer's language.
// -----------------------------------------------------------------------------

import { createLogger, WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { currentAndUpcomingEvents, eventsToday, upcomingEvents } from './devices/agenda.js';
import { describeOpenItems, list, openItems } from './devices/list.js';
import { errorMessage } from './service.js';
import { TEXTS, formatEventWhen, mapLanguages, truncate } from './i18n.js';

const logger = createLogger({ name: 'widgets' });

// Widget key, as declared in the manifest `widgets` field. Keys are forever.
export const FAMILY_OVERVIEW_WIDGET = 'family_overview';

// Keys of the `button` actions the content declares.
export const OVERVIEW_ACTIONS = { ADD_ITEM: 'add_item', REFRESH: 'refresh' };

const LABELS = {
  today: { en: 'Today', fr: "Aujourd'hui", de: 'Heute', es: 'Hoy' },
  upcoming: { en: 'Coming up', fr: 'À venir', de: 'Demnächst', es: 'Próximos' },
  addItem: { en: 'Add an item', fr: 'Ajouter', de: 'Hinzufügen', es: 'Añadir' },
  item: { en: 'Item', fr: 'Article', de: 'Eintrag', es: 'Artículo' },
  refresh: { en: 'Refresh', fr: 'Rafraîchir', de: 'Aktualisieren', es: 'Actualizar' },
  refreshed: {
    en: 'FamilyWall refreshed',
    fr: 'FamilyWall rafraîchi',
    de: 'FamilyWall aktualisiert',
    es: 'FamilyWall actualizado',
  },
  added: {
    en: '"{item}" added',
    fr: '« {item} » ajouté',
    de: '„{item}“ hinzugefügt',
    es: '«{item}» añadido',
  },
  missingItem: {
    en: 'Type the item to add (this Gladys is too old for the form).',
    fr: "Saisissez l'article à ajouter (ce Gladys est trop ancien pour le formulaire).",
    de: 'Geben Sie den Eintrag ein (dieses Gladys ist zu alt für das Formular).',
    es: 'Escriba el artículo (este Gladys es demasiado antiguo para el formulario).',
  },
};

/** The list the widget shows: the one chosen in its settings, else the shopping list. */
export function chosenList(service, settings) {
  const snapshot = service.snapshot;
  if (!snapshot || snapshot.lists.length === 0) {
    return undefined;
  }
  return (
    list.findList(service.gladys, snapshot, settings?.list) ??
    snapshot.lists.find((entry) => entry.type === 'shopping') ??
    snapshot.lists[0]
  );
}

function notConnectedContent(message) {
  return {
    ttl_seconds: 60,
    components: [{ type: 'text', variant: 'body', text: message }],
  };
}

export const WIDGETS = {
  [FAMILY_OVERVIEW_WIDGET]: {
    async get(service, { settings, language }) {
      logger.debug(`onWidgetGet <- ${FAMILY_OVERVIEW_WIDGET}`);
      let snapshot = service.snapshot;
      if (!snapshot) {
        try {
          snapshot = await service.refresh();
        } catch (err) {
          return notConnectedContent(errorMessage(err));
        }
        if (!snapshot) {
          return notConnectedContent(TEXTS.missingCredentials);
        }
      }
      const { config } = service;
      const now = service.now();
      const events = currentAndUpcomingEvents(snapshot, now, config.upcoming_days).slice(0, 8);
      const shown = chosenList(service, settings);

      const components = [
        {
          type: 'value',
          label: LABELS.today,
          icon: 'calendar',
          value: eventsToday(snapshot, now).length,
        },
        {
          type: 'value',
          label: LABELS.upcoming,
          icon: 'clock',
          value: upcomingEvents(snapshot, now, config.upcoming_days).length,
        },
      ];
      if (shown) {
        components.push({
          type: 'value',
          label: truncate(shown.name || 'FamilyWall', 24),
          icon: shown.type === 'shopping' ? 'shopping-cart' : 'check-square',
          value: openItems(shown).length,
          color: openItems(shown).length > 0 ? WIDGET_COLORS.PRIMARY : WIDGET_COLORS.SUCCESS,
        });
      }
      if (events.length > 0) {
        components.push({
          type: 'card-list',
          display: 'list',
          items: events.map((event) => {
            const when = formatEventWhen(event, { language, timeZone: snapshot.timeZone, now });
            return {
              title: truncate(event.name || '—', 60),
              subtitle: truncate(event.location ? `${when} · ${event.location}` : when, 80),
              date: event.start.toISOString(),
            };
          }),
        });
      } else {
        components.push({ type: 'text', variant: 'caption', text: TEXTS.noUpcomingEvent });
      }
      if (shown) {
        components.push({
          type: 'text',
          variant: 'body',
          text: mapLanguages(TEXTS.listDone, (_, lang) =>
            truncate(
              `${shown.name}${lang === 'fr' ? ' : ' : ': '}${describeOpenItems(shown, lang)}`,
              300,
            ),
          ),
        });
        components.push({
          type: 'button',
          label: LABELS.addItem,
          icon: 'plus',
          style: 'primary',
          action: {
            key: OVERVIEW_ACTIONS.ADD_ITEM,
            params: { list: list.deviceExternalId(service.gladys, shown) },
            fields: [{ key: 'item', type: 'string', required: true, label: LABELS.item }],
          },
        });
      }
      components.push({
        type: 'button',
        label: LABELS.refresh,
        icon: 'refresh-cw',
        style: 'secondary',
        action: { key: OVERVIEW_ACTIONS.REFRESH },
      });
      // Refreshed by the nudges (src/service.js calls onChange when the data
      // changed): the TTL is the safety net, and keeps "today" current.
      return { ttl_seconds: 300, components };
    },

    // Resolve a toast (≤ 200 characters). The core then refetches the content.
    async action(service, { actionKey, params, values }) {
      logger.info(`onWidgetAction <- ${FAMILY_OVERVIEW_WIDGET}.${actionKey}`);
      if (actionKey === OVERVIEW_ACTIONS.ADD_ITEM) {
        // An older core drops the form and sends no values: refuse.
        const item = String(values?.item ?? '').trim();
        if (!item) {
          throw new Error(LABELS.missingItem.en);
        }
        await service.addItem(params.list, item);
        return mapLanguages(LABELS.added, (text) => text.replace('{item}', truncate(item, 100)));
      }
      if (actionKey === OVERVIEW_ACTIONS.REFRESH) {
        await service.refresh();
        return LABELS.refreshed;
      }
      // Throwing acks the action as failed: the message reaches the user.
      throw new Error(`Unknown widget action: ${actionKey}`);
    },
  },
};

/** Ask the core to re-pull every widget now (the data changed). */
export function refreshWidgets(gladys) {
  for (const key of Object.keys(WIDGETS)) {
    gladys.requestWidgetRefresh(key);
  }
}
