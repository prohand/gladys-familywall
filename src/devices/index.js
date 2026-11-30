// -----------------------------------------------------------------------------
// Device registry.
//
// The devices come from the FamilyWall account: one calendar per family, one
// device per list. Each device type lives in its own file and exposes:
//   - key                                    : short identifier (logs, tests)
//   - buildDevices(gladys, snapshot, config) : the discovery payloads. Every
//     feature carries `name`, `min`, `max`, `read_only` and `has_feedback`
//   - buildStates(gladys, snapshot, {...})   : the states to publish
//   - sceneTriggers                          : keys of the manifest
//     `scene_triggers` the type fires with `gladys.publishSceneEvent`
//
// A `snapshot` is what one refresh read from FamilyWall (see src/service.js):
//   { familyId, familyName, timeZone, members, lists, events, fetchedAt }
// -----------------------------------------------------------------------------

import { agenda } from './agenda.js';
import { list } from './list.js';

export const DEVICE_TYPES = [agenda, list];

// Every scene trigger key the devices fire: each one must be declared in the
// manifest `scene_triggers` field, or the core answers 404 (see the tests).
export const SCENE_TRIGGER_KEYS = DEVICE_TYPES.flatMap((type) => type.sceneTriggers ?? []);

/** The discovery payload for Gladys (all devices of the account). */
export function buildDiscoveredDevices(gladys, snapshot, config) {
  return DEVICE_TYPES.flatMap((type) => type.buildDevices(gladys, snapshot, config));
}

/** Every state of every device, in the publishChangedStates format. */
export function buildStates(gladys, snapshot, { config, now }) {
  return DEVICE_TYPES.flatMap((type) => type.buildStates(gladys, snapshot, { config, now }));
}
