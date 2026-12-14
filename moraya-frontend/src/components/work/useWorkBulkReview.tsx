import { useState, type ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';

import { api } from '../../api/client';
import { invalidate } from '../../api/invalidate';
import { useAuth } from '../../api/session';
import type { WorkEntryListItem } from '../../api/types';
import { useT } from '../../i18n';
import { runInChunks, type BulkResult } from '../../lib/bulk';
import { isReviewable } from '../../lib/workBulk';
import { useSelection, type UseSelection } from '../../lib/useSelection';
import { BulkActionBar } from '../data/BulkActionBar';
import { BulkResultDialog } from '../data/BulkResultDialog';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { ReasonDialog } from '../ui/ReasonDialog';
import { useToast } from '../ui/Toast';

type ReviewAction = 'APPROVE' | 'REQUEST_CHANGES' | 'REJECT';
type ReviewRow = Pick<WorkEntryListItem, 'id' | 'entryNo' | 'status'>;

export interface UseWorkBulkReview {
  /** False when the admin has no verification permission: show nothing. */
  allowed: boolean;
  /** True while the checkboxes are shown. */
  selecting: boolean;
  selection: UseSelection;
  isSelectable: (row: Pick<WorkEntryListItem, 'status'>) => boolean;
  /** The Select / Cancel button for the page header. Null when not allowed. */
  selectButton: ReactNode;
  /** Props for ResponsiveList. */
  listProps: (rows: ReviewRow[]) => {
    selectable: boolean;
    selectedKeys: string[];
    onToggle: (key: string, checked: boolean) => void;
    onToggleAll: (checked: boolean) => void;
    isSelectable: (row: ReviewRow) => boolean;
  };
  /** The action bar and its dialogs. Put it at the end of the page. */
  panel: (rows: ReviewRow[]) => ReactNode;
}

/**
 * Approve, request changes or reject many pending work entries at once. Used
 * by the Work Entries page and the Work tab of Site Details and Employee
 * Details. It sends the same route as Approvals (/verification/bulk-review),
 * so the visit income and the audit entries are identical to the single action.
 */
export function useWorkBulkReview(options: {
  /** Page, filters and search: when it changes the selection is cleared. */
  resetKey: string;
}): UseWorkBulkReview {
  const { t } = useT();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { can } = useAuth();

  const allowed = can('verification');
  const [selectMode, setSelectMode] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [reasonAction, setReasonAction] = useState<
    'REQUEST_CHANGES' | 'REJECT' | null
  >(null);
  const [failures, setFailures] = useState<BulkResult['failed']>([]);
  // Entry numbers kept from the moment of sending: the list reloads afterwards.
  const [sentNames, setSentNames] = useState(new Map<string, string>());

  const selection = useSelection({ resetKey: options.resetKey });
  const selecting = allowed && selectMode;

  const mutation = useMutation({
    mutationFn: (input: { ids: string[]; action: ReviewAction; reason?: string }) =>
      // Sent in chunks of the batch size, one after another.
      runInChunks(input.ids, (part) =>
        api.post<BulkResult>('/verification/bulk-review', {
          ids: part,
          action: input.action,
          ...(input.reason ? { reason: input.reason } : {}),
        }),
      ),
    onSuccess: async (result, variables) => {
      selection.clear();
      setSelectMode(false);
      setConfirmOpen(false);
      setReasonAction(null);

      const text =
        variables.action === 'APPROVE'
          ? 'approvals.result'
          : variables.action === 'REJECT'
            ? 'approvals.resultRejected'
            : 'approvals.resultChanges';
      const counts = { done: result.done.length, failed: result.failed.length };

      if (counts.failed > 0) toast.error(t(text, counts));
      else toast.success(t(text, counts));

      setFailures(result.failed);

      await invalidate(
        queryClient,
        'approvals',
        'work',
        'expenses',
        'dashboard',
        'sites',
        'employees',
      );
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : t('errors.generic'));
    },
  });

  function toggleMode() {
    setSelectMode((value) => !value);
    selection.clear();
  }

  const selectButton = allowed ? (
    <Button
      key="select"
      type="button"
      variant="secondary"
      onClick={toggleMode}
    >
      {selectMode ? t('common.cancel') : t('approvals.select')}
    </Button>
  ) : null;

  function send(rows: ReviewRow[], action: ReviewAction, reason?: string) {
    const chosen = rows.filter((row) => selection.isSelected(row.id));

    setSentNames(new Map(chosen.map((row) => [row.id, row.entryNo])));
    mutation.mutate({
      // Only pending rows are sent; the others are not selectable anyway.
      ids: selection.selectedIds,
      action,
      ...(reason ? { reason } : {}),
    });
  }

  function listProps(rows: ReviewRow[]) {
    const pageIds = rows.filter(isReviewable).map((row) => row.id);

    return {
      selectable: selecting,
      selectedKeys: selection.selectedIds,
      onToggle: (key: string, checked: boolean) => selection.toggle(key, checked),
      onToggleAll: (checked: boolean) => {
        if (checked) selection.selectAll(pageIds);
        else selection.clear();
      },
      isSelectable: isReviewable,
    };
  }

  function panel(rows: ReviewRow[]) {
    const pageIds = rows.filter(isReviewable).map((row) => row.id);
    const busy = mutation.isPending;

    return (
      <>
        {selecting && pageIds.length > 0 && (
          <BulkActionBar
            count={selection.count}
            onClear={selection.clear}
            onSelectAll={() => selection.selectAll(pageIds)}
            allSelected={selection.headerState(pageIds) === 'all'}
          >
            <Button
              disabled={selection.count === 0 || busy}
              loading={busy}
              onClick={() => setConfirmOpen(true)}
            >
              {t('approvals.approveSelected')}
            </Button>

            <Button
              variant="secondary"
              disabled={selection.count === 0 || busy}
              onClick={() => setReasonAction('REQUEST_CHANGES')}
            >
              {t('approvals.requestChanges')}
            </Button>

            <Button
              variant="danger"
              disabled={selection.count === 0 || busy}
              onClick={() => setReasonAction('REJECT')}
            >
              {t('approvals.reject')}
            </Button>
          </BulkActionBar>
        )}

        <ConfirmDialog
          open={confirmOpen}
          title={t('approvals.bulkConfirmTitle')}
          message={t('approvals.bulkConfirmMessage', { n: selection.count })}
          confirmLabel={t('approvals.approveSelected')}
          loading={busy}
          onConfirm={() => send(rows, 'APPROVE')}
          onClose={() => {
            if (!busy) setConfirmOpen(false);
          }}
        />

        <ReasonDialog
          open={reasonAction !== null}
          title={
            reasonAction === 'REJECT'
              ? t('approvals.bulkRejectTitle')
              : t('approvals.bulkChangesTitle')
          }
          message={t('approvals.bulkReasonMessage', { n: selection.count })}
          label={t('approvals.reason')}
          minLength={5}
          maxLength={500}
          confirmLabel={
            reasonAction === 'REJECT'
              ? t('approvals.reject')
              : t('approvals.requestChanges')
          }
          danger={reasonAction === 'REJECT'}
          loading={busy}
          error={mutation.error instanceof Error ? mutation.error.message : undefined}
          onSubmit={(reason) => {
            if (reasonAction) send(rows, reasonAction, reason);
          }}
          onClose={() => {
            if (!busy) setReasonAction(null);
          }}
        />

        <BulkResultDialog
          failures={failures}
          title={t('approvals.failedTitle')}
          getLabel={(id) => sentNames.get(id) ?? id}
          onClose={() => setFailures([])}
        />
      </>
    );
  }

  return {
    allowed,
    selecting,
    selection,
    isSelectable: isReviewable,
    selectButton,
    listProps,
    panel,
  };
}
