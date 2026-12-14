import { useT } from '../../i18n';
import { Dialog } from '../ui/Dialog';

export interface BulkFailureRow {
  id: string;
  message: string;
}

export interface BulkResultDialogProps {
  /** The dialog is open while there is at least one failed row. */
  failures: BulkFailureRow[];
  title: string;
  /** Name shown for a row, for example its entry number. Default: the id. */
  getLabel?: (id: string) => string;
  onClose: () => void;
}

/** Lists the rows a bulk action could not do, each with its message. */
export function BulkResultDialog({
  failures,
  title,
  getLabel,
  onClose,
}: BulkResultDialogProps) {
  const { t } = useT();

  return (
    <Dialog open={failures.length > 0} onClose={onClose} title={title}>
      <div className="space-y-3">
        <p className="text-sm text-muted">
          {t('bulk.failedCount', { n: failures.length })}
        </p>

        {failures.map((failure) => (
          <div key={failure.id} className="rounded border border-line p-3">
            <p className="font-medium">
              {getLabel ? getLabel(failure.id) : failure.id}
            </p>
            <p className="text-sm text-muted">{failure.message}</p>
          </div>
        ))}
      </div>
    </Dialog>
  );
}
