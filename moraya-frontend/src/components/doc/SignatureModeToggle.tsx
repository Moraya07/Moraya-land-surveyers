import { useT } from '../../i18n';
import { SegmentedControl } from '../ui/fields/SegmentedControl';

/**
 * digital = the saved company signature is printed on the signature line.
 * manual  = the line is left blank, so the person can sign by hand.
 */
export type SignatureMode = 'digital' | 'manual';

interface SignatureModeToggleProps {
  value: SignatureMode;
  onChange: (value: SignatureMode) => void;
  /** False when no digital signature has been saved in Settings. */
  hasSignature?: boolean;
}

export function SignatureModeToggle({
  value,
  onChange,
  hasSignature = true,
}: SignatureModeToggleProps) {
  const { t } = useT();

  return (
    <div className="no-print min-w-0 space-y-1.5">
      <p className="text-xs font-medium text-muted">{t('doc.signature.label')}</p>

      <SegmentedControl
        value={value}
        onChange={(next) => {
          if (next === 'digital' || next === 'manual') onChange(next);
        }}
        ariaLabel={t('doc.signature.label')}
        className="sm:max-w-md"
        options={[
          { value: 'digital', label: t('doc.signature.digital') },
          { value: 'manual', label: t('doc.signature.manual') },
        ]}
      />

      {value === 'manual' && (
        <p className="text-xs text-muted">{t('doc.signature.manualHint')}</p>
      )}

      {value === 'digital' && !hasSignature && (
        <p className="text-xs text-warn">{t('doc.signature.missing')}</p>
      )}
    </div>
  );
}
