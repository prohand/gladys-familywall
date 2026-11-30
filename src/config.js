// -----------------------------------------------------------------------------
// Integration configuration.
//
// The configuration is filled in by the user in Gladys, from the `config_schema`
// declared in `gladys-assistant-integration.json`. The SDK fetches it for you
// (`gladys.getConfig()`) and notifies you of every change through
// `gladys.onConfigUpdated()`.
//
// This module only provides defaults and normalizes the received object, so the
// rest of the code never has to deal with `undefined` or out-of-range values.
// -----------------------------------------------------------------------------

// Defaults: they MUST stay consistent with the `default` values declared in the
// `config_schema` of the manifest (checked by test/manifest.test.js).
export const DEFAULT_CONFIG = {
  // FamilyWall account (no default in the manifest: the user types them).
  email: '',
  password: '',
  // Seconds between two reads of FamilyWall.
  poll_frequency: 300,
  // How many days of calendar the "upcoming events" cover.
  upcoming_days: 7,
  // How many minutes before a timed event the `event_upcoming` trigger fires.
  reminder_minutes: 15,
  // Language of the texts the devices publish (next event, list content).
  language: 'fr',
};

export const LANGUAGES = ['en', 'fr', 'de', 'es'];

function boundedNumber(value, fallback, min, max) {
  const number = Number(value);
  if (value === undefined || value === null || value === '' || !Number.isFinite(number)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, Math.round(number)));
}

/**
 * Merge the user config with the defaults.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  return {
    ...DEFAULT_CONFIG,
    ...raw,
    email: String(raw.email ?? '').trim(),
    password: String(raw.password ?? ''),
    // Same bounds as the manifest.
    poll_frequency: boundedNumber(raw.poll_frequency, DEFAULT_CONFIG.poll_frequency, 60, 3600),
    upcoming_days: boundedNumber(raw.upcoming_days, DEFAULT_CONFIG.upcoming_days, 1, 30),
    reminder_minutes: boundedNumber(raw.reminder_minutes, DEFAULT_CONFIG.reminder_minutes, 0, 1440),
    language: LANGUAGES.includes(raw.language) ? raw.language : DEFAULT_CONFIG.language,
  };
}

/** True when the account fields are filled in. */
export function hasCredentials(config) {
  return Boolean(config.email && config.password);
}
