# front-pwa Specification

## Purpose
TBD - created by archiving change migrate-front-to-nuxt. Update Purpose after archive.
## Requirements
### Requirement: Manifeste PWA conservé
L'application SHALL publier un manifeste statique (`public/manifest.webmanifest`) avec le nom « mCloud Compte and Budget », le nom court « mCcBng », `start_url: /`, `display: fullscreen`, `orientation: portrait`, `theme_color` `#4DBA87`, `background_color` `#000000` et les icônes de 48 à 512 px.

#### Scenario: Installation
- **WHEN** un navigateur mobile charge l'application
- **THEN** elle est proposée à l'installation avec ce nom et ces icônes

### Requirement: Aucun usage hors ligne
L'application SHALL NOT enregistrer de service worker ni conserver ses pages, son code ou ses données dans un cache applicatif.

#### Scenario: Nouvel appareil
- **WHEN** un appareil ouvre l'application pour la première fois
- **THEN** aucun service worker n'est enregistré

#### Scenario: Client avec l'ancien service worker
- **WHEN** un appareil équipé du service worker d'une ancienne version ouvre l'application
- **THEN** `service-worker.js` supprime ses caches et se désinscrit sans intervention manuelle
