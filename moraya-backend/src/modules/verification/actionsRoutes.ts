
import { Hono } from 'hono';
import type { AppEnv } from '../../types/env';
import { ok } from '../../lib/response';
import {
  parseBody,
  parseParam,
} from '../../lib/validate';
import { requirePermission } from '../../middleware/rbac';

import {
  verificationEntryIdSchema,
  approveBodySchema,
  verificationReasonSchema,
} from './schemas';

import {
  approveWorkEntry,
  requestWorkEntryChanges,
  rejectWorkEntry,
  cancelWorkEntry,
} from './service';

export const workActionsRoutes = new Hono<AppEnv>();

// POST /api/work-entries/:id/approve
workActionsRoutes.post(
  '/:id/approve',
  requirePermission('verification'),
  async (c) => {
    const id = parseParam(
      c,
      'id',
      verificationEntryIdSchema,
    );

    await parseBody(c, approveBodySchema);

    const result = await approveWorkEntry(
      c.var.db,
      c.var.auth,
      id,
    );

    return ok(c, result);
  },
);

// POST /api/work-entries/:id/request-changes
workActionsRoutes.post(
  '/:id/request-changes',
  requirePermission('verification'),
  async (c) => {
    const id = parseParam(
      c,
      'id',
      verificationEntryIdSchema,
    );

    const input = await parseBody(
      c,
      verificationReasonSchema,
    );

    const result = await requestWorkEntryChanges(
      c.var.db,
      c.var.auth,
      id,
      input.reason,
    );

    return ok(c, result);
  },
);

// POST /api/work-entries/:id/reject
workActionsRoutes.post(
  '/:id/reject',
  requirePermission('verification'),
  async (c) => {
    const id = parseParam(
      c,
      'id',
      verificationEntryIdSchema,
    );

    const input = await parseBody(
      c,
      verificationReasonSchema,
    );

    const result = await rejectWorkEntry(
      c.var.db,
      c.var.auth,
      id,
      input.reason,
    );

    return ok(c, result);
  },
);

// POST /api/work-entries/:id/cancel
workActionsRoutes.post(
  '/:id/cancel',
  requirePermission('verification'),
  async (c) => {
    const id = parseParam(
      c,
      'id',
      verificationEntryIdSchema,
    );

    const input = await parseBody(
      c,
      verificationReasonSchema,
    );

    const result = await cancelWorkEntry(
      c.var.db,
      c.var.auth,
      id,
      input.reason,
    );

    return ok(c, result);
  },
);
