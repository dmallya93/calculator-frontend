import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import {
  CalculationResponse,
  CalculatorService,
  Operation,
  ResultResponse,
} from './calculator.service';

type CalculatorMethod = 'add' | 'subtract' | 'multiply' | 'divide';

interface OperationCase {
  method: CalculatorMethod;
  operation: Operation;
  a: number;
  b: number;
  result: number;
}

const operationCases: OperationCase[] = [
  { method: 'add', operation: 'add', a: 2, b: 3, result: 5 },
  { method: 'subtract', operation: 'sub', a: 10, b: 4, result: 6 },
  { method: 'multiply', operation: 'mul', a: 6, b: 7, result: 42 },
  { method: 'divide', operation: 'div', a: 9, b: 2, result: 4.5 },
];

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

  afterEach(() => {
    httpMock.verify();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  for (const testCase of operationCases) {
    it(`${testCase.method}() should POST operation '${testCase.operation}' and emit only the result`, () => {
      let result: ResultResponse | undefined;

      service[testCase.method](testCase.a, testCase.b).subscribe((value) => {
        result = value;
      });

      const req = httpMock.expectOne('/api/calculations');
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({
        operation: testCase.operation,
        a: testCase.a,
        b: testCase.b,
      });

      const response: CalculationResponse = {
        id: 1,
        operation: testCase.operation,
        a: testCase.a,
        b: testCase.b,
        result: testCase.result,
        created_at: '2026-01-01T00:00:00Z',
      };
      req.flush(response);

      expect(result).toEqual({ result: testCase.result });
    });
  }

  it('getHistory() should GET /api/calculations and pass the array through unchanged', () => {
    const history: CalculationResponse[] = [
      {
        id: 2,
        operation: 'mul',
        a: 3,
        b: 4,
        result: 12,
        created_at: '2026-01-02T00:00:00Z',
      },
      {
        id: 1,
        operation: 'add',
        a: 1,
        b: 2,
        result: 3,
        created_at: '2026-01-01T00:00:00Z',
      },
    ];
    let received: CalculationResponse[] | undefined;

    service.getHistory().subscribe((value) => {
      received = value;
    });

    const req = httpMock.expectOne('/api/calculations');
    expect(req.request.method).toBe('GET');
    req.flush(history);

    expect(received).toEqual(history);
  });

  it('getHistory() should emit an empty array when there is no history', () => {
    let received: CalculationResponse[] | undefined;

    service.getHistory().subscribe((value) => {
      received = value;
    });

    const req = httpMock.expectOne('/api/calculations');
    expect(req.request.method).toBe('GET');
    req.flush([]);

    expect(received).toEqual([]);
  });

  it('deleteCalculation(5) should DELETE /api/calculations/5 and complete', () => {
    const next = vi.fn();
    let completed = false;

    service.deleteCalculation(5).subscribe({
      next,
      complete: () => {
        completed = true;
      },
    });

    const req = httpMock.expectOne('/api/calculations/5');
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });

    expect(next).toHaveBeenCalledTimes(1);
    expect(completed).toBe(true);
  });
});
