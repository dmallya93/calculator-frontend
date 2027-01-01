import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { CalculatorService } from './calculator.service';

describe('CalculatorService', () => {
  let service: CalculatorService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(CalculatorService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sqrt posts a unary sqrt calculation without b and maps the result', () => {
    let result: number | undefined;
    service.sqrt(16).subscribe((r) => (result = r.result));

    const req = http.expectOne('/api/calculations');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ operation: 'sqrt', a: 16 });
    expect('b' in req.request.body).toBe(false);
    req.flush({ id: 1, operation: 'sqrt', a: 16, b: 0, result: 4, created_at: '' });

    expect(result).toBe(4);
  });

  it('sqrt propagates API errors', () => {
    let error: any;
    service.sqrt(-1).subscribe({ error: (e) => (error = e) });

    http
      .expectOne('/api/calculations')
      .flush(
        { detail: 'Cannot take square root of a negative number' },
        { status: 400, statusText: 'Bad Request' },
      );

    expect(error.error.detail).toBe('Cannot take square root of a negative number');
  });

  it('binary operations still post operation, a and b', () => {
    service.add(1, 2).subscribe();
    const req = http.expectOne('/api/calculations');
    expect(req.request.body).toEqual({ operation: 'add', a: 1, b: 2 });
    req.flush({ id: 1, operation: 'add', a: 1, b: 2, result: 3, created_at: '' });
  });
});
