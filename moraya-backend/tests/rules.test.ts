import { describe, expect, it } from 'vitest';

import { AppError } from '../src/lib/errors';

import {
  assertCanReview,
} from '../src/modules/verification/service';

import {
  normalizeIncomeAmounts,
} from '../src/modules/income/service';

import {
  normalizeSalaryAmounts,
} from '../src/modules/salary/service';

import {
  computeInvoiceTotals,
} from '../src/modules/invoices/service';

import {
  assertPaymentAllowed,
} from '../src/modules/invoices/paymentsService';

import {
  assertWorkDateNotFuture,
} from '../src/modules/worker/service';

import {
  computeNetBalance,
} from '../src/reports/financial';

import type { AuthContext } from '../src/types/env';

const FIXED_NOW = new Date('2026-10-06T20:00:00.000Z');

function makeAuth(employeeId: string): AuthContext {
  return {
    userId: `user-${employeeId}`,
    employeeId,
    employeeCode: 'EMP001',
    name: 'Test Employee',
    email: 'test@example.com',
    role: 'SUB_ADMIN',
    status: 'ACTIVE',
    permissions: [],
    salaryVisible: true,
  };
}

function expectErrorCode(
  action: () => void,
  expectedCode: string,
): void {
  let caught: unknown;

  try {
    action();
  } catch (error) {
    caught = error;
  }

  expect(caught).toBeInstanceOf(AppError);
  expect((caught as AppError).code).toBe(expectedCode);
}

