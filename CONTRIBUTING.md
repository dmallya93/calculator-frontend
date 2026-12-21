# Contributing to calculator-frontend

Thanks for helping improve the calculator frontend. This guide covers the conventions to follow when you change the code and the checks to run before you open a pull request.

## Setup

Prerequisites, installing dependencies with `npm ci`, and running the app against the `calculator-api` backend are documented in [README.md](README.md). Follow it first; this guide only covers the contributor-specific rules.

## Branches and commits

### Branch names

Create a branch from `main` for every change, named `<type>/<short-description>` in lowercase kebab-case:

| Prefix   | Use it for                                          | Example                        |
| -------- | --------------------------------------------------- | ------------------------------ |
| `feat/`  | A new user-facing feature                           | `feat/keyboard-input`          |
| `fix/`   | A bug fix                                           | `fix/divide-by-zero-message`   |
| `docs/`  | Documentation only                                  | `docs/contributing-guide`      |
| `test/`  | Adding or improving tests only                      | `test/calculator-service-spec` |
| `chore/` | Tooling, dependencies, configuration or refactoring | `chore/bump-angular`           |

### Commit messages

Commits follow [Conventional Commits](https://www.conventionalcommits.org/):

```text
<type>(<optional scope>): <imperative summary>

<optional body explaining what and why>
```

- Use the same types as the branch prefixes: `feat`, `fix`, `docs`, `test`, `chore`.
- Write the summary in the imperative mood ("add", not "added"), keep it under about 72 characters, and do not end it with a period.
- Use a scope when it helps, for example `fix(history): refresh list after delete`.
- Keep each commit focused on one logical change.

The types map one-to-one onto the **Type of change** checkboxes in the pull request template, so pick the same type for your branch, your commits and your PR.

## Code style

### Formatting

Formatting is handled by [Prettier](https://prettier.io/) 3, configured in `.prettierrc`:

- `printWidth` of 100
- single quotes (`singleQuote: true`)
- the `angular` parser for `*.html` templates

`.editorconfig` sets the editor defaults: UTF-8, 2-space indentation, a final newline, trimmed trailing whitespace (except in Markdown) and single quotes in TypeScript.

Format your changes before committing:

```bash
npx prettier --write .
```

### TypeScript and templates

`tsconfig.json` enables strict type checking, and the code must compile cleanly under it:

- `strict`, `noImplicitOverride`, `noPropertyAccessFromIndexSignature`, `noImplicitReturns` and `noFallthroughCasesInSwitch`
- Angular's `strictTemplates`, `strictInjectionParameters` and `strictInputAccessModifiers`

Do not weaken these settings or silence errors with `// @ts-ignore`; fix the types instead.

### Angular patterns

Follow the patterns already used in `src/app/`:

- **Standalone components**: declare dependencies in the component's `imports` array; there are no NgModules.
- **Signals** for component state, for example `display = signal('0')`, read with `display()` and updated with `.set()`.
- **`inject()`** for dependency injection instead of constructor parameters, for example `private calc = inject(CalculatorService);`.
- **Built-in control flow** (`@if`, `@for`) in templates instead of `*ngIf` and `*ngFor`.
- **HTTP in services**: keep `HttpClient` calls in `src/app/calculator.service.ts` (or another service) and keep components free of HTTP details.

## Testing

- Add a new `*.spec.ts` file, or extend the existing one, **next to the code under test**, for example `src/app/calculator.service.spec.ts` for `src/app/calculator.service.ts`. `tsconfig.spec.json` picks up every `src/**/*.spec.ts` file.
- Specs are written by hand: the schematics in `angular.json` set `skipTests: true`, so `ng generate` does not create spec files for you.
- Tests run on [Vitest](https://vitest.dev/) with its globals (`describe`, `it`, `expect`, `beforeEach`, `afterEach`), as `tsconfig.spec.json` declares with `types: ["vitest/globals"]`. Do not import them from `vitest`.
- Mock HTTP instead of calling the backend: configure `TestBed` with `provideHttpClient()` and `provideHttpClientTesting()`, flush requests through `HttpTestingController`, and call `httpMock.verify()` in `afterEach`. Tests therefore need no running `calculator-api`.

A minimal service spec looks like this:

```ts
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { CalculatorService } from './calculator.service';

describe('CalculatorService', () => {
  let service: CalculatorService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(CalculatorService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('loads the history', () => {
    service.getHistory().subscribe((history) => expect(history).toEqual([]));
    httpMock.expectOne({ method: 'GET', url: '/api/calculations' }).flush([]);
  });
});
```

Run the unit tests with:

```bash
npm test
```

## Before opening a pull request

Run these from the repository root and make sure all of them pass:

```bash
npm run build
npm test
npx prettier --check .
```

Then:

1. Update the documentation (`README.md`, this guide) if your change affects setup, scripts, behavior or conventions.
2. Push your branch and open a pull request against `main`.
3. Fill in every section of the pull request template, including screenshots for UI changes.
