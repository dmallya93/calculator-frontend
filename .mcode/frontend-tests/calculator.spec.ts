import { test, expect, Page, Locator } from '@playwright/test';
import { installMockApi } from './mock-api';

// Selectors from $MCODE_DIR/fe_testing/qa-report.md. No data-testid exists.
// Keypad "−" is U+2212; "×" is shared by the multiply key and history delete
// buttons, so key lookups are always scoped to .buttons.
const MINUS = '−';

function key(page: Page, name: string): Locator {
  return page.locator('.buttons').getByRole('button', { name, exact: true });
}
async function press(page: Page, keys: string[]) {
  for (const k of keys) await key(page, k).click();
}
const result = (page: Page) => page.locator('.display .result');
const expression = (page: Page) => page.locator('.display .expression');
const errorBox = (page: Page) => page.locator('.calculator .error');
const historyItems = (page: Page) => page.locator('.history-panel ul > li');
const emptyHistory = (page: Page) => page.locator('.history-panel p.empty');

async function openApp(page: Page) {
  const historyLoaded = page.waitForResponse(
    (r) => r.url().includes('/api/calculations') && r.request().method() === 'GET',
  );
  await page.goto('/');
  await historyLoaded;
}

test.describe('Calculator - display and keypad', () => {
  test('initial load shows 0, empty expression, no error and empty history', async ({ page }) => {
    await installMockApi(page);
    await openApp(page);
    await expect(page).toHaveTitle('CalculatorFrontend');
    await expect(result(page)).toHaveText('0');
    await expect(expression(page)).toHaveText('');
    await expect(errorBox(page)).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'History' })).toBeVisible();
    await expect(emptyHistory(page)).toHaveText('No calculations yet.');
    await expect(historyItems(page)).toHaveCount(0);
  });

  test('keypad renders 19 buttons in the documented order with operator styling', async ({
    page,
  }) => {
    await installMockApi(page);
    await openApp(page);
    const buttons = page.locator('.buttons > button');
    await expect(buttons).toHaveText([
      'C',
      '+/-',
      '%',
      '÷',
      '7',
      '8',
      '9',
      '×',
      '4',
      '5',
      '6',
      MINUS,
      '1',
      '2',
      '3',
      '+',
      '0',
      '.',
      '=',
    ]);
    await expect(page.locator('.buttons .btn.operator')).toHaveText([
      '+/-',
      '%',
      '÷',
      '×',
      MINUS,
      '+',
    ]);
    await expect(page.locator('.btn.clear')).toHaveText('C');
    await expect(page.locator('.btn.zero')).toHaveText('0');
    await expect(page.locator('.btn.equals')).toHaveText('=');
    await expect(page.locator('.btn.operator').first()).toHaveCSS(
      'background-color',
      'rgb(255, 159, 10)',
    );
    await expect(page.locator('.btn.equals')).toHaveCSS('background-color', 'rgb(48, 209, 88)');
    await expect(page.locator('.btn.clear')).toHaveCSS('background-color', 'rgb(99, 99, 102)');
    await expect(page.locator('.calculator')).toHaveCSS('background-color', 'rgb(28, 28, 30)');
  });

  test('digit entry replaces leading 0 and appends digits', async ({ page }) => {
    await installMockApi(page);
    await openApp(page);
    await press(page, ['7', '8']);
    await expect(result(page)).toHaveText('78');
    await expect(expression(page)).toHaveText('');
  });

  test('operator pending shows expression and next digit replaces display', async ({ page }) => {
    const api = await installMockApi(page);
    await openApp(page);
    await press(page, ['7', '8', '+']);
    await expect(expression(page)).toHaveText('78 +');
    await expect(result(page)).toHaveText('78');
    await press(page, ['5']);
    await expect(result(page)).toHaveText('5');
    expect(api.posts).toHaveLength(0);
  });
});

