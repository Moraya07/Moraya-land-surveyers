
import { Hono } from 'hono';
import type { AppEnv } from '../../types/env';

import { ok, list } from '../../lib/response';
import { parseQuery, parseBody, parseParam } from '../../lib/validate';
import { buildPageMeta } from '../../lib/pagination';
import { requirePermission } from '../../middleware/rbac';

import {
  adminEditWorkSchema,
  bulkApproveSchema,
  bulkReviewSchema,
  verificationEntryIdSchema,
  verificationQueueQuerySchema,
} from './schemas';

import { editPendingWorkEntry } from './editService';

import {
  bulkApproveWorkEntries,
  bulkReviewWorkEntries,
  getVerificationQueue,
} from './service';

export const verificationRoutes = new Hono<AppEnv>();

verificationRoutes.get(
  '/queue',
  requirePermission('verification'),
  async (c) => {
    const query = parseQuery(
      c,
      verificationQueueQuerySchema,
    );

    const result = await getVerificationQueue(
      c.var.db,
      c.var.auth,
      {
        ...query,
        page: query.page ?? 1,
        pageSize: query.pageSize ?? 25,
      },
    );

    return list(
      c,
      result.rows,
      buildPageMeta(
        result.total,
        query.page ?? 1,
        query.pageSize ?? 25,
      ),
    );
  },
);

verificationRoutes.post(
  '/bulk-approve',
  requirePermission('verification'),
  async (c) => {
    const body = await parseBody(c, bulkApproveSchema);

    const result = await bulkApproveWorkEntries(
      c.var.db,
      c.var.auth,
      body.ids,
    );

    return ok(c, result);
  },
);

// POST /api/verification/bulk-review
// Approve, reject or request changes for up to BULK_BATCH_SIZE entries.
verificationRoutes.post(
  '/bulk-review',
  requirePermission('verification'),
  async (c) => {
    const body = await parseBody(c, bulkReviewSchema);

    const result = await bulkReviewWorkEntries(
      c.var.db,
      c.var.auth,
      body.ids,
      body.action,
      body.reason ?? null,
    );

    return ok(c, result);
  },
);

// PATCH /api/verification/:id/edit
// Admin fixes a pending entry; it stays pending until approved.
verificationRoutes.patch(
  '/:id/edit',
  requirePermission('verification'),
  async (c) => {
    const id = parseParam(c, 'id', verificationEntryIdSchema);
    const body = await parseBody(c, adminEditWorkSchema);

    const result = await editPendingWorkEntry(
      c.var.db,
      c.var.auth,
      id,
      body,
    );

    return ok(c, result);
  },
);
