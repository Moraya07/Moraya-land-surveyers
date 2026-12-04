import { useT } from '../../i18n';
import { cn } from '../../lib/cn';

export interface TabItem {
  key: string;
  label: string;
  count?: number;
  hidden?: boolean;
}

export interface TabsProps {
  tabs: TabItem[];
  value: string;
  onChange: (value: string) => void;
  ariaLabel?: string;
}

export function Tabs({
  tabs,
  value,
  onChange,
  ariaLabel,
}: TabsProps) {
  const { t } = useT();
  const visibleTabs = tabs.filter((tab) => !tab.hidden);

  return (
    <div
      className="no-scrollbar min-w-0 overflow-x-auto border-b border-line"
      role="tablist"
      aria-label={ariaLabel ?? t('common.actions')}
    >
      <div className="flex min-w-max items-center gap-5">
        {visibleTabs.map((tab) => {
          const selected = tab.key === value;

          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(tab.key)}
              className={cn(
                'touch relative inline-flex min-h-11 items-center gap-2 whitespace-nowrap border-b-2 px-1 text-sm font-medium focus-visible:outline-none',
                selected
                  ? 'border-primary text-primary'
                  : 'border-transparent text-muted hover:text-ink',
              )}
            >
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span
                  className={cn(
                    'rounded-full px-2 py-0.5 text-xs tabular',
                    selected
                      ? 'bg-primary/10 text-primary'
                      : 'bg-neutral-soft text-muted',
                  )}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}