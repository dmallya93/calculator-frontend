import { Page, Request } from '@playwright/test';

/**
 * In-memory stand-in for calculator-api, installed with page.route.
 * Mirrors the contract in src/app/calculator.service.ts and the QA mock
 * ($MCODE_DIR/fe_testing/mock/mock_api.py): history newest-first,
 * div by zero -> 400 {detail}.
 */
export interface Calc {
  id: number;
  operation: string;
  a: number;
  b: number;
  result: number;
  created_at: string;
}

export interface MockApi {
  store: Calc[];
  posts: { operation: string; a: number; b: number }[];
  deletes: number[];
}

export async function installMockApi(
  page: Page,
  seed: Omit<Calc, 'id' | 'created_at'>[] = [],
): Promise<MockApi> {
  let nextId = 1;
  const api: MockApi = { store: [], posts: [], deletes: [] };
  for (const s of seed) {
    api.store.push({ ...s, id: nextId++, created_at: new Date().toISOString() });
  }

  await page.route('**/api/calculations**', async (route) => {
    const req: Request = route.request();
    const method = req.method();
    const url = new URL(req.url());
    const idMatch = url.pathname.match(/\/api\/calculations\/(\d+)$/);

    if (method === 'GET' && !idMatch) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([...api.store].reverse()),
      });
    }
    if (method === 'POST' && !idMatch) {
      const body = req.postDataJSON() as { operation: string; a: number; b: number };
      api.posts.push(body);
      const { operation, a, b } = body;
      let result: number;
      switch (operation) {
        case 'add':
          result = a + b;
          break;
        case 'sub':
          result = a - b;
          break;
        case 'mul':
          result = a * b;
          break;
        case 'div':
          if (b === 0) {
            return route.fulfill({
              status: 400,
              contentType: 'application/json',
              body: JSON.stringify({ detail: 'Division by zero is not allowed' }),
            });
          }
          result = a / b;
          break;
        default:
          return route.fulfill({
            status: 422,
            contentType: 'application/json',
            body: JSON.stringify({ detail: 'bad operation' }),
          });
      }
      const calc: Calc = {
        id: nextId++,
        operation,
        a,
        b,
        result,
        created_at: new Date().toISOString(),
      };
      api.store.push(calc);
      return route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify(calc),
      });
    }
    if (method === 'DELETE' && idMatch) {
      const id = Number(idMatch[1]);
      api.deletes.push(id);
      const idx = api.store.findIndex((c) => c.id === id);
      if (idx === -1) {
        return route.fulfill({
          status: 404,
          contentType: 'application/json',
          body: JSON.stringify({ detail: 'Not found' }),
        });
      }
      api.store.splice(idx, 1);
      return route.fulfill({ status: 204, body: '' });
    }
    return route.fulfill({ status: 405, body: '' });
  });
  return api;
}
