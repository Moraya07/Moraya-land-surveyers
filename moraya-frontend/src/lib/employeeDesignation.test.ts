import { describe, expect, it } from 'vitest';

import {
  NO_DESIGNATION,
  designationLabel,
  showsDesignation,
} from './employeeDesignation';

describe('Designation column', () => {
  it('shows the designation for workers only', () => {
    expect(showsDesignation('WORKER')).toBe(true);
    expect(showsDesignation('SUB_ADMIN')).toBe(false);
    expect(showsDesignation('MAIN_ADMIN')).toBe(false);
  });

  it('shows the designation text', () => {
    expect(designationLabel('Surveyor')).toBe('Surveyor');
    expect(designationLabel('  Assistant Surveyor ')).toBe(
      'Assistant Surveyor',
    );
  });

  it('shows a dash when the designation is empty', () => {
    expect(designationLabel('')).toBe(NO_DESIGNATION);
    expect(designationLabel('   ')).toBe(NO_DESIGNATION);
    expect(designationLabel(null)).toBe(NO_DESIGNATION);
    expect(designationLabel(undefined)).toBe(NO_DESIGNATION);
    expect(NO_DESIGNATION).toBe('—');
  });
});
