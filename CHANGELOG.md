# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.1.2] - 2026-12-27

### Fixed

- Memory growth: the date formatters are now reused instead of being created again for every date, which could fill the memory of the container over time.

## [1.1.1] - 2026-12-22

### Fixed

- An error of Gladys right after the connection (restart, too many requests) no
  longer stops the integration.

## [1.1.0] - 2026-11-30

### Added

- First version of the FamilyWall integration, created from the Gladys JavaScript template.
- Sign-in to FamilyWall with the account e-mail and password, with a "Test the connection" button and the connection status in the Configuration screen.
- Family calendar device: events today, upcoming events, next event.
- One device per FamilyWall list (shopping, to-do...): items left, items in total, items to do.
- Scene triggers: item added to a list, item ticked off a list, event coming up.
- Scene actions: add an item to a list, tick off an item, refresh FamilyWall.
- "FamilyWall overview" dashboard widget: counts, next events, a list and a button to add an item.
- Documentation in English, French, German and Spanish, and the cover image.

### Changed

- `@gladysassistant/integration-sdk` checked at its latest version (0.16.1, no upgrade needed).

### Removed

- The template examples: demo devices, Open-Meteo weather station, their manifest entries, tests and documentation.

[Unreleased]: https://github.com/prohand/gladys-familywall/compare/v1.1.2...HEAD
[1.1.2]: https://github.com/prohand/gladys-familywall/compare/v1.1.1...v1.1.2
[1.1.1]: https://github.com/prohand/gladys-familywall/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/prohand/gladys-familywall/releases/tag/v1.1.0
