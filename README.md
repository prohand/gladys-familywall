# FamilyWall

The family calendar and the lists (shopping, to-do) of [FamilyWall](https://www.familywall.com), the family organizer, in Gladys Assistant: devices, scene triggers and actions, and a dashboard widget.

_L'agenda familial et les listes de courses FamilyWall dans Gladys Assistant._

FamilyWall has no official API: the integration speaks the protocol of its web app (`api.familywall.com`), as documented by the open-source projects [familywall-api](https://github.com/ryanhunt/familywall-api) and [familywall-mcp](https://github.com/ryanhunt/familywall-mcp). It is not affiliated with FamilyWall.

An external integration for [Gladys Assistant](https://gladysassistant.com), built with the official SDK [`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js) (`^0.16.1`), from the [official JavaScript template](https://github.com/GladysAssistant/integration-template-js).

> Status: in development. Follow the progress in the [issues](https://github.com/prohand/gladys-familywall/issues).

## Install

From Gladys: **Integrations** → external integrations store → **FamilyWall** → **Install**.

User documentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

## Develop

```bash
npm install
npm test
npm run lint
npm run format:check
```

Layout: `index.js` (SDK wiring), `src/app.js` (handlers), `src/familywall.js` (FamilyWall client), `src/service.js` (refresh, triggers, commands), `src/devices/` (calendar and list devices), `src/scenes.js`, `src/widgets.js`, `src/actions.js`. The tests run against the SDK's fake Gladys and an in-memory FamilyWall (`test/helpers/`), without network.

Edit in the browser: https://github.dev/prohand/gladys-familywall · Open in a codespace: https://codespaces.new/prohand/gladys-familywall

The Docker image is published by the **Release** workflow as `ghcr.io/prohand/gladys-familywall:1.0.0`. SDK reference: [SDK README](https://github.com/GladysAssistant/integration-sdk-js#readme). Manifest and release process: [template README](https://github.com/GladysAssistant/integration-template-js#readme).

## License

[Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0)
