import { useCallback, useState } from 'react';
import { addIds, headerState, toggleId, type HeaderState } from './selection';

export interface UseSelectionOptions {
  /**
   * Put the page number, the filters and the search text in here. When it
   * changes the selection is cleared, so nothing selected on another page or
   * under another filter is acted on by mistake.
   */
  resetKey?: string;
  /** Most ids that can be selected at once. No limit by default. */
  limit?: number;
}

export interface UseSelection {
  selectedIds: string[];
  count: number;
  isSelected: (id: string) => boolean;
  toggle: (id: string, checked?: boolean) => void;
  /** Selects every id given (use the ids of this page). */
  selectAll: (ids: readonly string[]) => void;
  clear: () => void;
  /** State of a header checkbox over the ids of this page. */
  headerState: (ids: readonly string[]) => HeaderState;
}

interface State {
  key: string;
  ids: string[];
}

const NONE: string[] = [];

export function useSelection(
  options: UseSelectionOptions = {},
): UseSelection {
  const { resetKey = '', limit } = options;
  const [state, setState] = useState<State>({ key: resetKey, ids: NONE });

  // A new key means a new page or filter: what was selected no longer
  // counts. It is read this way, not in an effect, so a stale selection is
  // never visible for one render.
  const selectedIds = state.key === resetKey ? state.ids : NONE;

  const update = useCallback(
    (change: (current: string[]) => string[]) => {
      setState((previous) => ({
        key: resetKey,
        ids: change(previous.key === resetKey ? previous.ids : NONE),
      }));
    },
    [resetKey],
  );

  const toggle = useCallback(
    (id: string, checked?: boolean) => {
      update((current) =>
        toggleId(current, id, checked ?? !current.includes(id), limit),
      );
    },
    [update, limit],
  );

  const selectAll = useCallback(
    (ids: readonly string[]) => {
      update((current) => addIds(current, ids, limit));
    },
    [update, limit],
  );

  const clear = useCallback(() => update(() => NONE), [update]);

  return {
    selectedIds,
    count: selectedIds.length,
    isSelected: (id) => selectedIds.includes(id),
    toggle,
    selectAll,
    clear,
    headerState: (ids) => headerState(ids, selectedIds),
  };
}