test.describe('Calculator - arithmetic via backend', () => {
  const cases = [
    {
      name: 'addition',
      keys: ['7', '8', '+', '5', '='],
      op: 'add',
      a: 78,
      b: 5,
      res: '83',
      expr: '78 + 5 =',
      row: '78 + 5 = 83',
    },
    {
      name: 'subtraction',
      keys: ['9', MINUS, '4', '='],
      op: 'sub',
      a: 9,
      b: 4,
      res: '5',
      expr: `9 ${MINUS} 4 =`,
      row: '9 - 4 = 5',
    },
    {
      name: 'multiplication',
      keys: ['6', '×', '7', '='],
      op: 'mul',
      a: 6,
      b: 7,
      res: '42',
      expr: '6 × 7 =',
      row: '6 × 7 = 42',
    },
    {
      name: 'division',
      keys: ['8', '÷', '2', '='],
      op: 'div',
      a: 8,
      b: 2,
      res: '4',
      expr: '8 ÷ 2 =',
      row: '8 ÷ 2 = 4',
    },
  ];
  for (const c of cases) {
    test(`${c.name}: ${c.row}`, async ({ page }) => {
      const api = await installMockApi(page);
      await openApp(page);
      await press(page, ['C', ...c.keys]);
      await expect(result(page)).toHaveText(c.res);
      await expect(expression(page)).toHaveText(c.expr);
      await expect(errorBox(page)).toHaveCount(0);
      expect(api.posts).toEqual([{ operation: c.op, a: c.a, b: c.b }]);
      await expect(historyItems(page)).toHaveCount(1);
      await expect(historyItems(page).locator('.calc-text')).toHaveText(c.row);
      await expect(emptyHistory(page)).toHaveCount(0);
    });
  }

  test('four operations build history newest-first', async ({ page }) => {
    await installMockApi(page);
    await openApp(page);
    const seq: [string[], string][] = [
      [['7', '8', '+', '5', '='], '83'],
      [['9', MINUS, '4', '='], '5'],
      [['6', '×', '7', '='], '42'],
      [['8', '÷', '2', '='], '4'],
    ];
    let n = 0;
    for (const [keys, res] of seq) {
      await press(page, ['C', ...keys]);
      await expect(result(page)).toHaveText(res);
      await expect(historyItems(page)).toHaveCount(++n);
    }
    await expect(historyItems(page).locator('.calc-text')).toHaveText([
      '8 ÷ 2 = 4',
      '6 × 7 = 42',
      '9 - 4 = 5',
      '78 + 5 = 83',
    ]);
  });

  test('chained operators compute intermediate result: 2 + 3 + 4 = 9', async ({ page }) => {
    const api = await installMockApi(page);
    await openApp(page);
    await press(page, ['2', '+', '3', '+']);
    await expect(result(page)).toHaveText('5');
    await press(page, ['4', '=']);
    await expect(result(page)).toHaveText('9');
    await expect(expression(page)).toHaveText('5 + 4 =');
    expect(api.posts).toEqual([
      { operation: 'add', a: 2, b: 3 },
      { operation: 'add', a: 5, b: 4 },
    ]);
    await expect(historyItems(page).locator('.calc-text')).toHaveText(['5 + 4 = 9', '2 + 3 = 5']);
  });

  test('divide by zero shows backend error detail and adds no history', async ({ page }) => {
    const api = await installMockApi(page);
    await openApp(page);
    await press(page, ['C', '5', '÷', '0', '=']);
    await expect(errorBox(page)).toBeVisible();
    await expect(errorBox(page)).toHaveText('Division by zero is not allowed');
    await expect(expression(page)).toHaveText('5 ÷ 0 =');
    await expect(result(page)).toHaveText('0');
    expect(api.posts).toEqual([{ operation: 'div', a: 5, b: 0 }]);
    await expect(historyItems(page)).toHaveCount(0);
    await expect(emptyHistory(page)).toHaveText('No calculations yet.');
  });

  test("error without detail falls back to 'Calculation failed'", async ({ page }) => {
    await page.route('**/api/calculations**', (route) =>
      route.request().method() === 'GET'
        ? route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
        : route.fulfill({ status: 400, contentType: 'application/json', body: '{}' }),
    );
    await openApp(page);
    await press(page, ['5', '÷', '0', '=']);
    await expect(errorBox(page)).toHaveText('Calculation failed');
  });

  test('error clears on next digit', async ({ page }) => {
    await installMockApi(page);
    await openApp(page);
    await press(page, ['5', '÷', '0', '=']);
    await expect(errorBox(page)).toBeVisible();
    await press(page, ['7']);
    await expect(errorBox(page)).toHaveCount(0);
    await expect(result(page)).toHaveText('7');
  });
});

