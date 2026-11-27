export interface Pagination {
  page: number;
  pageSize: number;
  from: number;
  to: number;
}

export interface PageMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export function parsePagination(
  query: Record<string, string | undefined>,
): Pagination {
  const pageValue = Number(query.page);
  const pageSizeValue = Number(query.pageSize);

  const page =
    query.page !== undefined &&
    Number.isInteger(pageValue) &&
    pageValue > 0
      ? pageValue
      : 1;

  const pageSize =
    query.pageSize !== undefined &&
    Number.isInteger(pageSizeValue) &&
    pageSizeValue > 0 &&
    pageSizeValue <= 100
      ? pageSizeValue
      : 25;

  const from = (page - 1) * pageSize;

  return {
    page,
    pageSize,
    from,
    to: from + pageSize - 1,
  };
}

export function buildPageMeta(
  total: number,
  page: number,
  pageSize: number,
): PageMeta {
  return {
    page,
    pageSize,
    total,
    totalPages: Math.ceil(total / pageSize),
  };
}

export function parseSort(
  query: Record<string, string | undefined>,
  allowed: string[],
  fallback: {
    field: string;
    dir: 'asc' | 'desc';
  },
): {
  field: string;
  dir: 'asc' | 'desc';
} {
  const raw = query.sort;

  if (!raw) return fallback;

  const [field, direction, ...rest] = raw.split(':');

  if (
    rest.length > 0 ||
    !field ||
    !allowed.includes(field) ||
    (direction !== 'asc' && direction !== 'desc')
  ) {
    return fallback;
  }

  return {
    field,
    dir: direction,
  };
}