import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { App } from './app';

const item = (operation: string, a: number, b: number, result: number) => ({
  id: 1,
  operation,
  a,
  b,
  result,
  created_at: '',
});

describe('App square root', () => {
  let http: HttpTestingController;

  function setup() {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(App);
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne('/api/calculations').flush([]);
    return fixture;
  }

  afterEach(() => http.verify());

  it('renders a √ button that triggers squareRoot', () => {
    const fixture = setup();
    const btn = Array.from<HTMLButtonElement>(
      fixture.nativeElement.querySelectorAll('button'),
    ).find((b) => b.textContent?.trim() === '√');
    expect(btn).toBeTruthy();

    const app = fixture.componentInstance;
    const spy = vi.spyOn(app, 'squareRoot').mockImplementation(() => {});
    btn!.click();
    expect(spy).toHaveBeenCalled();
  });

  it('shows the result, expression and refreshes history on success', () => {
    const fixture = setup();
    const app = fixture.componentInstance;
    app.inputDigit('1');
    app.inputDigit('6');
    app.squareRoot();

    const req = http.expectOne('/api/calculations');
    expect(req.request.body).toEqual({ operation: 'sqrt', a: 16 });
    req.flush(item('sqrt', 16, 0, 4));

    expect(app.display()).toBe('4');
    expect(app.expression()).toBe('√(16) =');
    expect(app.error()).toBe('');
    http.expectOne('/api/calculations').flush([item('sqrt', 16, 0, 4)]);

    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.calc-text').textContent.trim()).toBe('√16 = 4');
  });

  it('routes API errors to the error signal and keeps the display', () => {
    const fixture = setup();
    const app = fixture.componentInstance;
    app.toggleSign();
    app.inputDigit('9');
    const shown = app.display();
    app.squareRoot();

    http
      .expectOne('/api/calculations')
      .flush(
        { detail: 'Cannot take square root of a negative number' },
        { status: 400, statusText: 'Bad Request' },
      );

    expect(app.error()).toBe('Cannot take square root of a negative number');
    expect(app.display()).toBe(shown);
  });

  it('falls back to a generic error message', () => {
    const fixture = setup();
    const app = fixture.componentInstance;
    app.squareRoot();
    http.expectOne('/api/calculations').flush(null, { status: 500, statusText: 'Server Error' });
    expect(app.error()).toBe('Calculation failed');
  });

  it('shows binary operations in history unchanged', () => {
    const fixture = setup();
    fixture.componentInstance.history.set([item('add', 1, 2, 3)]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.calc-text').textContent.trim()).toBe('1 + 2 = 3');
  });
});
