// -----------------------------------------------------------------------------
// The integration, wired to the SDK's fake Gladys and to the fake FamilyWall,
// at a clock the tests move. No test in this file.
// -----------------------------------------------------------------------------

import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { registerHandlers } from '../../src/app.js';
import { NOW, createFakeFamilyWall } from './fake-familywall.js';

export const CREDENTIALS = { email: 'alice@example.com', password: 'secret' };

/**
 * @param {{ config?: object, familywall?: object, connect?: boolean }} options
 */
export async function setup({ config = CREDENTIALS, familywall, connect = true } = {}) {
  const familyWall = familywall ?? createFakeFamilyWall();
  const gladys = createFakeGladys({ config });
  const clock = { now: new Date(NOW) };
  const service = registerHandlers(gladys, {
    fetch: familyWall.fetch,
    now: () => new Date(clock.now),
  });
  if (connect) {
    await gladys.connect();
  }
  // The refresh timer is not under test here.
  service.stop();
  return {
    gladys,
    familyWall,
    service,
    clock,
    /** Move the clock forward by `minutes`. */
    advance(minutes) {
      clock.now = new Date(clock.now.getTime() + minutes * 60_000);
    },
  };
}
