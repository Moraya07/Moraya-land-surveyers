import { describe, expect, it } from 'vitest';
import type { VerificationStatus } from '../api/types';
import { isReviewable } from './workBulk';

describe('isReviewable', () => {
  it('lets only pending entries be ticked', () => {
    const statuses: VerificationStatus[] = [
      'PENDING_VERIFICATION',
      'VERIFIED',
      'CHANGES_REQUESTED',
      'REJECTED',
      'CANCELLED',
    ];

    expect(statuses.filter((status) => isReviewable({ status }))).toEqual([
      'PENDING_VERIFICATION',
    ]);
  });
});
