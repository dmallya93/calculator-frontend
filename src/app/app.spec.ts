import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject, of, throwError } from 'rxjs';

import { App } from './app';
import { CalculationResponse, CalculatorService, ResultResponse } from './calculator.service';

function createStub() {
  return {
    add: vi.fn<CalculatorService['add']>((a, b) => of({ result: a + b })),
    subtract: vi.fn<CalculatorService['subtract']>((a, b) => of({ result: a - b })),
    multiply: vi.fn<CalculatorService['multiply']>((a, b) => of({ result: a * b })),
    divide: vi.fn<CalculatorService['divide']>((a, b) => of({ result: a / b })),
    getHistory: vi.fn<CalculatorService['getHistory']>(() => of([])),
    deleteCalculation: vi.fn<CalculatorService['deleteCalculation']>(() => of(undefined)),
  };
}

type CalculatorStub = ReturnType<typeof createStub>;

type CalculatorMethod = 'add' | 'subtract' | 'multiply' | 'divide';

interface OperatorCase {
  op: '+' | '-' | '*' | '/';
  method: CalculatorMethod;
  a: string;
  b: string;
  result: number;
  expression: string;
}

const operatorCases: OperatorCase[] = [
  { op: '+', method: 'add', a: '2', b: '3', result: 5, expression: '2 + 3 =' },
  { op: '-', method: 'subtract', a: '5', b: '3', result: 2, expression: '5 − 3 =' },
  { op: '*', method: 'multiply', a: '4', b: '3', result: 12, expression: '4 × 3 =' },
  { op: '/', method: 'divide', a: '8', b: '2', result: 4, expression: '8 ÷ 2 =' },
];

const sampleHistory: CalculationResponse[] = [
  { id: 1, operation: 'add', a: 2, b: 3, result: 5, created_at: '2026-01-01T10:00:00Z' },
  { id: 2, operation: 'div', a: 8, b: 2, result: 4, created_at: '2026-01-01T10:01:00Z' },
];

function httpError(error: unknown, status: number): HttpErrorResponse {
  return new HttpErrorResponse({ error, status });
}

function normalize(value: string | null | undefined): string | null {
  return value === null || value === undefined ? null : value.replace(/\s+/g, ' ').trim();
}

