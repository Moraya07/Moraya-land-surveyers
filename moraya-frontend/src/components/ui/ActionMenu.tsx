import { useEffect, useState, type ReactNode } from 'react';
import { MoreVertical } from 'lucide-react';
import { useT } from '../../i18n';
import { cn } from '../../lib/cn';
import { BottomSheet } from './BottomSheet';

export interface ActionMenuItem {
  label: string;
  onClick: () => void;
  danger?: boolean;
  icon?: ReactNode;
  hidden?: boolean;
}

export interface ActionMenuProps {
  items: ActionMenuItem[];
  label?: string;
}

export function ActionMenu({
  items,
  label,
}: ActionMenuProps) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  const visibleItems = items.filter((item) => !item.hidden);

  useEffect(() => {
    const media = window.matchMedia('(max-width: 639px)');

    const update = () => setIsMobile(media.matches);
    update();

    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (!open || isMobile) return;

    function closeOnOutsideClick(event: PointerEvent) {
      const target = event.target;
      if (
        target instanceof Element &&
        !target.closest('[data-action-menu-root]')
      ) {
        setOpen(false);
      }
    }

    function closeOnEscape(event: globalThis.KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }

    document.addEventListener('pointerdown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);

    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open, isMobile]);

  function selectItem(item: ActionMenuItem) {
    setOpen(false);
    item.onClick();
  }

  function renderItems() {
    return visibleItems.map((item, index) => (
      <button
        key={`${item.label}-${index}`}
        type="button"
        onClick={() => selectItem(item)}
        className={cn(
          'touch flex min-h-11 w-full items-center gap-3 rounded-md px-3 text-left text-sm hover:bg-neutral-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
          item.danger ? 'text-bad' : 'text-ink',
        )}
      >
        {item.icon && (
          <span className="shrink-0" aria-hidden="true">
            {item.icon}
          </span>
        )}
        <span>{item.label}</span>
      </button>
    ));
  }

  if (visibleItems.length === 0) return null;

  return (
    <div className="relative inline-flex" data-action-menu-root>
      <button
        type="button"
        aria-label={label ?? t('common.actions')}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="touch inline-flex h-11 w-11 items-center justify-center rounded-md text-muted hover:bg-neutral-soft hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <MoreVertical size={19} aria-hidden="true" />
      </button>

      {!isMobile && open && (
        <div
          role="menu"
          className="absolute right-0 top-full z-40 mt-1 min-w-48 rounded-lg border border-line bg-surface p-1 shadow-lg"
        >
          {renderItems()}
        </div>
      )}

      {isMobile && (
        <BottomSheet
          open={open}
          onClose={() => setOpen(false)}
          title={label ?? t('common.actions')}
        >
          <div className="flex flex-col gap-1">{renderItems()}</div>
        </BottomSheet>
      )}
    </div>
  );
}