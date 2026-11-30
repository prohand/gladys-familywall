import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeConfig, DEFAULT_CONFIG, hasCredentials } from '../src/config.js';

test('normalizeConfig returns the defaults when called with no argument', () => {
  assert.deepEqual(normalizeConfig(), DEFAULT_CONFIG);
});

test('normalizeConfig keeps user values over the defaults', () => {
  const config = normalizeConfig({
    email: ' alice@example.com ',
    password: ' p@ss ',
    upcoming_days: 14,
    reminder_minutes: 30,
    language: 'de',
  });
  assert.equal(config.email, 'alice@example.com', 'the e-mail is trimmed');
  assert.equal(config.password, ' p@ss ', 'the password is kept as typed');
  assert.equal(config.upcoming_days, 14);
  assert.equal(config.reminder_minutes, 30);
  assert.equal(config.language, 'de');
});

test('normalizeConfig coerces numeric strings coming from a form', () => {
  const config = normalizeConfig({ poll_frequency: '600', upcoming_days: '3' });
  assert.equal(config.poll_frequency, 600);
  assert.equal(config.upcoming_days, 3);
});

test('normalizeConfig keeps the numbers within the manifest bounds', () => {
  const config = normalizeConfig({ poll_frequency: 5, upcoming_days: 365, reminder_minutes: -3 });
  assert.equal(config.poll_frequency, 60);
  assert.equal(config.upcoming_days, 30);
  assert.equal(config.reminder_minutes, 0);
});

test('normalizeConfig falls back to the default for a missing or invalid value', () => {
  const config = normalizeConfig({ poll_frequency: '', upcoming_days: 'abc', language: 'it' });
  assert.equal(config.poll_frequency, DEFAULT_CONFIG.poll_frequency);
  assert.equal(config.upcoming_days, DEFAULT_CONFIG.upcoming_days);
  assert.equal(config.language, DEFAULT_CONFIG.language);
});

test('hasCredentials needs both the e-mail and the password', () => {
  assert.equal(hasCredentials(normalizeConfig()), false);
  assert.equal(hasCredentials(normalizeConfig({ email: 'a@b.c' })), false);
  assert.equal(hasCredentials(normalizeConfig({ email: 'a@b.c', password: 'x' })), true);
});