describe('App', () => {
  let stub: CalculatorStub;
  let fixture: ComponentFixture<App>;
  let component: App;

  beforeEach(() => {
    stub = createStub();
    TestBed.configureTestingModule({
      imports: [App],
      providers: [{ provide: CalculatorService, useValue: stub }],
    });
  });

  function setup(): void {
    fixture = TestBed.createComponent(App);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  function enter(digits: string): void {
    for (const digit of digits) {
      component.inputDigit(digit);
    }
  }

  function root(): HTMLElement {
    return fixture.nativeElement;
  }

  function textOf(selector: string): string | null {
    return normalize(root().querySelector(selector)?.textContent);
  }

  function clickButton(label: string): void {
    const buttons = Array.from(root().querySelectorAll<HTMLButtonElement>('button.btn'));
    const button = buttons.find((b) => b.textContent?.trim() === label);
    if (button === undefined) {
      throw new Error(`Button "${label}" not found`);
    }
    button.click();
  }

  /** Produces "Division by zero" via a chained operator, leaving the app waiting for an operand. */
  function produceChainedError(): void {
    stub.divide.mockReturnValue(throwError(() => httpError({ detail: 'Division by zero' }, 400)));
    enter('8');
    component.setOperator('/');
    enter('0');
    component.setOperator('+');
  }

  describe('initial state', () => {
    beforeEach(() => {
      stub.getHistory.mockReturnValue(of(sampleHistory));
      setup();
    });

    it('starts with display 0, empty expression and no error', () => {
      expect(component.display()).toBe('0');
      expect(component.expression()).toBe('');
      expect(component.error()).toBe('');
    });

    it('loads history on init', () => {
      expect(stub.getHistory).toHaveBeenCalledTimes(1);
      expect(component.history()).toEqual(sampleHistory);
    });

    it('makes no calculation calls on init', () => {
      expect(stub.add).not.toHaveBeenCalled();
      expect(stub.subtract).not.toHaveBeenCalled();
      expect(stub.multiply).not.toHaveBeenCalled();
      expect(stub.divide).not.toHaveBeenCalled();
      expect(stub.deleteCalculation).not.toHaveBeenCalled();
    });
  });

  describe('input handling', () => {
    beforeEach(() => setup());

    it('replaces the leading 0 with the first digit, then appends', () => {
      component.inputDigit('7');
      expect(component.display()).toBe('7');
      component.inputDigit('8');
      expect(component.display()).toBe('78');
      component.inputDigit('0');
      expect(component.display()).toBe('780');
    });

    it('keeps a single 0 when 0 is typed on a fresh display', () => {
      component.inputDigit('0');
      expect(component.display()).toBe('0');
    });

    it('adds only one decimal point', () => {
      component.inputDecimal();
      expect(component.display()).toBe('0.');
      component.inputDigit('5');
      component.inputDecimal();
      expect(component.display()).toBe('0.5');
      component.inputDigit('2');
      expect(component.display()).toBe('0.52');
    });

    it('starts a new operand with "0." when the decimal is typed after an operator', () => {
      enter('12');
      component.setOperator('+');
      component.inputDecimal();
      expect(component.display()).toBe('0.');
      component.inputDigit('5');
      expect(component.display()).toBe('0.5');
    });

    it('toggles the sign back and forth', () => {
      component.inputDigit('5');
      component.toggleSign();
      expect(component.display()).toBe('-5');
      component.toggleSign();
      expect(component.display()).toBe('5');
    });

    it('converts the display to a percentage', () => {
      enter('50');
      component.inputPercent();
      expect(component.display()).toBe('0.5');
    });

    it('shows the pending expression after an operator is chosen', () => {
      enter('12');
      component.setOperator('+');
      expect(component.expression()).toBe('12 +');
      expect(component.display()).toBe('12');
    });
  });

  describe('calculations', () => {
    beforeEach(() => setup());

    for (const c of operatorCases) {
      it(`calls ${c.method} for "${c.op}" and shows the result`, () => {
        enter(c.a);
        component.setOperator(c.op);
        enter(c.b);
        component.calculate();

        expect(stub[c.method]).toHaveBeenCalledTimes(1);
        expect(stub[c.method]).toHaveBeenCalledWith(Number(c.a), Number(c.b));
        expect(component.display()).toBe(String(c.result));
        expect(component.expression()).toBe(c.expression);
        expect(component.error()).toBe('');
        expect(stub.getHistory).toHaveBeenCalledTimes(2);
      });
    }

    it('only calls the service matching the operator', () => {
      enter('6');
      component.setOperator('*');
      enter('7');
      component.calculate();

      expect(stub.multiply).toHaveBeenCalledWith(6, 7);
      expect(stub.add).not.toHaveBeenCalled();
      expect(stub.subtract).not.toHaveBeenCalled();
      expect(stub.divide).not.toHaveBeenCalled();
    });

    it('computes the intermediate result when operators are chained', () => {
      enter('2');
      component.setOperator('+');
      enter('3');
      component.setOperator('+');

      expect(stub.add).toHaveBeenCalledTimes(1);
      expect(stub.add).toHaveBeenCalledWith(2, 3);
      expect(component.display()).toBe('5');
      expect(component.expression()).toBe('5 +');
      expect(stub.getHistory).toHaveBeenCalledTimes(2);

      enter('4');
      component.calculate();

      expect(stub.add).toHaveBeenCalledTimes(2);
      expect(stub.add).toHaveBeenLastCalledWith(5, 4);
      expect(component.display()).toBe('9');
      expect(component.expression()).toBe('5 + 4 =');
      expect(stub.getHistory).toHaveBeenCalledTimes(3);
    });

    it('does nothing on calculate when no operator was chosen', () => {
      enter('7');
      component.calculate();

      expect(stub.add).not.toHaveBeenCalled();
      expect(stub.subtract).not.toHaveBeenCalled();
      expect(stub.multiply).not.toHaveBeenCalled();
      expect(stub.divide).not.toHaveBeenCalled();
      expect(component.display()).toBe('7');
      expect(component.expression()).toBe('');
    });
  });

  describe('clear', () => {
    beforeEach(() => setup());

    it('resets display, expression and error', () => {
      stub.divide.mockReturnValue(throwError(() => httpError({ detail: 'Division by zero' }, 400)));
      enter('8');
      component.setOperator('/');
      enter('0');
      component.calculate();
      expect(component.error()).toBe('Division by zero');

      component.clear();

      expect(component.display()).toBe('0');
      expect(component.expression()).toBe('');
      expect(component.error()).toBe('');
    });

    it('forgets the pending operation so calculate makes no call', () => {
      enter('2');
      component.setOperator('+');
      enter('3');
      component.clear();
      component.calculate();

      expect(stub.add).not.toHaveBeenCalled();
      expect(component.display()).toBe('0');
      expect(component.expression()).toBe('');
    });
  });

  describe('error handling', () => {
    beforeEach(() => setup());

    it('shows the detail from the error body', () => {
      stub.divide.mockReturnValue(throwError(() => httpError({ detail: 'Division by zero' }, 400)));
      enter('8');
      component.setOperator('/');
      enter('0');
      component.calculate();

      expect(stub.divide).toHaveBeenCalledWith(8, 0);
      expect(component.error()).toBe('Division by zero');
      expect(stub.getHistory).toHaveBeenCalledTimes(1);
    });

    it('shows "Calculation failed" when the error body has no detail', () => {
      stub.add.mockReturnValue(throwError(() => httpError({}, 500)));
      enter('2');
      component.setOperator('+');
      enter('3');
      component.calculate();

      expect(component.error()).toBe('Calculation failed');
    });

    it('shows "Calculation failed" when there is no error body', () => {
      stub.add.mockReturnValue(throwError(() => httpError(null, 0)));
      enter('2');
      component.setOperator('+');
      enter('3');
      component.calculate();

      expect(component.error()).toBe('Calculation failed');
    });
  });

  describe('history', () => {
    beforeEach(() => {
      stub.getHistory.mockReturnValue(of(sampleHistory));
      setup();
    });

    it('deletes an entry and reloads the history', () => {
      expect(stub.getHistory).toHaveBeenCalledTimes(1);

      component.deleteFromHistory(2);

      expect(stub.deleteCalculation).toHaveBeenCalledTimes(1);
      expect(stub.deleteCalculation).toHaveBeenCalledWith(2);
      expect(stub.getHistory).toHaveBeenCalledTimes(2);
    });

    it('replaces the history signal with the reloaded data', () => {
      const remaining: CalculationResponse[] = sampleHistory.filter((item) => item.id !== 2);
      stub.getHistory.mockReturnValue(of(remaining));

      component.deleteFromHistory(2);

      expect(component.history()).toEqual(remaining);
    });
  });

  describe('operationSymbol', () => {
    beforeEach(() => setup());

    it('maps operation codes to display symbols', () => {
      expect(component.operationSymbol('add')).toBe('+');
      expect(component.operationSymbol('sub')).toBe('-');
      expect(component.operationSymbol('mul')).toBe('×');
      expect(component.operationSymbol('div')).toBe('÷');
    });

    it('returns unknown operation codes unchanged', () => {
      expect(component.operationSymbol('pow')).toBe('pow');
    });
  });

  describe('DOM rendering', () => {
    it('renders the display and expression', () => {
      setup();
      expect(textOf('.result')).toBe('0');
      expect(textOf('.expression')).toBe('');

      enter('12');
      component.setOperator('+');
      fixture.detectChanges();

      expect(textOf('.result')).toBe('12');
      expect(textOf('.expression')).toBe('12 +');
    });

    it('shows the empty-history message when there is no history', () => {
      setup();
      expect(textOf('.empty')).toBe('No calculations yet.');
      expect(root().querySelectorAll('li').length).toBe(0);
    });

    it('renders history items and hides the empty message', () => {
      stub.getHistory.mockReturnValue(of(sampleHistory));
      setup();

      expect(root().querySelector('.empty')).toBeNull();
      const items = root().querySelectorAll('li');
      expect(items.length).toBe(2);
      expect(normalize(items[0]?.querySelector('.calc-text')?.textContent)).toBe('2 + 3 = 5');
      expect(normalize(items[1]?.querySelector('.calc-text')?.textContent)).toBe('8 ÷ 2 = 4');
    });

    it('calls deleteCalculation when the delete button is clicked', () => {
      stub.getHistory.mockReturnValue(of(sampleHistory));
      setup();

      const deleteButtons = root().querySelectorAll<HTMLButtonElement>('li .delete-btn');
      expect(deleteButtons.length).toBe(2);
      deleteButtons[1]?.click();

      expect(stub.deleteCalculation).toHaveBeenCalledTimes(1);
      expect(stub.deleteCalculation).toHaveBeenCalledWith(2);
      expect(stub.getHistory).toHaveBeenCalledTimes(2);
    });

    it('shows the error banner only when there is an error', () => {
      setup();
      expect(root().querySelector('.error')).toBeNull();

      stub.divide.mockReturnValue(throwError(() => httpError({ detail: 'Division by zero' }, 400)));
      enter('8');
      component.setOperator('/');
      enter('0');
      component.calculate();
      fixture.detectChanges();

      expect(textOf('.error')).toBe('Division by zero');
    });

    it('drives a calculation through the buttons', () => {
      setup();

      clickButton('2');
      clickButton('+');
      clickButton('3');
      clickButton('=');
      fixture.detectChanges();

      expect(stub.add).toHaveBeenCalledWith(2, 3);
      expect(textOf('.result')).toBe('5');
      expect(textOf('.expression')).toBe('2 + 3 =');
    });
  });

  describe('preserved quirks', () => {
    it('drops the operand typed after "=" when an operator follows', () => {
      setup();
      enter('2');
      component.setOperator('+');
      enter('3');
      component.calculate();
      expect(component.display()).toBe('5');
      expect(stub.add).toHaveBeenCalledTimes(1);

      component.inputDigit('7');
      component.setOperator('+');

      expect(stub.add).toHaveBeenCalledTimes(1);
      expect(stub.subtract).not.toHaveBeenCalled();
      expect(stub.multiply).not.toHaveBeenCalled();
      expect(stub.divide).not.toHaveBeenCalled();
      expect(component.expression()).toBe('5 +');

      component.inputDigit('1');
      component.calculate();

      expect(stub.add).toHaveBeenCalledTimes(2);
      expect(stub.add).toHaveBeenLastCalledWith(5, 1);
      expect(component.expression()).toBe('5 + 1 =');
      expect(component.display()).toBe('6');
    });

    it('uses U+2212 for minus in the expression but a hyphen in operationSymbol', () => {
      setup();
      component.inputDigit('5');
      component.setOperator('-');

      expect(component.expression()).toBe('5 −');
      expect(component.operationSymbol('sub')).toBe('-');
    });

    it('builds the chained expression from the old operand before the result arrives', () => {
      const pending = new Subject<ResultResponse>();
      stub.add.mockReturnValue(pending);
      setup();

      enter('2');
      component.setOperator('+');
      enter('3');
      component.setOperator('*');

      expect(stub.add).toHaveBeenCalledWith(2, 3);
      expect(component.expression()).toBe('2 ×');
      expect(component.display()).toBe('3');

      pending.next({ result: 5 });

      expect(component.display()).toBe('5');
      expect(component.expression()).toBe('2 ×');
    });

    it('swallows history load errors silently', () => {
      stub.getHistory.mockReturnValue(throwError(() => httpError({ detail: 'Server down' }, 500)));

      expect(() => setup()).not.toThrow();
      expect(stub.getHistory).toHaveBeenCalledTimes(1);
      expect(component.error()).toBe('');
      expect(component.history()).toEqual([]);
    });

    describe('error banner', () => {
      beforeEach(() => {
        setup();
        produceChainedError();
        expect(component.error()).toBe('Division by zero');
      });

      it('is not cleared by toggleSign', () => {
        component.toggleSign();
        expect(component.error()).toBe('Division by zero');
      });

      it('is not cleared by inputPercent', () => {
        component.inputPercent();
        expect(component.error()).toBe('Division by zero');
      });

      it('is cleared by inputDigit', () => {
        component.inputDigit('5');
        expect(component.error()).toBe('');
      });

      it('is cleared by inputDecimal', () => {
        component.inputDecimal();
        expect(component.error()).toBe('');
      });

      it('is cleared by setOperator', () => {
        component.setOperator('-');
        expect(component.error()).toBe('');
        expect(stub.divide).toHaveBeenCalledTimes(1);
      });
    });
  });
});
