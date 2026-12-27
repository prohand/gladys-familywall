// -----------------------------------------------------------------------------
// Texts shown by the code, in the four languages of the manifest.
//
// Multi-language objects (`{ en, fr, de, es }`) go as-is to the SDK wherever it
// accepts them (action messages, connection status, widget contents): Gladys
// picks the user's language. The texts published as device states cannot be
// localized by Gladys, so they use the language chosen in the configuration.
// -----------------------------------------------------------------------------

import { zonedDate } from './familywall.js';
import { dateFormatter } from './dateFormatter.js';

export const TEXTS = {
  noUpcomingEvent: {
    en: 'No upcoming event',
    fr: 'Aucun événement à venir',
    de: 'Kein anstehender Termin',
    es: 'Ningún evento próximo',
  },
  listDone: {
    en: 'Nothing left',
    fr: 'Plus rien',
    de: 'Nichts mehr',
    es: 'Nada pendiente',
  },
  allDay: { en: 'all day', fr: 'toute la journée', de: 'ganztägig', es: 'todo el día' },
  today: { en: 'Today', fr: "Aujourd'hui", de: 'Heute', es: 'Hoy' },
  missingCredentials: {
    en: 'Fill in the FamilyWall e-mail and password.',
    fr: "Renseignez l'e-mail et le mot de passe FamilyWall.",
    de: 'Geben Sie die FamilyWall-E-Mail und das Passwort ein.',
    es: 'Introduzca el correo y la contraseña de FamilyWall.',
  },
  authFailed: {
    en: 'FamilyWall refused the e-mail or the password.',
    fr: "FamilyWall refuse l'e-mail ou le mot de passe.",
    de: 'FamilyWall lehnt die E-Mail oder das Passwort ab.',
    es: 'FamilyWall rechaza el correo o la contraseña.',
  },
  unreachable: {
    en: 'FamilyWall cannot be reached, retrying at the next refresh.',
    fr: 'FamilyWall est injoignable, nouvel essai au prochain rafraîchissement.',
    de: 'FamilyWall ist nicht erreichbar, neuer Versuch bei der nächsten Aktualisierung.',
    es: 'FamilyWall no responde, nuevo intento en la próxima actualización.',
  },
};

/** One text of a multi-language object, English as the fallback. */
export function pick(text, language) {
  return text[language] ?? text.en;
}

/** Same object, each language run through `fn(text, language)`. */
export function mapLanguages(text, fn) {
  return Object.fromEntries(Object.entries(text).map(([lang, value]) => [lang, fn(value, lang)]));
}

// Intl wants a known locale; Gladys sends 'en', 'fr'... possibly 'fr-FR'.
function locale(language) {
  try {
    return Intl.DateTimeFormat.supportedLocalesOf([language]).length > 0 ? language : 'en';
  } catch {
    return 'en';
  }
}

const sameDay = (a, b) => a.year === b.year && a.month === b.month && a.day === b.day;

/**
 * When an event happens, short: "14:30" today, "Tue 14:30" another day,
 * "Tue 12 May" for an all-day event.
 */
export function formatEventWhen(event, { language, timeZone, now }) {
  const lang = locale(language);
  const isToday = sameDay(zonedDate(event.start, timeZone), zonedDate(now, timeZone));
  if (event.allDay) {
    if (isToday) {
      return `${pick(TEXTS.today, language)}, ${pick(TEXTS.allDay, language)}`;
    }
    return dateFormatter(lang, {
      timeZone,
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    }).format(event.start);
  }
  const time = dateFormatter(lang, {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
  }).format(event.start);
  if (isToday) {
    return time;
  }
  const day = dateFormatter(lang, { timeZone, weekday: 'short', day: 'numeric' }).format(
    event.start,
  );
  return `${day} ${time}`;
}

/** Hours and minutes of an instant in `timeZone` ("14:30"). */
export function formatTime(instant, timeZone) {
  return dateFormatter('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(instant);
}

/** Cut a text to `max` characters, with an ellipsis. */
export function truncate(text, max) {
  return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`;
}
