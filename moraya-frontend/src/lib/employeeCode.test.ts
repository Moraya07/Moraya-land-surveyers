import { describe, expect, it } from 'vitest';

import { formatEmployeeCode } from './employeeCode';

describe('formatEmployeeCode', () => {
  it('keeps the standard format', () => {
    expect(formatEmployeeCode('EMP-001')).toBe('EMP-001');
    expect(formatEmployeeCode('EMP-019')).toBe('EMP-019');
    expect(formatEmployeeCode('EMP-1000')).toBe('EMP-1000');
  });

  it('shows older forms in the same format', () => {
    expect(formatEmployeeCode('EMP001')).toBe('EMP-001');
    expect(formatEmployeeCode('emp-7')).toBe('EMP-007');
    expect(formatEmployeeCode(' EMP0012 ')).toBe('EMP-012');
  });

  it('leaves other values and empty values alone', () => {
    expect(formatEmployeeCode('ADMIN-1')).toBe('ADMIN-1');
    expect(formatEmployeeCode('')).toBe('');
    expect(formatEmployeeCode(undefined)).toBe('');
  });
});
