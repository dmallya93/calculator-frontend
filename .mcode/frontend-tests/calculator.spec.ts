import { test, expect, Page, APIRequestContext } from "@playwright/test";

const API = "http://localhost:8000";

// Non-destructive: record the ids of calculations created by each test (from the
// POST /calculations responses) and delete only those afterwards, pass or fail.
// Rows that already exist in the app are never touched.
const created = new WeakMap<Page, number[]>();

test.beforeEach(async ({ page }) => {
  const ids: number[] = [];
  created.set(page, ids);
  page.on("response", async (r) => {
    if (r.request().method() === "POST" && /\/calculations$/.test(r.url()) && r.status() === 201) {
      try { ids.push((await r.json()).id); } catch { /* ignore */ }
    }
  });
  // SQLite may reuse a deleted id, so stop tracking ids the test deleted through the UI.
  page.on("response", (r) => {
    const m = r.request().method() === "DELETE" && r.status() === 204 ? r.url().match(/\/calculations\/(\d+)$/) : null;
    const i = m ? ids.indexOf(Number(m[1])) : -1;
    if (i !== -1) ids.splice(i, 1);
  });
  await page.goto("/");
  await expect(page.locator(".history-panel h2")).toHaveText("History");
});

test.afterEach(async ({ page, request }) => {
  for (const id of created.get(page) ?? []) {
    await request.delete(`${API}/calculations/${id}`);
  }
});

const btn = (page: Page, t: string) => page.locator("button.btn", { hasText: new RegExp(`^${t.replace(/[+*.]/g, "\\$&")}$`) });

/** Click buttons in order; operators and '=' wait for the backend round trip. */
async function press(page: Page, keys: string[]) {
  for (const k of keys) {
    const posts = ["+", "−", "×", "÷", "="].includes(k);
    const b = btn(page, k);
    if (posts && k !== "=") {
      // Operator only posts when a chained calc is pending; do not wait blindly.
      await b.click();
    } else if (k === "=") {
      const resp = page.waitForResponse((r) => r.url().includes("/calculations") && r.request().method() === "POST", { timeout: 5000 }).catch(() => null);
      await b.click();
      await resp;
    } else {
      await b.click();
    }
  }
}

const rows = (page: Page) => page.locator(".history-panel li .calc-text");

/** Number of calculations already stored before the test (they are left alone). */
async function baseline(request: APIRequestContext): Promise<number> {
  return (await (await request.get(`${API}/calculations`)).json()).length;
}

/** The first n history rows (newest first) must equal `expected`; older rows are ignored. */
async function expectTop(page: Page, expected: string[]) {
  for (let i = 0; i < expected.length; i++) {
    await expect(rows(page).nth(i)).toHaveText(expected[i]);
  }
}

