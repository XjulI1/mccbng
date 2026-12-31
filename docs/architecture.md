# Architecture — Nuxt 4 SPA + Nitro API

## Overview

Single Page Application for the mccbng personal finance app. Built with **Nuxt 4 (`ssr: false`, `future.compatibilityVersion: 5`) + Vue 3.5 + TypeScript + Pinia**, with **auto-imports disabled**, light/dark theme support, touch gestures, and PWA packaging. Covers banks, accounts, operations, recurring operations, categories, statistics, **loans (Credit)** and **real-estate assets (Bien)**.

Nitro (Nuxt's server) serves the SPA **and hosts the REST API** (`server/`, MariaDB + JWT): one process and one Docker image serve both. The API is described in the *Server (Nitro API)* section below.

## Commands

```bash
pnpm dev                # Nuxt dev server (port 8080) — SPA + API (needs NUXT_DB_* env, see below)
pnpm build              # Production build (.output/ — Nitro server + public assets)
pnpm build:staging      # Staging build (--envName test)
pnpm preview            # Serve the production build locally
pnpm test               # Vitest (unit + integration, Nuxt environment)
pnpm test:watch         # Vitest in watch mode
pnpm test:api           # API integration tests on a disposable MariaDB 10.11 (Docker / Testcontainers)
pnpm test:coverage      # Tests with coverage report
pnpm db:migrate         # Apply SQL migrations (add `-- --baseline` on an existing production database)
pnpm type-check         # nuxt typecheck (vue-tsc)
pnpm lint               # ESLint (@nuxt/eslint, flat config) with --fix
pnpm lint:check         # ESLint check only
```

`pnpm install` runs `nuxt prepare` (postinstall) to generate `.nuxt/` (types, aliases).

## Architecture

### Application bootstrap

```
nuxt.config.ts          → ssr:false, compatibilityVersion 5, imports.autoImport:false, components:{dirs:[]},
                          SCSS additionalData, head metadata (manifest link), devServer port 8080
app/app.vue             → Root layout: AccountHeader (top) + CompteList (left) + <NuxtPage /> + NavBar (bottom)
app/pages/              → File-based routes (see below)
app/middleware/auth.global.ts → Global auth guard
app/plugins/            → fontawesome.ts (global <FontAwesomeIcon>), touch-events.client.ts (vue3-touch-events)
app/stores/             → 9 Pinia setup stores
server/                → REST API hosted by Nitro (see "Server (Nitro API)")
```

**No auto-imports.** Import everything explicitly:
- `ref`, `computed`, `watch`, `onMounted`… from `vue`;
- `useRoute`, `useRouter`, `definePageMeta`, `defineNuxtPlugin`, `defineNuxtRouteMiddleware`, `navigateTo` from `#imports`;
- Nuxt components such as `NuxtPage` from `#components`;
- stores from `@/stores/<name>`, services from `@/services/<name>`. `@` is `app/`.

`app.vue` calls `useGlobalTheme()` and `useGlobalDebugTools().initDebugTools()` on setup. The user, account list and categories are loaded by `hydrateSession` (`app/services/session.ts`), called from the auth middleware and from `login.vue`, so pages and forms (deep links included) find the stores filled at setup.

### Layout

```
┌──────────────────────────────────────────────┐
│              AccountHeader                    │  ← active account, balances, totals, mask toggle
├──────────────┬───────────────────────────────┤
│  CompteList  │        <NuxtPage />            │
│  (left)      │      (Home / Stats / …)        │
│              │                                │
│  swipe ←     │        swipe →                 │
│  closes      │        opens left panel        │
├──────────────┴───────────────────────────────┤
│                NavBar                          │  ← bottom nav
└──────────────────────────────────────────────┘
```

- **Desktop** (≥ 768 px): left panel always visible at 33 % width, right panel takes the rest.
- **Mobile** (< 768 px): left panel slides in/out with CSS transitions and swipe gestures, full-width when open.

### Routes (`app/pages/`)

File-based routing, but **public URLs and route names are unchanged** from the former `router.ts` (the code reads `route.name`, e.g. `TransfertForm` distinguishes `Virement` / `Retrait`, `app.vue` / `NavBar` test `'Login'`). Each page sets its name (and `disabledTotalHeader`) with `definePageMeta`.

Child routes use the **overlay pattern**: each overlay is a tiny page that renders `RouteOverTheContent`, with an absolute `path`, a `name` and a `componentName` declared in `definePageMeta`. `RouteOverTheContent` reads `route.meta.componentName` to pick the form (`operation-form`, `transfert-form`, `search`, `operation-recurrente-form`, `compte-form`, `credit-form`, `bien-form`, `import-form`).

| Path | Page file | Overlay children (pages in the sibling folder) |
|------|-----------|-----------------------------------------------|
| `/` | `index.vue` | `/newOperation`, `/editOperation/:id`, `/search`, `/transfert`, `/retrait`, `/import` |
| `/recurrOperation` | `recurrOperation.vue` | `/newRecurrOperation`, `/editRecurrOperation/:id` |
| `/amortissement` | `amortissement.vue` | — |
| `/gestion` | `gestion.vue` | — |
| `/comptesGestion` | `comptesGestion.vue` | `/newCompte`, `/editCompte/:id` |
| `/credits` | `credits.vue` | `/newCredit`, `/editCredit/:id` |
| `/biens` | `biens.vue` | `/newBien`, `/editBien/:id` |
| `/stats` | `stats.vue` | — |
| `/login` | `login.vue` | — |
| `/config` | `config.vue` | — |
| `/editUser` | `editUser.vue` | — |

`meta.disabledTotalHeader: true` (inherited by the overlays of a page) hides the global totals in `AccountHeader`.

The reference route table lives in `tests/fixtures/routes.ts` and is enforced by `tests/integration/routes.spec.ts`: **when you add or rename a route, update the fixture.**

### Authentication

- The session JWT lives only in the `HttpOnly` `mccbngAuth` cookie set by the server: JavaScript never sees it. `app/services/http.ts` sends every request with `credentials: 'same-origin'` and `X-Requested-With: mccbng` (required by the server's CSRF check on unsafe methods), without any `Authorization` header. The services still receive a `token` argument (the user store's session marker), which the HTTP client ignores.
- The only front cookie is the non-secret `userID`, read/written through `document.cookie` in `app/services/auth.ts` (`getUserIDCookie`, `saveCookies`, `removeCookies`), in the same format as `useCookie` (URI-encoded JSON, `SameSite=Strict`, `Secure` over HTTPS). `useCookie` is deliberately not used: each call would create a ref + watcher outside any effect scope. A legacy `userToken` cookie (former JS-readable JWT) is deleted at startup (`removeLegacyTokenCookie`).
- `app/middleware/auth.global.ts`: for any route other than `/login`, if the user store has no open session, it removes a legacy `userToken` cookie, reads `userID`, asks the server whether the cookie session is valid with `GET /api/users/exists` (`checkUserAuthentification`, which clears the cookies otherwise), then calls `hydrateSession` (user, accounts, categories). It redirects to `/login` when `userID` is missing, the session is invalid or hydration fails (cookies are then cleared), and redirects an already-authenticated user from `/login` to `/`. The requested deep link is preserved.
- Logout (`/config`) calls `POST /api/users/logout` (which revokes the user's sessions on all devices; a network failure does not prevent the local logout), clears `userID` and `sessionStorage`, then reloads the app. `localStorage` only holds preferences (theme, debug mode, last email) and is kept.
- `login.vue` has no auto-authentication of its own (the middleware handles existing sessions): after `auth(...)` (the server sets the session cookie and answers `{ userId }`) it calls `hydrateSession`, saves the `userID` cookie, then `router.replace({ name: 'Home' })`.
- Logout (`config.vue`): clears storage and cookies, then reloads the page.

### Pinia stores (`app/stores/`)

Nine **setup stores** (`defineStore('x', () => { … })`); state is `ref`, getters are `computed`, actions are plain functions. Names mirror the former Vuex modules. Use `useXStore()` and, in components, `storeToRefs` when you need reactive destructuring. **Call `useOtherStore()` inside actions, never at module top level** (stores reference each other: `compte` ↔ `operation`).

#### `user` (`stores/user.ts`)
- **State**: `id`, `username`, `email`, `token`, `favoris`, `warningTotal`, `warningCompte`, `maskAmount`
- **Actions**: `setUser`, `fetchUser(userID)`, `updateUser(updates)`, `saveUserToken(token)`, `toggleMaskAmount()`

#### `compte`
- **State**: `activeAccount`, `accountList`, `currency` (default `'€'`), `managementInfo`
- **Getters**: `visibleAccounts`, `bloquedCompte`, `retraiteCompte`, `availableCompte`, `porteFeuilleCompte`, `jointCompte`, `childrenCompte`, `totalAvailable`, `totalGlobal` (neither retraite nor children, hidden accounts included), `totalBloqued`, `totalRetraite`, `totalJoint`, `totalChildren`, `getAccount(IDcompte)`
- **Actions**: `setActiveAccount`, `setNewBalances`, `setAccountList`, `fetchUserByIDAndGenerateRecurringOp(userID)`, `generateRecurringOperations()`, `fetchActiveAccount(accountID)`, `fetchAccountList()`, `fetchComptesManagementInfo()`, `createCompte`, `updateCompte`, `deleteCompte`

#### `operation`
- **State**: `operationsOfActiveAccount` (starts `undefined`), `recurringOperations`, `hasMoreOperations`, `isLoadingOperations`, `operationsSkip`, `operationsLimit` (35), `isSearchMode`, `currentSearchTerms`
- **Actions**: `setOperationsOfActiveAccount`, `fetchOperationsOfActiveAccount()`, `loadMoreOperations()` (infinite scroll), `updateOperation(op)`, `deleteOperation(op)`, `createTransfert(op)` (`POST /api/operations/transfert`), `fetchRecurrOperation()`, `updateRecurringOperation(op)`, `deleteRecurringOperation(op)`, `getSearchOperations(terms)`, `loadMoreSearchOperations()`, `fetchOperations(where)`, `operationFromCurrentList(id)`

#### `category`
- **State**: `list` — **Getter**: `getCategoryName(IDcat)` — **Actions**: `setCategoryList`, `fetchCategoryList()` (lazy: only fetches when the list has fewer than 2 entries)

#### `stats`
- **State**: `negativeMonth`, `currentMonth`, `currentYear`, `categoriesTotal`
- **Getter**: `getCategoriesTotalForHighchartPie`
- **Actions**: `fetchSumByUserByMonth()`, `fetchSumCategoriesByUserByMonth()`, `changeStatsCurrentYear(year)`, `changeStatsCurrentMonth(month)`

#### `display`
- **State**: `account_list` (left panel visibility on mobile) — **Action**: `toggleAccountList(force?)`

#### `credit`
- **State**: `creditList`, `activeCredit`, `creditBalances` and `creditRentabilites` (dicts by `IDcredit`), `isLoadingCredits`
- **Actions**: `fetchCredits()` (also fetches remaining balances and rental income), `updateCredit`, `deleteCredit`, `fetchCreditDetails(IDcredit)`, `creditFromList(id)`, `setCreditBalance`

#### `bien`
- **State**: `bienList`, `activeBien`, `bienRentabilites` (dict by `IDbien`, rented biens only), `isLoadingBiens` — **Actions**: `fetchBiens()`, `fetchBienRentabilites()` (called by `biens.vue` and after `updateBien`), `updateBien`, `deleteBien`, `fetchBienDetails(IDbien)`, `bienFromList(id)`

#### `banque`
- **State**: `banqueList` — **Actions**: `setBanqueList`, `addBanque`, `fetchBanques()`, `createBanque(banque)` (used by `CompteForm`)

### Services (`app/services/`)

API layer built on the native `fetch` API via the small wrapper in `services/http.ts` (`apiGet`, `apiPost`, `apiPut`, `apiPatch`, `apiDelete`). Each function accepts `token` and `apiUrl` so services stay stateless.

| Service | Functions | API Endpoints |
|---------|-----------|---------------|
| **auth.ts** | `auth(code, apiUrl)`, `saveCookies()`, `removeCookies()`, `getTokenCookie()`, `getUserIDCookie()`, `checkUserAuthentification()` | `POST /api/users/login`, `GET /api/users/exists` |
| **user.ts** | `fetchUser(userID, token, apiUrl)`, `updateUser(updates, token, apiUrl)` | `GET /api/users/whoAmI`, `PATCH /api/users/me` |
| **compte.ts** | `fetchAccountList()`, `sumAllCompteForUser()`, `sumForACompte()` | `GET /api/comptes`, `GET /api/operations/sumAllCompteForUser`, `GET /api/operations/sumForACompte` |
| **operation.ts** | `fetchOperationsForAccount()`, `updateOperation()`, `deleteOperation()`, `createTransfert()`, `fetchRecurrOperation()`, `updateRecurringOperation()`, `deleteRecurringOperation()`, `generateRecurringOperations()`, `fetchSearchOperations()`, `fetchOperations(where)` | various `/api/operations` and `/api/operation-recurrentes` endpoints |
| **category.ts** | `fetchCategoryList()` | `GET /api/categories` |
| **stats.ts** | `fetchRecap()`, `fetchEvolutionSolde()`, `fetchSumByUserByMonth()`, `fetchSumCategoriesByUserByMonth()` | `GET /api/stats/recap`, `/api/stats/evolutionSolde`, `/api/operations/sumByUserByMonth`, `/api/operations/sumCategoriesByUserByMonth` |
| **credit.ts** | `fetchCredits()`, `fetchCreditById()`, `updateCredit()`, `deleteCredit()`, `fetchCreditRemainingBalance()`, `fetchCreditPayments()`, `fetchCreditRentabilite()` | `GET/POST /api/credits`, `GET/PUT/DEL /api/credits/:id`, `GET /api/credits/:id/remaining-balance`, `GET /api/credits/:id/payments`, `GET /api/credits/:id/rentabilite` |
| **imports.ts** | `fetchImportDisponible()`, `fetchBrouillons()`, `fetchLot()`, `createLot()`, `validerLot()`, `abandonnerLot()`, `importErrorMessage()` | `GET /api/imports/disponibilite`, `GET/POST /api/imports`, `GET/DELETE /api/imports/:id`, `POST /api/imports/:id/valider` |
| **bien.ts** | `fetchBiens()`, `fetchBienById()`, `updateBien()`, `deleteBien()`, `fetchBienRentabilite()` | `GET/POST /api/biens`, `GET/PUT/DEL /api/biens/:id`, `GET /api/biens/:id/rentabilite` |

**Authentication**: see the Authentication section above. The API base URL is the empty string (`app/services/config.ts` → `API_URL`) so every call is relative to `/api/**`, served by the same Nitro server.

### Components (`app/components/`)

#### Layout / navigation

| Component | Description |
|-----------|-------------|
| **AccountHeader.vue** | Top header: active account name, checked / unchecked balances, global totals, mask toggle; when the account has a `Plafond`, a gauge of the unchecked balance against it (`utils/plafond.ts`: the percentage goes above 100 % once the cap is exceeded, the bar stays full; remaining amount in the tooltip) |
| **NavBar.vue** | Bottom navigation bar with links to main views |
| **CompteList/index.vue** | Left panel — accounts grouped by type |
| **CompteList/Compte.vue** | Single account list item |

#### Operations

| Component | Description |
|-----------|-------------|
| **OperationList.vue** | Scrollable list with infinite scroll, loading and empty states |
| **Home/Operation.vue** | Single operation row — swipe-to-delete, click-to-edit, check/uncheck toggle |
| **Amortissement/Operation.vue** | Operation row with amortization-specific rendering |
| **OperationForm.vue** | Create/edit form, includes category suggestion via `suggestCategories` and an optional « Bien » select (`IDbien`, shown when the user has a bien) |
| **TransfertForm.vue** | Account-to-account transfer (the server creates the debit + credit pair) |
| **Search.vue** | Cross-account search by operation name |
| **ImportForm.vue** | Batch import (`/import`, shown in `FabMenu` only when `GET /api/imports/disponibilite` is true): sources (pasted text, photos normalised by `utils/imageNormalize.ts`, a video cut into frames in the browser by `utils/videoFrames.ts`, 20 images max), then review of the draft (`utils/importReview.ts`: editable cards, raw bank label with « Reprendre », duplicates and low-confidence lines highlighted, checked count and total) and validation; closing keeps the draft |

#### Recurring operations

| Component | Description |
|-----------|-------------|
| **OperationRecurrenteList.vue** | List container |
| **OperationRecurrente.vue** | Single recurring-operation row |
| **OperationRecurrenteForm.vue** | Create/edit form, with the same optional « Bien » select |

#### Credits (loans)

| Component | Description |
|-----------|-------------|
| **CreditList.vue** | List container with loading / empty states |
| **CreditCard.vue** | Card showing name, lender, initial / monthly amount, remaining balance with progress bar, rental line (rents · coverage · effort, `creditRentalLine` in `app/utils/rentabilite.ts`) when the credit finances a rented bien, interest rate |
| **CreditForm.vue** | Form with name, lender, initial amount, interest rate, monthly payment, status, dates, linked account |

#### Biens (real-estate assets)

| Component | Description |
|-----------|-------------|
| **BienList.vue** | List container |
| **BienCard.vue** | Card showing name, type, city, surface, purchase date, total invested, current valuation, average rent excluding charges for a rented bien (`bienRentalBlock`), and, for every bien, its « Bilan depuis l'achat » (plus-value, net rents, loan interest, total gain, share of the loan paid by rents, `bienBilanBlock`; for a bien not rented: « Dépenses », total « Bilan », no share of the loan) ; for a bien not rented with an equivalent rent, the same block goes on with the rents avoided and the return if placed, and ends with « Gain par rapport à la location » instead of « Bilan » |
| **BienForm.vue** | Form with name, city, type, usage, expected monthly rent (rented biens), surface, purchase date, prices and fees, current value, optional credit link |

#### Stats / utilities

| Component | Description |
|-----------|-------------|
| **Currency.vue** | Currency formatter (uses `store.state.compte.currency`) |
| **Stats/SumByMonth.vue** | Monthly expense summary card |
| **Stats/PieByCategorie.vue** | Highcharts pie chart by category |
| **Stats/TimeSeriesEvolutionSoldes.vue** | Highcharts time series (global / retraite / dispo) |

### Pages (`app/pages/`)

| Page | Description |
|------|-------------|
| **login.vue** | Email + 6-character code → `auth(...)` → save cookies, load user |
| **index.vue** | Home recap: global total of the account list and annual objective (`warningTotal`), then real estate, remaining loans and savings rate over 6 months / 1 / 2 / 5 years (`GET /api/stats/recap`); the « Accueil » tab of the bottom bar leads back to it (search moved to the magnifier of the account header, shown on the operation pages) |
| **operations.vue** | Active account `OperationList` (`/operations`, opened by choosing an account); child routes overlay forms |
| **recurrOperation.vue** | Recurring operations list and management |
| **amortissement.vue** | Operations filtered with `amortissement: 1` (loan principal repayments) |
| **gestion.vue**, **comptesGestion.vue** | Management hub and account management |
| **credits.vue** | Loans dashboard |
| **biens.vue** | Real-estate assets dashboard |
| **stats.vue** | Statistics dashboard |
| **config.vue** | Settings: reload, edit account, theme toggle, debug-tools toggle, logout |
| **editUser.vue** | Form to update profile (`PATCH /api/users/me`) |

`components/RouteOverTheContent.vue` is the overlay wrapper (reads `route.meta.componentName`).

### Composables (`app/composables/`)

- **`useTheme.ts`** — modes `light` / `dark` / `system`, persisted in `localStorage` (`theme`), follows `prefers-color-scheme`, sets `data-theme` and the `dark-theme` class on `<html>`. Singleton via `useGlobalTheme()`.
- **`useDebugTools.ts`** — optional Eruda console, `localStorage` key `debugToolsEnabled`, lazy `import('eruda')`. Singleton via `useGlobalDebugTools()`.

### Styles (`app/assets/styles/`)

- **`variables.scss`** — SCSS variables injected globally via `vite.css.preprocessorOptions.scss.additionalData` in `nuxt.config.ts` (breakpoints, header / navbar / left-panel sizes).
- **`theme.css`** — CSS custom properties for light + dark (`@media (prefers-color-scheme: dark)` and `html[data-theme="dark"]`).
- **`main.css`** — global resets and utilities, registered in `nuxt.config.ts` `css`.

### Installable app (no offline use)

Static manifest `public/manifest.webmanifest`: `mCloud Compte and Budget` / `mCcBng` (`fullscreen`, portrait, theme `#4DBA87`, background `#000000`, icons 48 to 512), linked from `app.head` in `nuxt.config.ts`. The app has no offline use and registers no service worker. `public/service-worker.js` only cleans up the one installed by older versions (deletes its caches, unregisters, reloads the open pages); keep it as long as a device may still have it. The SPA shell is prerendered (`nitro.prerender.routes: ['/']`). `public/` also holds the icons and favicon.

### Server (Nitro API)

```
server/
├── api/                      # one route per file (Nitro file-based routing)
│   ├── [resource]/*.ts       #   generic CRUD for banques (read + create only), categories
│   ├── comptes|operations|operation-recurrentes|credits|biens/*.ts   # explicit CRUD files + specific routes
│   ├── users/*.ts, ping.get.ts  #   no signup route: users are created in phpMyAdmin (docs/exploitation.md)
│   ├── stats/*.ts
│   └── [...path].ts          #   JSON 404 for any unknown /api route
├── middleware/auth.ts        # CSRF check on unsafe methods, then cookie JWT check on /api/** (public: GET /api/ping, POST /api/users/login)
├── plugins/                  # config check at startup, MySQL pool shutdown
├── db/                       # schema.ts (Drizzle, mirrors the production DDL), client.ts, migrations/*.sql
└── utils/                    # config, auth, scope, crud, resources, crud-routes, filter, validate, errors, sql, stats, users, credits, schedule, money, totals, transfer, rentabilite, amortization
```

- **Configuration** (`utils/config.ts`): `NUXT_DB_HOST`, `NUXT_DB_PORT` (default 3306), `NUXT_DB_USER`, `NUXT_DB_PASSWORD`, `NUXT_DB_NAME`, `NUXT_JWT_SECRET` (required in production), `NUXT_JWT_TTL_SECONDS` (default 21600, 6 h), optional `NUXT_ANTHROPIC_API_KEY` / `NUXT_ANTHROPIC_MODEL` (default `claude-opus-5-5`) / `NUXT_ANTHROPIC_EFFORT` (default `low`) and `NUXT_ANTHROPIC_BASE_URL` for the LLM import. They override the Nuxt `runtimeConfig` keys declared in `nuxt.config.ts` (`db`, `jwt`, `anthropic`), read through `useRuntimeConfig()` by `getConfig()` and validated by `resolveConfig()`; nothing is read from `process.env` nor fixed at build time. In dev they can live in `.env`.
- **Handlers**: wrap them in `defineApiHandler` so every error follows `{ error: { statusCode, name, message } }`; throw `notFound`, `badRequest`, `conflict`, … from `utils/errors.ts`. Unexpected errors become a generic 500 and are logged as `[api] <method> <path>`.
- **CRUD**: `utils/resources.ts` describes each resource once (table, `readScope`/`writeScope`, Zod `create`/`patch` schemas, application `defaults`, `forced` fields such as `IDuser`, `validate` ownership checks, `onCreate`/`onDelete`/`onUpdate` cascades, `assertWritable` to refuse writes on a row managed elsewhere, `bulkScope` to restrict the bulk PATCH). `utils/crud.ts` implements the 8 standard routes. Because a static directory (`comptes/`, `operations/`, …) shadows the dynamic `[resource]` route, those resources have explicit one-line files calling `crudRoute(path, action)`; add the same files when a resource gets its own sub-routes.
- **Filter**: lists accept a LoopBack-style `filter` JSON (`where` with `and`/`or`/`inq`/`like`/`gt`…, `order`, `limit`, `skip`, `include`), parsed by `utils/filter.ts` with a column/operator whitelist. The user scope is always combined with `and` after the client's `where`. The primary key is appended as the last sort criterion (same direction as the last requested one, `ASC` otherwise) so `limit`/`skip` pagination is deterministic. Every list is bounded: without `limit` (even with `skip` alone) `DEFAULT_MAX_LIMIT` (1000) applies, and an explicit `limit` is capped to it, with no truncation signal. `like`/`nlike` are generated with `ESCAPE '\\'` (the caller escapes `\`, `%` and `_` in the typed term, `app/utils/like.ts` / `escapeLike` in `utils/sql.ts`; assumes `NO_BACKSLASH_ESCAPES` is off) and refused (400) on a non-text column. The cross-account search (`searchOperationsWhere`, `app/services/operation.ts`) matches `NomOp` and, for a numeric term, `|MontantOp|` (an integer term covers `[x ; x+1[`, a decimal term is exact).
- **Scope**: `utils/scope.ts` — `getCurrentUserId(event)`, `compteScope` (inherited scoping on `IDcompte`), `assertCompteOwned` (404). Users are looked up by `IDuser`, never by the non-unique `id` column.
- **SQL**: `rawQuery(sql, params)` / `rawExecute(sql, params)` (`utils/sql.ts`) for analytics (`utils/stats.ts`, aggregates, auto-generation); always parameterised. Dates are read/written in UTC (`timezone: 'Z'`). Amounts are rounded with `round2` (`utils/money.ts`).
- **Recurring operations** (`utils/schedule.ts`, `operation-recurrentes/auto-generation.post.ts`): pure UTC functions `nextDueDate` (next month, next quarter in the months aligned on `MoisOpRecu` modulo 3, or next year at `MoisOpRecu`, day `JourNumOpRecu` clamped to the month's last day), `prevDueDate`, `firstDueOnOrAfter` and `initialLastDate` (initial `DernierDateOpRecu`, so that the first upcoming due date is generated). Without a transaction, each due date is reserved by `UPDATE … WHERE DernierDateOpRecu = :last` before the `Operation` is inserted (compensated on failure); at most 24 per recurring operation and per call, 15 days (monthly) / 20 days (quarterly) / 30 days (yearly) ahead. A credit's recurring operation is skipped when the credit is missing, not `actif`, or past `DateFin`, and is read-only through `/api/operation-recurrentes` (409). The generated operation copies `IDcat`, `IDcredit` and `IDbien`.
- **Rental income** (`utils/rentabilite.ts`, `biens/[id]/rentabilite.get.ts`, `credits/[id]/rentabilite.get.ts`): an `Operation` linked to a `Bien` (`IDbien`) without `IDcredit` is a rent when positive and a charge when negative; an operation carrying an `IDcredit` is never a rent or a charge (a negative one linked to the credit is a monthly payment, a positive one is ignored, like in `remaining-balance`). Only the user's accounts and operations dated today or earlier count. Monthly figures cover the whole letting (`periode`): from the month of `Bien.DateMiseEnLocation` to the last full month (the current month is excluded), with no 12-month cap; without a date, the start is the first rent, for the bien and the credit alike (for a credit: the date of the bien it finances, else its first rent); charges and payments never set it, and with neither date nor rent the letting has not started (`mois = 0`, the cards show the expected values). Operations before the start (owner occupancy, purchase) stay in the all-time `cumul` only. `GET /api/biens/:id/rentabilite` returns rents, charges and average monthly rent (no yield is computed); `GET /api/credits/:id/rentabilite` uses the single bien the credit finances when it is rented (`Usage = 'locatif'`; a credit financing a home lived in has no rents, `bien = null`) and returns rents and payments only (the bien's charges belong to the bien): average rent excluding charges, average payment actually made (`mensualiteMoyenne`, rate changes and payment holidays included), coverage, and monthly cash-flow = rent excluding charges − payment (negative = monthly effort, so rent + effort = payment), and `partCreditLoyers` (all-time rents excluding charges ÷ all-time payments, `null` without a bien), drawn in blue inside the green « remboursé » bar of the credit card. Rents are recorded as received, charges included: `Bien.AbattementCharges` (0-100 %, per bien) is removed from rents to get the rent excluding charges: `loyerMensuelMoyen` and the coverage ratios (`tauxCouverture`, `partCreditLoyers`); the credit cash-flow uses the rent excluding charges too; net rents and total gain use the money actually received and paid. The bien route also returns `bilan`, the summary since purchase: `plusValue` (`ValeurActuelle − prixTotal`, 0 when unset or 0, like on the bien card) + `loyersNets` (all-time rents − charges) − `interets` (interest paid on the linked credit, computed by `amortize` in `utils/amortization.ts`, the same function as `remaining-balance`) = `gainTotal`, plus `occupation` (rented bien lived in before `DateMiseEnLocation`: months from the purchase month to that month, current month at most, × `LoyerMensuel` turned charges included with `AbattementCharges`; `null` without `LoyerMensuel`, date or such a period; its `loyersEvites` are added to `gainTotal`) and, for a rented bien, `rendementNonPercu` (`{ tauxPlacement, montant }`: the return not earned on the money tied in the bien, computed by `placementOf` like `comparaisonLocation.coutOpportunite`, subtracted from `gainTotal`; `null` for a bien not rented, whose comparison already deducts it), plus `mensualites` paid and `partCreditLoyers` (rents after the bien's `AbattementCharges` % ÷ payments) (`paidOnCredit`). For a bien whose `Usage` is not `locatif` and with a `LoyerMensuel` (then the rent of an equivalent home), the bien route also returns `comparaisonLocation` (`null` otherwise): `loyersEvites` = `LoyerMensuel` × months since the purchase month (current month excluded), `coutOpportunite` = what the money tied in the bien would have earned at `Bien.TauxPlacement` % a year (default `TAUX_PLACEMENT_DEFAUT` = 3), compounded monthly — the price not borrowed (`prixTotal − Credit.MontantInitial`, at least 0) from the purchase month, then each principal repaid (`amortize` callback) — and `gain` = `gainTotal` + `loyersEvites` − `coutOpportunite`. Both also return `attendu` values computed from `Bien.LoyerMensuel` (and `Credit.MontantMensuel` while the credit is `actif` and before `DateFin`). Rents never change `remaining-balance` nor any statistic, and `LoyerMensuel` is never used in balances or charts.
- **Expenses** (`utils/stats.ts`: `EXPENSE_JOIN`, `EXPENSE_WHERE`): one rule for every expense total and chart: the category `Type` (`depense`, inflows and outflows alike; `revenu` for income; `transfert` excluded). There is no uncategorized operation: `IDcat = 0` is the shared default category « Aucune » (`Type = 'depense'`), counted like any other. Account flags are read with `COALESCE`; `dispo` = neither retraite nor children nor bloque. Date ranges are `YYYY-MM-DD` and `to` covers the whole day (`parseRange`); months and years are filtered as half-open UTC ranges (`monthRange`, `yearRange`: `DateOp >= ? AND DateOp < ?`, indexable), never with `MONTH()`/`YEAR()` in the `WHERE` clause (they remain in `GROUP BY`).
- **LLM import** (`utils/import/`, `api/imports/`): `POST /api/imports` sends pasted text and/or base64 images to the Claude API (`anthropic-extractor.ts`: `client.beta.messages.parse` with `betaZodOutputFormat`, server-side `fallbacks: 'default'` on the models that accept it, no forced `tool_choice`, effort from `NUXT_ANTHROPIC_EFFORT`) behind the `OperationExtractor` port (`extractor.ts`, replaceable by `setOperationExtractor`). The prompt (`prompt.ts`) carries the readable categories, the user's 150 most frequent labels as typed and the learned correspondences (`contexte.ts`). The server then normalises the lines (`normalize.ts`: dates, `round2`, unknown `IDcat` → 0 with low confidence, `CleSource` = raw label without bank prefixes, references, dates or numbers), re-applies learned correspondences deterministically (same `CleSource` → last validated `NomOp`/`IDcat`), flags duplicates (`doublons.ts`: same amount within ±3 days on the account, each existing operation matched once, or same date and amount within the lot) and stores an `ImportLot` draft with its `ImportLigne` rows (`lots.ts`). No `Operation` is created and the images and text are never stored. `POST /api/imports/:id/valider` creates the kept lines, checked (`CheckOp = true`), in one transaction (`SELECT … FOR UPDATE` on the lot, 409 if not a draft) and writes the final values back on the lines: validated lots are never purged, they are the learned correspondences. Drafts older than 30 days are purged on the next extraction. Limits: 20 images (jpeg/png/webp, 5 MB each), 20 000 characters, 25 MB body (`routeRules`), 30 extractions per user per hour (`quota.ts`, in memory). One JSON log line per call (`event: 'import'`, tokens, duration, never the content). Without `NUXT_ANTHROPIC_API_KEY` the extraction answers 503 and the menu entry is hidden.
- **Transactions**: every table is InnoDB (migration `0002`); cascades, account-to-account transfers and credit creation run in `db.transaction`, so a failure rolls everything back.
- **Security**: `nuxt-security` adds the security headers and an enforced CSP; only `POST /api/users/login` is rate-limited (5 attempts per IP per 15 min, in memory). The IP is read from `X-Real-IP`, set by the Synology DSM reverse proxy from Cloudflare's `CF-Connecting-IP` (client → Cloudflare → DSM → container), with the socket address as fallback; IPv6 addresses are counted by their `/64` prefix (`plugins/client-ip.ts`, `rateLimitKey`); `X-Forwarded-For` is never trusted.
- **Session** (`utils/auth.ts`): JWT `{ name, email, IDuser, tv }` signed HS256 with `iss`/`aud` `mccbng`, carried only by the `HttpOnly` `mccbngAuth` cookie (a Bearer header is refused). `authenticate` re-reads `User.tokenVersion` and refuses a stale `tv` or a deleted user with a generic 401 `Invalid or expired token` (the detailed reason is only logged). `POST /api/users/logout` increments `tokenVersion`.
- **Login** (`utils/users.ts`): bcrypt only (a plaintext `secret_key` is refused), dummy comparison at the same cost (12) for unknown emails, lockout after 5 consecutive failures (5 min → 30 min → 2 h → 24 h, no bcrypt while locked), one JSON log line per attempt (`event: 'login'`, result, `IDuser`, trusted IP, User-Agent, never the code).
- **References**: `Operation`/`OperationRecurrente`/`Credit` writes check that `IDcredit` and `IDbien` belong to the user and that `IDcat` is 0, shared (`IDuser = 0`) or the user's (404 otherwise). A `PUT` that omits `IDbien` keeps the link (`preserve`), and `IDbien` / `IDcredit` 0 or empty is stored as `NULL` (`optionalId`, any other value must be a positive integer); a `Bien` `PUT` likewise keeps `LoyerMensuel`, `AbattementCharges` and `DateMiseEnLocation` when omitted (and a `Compte` `PUT` its `Plafond`, ≥ 0 or `NULL`), so an older cached PWA does not wipe them; deleting a `Bien` sets `IDbien` to `NULL` on its operations and recurring operations. A credit finances at most one bien: a `Bien` write giving an `IDcredit` already carried by another bien answers 409 (`assertCreditFree`), and `biens` has no bulk PATCH (405). Generic resources are resolved with `Object.hasOwn` (`/api/constructor` → 404) and a resource may restrict its actions (`banques`: read + create, 405 otherwise).
- **Migrations**: SQL files in `server/db/migrations`, applied by `scripts/db-migrate.mjs` (`pnpm db:migrate`); `0000_baseline.sql` is the production DDL and is only *marked* as applied on the existing database (`--baseline`). See `../docs/db-migrations.md`.

### Testing

- **Framework**: Vitest with `@nuxt/test-utils` (`environment: 'nuxt'`, see `vitest.config.ts`); `h3-next` is required as an optional peer.
- **Tests**: `tests/unit/` (stores, server filter parser), `tests/integration/` (route table, auth service + middleware), `tests/fixtures/routes.ts` (route contract).
- **API tests** (`tests/api/`, run with `pnpm test:api`, config `vitest.api.config.ts`): a global setup starts a disposable MariaDB 10.11 (Testcontainers, or an external one through `TEST_DB_*`), applies the migrations, builds Nuxt and starts the built server; specs call the API over HTTP with two users to cover multi-user isolation. `vitest.config.ts` excludes `tests/api/**`, so `pnpm test` does not need Docker. The global setup also starts a fake Messages API (`tests/support/anthropic-mock.ts`, `NUXT_ANTHROPIC_BASE_URL`): a spec queues the next Claude answer with `POST /__next` and reads the last request with `GET /__last`.
- `useRouter()` and other Nuxt composables need the Nuxt context: call them inside tests, not at collection time.

## Dependencies

### Runtime
- `nuxt` 4, `vue` ^3.5, `pinia` + `@pinia/nuxt`, `nuxt-security`
- Server: `drizzle-orm` + `mysql2`, `zod`, `jsonwebtoken`, `bcryptjs`, `@anthropic-ai/sdk` (pinned, LLM import)
- `heic-to` — HEIC photos converted to JPEG in the browser (lazy-loaded)
- `highcharts` ^12.2 — charts
- `@fortawesome/*` — icons
- `vue3-touch-events` ^4 — swipe gestures (client plugin)
- `eruda` ^3 — optional mobile dev console (lazy-loaded)

### Dev
- `typescript`, `vue-tsc`, `sass`
- `vitest`, `@nuxt/test-utils`, `@vue/test-utils`, `happy-dom`, `h3-next`, `testcontainers` + `@testcontainers/mysql`
- `eslint` 9 + `@nuxt/eslint`, `lint-staged`

## Docker

Build context is the **repo root** (`Dockerfile` is at the root): `docker build .` (the `docker:*:build` scripts do this).

1. **Build stage** (`node:26-slim`): `npm install -g pnpm@12.16.1` (Node 26 n'embarque plus corepack) + `pnpm install --frozen-lockfile --ignore-scripts`, then `pnpm build`.
2. **Runtime stage** (`node:26-slim`): copies `.output/` only, runs `node .output/server/index.mjs` as user `node` on port **8080** (`NITRO_PORT`), with a healthcheck. `NUXT_DB_HOST`, `NUXT_DB_USER`, `NUXT_DB_PASSWORD`, `NUXT_DB_NAME` and `NUXT_JWT_SECRET` are **required** at run time (`docker-entrypoint.sh` exits at startup with an explicit message if one is missing); `NUXT_DB_PORT` (3306), `NUXT_JWT_TTL_SECONDS` and the `NUXT_ANTHROPIC_*` variables are optional.

Registry: `dockregistry.xju.fr/mccbng/front:{staging,latest}`. `docker:run` maps port 8080 (fill in the `NUXT_DB_*` and `NUXT_JWT_SECRET` placeholders). Migrations are not run by the image: use `pnpm db:migrate` (`db-migrations.md`).

## File Structure

```
./
├── nuxt.config.ts
├── app/
│   ├── app.vue                       # Root layout
│   ├── pages/                        # File-based routes (+ overlay children in sibling folders)
│   ├── components/                   # + RouteOverTheContent.vue
│   ├── composables/                  # useTheme, useDebugTools
│   ├── middleware/auth.global.ts
│   ├── plugins/                      # fontawesome.ts, touch-events.client.ts
│   ├── services/                     # fetch-based services per domain + http.ts, config.ts
│   ├── stores/                       # user, compte, operation, category, stats, display, credit, bien, banque
│   └── assets/styles/                # variables.scss, theme.css, main.css
├── server/                           # REST API hosted by Nitro (api/, middleware/, plugins/, db/, utils/)
├── scripts/                         # db-migrate.mjs (SQL migration runner), hash-code.mjs, hash-legacy-secrets.mjs, diagnose-recurrentes.mjs, check-amounts.mjs
├── public/                           # icons, favicon
├── tests/{unit,integration,api,support,fixtures}/
├── vitest.config.ts / vitest.api.config.ts
├── eslint.config.mjs
├── tsconfig.json                     # references .nuxt/tsconfig.*.json
├── Dockerfile / .dockerignore / docker-entrypoint.sh
└── package.json
```

## Conventions When Editing

- Use `<script setup lang="ts">` and the Composition API in new components, with **explicit imports** (no auto-imports).
- Add a new domain by creating: `app/services/<domain>.ts` (using `services/http.ts` and the relative base URL from `services/config.ts`), `app/stores/<domain>.ts` (a setup store), and components under `app/components/`.
- Model modal-style flows as **child pages** (absolute `path`, `name`, `componentName` in `definePageMeta`) rendering `RouteOverTheContent`, and update `tests/fixtures/routes.ts`.
- Keep route names stable: the code reads `route.name`.
- For currency display, prefer `<Currency :amount="…" />`.
- Read auth through `getUserIDCookie()` (or the user store's session marker) rather than touching cookies directly, never try to read the JWT (it is `HttpOnly`), and use `hydrateSession` to load a session.
- Keep state mutations free of HTTP calls — services do the I/O, actions orchestrate.
- Never call `useXStore()` at module top level in a store file.
- Add an API endpoint under `server/api/` (wrapped in `defineApiHandler`), scope it with `getCurrentUserId`, validate input with Zod, and cover it in `tests/api/` with at least a second user to prove the isolation. For a new CRUD resource, describe it in `server/utils/resources.ts` and, if it has sub-routes, add explicit `crudRoute` files in its directory.
- Never look a user up by the `id` column: use `IDuser`.
