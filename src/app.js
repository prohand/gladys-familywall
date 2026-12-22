// -----------------------------------------------------------------------------
// Wiring of the SDK handlers. index.js creates the SDK client and calls
// registerHandlers() before connect(); the tests call it with the SDK's fake
// Gladys and a fake FamilyWall.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { FamilyWallService } from './service.js';
import { ACTIONS } from './actions.js';
import { SCENE_ACTIONS } from './scenes.js';
import { WIDGETS, refreshWidgets } from './widgets.js';

const logger = createLogger({ name: 'app' });

/**
 * Register every handler on `gladys`. Resolves nothing; returns the service.
 * @param {import('@gladysassistant/integration-sdk').GladysIntegration} gladys
 * @param {{ fetch?: typeof fetch, now?: () => Date }} options
 */
export function registerHandlers(gladys, options = {}) {
  const service = new FamilyWallService(gladys, {
    ...options,
    // The data the widgets show changed: re-pull them now.
    onChange: () => refreshWidgets(gladys),
  });

  // Refresh, logging the failure: the connection status already tells the user.
  const refreshQuietly = (refreshOptions) =>
    service.refresh(refreshOptions).catch((err) => {
      logger.warn(`FamilyWall refresh failed: ${err.message}`);
    });

  // --- Connection lifecycle ---------------------------------------------------
  // Nobody awaits this listener: an error escaping it would stop the container.
  // When Gladys refuses the read, the SDK still holds the configuration it read
  // just before emitting 'connected'.
  const onConnected = async () => {
    service.setConfig(await gladys.getConfig().catch(() => gladys.config));
    // Gladys may have restarted: report the status and the devices again.
    service.resetReported();
    await refreshQuietly({ forceDevices: true });
    service.start();
  };
  gladys.on('connected', () =>
    onConnected().catch((err) => logger.error(`Start failed: ${err.message}`)),
  );

  gladys.on('disconnected', () => {
    service.stop();
  });

  // --- Discovery: Gladys asks for the list of devices -------------------------
  gladys.onScanRequest(async () => {
    logger.info('onScanRequest -> reading FamilyWall');
    await refreshQuietly({ forceDevices: true });
  });

  // A device was just created: Gladys dropped the states published before,
  // and the SDK forgot them. Send them again now rather than at the next refresh.
  gladys.onDeviceCreated(async () => {
    await service.publishStates();
  });

  // --- Configuration updated by the user --------------------------------------
  gladys.onConfigUpdated(async (newConfig) => {
    logger.info('onConfigUpdated -> new configuration received');
    service.setConfig(newConfig);
    service.resetReported();
    await refreshQuietly({ forceDevices: true });
  });

  // --- Manifest actions (Configuration screen) --------------------------------
  for (const [key, handler] of Object.entries(ACTIONS)) {
    gladys.onAction(key, (fields) => handler(service, { fields }));
  }

  // --- Scene actions ----------------------------------------------------------
  for (const [key, handler] of Object.entries(SCENE_ACTIONS)) {
    gladys.onSceneAction(key, (fields) => handler(service, { fields }));
  }

  // --- Dashboard widgets ------------------------------------------------------
  for (const [key, widget] of Object.entries(WIDGETS)) {
    gladys.onWidgetGet(key, (request) => widget.get(service, request));
    gladys.onWidgetAction(key, (actionKey, params, { settings, values } = {}) =>
      widget.action(service, { actionKey, params, settings, values }),
    );
  }

  return service;
}
