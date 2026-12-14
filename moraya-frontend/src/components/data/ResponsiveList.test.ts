import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { I18nProvider } from '../../i18n';
import { ResponsiveList, type ResponsiveListProps } from './ResponsiveList';

interface Row {
  id: string;
  name: string;
}

const rows: Row[] = [
  { id: 'a', name: 'Alpha' },
  { id: 'b', name: 'Beta' },
  { id: 'c', name: 'Gamma' },
];

function render(props: Partial<ResponsiveListProps<Row>> = {}) {
  return renderToStaticMarkup(
    createElement(
      I18nProvider,
      null,
      createElement(ResponsiveList<Row>, {
        rows,
        getKey: (row) => row.id,
        columns: [
          { key: 'name', header: 'Name', render: (row) => row.name },
        ],
        renderCard: (row) => createElement('span', null, row.name),
        empty: { title: 'Nothing' },
        ...props,
      }),
    ),
  );
}

const count = (html: string, text: string) => html.split(text).length - 1;

describe('ResponsiveList selection', () => {
  it('has no checkboxes unless selectable', () => {
    expect(count(render(), 'type="checkbox"')).toBe(0);
  });

  it('shows a header checkbox, a row checkbox in the table and one in each card', () => {
    const html = render({ selectable: true, selectedKeys: [] });

    // 1 header + 3 table rows + 3 cards
    expect(count(html, 'type="checkbox"')).toBe(7);
  });

  it('marks selected rows as checked', () => {
    const html = render({ selectable: true, selectedKeys: ['a'] });

    // 1 row in the table + 1 card
    expect(count(html, 'checked=""')).toBe(2);
  });

  it('header is mixed when some rows are selected and checked when all are', () => {
    const some = render({ selectable: true, selectedKeys: ['a'] });
    expect(some).toContain('aria-checked="mixed"');

    const all = render({ selectable: true, selectedKeys: ['a', 'b', 'c'] });
    expect(all).not.toContain('aria-checked="mixed"');
    // header + 3 rows + 3 cards
    expect(count(all, 'checked=""')).toBe(7);
  });

  it('disables the checkbox of a row that cannot be selected and does not count it for the header', () => {
    const html = render({
      selectable: true,
      selectedKeys: ['a', 'b'],
      isSelectable: (row) => row.id !== 'c',
    });

    // 1 row disabled in the table + 1 in the cards
    expect(count(html, 'disabled=""')).toBe(2);
    // header is checked (a and b are all that can be selected)
    expect(html).not.toContain('aria-checked="mixed"');
  });

  it('disables the header checkbox when no row can be selected', () => {
    const html = render({
      selectable: true,
      selectedKeys: [],
      isSelectable: () => false,
    });

    // header + 3 rows + 3 cards
    expect(count(html, 'disabled=""')).toBe(7);
  });
});