test.describe('Calculator - client-side functions', () => {
  test('clear resets display, expression and error but keeps history', async ({ page }) => {
    await installMockApi(page, [{ operation: 'add', a: 1, b: 1, result: 2 }]);
    await openApp(page);
    await expect(historyItems(page)).toHaveCount(1);
    await press(page, ['5', '÷', '0', '=']);
    await expect(errorBox(page)).toBeVisible();
    await press(page, ['C']);
    await expect(result(page)).toHaveText('0');
    await expect(expression(page)).toHaveText('');
    await expect(errorBox(page)).toHaveCount(0);
    await expect(historyItems(page)).toHaveCount(1);
    await expect(historyItems(page).locator('.calc-text')).toHaveText('1 + 1 = 2');
  });

  test('decimal and +/- produce -1.5 without a backend call', async ({ page }) => {
    const api = await installMockApi(page);
    await openApp(page);
    await press(page, ['1', '.', '5']);
    await expect(result(page)).toHaveText('1.5');
    await press(page, ['+/-']);
    await expect(result(page)).toHaveText('-1.5');
    await press(page, ['+/-']);
    await expect(result(page)).toHaveText('1.5');
    expect(api.posts).toHaveLength(0);
  });

  test('percent divides display by 100: 50 % = 0.5', async ({ page }) => {
    const api = await installMockApi(page);
    await openApp(page);
    await press(page, ['5', '0', '%']);
    await expect(result(page)).toHaveText('0.5');
    expect(api.posts).toHaveLength(0);
  });
});

test.describe('History panel', () => {
  test('deleting a history row sends DELETE and refreshes list', async ({ page }) => {
    const api = await installMockApi(page);
    await openApp(page);
    await press(page, ['2', '+', '3', '+']);
    await expect(result(page)).toHaveText('5');
    await press(page, ['4', '=']);
    await expect(historyItems(page)).toHaveCount(2);
    const topId = api.store[api.store.length - 1].id;

    await historyItems(page).first().locator('.delete-btn').click();
    await expect(historyItems(page)).toHaveCount(1);
    await expect(historyItems(page).locator('.calc-text')).toHaveText('2 + 3 = 5');
    expect(api.deletes).toEqual([topId]);
    // display is unchanged by delete
    await expect(result(page)).toHaveText('9');
  });

  test("delete button has title 'Delete' and deleting all rows restores empty state", async ({
    page,
  }) => {
    await installMockApi(page, [
      { operation: 'add', a: 1, b: 1, result: 2 },
      { operation: 'mul', a: 3, b: 3, result: 9 },
    ]);
    await openApp(page);
    await expect(historyItems(page)).toHaveCount(2);
    await expect(page.locator('.history-panel').getByTitle('Delete')).toHaveCount(2);
    await expect(historyItems(page).first().locator('.delete-btn')).toHaveText('×');

    await page.locator('.history-panel').getByTitle('Delete').first().click();
    await expect(historyItems(page)).toHaveCount(1);
    await page.locator('.history-panel').getByTitle('Delete').first().click();
    await expect(historyItems(page)).toHaveCount(0);
    await expect(emptyHistory(page)).toHaveText('No calculations yet.');
  });

  test('history loaded from backend on init renders all symbols', async ({ page }) => {
    await installMockApi(page, [
      { operation: 'add', a: 1, b: 2, result: 3 },
      { operation: 'sub', a: 9, b: 4, result: 5 },
      { operation: 'mul', a: 6, b: 7, result: 42 },
      { operation: 'div', a: 8, b: 2, result: 4 },
    ]);
    await openApp(page);
    await expect(historyItems(page).locator('.calc-text')).toHaveText([
      '8 ÷ 2 = 4',
      '6 × 7 = 42',
      '9 - 4 = 5',
      '1 + 2 = 3',
    ]);
  });
});

test.describe('Backend unreachable', () => {
  // No route mocking: the dev-server proxy forwards /api to localhost:8000,
  // where nothing listens, and answers with HTTP 500.
  test("history shows empty state and calculation shows 'Calculation failed'", async ({ page }) => {
    await openApp(page);
    await expect(emptyHistory(page)).toHaveText('No calculations yet.');
    await expect(historyItems(page)).toHaveCount(0);
    await press(page, ['2', '+', '2', '=']);
    await expect(errorBox(page)).toHaveText('Calculation failed');
    await expect(result(page)).toHaveText('2');
    await expect(expression(page)).toHaveText('2 + 2 =');
  });
});
