import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';

import { PROJECTS, type Project } from '../content/projects';
import { findService } from '../content/services';

const WRAP = 'mx-auto w-full max-w-[1180px] px-4 sm:px-6';
const categoryName = (slug: string) => findService(slug)?.name ?? slug;

const CHIP =
  'inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-medium transition-colors';

/** True once real drawings are added to content/projects.ts. */
export const hasProjects = PROJECTS.length > 0;

function Lightbox({
  items,
  index,
  onClose,
  onMove,
}: {
  items: readonly Project[];
  index: number | null;
  onClose: () => void;
  onMove: (next: number) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const open = index !== null;

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const project = index !== null ? items[index] : undefined;
  const count = items.length;

  function step(delta: number) {
    if (index === null || count < 2) return;
    onMove((index + delta + count) % count);
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby="project-dialog-title"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') step(-1);
        if (e.key === 'ArrowRight') step(1);
      }}
      className="m-auto w-[min(94vw,1000px)] max-w-none rounded-xl border border-line bg-surface p-0 text-ink backdrop:bg-black/80"
    >
      {project ? (
        <div className="relative p-4 sm:p-6">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="absolute right-2 top-2 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-surface/90 text-ink hover:text-primary"
          >
            <X size={20} aria-hidden="true" />
          </button>

          <div className="flex items-center justify-center rounded-lg bg-white">
            <img
              src={project.image}
              alt={project.alt}
              width={1200}
              height={900}
              className="max-h-[68vh] w-auto max-w-full object-contain"
            />
          </div>

          <div className="mt-4 flex items-end justify-between gap-4">
            <div className="min-w-0">
              <h3 id="project-dialog-title" className="text-lg font-semibold text-ink">{project.title}</h3>
              <p className="mt-1 text-sm text-muted">
                {categoryName(project.category)} · {project.location}
                {project.year ? ` · ${project.year}` : ''}
              </p>
            </div>
            {count > 1 ? (
              <div className="flex shrink-0 gap-2">
                <button type="button" onClick={() => step(-1)} aria-label="Previous project" className="flex h-11 w-11 items-center justify-center rounded-full border border-line hover:border-primary hover:text-primary">
                  <ChevronLeft size={20} aria-hidden="true" />
                </button>
                <button type="button" onClick={() => step(1)} aria-label="Next project" className="flex h-11 w-11 items-center justify-center rounded-full border border-line hover:border-primary hover:text-primary">
                  <ChevronRight size={20} aria-hidden="true" />
                </button>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </dialog>
  );
}

/**
 * Drawings portfolio. Every project is in the prerendered HTML. After the page
 * loads, the chips hide or show cards by category. Without JavaScript all
 * projects stay visible. The whole section is left out while the list is empty.
 */
export function Projects() {
  const [filter, setFilter] = useState('all');
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const triggerRef = useRef<HTMLElement | null>(null);

  useEffect(() => setHydrated(true), []);

  if (!hasProjects) return null;

  const categories = Array.from(new Set(PROJECTS.map((p) => p.category)));
  const visible = filter === 'all' ? PROJECTS : PROJECTS.filter((p) => p.category === filter);

  function close() {
    setOpenIndex(null);
    triggerRef.current?.focus();
  }

  return (
    <section id="projects" aria-labelledby="projects-title" className="scroll-mt-20 bg-surface py-16 lg:py-24">
      <div className={WRAP}>
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">OUR WORK</p>
          <h2 id="projects-title" className="mt-3 text-[28px] font-bold leading-tight tracking-tight text-ink sm:text-[34px] lg:text-[40px]">
            Recent Survey Projects
          </h2>
        </div>

        {hydrated && categories.length > 1 ? (
          <div role="group" aria-label="Filter projects by survey type" className="mt-8 flex flex-wrap justify-center gap-2">
            {['all', ...categories].map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={filter === c}
                onClick={() => setFilter(c)}
                className={`${CHIP} ${filter === c ? 'border-primary bg-primary text-white' : 'border-line bg-page text-ink hover:border-primary hover:text-primary'}`}
              >
                {c === 'all' ? 'All projects' : categoryName(c)}
              </button>
            ))}
          </div>
        ) : null}

        <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {PROJECTS.map((p) => {
            const shown = visible.includes(p);
            return (
              <li key={p.id} hidden={!shown}>
                <button
                  type="button"
                  onClick={(e) => {
                    triggerRef.current = e.currentTarget;
                    setOpenIndex(visible.indexOf(p));
                  }}
                  aria-haspopup="dialog"
                  className="project-card group block w-full rounded-xl border border-line bg-page p-3 text-left"
                >
                  <span className="block aspect-[4/3] overflow-hidden rounded-xl bg-white">
                    <img
                      src={p.image}
                      alt={p.alt}
                      width={1200}
                      height={900}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover"
                    />
                  </span>
                  <span className="mt-3 block text-sm font-semibold text-ink">{p.title}</span>
                  <span className="mt-0.5 block text-xs text-muted">{p.location}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <Lightbox items={visible} index={openIndex} onClose={close} onMove={setOpenIndex} />
    </section>
  );
}