describe('business rule helpers', () => {
  describe('assertCanReview', () => {
    it('rejects reviewing an entry submitted by the caller as surveyor', () => {
      const auth = makeAuth('employee-1');

      expectErrorCode(
        () =>
          assertCanReview(auth, {
            surveyorId: 'employee-1',
            createdBy: 'employee-2',
          }),
        'SELF_VERIFY',
      );
    });

    it('rejects reviewing an entry created by the caller', () => {
      const auth = makeAuth('employee-1');

      expectErrorCode(
        () =>
          assertCanReview(auth, {
            surveyorId: 'employee-2',
            createdBy: 'employee-1',
          }),
        'SELF_VERIFY',
      );
    });

    it('allows reviewing an entry created by another employee', () => {
      const auth = makeAuth('employee-1');

      expect(() =>
        assertCanReview(auth, {
          surveyorId: 'employee-2',
          createdBy: 'employee-3',
        }),
      ).not.toThrow();
    });
  });

  describe('normalizeIncomeAmounts', () => {
    it('sets received amount to zero for PENDING income', () => {
      expect(
        normalizeIncomeAmounts({
          status: 'PENDING',
          amountPaise: 50_000,
          receivedPaise: 10_000,
        }),
      ).toEqual({
        amountPaise: 50_000,
        receivedPaise: 0,
      });
    });

    it('sets received amount to the full amount for RECEIVED income', () => {
      expect(
        normalizeIncomeAmounts({
          status: 'RECEIVED',
          amountPaise: 50_000,
          receivedPaise: 10_000,
        }),
      ).toEqual({
        amountPaise: 50_000,
        receivedPaise: 50_000,
      });
    });

    it('rejects partially received income when received equals total', () => {
      expect(() =>
        normalizeIncomeAmounts({
          status: 'PARTIALLY_RECEIVED',
          amountPaise: 50_000,
          receivedPaise: 50_000,
        }),
      ).toThrow();
    });

    it('rejects CANCELLED income through this normalizer', () => {
      expect(() =>
        normalizeIncomeAmounts({
          status: 'CANCELLED',
          amountPaise: 50_000,
          receivedPaise: 0,
        }),
      ).toThrow();
    });
  });

  describe('normalizeSalaryAmounts', () => {
    it('requires a credited date for PAID salary', () => {
      expect(() =>
        normalizeSalaryAmounts(
          {
            status: 'PAID',
            amountPaise: 50_000,
          },
          FIXED_NOW,
        ),
      ).toThrow();
    });

    it('sets the paid amount to the full amount for PAID salary', () => {
      expect(
        normalizeSalaryAmounts(
          {
            status: 'PAID',
            amountPaise: 50_000,
            creditedDate: '2026-10-07',
          },
          FIXED_NOW,
        ),
      ).toEqual({
        paidAmountPaise: 50_000,
        creditedDate: '2026-10-07',
      });
    });

    it('accepts a valid PARTIALLY_PAID amount', () => {
      expect(
        normalizeSalaryAmounts(
          {
            status: 'PARTIALLY_PAID',
            amountPaise: 50_000,
            paidAmountPaise: 20_000,
            creditedDate: '2026-10-07',
          },
          FIXED_NOW,
        ),
      ).toEqual({
        paidAmountPaise: 20_000,
        creditedDate: '2026-10-07',
      });
    });

    it('rejects a partially paid amount equal to the full salary', () => {
      expect(() =>
        normalizeSalaryAmounts(
          {
            status: 'PARTIALLY_PAID',
            amountPaise: 50_000,
            paidAmountPaise: 50_000,
            creditedDate: '2026-10-07',
          },
          FIXED_NOW,
        ),
      ).toThrow();
    });
  });

  describe('computeInvoiceTotals', () => {
    it('calculates seven units at 500000 paise each', () => {
      const result = computeInvoiceTotals([
        {
          description: 'Survey work',
          quantity: 7,
          unit: 'DAY',
          ratePaise: 500_000,
        },
      ]);

      expect(result.totalPaise).toBe(3_500_000);
      expect(result.amountInWords).toBe(
        'THIRTY FIVE THOUSAND RUPEES ONLY',
      );
    });

    it('sums multiple invoice lines', () => {
      const result = computeInvoiceTotals([
        {
          description: 'Survey work',
          quantity: 7,
          unit: 'DAY',
          ratePaise: 500_000,
        },
        {
          description: 'Travel',
          quantity: 2,
          unit: 'TRIP',
          ratePaise: 250_000,
        },
      ]);

      expect(result.items).toHaveLength(2);
      expect(result.totalPaise).toBe(4_000_000);
      expect(result.items[0]?.lineNo).toBe(1);
      expect(result.items[1]?.lineNo).toBe(2);
    });
  });

  describe('assertPaymentAllowed', () => {
    it('rejects payment against a DRAFT invoice', () => {
      expectErrorCode(
        () =>
          assertPaymentAllowed(
            {
              status: 'DRAFT',
              totalPaise: 100_000,
              paidPaise: 0,
            },
            10_000,
          ),
        'INVALID_STATE',
      );
    });

    it('rejects payment greater than the outstanding amount', () => {
      expect(() =>
        assertPaymentAllowed(
          {
            status: 'ISSUED',
            totalPaise: 100_000,
            paidPaise: 60_000,
          },
          40_001,
        ),
      ).toThrow();
    });

    it('accepts payment equal to the outstanding amount', () => {
      expect(() =>
        assertPaymentAllowed(
          {
            status: 'ISSUED',
            totalPaise: 100_000,
            paidPaise: 60_000,
          },
          40_000,
        ),
      ).not.toThrow();
    });
  });

  describe('assertWorkDateNotFuture', () => {
    it('accepts a work date and time earlier than the fixed IST time', () => {
      expect(() =>
        assertWorkDateNotFuture(
          '2026-10-07',
          '01:00',
          FIXED_NOW,
        ),
      ).not.toThrow();
    });

    it('rejects a work time later than the fixed IST time', () => {
      let caught: unknown;

      try {
        assertWorkDateNotFuture(
          '2026-10-07',
          '02:00',
          FIXED_NOW,
        );
      } catch (error) {
        caught = error;
      }

      expect(caught).toBeInstanceOf(AppError);
      expect((caught as AppError).status).toBe(422);
      expect(
        (caught as AppError).fieldErrors?.workDate,
      ).toEqual([
        'Work date and time cannot be in the future.',
      ]);
    });
  });

  describe('computeNetBalance', () => {
    it('returns a negative balance when expenses exceed income', () => {
      expect(
        computeNetBalance(10_000_000, 12_500_000),
      ).toBe(-2_500_000);
    });
  });
});