test.describe("Calculator operations", () => {
  test("landing page shows display and history panel", async ({ page }) => {
    await expect(page.locator(".history-panel h2")).toHaveText("History");
    await expect(page.locator(".display .result")).toHaveText("0");
    await expect(page.locator(".error")).toHaveCount(0);
  });

  const cases: [string, string[], string, string, string][] = [
    ["addition", ["7", "+", "3", "="], "7 + 3 =", "10", "7 + 3 = 10"],
    ["subtraction", ["9", "−", "4", "="], "9 − 4 =", "5", "9 - 4 = 5"],
    ["multiplication", ["6", "×", "7", "="], "6 × 7 =", "42", "6 × 7 = 42"],
    ["division", ["8", "÷", "4", "="], "8 ÷ 4 =", "2", "8 ÷ 4 = 2"],
    ["decimals", ["0", ".", "5", "+", "1", ".", "2", "5", "="], "0.5 + 1.25 =", "1.75", "0.5 + 1.25 = 1.75"],
  ];
  for (const [name, keys, expr, res, row] of cases) {
    test(`${name} shows result and adds a history row`, async ({ page, request }) => {
      const before = await baseline(request);
      await press(page, keys);
      await expect(page.locator(".display .expression")).toHaveText(expr);
      await expect(page.locator(".display .result")).toHaveText(res);
      await expectTop(page, [row]);
      await expect(rows(page)).toHaveCount(before + 1);
    });
  }

  test("chained operations evaluate left to right", async ({ page, request }) => {
    const before = await baseline(request);
    await press(page, ["2", "+", "3"]);
    const first = page.waitForResponse((r) => r.url().includes("/calculations") && r.request().method() === "POST");
    await btn(page, "×").click();
    await first;
    await expect(page.locator(".display .result")).toHaveText("5");
    await expectTop(page, ["2 + 3 = 5"]);
    await press(page, ["4", "="]);
    await expect(page.locator(".display .expression")).toHaveText("5 × 4 =");
    await expect(page.locator(".display .result")).toHaveText("20");
    await expectTop(page, ["5 × 4 = 20", "2 + 3 = 5"]);
    await expect(rows(page)).toHaveCount(before + 2);
  });

  test("divide by zero shows error and adds no history", async ({ page, request }) => {
    const before = await baseline(request);
    await press(page, ["5", "÷", "0", "="]);
    await expect(page.locator(".error")).toHaveText("Cannot divide by zero");
    await expect(page.locator(".display .expression")).toHaveText("5 ÷ 0 =");
    await expect(page.locator(".display .result")).toHaveText("0");
    expect(await baseline(request)).toBe(before);
    await expect(rows(page)).toHaveCount(before);
    await btn(page, "C").click();
    await expect(page.locator(".error")).toHaveCount(0);
  });

  test("percent and sign are client-side only", async ({ page, request }) => {
    const before = await baseline(request);
    let posts = 0;
    page.on("request", (r) => { if (r.method() === "POST") posts++; });
    await press(page, ["5", "0", "%"]);
    await expect(page.locator(".display .result")).toHaveText("0.5");
    await btn(page, "+/-").click();
    await expect(page.locator(".display .result")).toHaveText("-0.5");
    expect(posts).toBe(0);
    expect(await baseline(request)).toBe(before);
  });

  test("negated operand can be used in a calculation", async ({ page }) => {
    await press(page, ["5", "+/-", "+", "2", "="]);
    await expect(page.locator(".display .expression")).toHaveText("-5 + 2 =");
    await expect(page.locator(".display .result")).toHaveText("-3");
    await expectTop(page, ["-5 + 2 = -3"]);
  });
});

test.describe("History", () => {
  test("lists newest first and survives reload", async ({ page, request }) => {
    const before = await baseline(request);
    await press(page, ["1", "+", "1", "="]);
    await expect(rows(page)).toHaveCount(before + 1);
    await press(page, ["C", "2", "×", "3", "="]);
    await expect(rows(page)).toHaveCount(before + 2);
    await press(page, ["C", "9", "−", "4", "="]);
    await expect(rows(page)).toHaveCount(before + 3);
    const expected = ["9 - 4 = 5", "2 × 3 = 6", "1 + 1 = 2"];
    await expectTop(page, expected);
    await page.reload();
    await expect(rows(page)).toHaveCount(before + 3);
    await expectTop(page, expected);
    await expect(page.locator(".display .result")).toHaveText("0");
    await expect(page.locator(".display .expression")).toHaveText("");
  });

  test("delete removes only that row, also after reload", async ({ page, request }) => {
    const before = await baseline(request);
    await press(page, ["1", "+", "1", "="]);
    await expect(rows(page)).toHaveCount(before + 1);
    await press(page, ["C", "2", "×", "3", "="]);
    await expect(rows(page)).toHaveCount(before + 2);
    await expectTop(page, ["2 × 3 = 6", "1 + 1 = 2"]);
    await page.locator(".history-panel li").nth(0).locator("button.delete-btn").click();
    await expect(rows(page)).toHaveCount(before + 1);
    await expectTop(page, ["1 + 1 = 2"]);
    await page.reload();
    await expect(rows(page)).toHaveCount(before + 1);
    await expectTop(page, ["1 + 1 = 2"]);
  });
});

test.describe("API regression (modulo added)", () => {
  test("existing endpoints still respond and modulo works", async ({ request }) => {
    const add = await request.post(`${API}/add`, { data: { a: 1, b: 2 } });
    expect((await add.json()).result).toBe(3);
    const mod = await request.post(`${API}/modulo`, { data: { a: 7, b: 3 } });
    expect((await mod.json()).result).toBe(1);
    expect((await request.post(`${API}/modulo`, { data: { a: 7, b: 0 } })).status()).toBe(400);
  });
});
