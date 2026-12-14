/** Pure helpers behind useSelection, kept apart so they are easy to test. */

export type HeaderState = 'none' | 'some' | 'all';

export function toggleId(
  selected: readonly string[],
  id: string,
  checked: boolean,
  limit?: number,
): string[] {
  if (!checked) return selected.filter((value) => value !== id);
  if (selected.includes(id)) return [...selected];
  if (limit !== undefined && selected.length >= limit) return [...selected];

  return [...selected, id];
}

/** Adds the ids, keeping the order and skipping what is already selected. */
export function addIds(
  selected: readonly string[],
  ids: readonly string[],
  limit?: number,
): string[] {
  const next = [...selected];

  for (const id of ids) {
    if (limit !== undefined && next.length >= limit) break;
    if (!next.includes(id)) next.push(id);
  }

  return next;
}

/** State of a "select all" checkbox over the ids that can be selected. */
export function headerState(
  selectableIds: readonly string[],
  selected: readonly string[],
): HeaderState {
  if (selectableIds.length === 0) return 'none';

  const count = selectableIds.filter((id) => selected.includes(id)).length;

  if (count === 0) return 'none';

  return count === selectableIds.length ? 'all' : 'some';
}
