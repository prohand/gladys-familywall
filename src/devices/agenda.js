// -----------------------------------------------------------------------------
// Device type: FAMILY CALENDAR
//
// One device per FamilyWall family, keyed on the family id. It carries what a
// scene or a dashboard needs from the shared calendar:
//   - the number of events today (counter);
//   - the number of events in the coming days (counter);
//   - the next event, as a short text ("Tue 14:30 · Dentist").
//
// It also fires the `event_upcoming` scene trigger: once per event, a few
// minutes before a timed event (`reminder_minutes` in the configuration) and
// at midnight for an all-day one.
// -----------------------------------------------------------------------------

import { DEVICE_FEATURE_CATEGORIES, DEVICE_FEATURE_TYPES } from '@gladysassistant/integration-sdk';
import { zonedDate, zonedMidnight } from '../familywall.js';
import { TEXTS, formatEventWhen, formatTime, pick, truncate } from '../i18n.js';

const DEVICE_TYPE = 'agenda';

const FEATURE = {
  TODAY: 'events-today',
  UPCOMING: 'events-upcoming',
  NEXT: 'next-event',
};

// Scene trigger key, as declared in the manifest. Keys are forever.
export const EVENT_UPCOMING_TRIGGER = 'event_upcoming';

// Values of the trigger's `kind` filter.
export const EVENT_KINDS = { TIMED: 'timed', ALL_DAY: 'all_day' };

const NAMES = {
  device: { en: 'Calendar', fr: 'Agenda', de: 'Kalender', es: 'Agenda' },
  today: {
    en: 'Events today',
    fr: "Événements aujourd'hui",
    de: 'Termine heute',
    es: 'Eventos de hoy',
  },
  upcoming: {
    en: 'Upcoming events',
    fr: 'Événements à venir',
    de: 'Anstehende Termine',
    es: 'Próximos eventos',
  },
  next: { en: 'Next event', fr: 'Prochain événement', de: 'Nächster Termin', es: 'Próximo evento' },
};

/** Start of today and start of tomorrow, in the family time zone. */
export function todayBounds(now, timeZone) {
  const { year, month, day } = zonedDate(now, timeZone);
  return {
    start: zonedMidnight(year, month, day, timeZone),
    end: zonedMidnight(year, month, day + 1, timeZone),
  };
}

/** The events overlapping today. */
export function eventsToday(snapshot, now) {
  const { start, end } = todayBounds(now, snapshot.timeZone);
  return snapshot.events.filter((event) => event.start < end && event.end > start);
}

/** The events starting from now, within the configured horizon. */
export function upcomingEvents(snapshot, now, days) {
  const horizon = now.getTime() + days * 24 * 3600 * 1000;
  return snapshot.events.filter(
    (event) => event.start.getTime() >= now.getTime() && event.start.getTime() < horizon,
  );
}

/** The events not over yet (ongoing first), within the horizon. */
export function currentAndUpcomingEvents(snapshot, now, days) {
  const horizon = now.getTime() + days * 24 * 3600 * 1000;
  return snapshot.events.filter(
    (event) => event.end.getTime() > now.getTime() && event.start.getTime() < horizon,
  );
}

/** "Tue 14:30 · Dentist", or the "no upcoming event" text. */
export function describeNextEvent(snapshot, { now, days, language }) {
  const [next] = upcomingEvents(snapshot, now, days);
  if (!next) {
    return pick(TEXTS.noUpcomingEvent, language);
  }
  const when = formatEventWhen(next, { language, timeZone: snapshot.timeZone, now });
  return truncate(`${when} · ${next.name}`, 250);
}

const reminderKey = (event) => `${event.id}|${event.start.getTime()}`;

export const agenda = {
  key: DEVICE_TYPE,

  // Scene triggers this device fires (checked against the manifest by the tests).
  sceneTriggers: [EVENT_UPCOMING_TRIGGER],

  ids(gladys, snapshot) {
    // The family id is FamilyWall's own, stable identifier.
    return gladys.externalIds(DEVICE_TYPE, snapshot.familyId);
  },

  deviceExternalId(gladys, snapshot) {
    return this.ids(gladys, snapshot).device;
  },

  buildDevices(gladys, snapshot, config) {
    const ids = this.ids(gladys, snapshot);
    const name = (text) => pick(text, config.language);
    const counter = (key, label, max) => ({
      name: name(label),
      external_id: ids.feature(key),
      category: DEVICE_FEATURE_CATEGORIES.COUNTER_SENSOR,
      type: DEVICE_FEATURE_TYPES.SENSOR.INTEGER,
      min: 0,
      max,
      read_only: true,
      has_feedback: false,
      keep_history: true,
    });
    return [
      {
        name: `${name(NAMES.device)} ${snapshot.familyName}`.trim(),
        external_id: ids.device,
        features: [
          counter(FEATURE.TODAY, NAMES.today, 1000),
          counter(FEATURE.UPCOMING, NAMES.upcoming, 10000),
          {
            name: name(NAMES.next),
            external_id: ids.feature(FEATURE.NEXT),
            category: DEVICE_FEATURE_CATEGORIES.TEXT,
            type: DEVICE_FEATURE_TYPES.TEXT.TEXT,
            min: 0,
            max: 0,
            read_only: true,
            has_feedback: false,
            keep_history: false,
          },
        ],
      },
    ];
  },

  buildStates(gladys, snapshot, { config, now }) {
    const ids = this.ids(gladys, snapshot);
    return [
      {
        device_feature_external_id: ids.feature(FEATURE.TODAY),
        state: eventsToday(snapshot, now).length,
      },
      {
        device_feature_external_id: ids.feature(FEATURE.UPCOMING),
        state: upcomingEvents(snapshot, now, config.upcoming_days).length,
      },
      {
        device_feature_external_id: ids.feature(FEATURE.NEXT),
        text: describeNextEvent(snapshot, {
          now,
          days: config.upcoming_days,
          language: config.language,
        }),
      },
    ];
  },

  /**
   * The `event_upcoming` scene events due now. An event is due from its
   * reminder time (start - reminder_minutes; the start itself for an all-day
   * event) for one refresh interval plus a minute: the first refresh after
   * the reminder time fires it, a restart long after does not. `fired` holds
   * the keys already fired; this function adds to it and prunes it.
   */
  dueSceneEvents(_gladys, snapshot, { config, now, fired }) {
    const window = config.poll_frequency * 1000 + 60_000;
    const events = [];
    const stillDue = new Set();
    for (const event of snapshot.events) {
      const lead = event.allDay ? 0 : config.reminder_minutes * 60_000;
      const due = event.start.getTime() - lead;
      const key = reminderKey(event);
      const inWindow = now.getTime() >= due && now.getTime() < due + window;
      if (inWindow) {
        stillDue.add(key);
      }
      if (!inWindow || fired.has(key)) {
        continue;
      }
      fired.add(key);
      events.push({
        key: EVENT_UPCOMING_TRIGGER,
        data: {
          kind: event.allDay ? EVENT_KINDS.ALL_DAY : EVENT_KINDS.TIMED,
          event: event.name,
          location: event.location,
          start_time: event.allDay ? '00:00' : formatTime(event.start, snapshot.timeZone),
          minutes_until: Math.max(0, Math.round((event.start.getTime() - now.getTime()) / 60_000)),
        },
      });
    }
    // Forget the events past their window: they cannot fire again, and the
    // set stays small.
    for (const key of fired) {
      if (!stillDue.has(key)) {
        fired.delete(key);
      }
    }
    return events;
  },
};
