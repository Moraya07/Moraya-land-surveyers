import { useEffect, type ReactNode } from 'react';
import './print.css';

interface DocumentFrameProps {
  children: ReactNode;
}

export function DocumentFrame({ children }: DocumentFrameProps) {
  useEffect(() => {
    document.body.classList.add('doc-printing');
    return () => document.body.classList.remove('doc-printing');
  }, []);

  return (
    <div className="doc-page">
      <article className="doc">{children}</article>
    </div>
  );
}