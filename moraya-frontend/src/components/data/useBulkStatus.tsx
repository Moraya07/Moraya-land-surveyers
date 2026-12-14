import { useState, type ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';

import { api } from '../../api/client';
import { invalidate } from '../../api/invalidate';
import { useT } from '../../i18n';
import { runInChunks, type BulkResult } from '../../lib/bulk';
import { useSelection, type UseSelection } from '../../lib/useSelection';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { ReasonDialog } from '../ui/ReasonDialog';
import { useToast } from '../ui/Toast';
import { BulkActionBar } from './BulkActionBar';
import { BulkResultDialog } from './BulkResultDialog';

export type BulkStatusAction = 'ACTIVATE' | 'DEACTIVATE';

export interface UseBulkStatusOptions<Row extends { id: string }> {
  /** Text keys start with this: employees.bulkActivate, sites.bulkResult ... */
  prefix: 'employees' | 'sites';
  /** False when the admin may not change statuses: show nothing. */
  allowed: boolean;
  /** Page, filters and search: when it changes the selection is cleared. */
  resetKey: string;
  /** The bulk route and the body it takes. */
  path: string;
  body: (input: {
    ids: string[];
    action: BulkStatusAction;
    reason?: string;
  }) => object;
  /** Rows per request. Default: the normal batch size. */
  size?: number;
  /** Query roots to refresh afterwards. */
  invalidateRoots: string[];
  /** Rows that can be ticked at all. */
  isSelectable: (row: Row) => boolean;
  /** Rows the action would really change; the others are skipped. */
  eligible: (action: BulkStatusAction, row: Row) => boolean;
  /** Name shown in the list of rows that could not be changed. */
  getName: (row: Row) => string;
}

export interface UseBulkStatus<Row extends { id: string }> {
  allowed: boolean;
  selecting: boolean;
  selection: UseSelection;
  selectButton: ReactNode;
  listProps: (rows: Row[]) => {
    selectable: boolean;
    selectedKeys: string[];
    onToggle: (key: string, checked: boolean) => void;
    onToggleAll: (checked: boolean) => void;
    isSelectable: (row: Row) => boolean;
  };
  panel: (rows: Row[]) => ReactNode;
}

/**
 * Select many rows of a list and activate or deactivate them with one action.
 * Used by the Employees and Sites lists. Deactivating asks for one reason that
 * is saved for every row; rows the action cannot change (already in that
 * status) are skipped and the rest are still done.
 */
export function useBulkStatus<Row extends { id: string }>(
  options: UseBulkStatusOptions<Row>,
): UseBulkStatus<Row> {
  const { prefix } = options;
  const { t } = useT();
  const toast = useToast();
  const queryClient = useQueryClient();

  const [selectMode, setSelectMode] = useState(false);
  const [action, setAction] = useState<BulkStatusAction | null>(null);
  const [processed, setProcessed] = useState(0);
  const [failures, setFailures] = useState<BulkResult['failed']>([]);
  // Names kept from the moment of sending: the list reloads afterwards.
  const [sentNames, setSentNames] = useState(new Map<string, string>());

  const selection = useSelection({ resetKey: options.resetKey });
  const selecting = options.allowed && selectMode;

  const mutation = useMutation({
    mutationFn: (input: {
      ids: string[];
      action: BulkStatusAction;
      reason?: string;
    }) =>
      // Sent in chunks, one after another.
      runInChunks(
        input.ids,
        (part) =>
          api.post<BulkResult>(
            options.path,
            options.body({ ...input, ids: part }),
          ),
        { size: options.size, onProgress: setProcessed },
      ),
    onSuccess: async (outcome) => {
      selection.clear();
      setSelectMode(false);
      setAction(null);

      const counts = { done: outcome.done.length, failed: outcome.failed.length };

      if (counts.failed > 0) toast.error(t(`${prefix}.bulkResult`, counts));
      else toast.success(t(`${prefix}.bulkResult`, counts));

      setFailures(outcome.failed);

      await invalidate(queryClient, ...options.invalidateRoots);
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : t('errors.generic'));
    },
  });

  const selectButton = options.allowed ? (
    <Button
      type="button"
      variant="secondary"
      onClick={() => {
        setSelectMode((value) => !value);
        selection.clear();
      }}
    >
      {selectMode ? t('common.cancel') : t(`${prefix}.select`)}
    </Button>
  ) : null;

  function listProps(rows: Row[]) {
    const pageIds = rows.filter(options.isSelectable).map((row) => row.id);

    return {
      selectable: selecting,
      selectedKeys: selection.selectedIds,
      onToggle: (key: string, checked: boolean) => selection.toggle(key, checked),
      onToggleAll: (checked: boolean) => {
        if (checked) selection.selectAll(pageIds);
        else selection.clear();
      },
      isSelectable: options.isSelectable,
    };
  }

  function panel(rows: Row[]) {
    const pageIds = rows.filter(options.isSelectable).map((row) => row.id);
    const selected = rows.filter((row) => selection.isSelected(row.id));
    const busy = mutation.isPending;

    // What the chosen action would really change, and what it skips.
    const target = action
      ? selected.filter((row) => options.eligible(action, row))
      : [];
    const skipped = action ? selected.length - target.length : 0;

    function send(reason?: string) {
      if (!action) return;

      setSentNames(new Map(target.map((row) => [row.id, options.getName(row)])));
      setProcessed(0);
      mutation.mutate({
        ids: target.map((row) => row.id),
        action,
        ...(reason ? { reason } : {}),
      });
    }

    const note = (message: string) =>
      skipped > 0 ? `${message} ${t('bulk.skippedNote', { n: skipped })}` : message;

    const anyFor = (next: BulkStatusAction) =>
      selected.some((row) => options.eligible(next, row));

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
              disabled={!anyFor('ACTIVATE') || busy}
              onClick={() => setAction('ACTIVATE')}
            >
              {t(`${prefix}.bulkActivate`)}
            </Button>

            <Button
              variant="danger"
              disabled={!anyFor('DEACTIVATE') || busy}
              onClick={() => setAction('DEACTIVATE')}
            >
              {t(`${prefix}.bulkDeactivate`)}
            </Button>
          </BulkActionBar>
        )}

        <ConfirmDialog
          open={action === 'ACTIVATE'}
          title={t(`${prefix}.bulkActivateTitle`)}
          message={
            note(t(`${prefix}.bulkActivateMessage`, { n: target.length })) +
            (busy ? ` ${t('bulk.progress', { done: processed, total: target.length })}` : '')
          }
          confirmLabel={t(`${prefix}.bulkActivate`)}
          loading={busy}
          onConfirm={() => send()}
          onClose={() => {
            if (!busy) setAction(null);
          }}
        />

        <ReasonDialog
          open={action === 'DEACTIVATE'}
          title={t(`${prefix}.bulkDeactivateTitle`)}
          message={note(t(`${prefix}.bulkDeactivateMessage`, { n: target.length }))}
          label={t('bulk.reason')}
          minLength={5}
          maxLength={300}
          confirmLabel={t(`${prefix}.bulkDeactivate`)}
          danger
          loading={busy}
          error={mutation.error instanceof Error ? mutation.error.message : undefined}
          onSubmit={send}
          onClose={() => {
            if (!busy) setAction(null);
          }}
        />

        <BulkResultDialog
          failures={failures}
          title={t(`${prefix}.bulkFailed`)}
          getLabel={(id) => sentNames.get(id) ?? id}
          onClose={() => setFailures([])}
        />
      </>
    );
  }

  return { allowed: options.allowed, selecting, selection, selectButton, listProps, panel };
}
