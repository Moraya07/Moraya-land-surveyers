import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import './print.css';

interface DocumentFrameProps {
  children: ReactNode;
  /** Print on A4 landscape (wide reports). */
  landscape?: boolean;
}

/**
 * Shows a document on screen and prints it.
 *
 * The on-screen copy lives inside the app layout (sidebar, top bar, padding).
 * For printing, a second copy is rendered straight into <body> and the whole
 * app (#root) is hidden by print.css, so nothing from the layout can add
 * blank space, extra pages or a squeezed width to the printed document.
 */
export function DocumentFrame({ children, landscape = false }: DocumentFrameProps) {
  const [printRoot, setPrintRoot] = useState<HTMLElement | null>(null);

  useEffect(() => {
    const root = document.createElement('div');
    root.className = 'doc-print-root';
    document.body.appendChild(root);
    document.body.classList.add('doc-printing');
    setPrintRoot(root);

    return () => {
      document.body.classList.remove('doc-printing');
      root.remove();
      setPrintRoot(null);
    };
  }, []);

  return (
    <>
      {landscape && <style>{'@page { size: A4 landscape; }'}</style>}
      <div className="doc-page">
        <article className="doc">{children}</article>
      </div>
      {printRoot &&
        createPortal(<article className="doc doc-print">{children}</article>, printRoot)}
    </>
  );
}
