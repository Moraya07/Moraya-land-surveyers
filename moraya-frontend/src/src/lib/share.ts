export interface MailtoOptions {
  to?: string;
  subject: string;
  body: string;
}

export function buildMailto({ to, subject, body }: MailtoOptions): string {
  const recipient = to?.trim() ?? '';
  return `mailto:${recipient}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function downloadBlob(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

export function canShareFiles(): boolean {
  if (
    typeof navigator === 'undefined' ||
    typeof navigator.canShare !== 'function' ||
    typeof File === 'undefined'
  ) {
    return false;
  }

  try {
    const file = new File(['Moraya PDF share capability check'], 'moraya-check.pdf', {
      type: 'application/pdf',
    });
    return navigator.canShare({ files: [file] });
  } catch {
    return false;
  }
}

export async function shareFile(
  file: File,
  title: string,
  text?: string,
): Promise<boolean> {
  if (
    typeof navigator === 'undefined' ||
    typeof navigator.share !== 'function' ||
    typeof navigator.canShare !== 'function'
  ) {
    return false;
  }

  try {
    if (!navigator.canShare({ files: [file] })) return false;
    await navigator.share({ files: [file], title, text });
    return true;
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') return false;
    throw error;
  }
}