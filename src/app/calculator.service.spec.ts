import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Observable } from 'rxjs';

import { CalculationResponse, CalculatorService, ResultResponse } from './calculator.service';

type ArithmeticMethod = 'add' | 'subtract' | 'multiply' | 'divide';
type Operation = 'add' | 'sub' | 'mul' | 'div';

const calculationsUrl = '/api/calculations';

function calculationResponse(overrides: Partial<CalculationResponse> = {}): CalculationResponse {
  return {
    id: 1,
    operation: 'add',
    a: 6,
    b: 3,
    result: 9,
    created_at: '2026-01-01T12:00:00Z',
    ...overrides,
  };
}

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

  const arithmeticCases: [ArithmeticMethod, Operation, number][] = [
    ['add', 'add', 9],
    ['subtract', 'sub', 3],
    ['multiply', 'mul', 18],
    ['divide', 'div', 2],
  ];

  it.each(arithmeticCases)(
    '%s sends POST /api/calculations with operation "%s" and emits only the result',
    (method, operation, result) => {
      let emitted: ResultResponse | undefined;
      const call: Observable<ResultResponse> = service[method](6, 3);

      call.subscribe((value) => (emitted = value));

      const req = httpMock.expectOne(calculationsUrl);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({ operation, a: 6, b: 3 });

      req.flush(calculationResponse({ id: 42, operation, result }));

      expect(emitted).toEqual({ result });
    },
  );

  it('getHistory sends GET /api/calculations and emits the array unchanged', () => {
    const history: CalculationResponse[] = [
      calculationResponse({ id: 2, operation: 'mul', a: 4, b: 5, result: 20 }),
      calculationResponse({ id: 1 }),
    ];
    let emitted: CalculationResponse[] | undefined;

    service.getHistory().subscribe((value) => (emitted = value));

    const req = httpMock.expectOne(calculationsUrl);
    expect(req.request.method).toBe('GET');

    req.flush(history);

    expect(emitted).toEqual(history);
  });

  it('deleteCalculation sends DELETE /api/calculations/{id}', () => {
    let completed = false;

    service.deleteCalculation(7).subscribe({ complete: () => (completed = true) });

    const req = httpMock.expectOne(`${calculationsUrl}/7`);
    expect(req.request.method).toBe('DELETE');

    req.flush(null);

    expect(completed).toBe(true);
  });

  it('propagates a 400 error with the backend detail to the subscriber', () => {
    let next: ResultResponse | undefined;
    let error: HttpErrorResponse | undefined;

    service.divide(1, 0).subscribe({
      next: (value) => (next = value),
      error: (err: HttpErrorResponse) => (error = err),
    });

    const req = httpMock.expectOne(calculationsUrl);
    expect(req.request.body).toEqual({ operation: 'div', a: 1, b: 0 });

    req.flush({ detail: 'Division by zero' }, { status: 400, statusText: 'Bad Request' });

    expect(next).toBeUndefined();
    expect(error).toBeInstanceOf(HttpErrorResponse);
    expect(error?.status).toBe(400);
    expect(error?.error.detail).toBe('Division by zero');
  });
});
