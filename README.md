# Calculator Frontend

An Angular 21 calculator UI with a history panel. The app is the web client for the
`calculator-api` FastAPI backend: every arithmetic operation (+, −, ×, ÷) is sent to the
backend, which computes the result and stores it in the calculation history shown next to the
keypad. Sign toggle (`+/-`) and percent (`%`) only change the number on the display and are
handled in the browser.

The backend lives in its own repository and is not part of this one.

## Contents

- [Prerequisites](#prerequisites)
- [Getting started](#getting-started)
- [Scripts](#scripts)
- [Backend and dev proxy](#backend-and-dev-proxy)
- [Project structure](#project-structure)
- [Formatting](#formatting)
- [Production build](#production-build)
- [Contributing](#contributing)

## Prerequisites

- [Node.js](https://nodejs.org/) 22 LTS
- npm 10.9 or later (the repo pins `packageManager: npm@10.9.0` in `package.json`)
- A running `calculator-api` backend on `http://localhost:8000`, if you want calculations and
  history to work in the browser. It is not needed to build the app or run the unit tests.

## Getting started

```bash
# Install the exact dependency versions from package-lock.json
npm ci

# Start the dev server on http://localhost:4200
npm start
```

Open http://localhost:4200. The calculator UI loads on its own. To actually compute results and
see the history panel fill up, start `calculator-api` on port 8000 as well (see
[Backend and dev proxy](#backend-and-dev-proxy)). Without it, the UI shows
`Calculation failed` when you press an operator or `=`.

## Scripts

All scripts are defined in `package.json` and run through the Angular CLI.

| Command           | Runs                                           | What it does                                                                                                     |
| ----------------- | ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `npm start`       | `ng serve`                                     | Development server on http://localhost:4200 with live reload. Proxies `/api` to the backend (`proxy.conf.json`). |
| `npm run build`   | `ng build`                                     | Production build (the default configuration). Output goes to `dist/`.                                            |
| `npm run watch`   | `ng build --watch --configuration development` | Development build that rebuilds on every file change.                                                            |
| `npm test`        | `ng test`                                      | Runs the unit tests once with Vitest in jsdom. Needs no browser and no backend.                                  |
| `npm run ng -- …` | `ng`                                           | Runs any other Angular CLI command, for example `npm run ng -- version`.                                         |

Unit tests are `*.spec.ts` files next to the code they test (for example
`src/app/calculator.service.spec.ts`). They use Vitest globals (`describe`, `it`, `expect`) and
stub all HTTP calls with Angular's `HttpTestingController`, so no backend is involved. The
schematics in `angular.json` set `skipTests: true`, so `ng generate` does not create spec files;
write them by hand.

## Backend and dev proxy

`CalculatorService` (`src/app/calculator.service.ts`) is the only code that talks to the backend.
It uses the relative base URL `/api`, so the app always calls its own origin. There are no
`environments/` files; the routing to the backend is done outside the app.

### Development

`npm start` loads `proxy.conf.json`, which forwards every request under `/api` to
`http://localhost:8000` and strips the `/api` prefix:

```json
{
  "/api": {
    "target": "http://localhost:8000",
    "secure": false,
    "pathRewrite": { "^/api": "" }
  }
}
```

So a request from the browser to `/api/calculations` reaches the backend as
`http://localhost:8000/calculations`. To use a backend on another host or port, change `target` in
`proxy.conf.json`.

### Production

The proxy only exists in the dev server. A production deployment must route `/api` to the backend
itself, for example with a reverse proxy (nginx, a cloud load balancer, etc.) that serves the
static files from `dist/` and forwards `/api/*` to `calculator-api` with the `/api` prefix removed.

### Endpoints the app uses

Paths below are as the backend sees them (the browser calls them with the `/api` prefix).

| Method   | Path                 | Used by                                         | Request / response                                                                                                  |
| -------- | -------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `POST`   | `/calculations`      | `add()`, `subtract()`, `multiply()`, `divide()` | Body `{ "operation": "add" \| "sub" \| "mul" \| "div", "a": number, "b": number }`; returns a `CalculationResponse` |
| `GET`    | `/calculations`      | `getHistory()`                                  | Returns an array of `CalculationResponse`                                                                           |
| `DELETE` | `/calculations/{id}` | `deleteCalculation(id)`                         | Deletes one history entry                                                                                           |

`CalculationResponse` has these fields:

| Field        | Type   | Description                                  |
| ------------ | ------ | -------------------------------------------- |
| `id`         | number | Identifier of the stored calculation         |
| `operation`  | string | One of `add`, `sub`, `mul`, `div`            |
| `a`          | number | First operand                                |
| `b`          | number | Second operand                               |
| `result`     | number | Result computed by the backend               |
| `created_at` | string | Timestamp of when the calculation was stored |

The four arithmetic methods map the response to `{ result }` only; the history panel uses the full
objects from `GET /calculations`.

When the backend rejects a request (for example division by zero), it returns an error body with a
`detail` field. The service passes HTTP errors through unchanged, and the UI (`src/app/app.ts`)
shows `err.error.detail` under the keypad, falling back to `Calculation failed` if there is none.

## Project structure

```text
calculator-frontend/
├── angular.json            # Angular CLI workspace: build, serve (with proxy) and test targets
├── package.json            # npm scripts and dependencies
├── proxy.conf.json         # Dev-server proxy: /api -> http://localhost:8000
├── tsconfig.json           # Shared strict TypeScript and Angular compiler settings
├── tsconfig.app.json       # App build config (excludes *.spec.ts)
├── tsconfig.spec.json      # Unit-test config (Vitest globals, includes *.spec.ts)
├── .prettierrc             # Prettier settings
├── .editorconfig           # Editor settings (2-space indent, final newline)
├── public/                 # Static assets copied as-is into the build (favicon.ico)
└── src/
    ├── index.html          # Host page with the <app-root> element
    ├── main.ts             # Bootstraps the standalone App component
    ├── styles.css          # Global styles
    └── app/
        ├── app.ts          # Root standalone component: calculator state (signals) and history
        ├── app.html        # Keypad, display, error message and history panel template
        ├── app.css         # Component styles
        ├── app.config.ts   # Application providers (provideHttpClient, global error listeners)
        └── calculator.service.ts  # HTTP client for calculator-api
```

The app is a single standalone component with no router. `App` keeps the display, expression,
error and history in Angular signals and calls `CalculatorService` for every operation.

## Formatting

Code is formatted with [Prettier](https://prettier.io/) (a devDependency) using `.prettierrc`:
print width 100, single quotes, and the Angular parser for HTML templates. `.editorconfig` sets
UTF-8, 2-space indentation and a final newline for all files.

```bash
# Format everything
npx prettier --write .

# Check formatting without changing files
npx prettier --check .
```

## Production build

```bash
npm run build
```

This runs `ng build` with the `production` configuration (optimization, output hashing and the
bundle size budgets from `angular.json`). The output is written to `dist/calculator-frontend/`;
the static files to deploy are in `dist/calculator-frontend/browser/`. Serve them from any static
web server and route `/api` to the backend as described in [Production](#production).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for the branch and commit conventions, code style, testing
expectations and the checklist to run before opening a pull request.
