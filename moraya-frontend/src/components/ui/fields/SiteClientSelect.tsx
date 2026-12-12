import { useT } from '../../../i18n';
import { useSiteClients } from '../../../lib/useSiteClients';
import { Select } from './Select';

interface SiteClientSelectProps {
  /** The chosen site. Empty = no site yet. */
  siteId: string;
  value: string;
  onChange: (value: string) => void;
  /** Row that clears the choice, e.g. "All clients". */
  placeholder: string;
  id?: string;
  invalid?: boolean;
}

/**
 * Client dropdown that always follows the site dropdown next to it:
 * - no site chosen: disabled, with a short hint;
 * - site chosen: shows only that site's clients (loaded from the API);
 * - site has no client: clear message;
 * - load fails: message with a Retry button.
 * The screen must clear its client value when the site changes
 * (use `onChange={(id) => { setSite(id); setClient(''); }}`).
 */
export function SiteClientSelect({
  siteId,
  value,
  onChange,
  placeholder,
  id,
  invalid,
}: SiteClientSelectProps) {
  const { t } = useT();
  const query = useSiteClients(siteId);

  const names = siteId ? (query.data ?? []) : [];
  // An old link can still carry a client with no site: show it so it can be cleared.
  const options = [...names];
  if (value && !options.includes(value)) options.push(value);

  const hasSite = Boolean(siteId);
  const loading = hasSite && query.isLoading;
  const failed = hasSite && query.isError;
  const empty = hasSite && !loading && !failed && names.length === 0;
  const disabled = (!hasSite && !value) || loading;

  let hint = '';
  if (!hasSite && !value) hint = t('siteClient.chooseSite');
  else if (loading) hint = t('siteClient.loading');
  else if (empty) hint = t('siteClient.none');

  return (
    <div className="space-y-1">
      <Select
        id={id}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        options={options.map((name) => ({ value: name, label: name }))}
        disabled={disabled}
        invalid={invalid || failed}
      />
      {hint && <p className="text-xs text-muted" role="status">{hint}</p>}
      {failed && (
        <p className="text-xs text-bad" role="alert">
          {t('siteClient.error')}{' '}
          <button type="button" className="underline" onClick={() => void query.refetch()}>
            {t('common.retry')}
          </button>
        </p>
      )}
    </div>
  );
}
