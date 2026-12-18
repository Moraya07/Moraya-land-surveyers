import { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  Lock,
  Mail,
  MapPin,
  Menu,
  MessageCircle,
  Moon,
  Phone,
  Sun,
  X,
} from 'lucide-react';

import { AREAS, AREAS_PATH, areaH1, areaPath } from '../content/areas';
import { PROJECTS } from '../content/projects';
import { SERVICES, servicePath } from '../content/services';
import { SITE, fullAddress, whatsappUrl } from '../content/site';

const NAV = [
  { label: 'Home', href: '/' },
  { label: 'About', href: '/#about' },
  { label: 'Services', href: '/#services' },
  // The Projects section is left out of the page while it has no drawings.
  ...(PROJECTS.length ? [{ label: 'Projects', href: '/#projects' }] : []),
  { label: 'Equipment', href: '/#equipment' },
  { label: 'Blog', href: '/blog' },
  { label: 'FAQ', href: '/#faq' },
  { label: 'Contact', href: '/#contact' },
] as const;

const BTN =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors';
export const BTN_PRIMARY = `${BTN} bg-primary text-white hover:bg-primary-hover`;
export const BTN_OUTLINE = `${BTN} border border-line bg-surface text-ink hover:border-primary hover:text-primary`;

export function SkipLink() {
  return (
    <a
      href="#main"
      className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-lg focus:bg-primary focus:px-4 focus:py-3 focus:text-sm focus:font-semibold focus:text-white"
    >
      Skip to main content
    </a>
  );
}

export function AnnouncementBar() {
  const [open, setOpen] = useState(true);
  if (!open) return null;

  return (
    <div className="relative bg-[#d71f26] px-12 py-2 text-center text-[13px] font-medium text-white">
      Land survey in Pune and all India. Call or WhatsApp for a quote.
      <button
        type="button"
        onClick={() => setOpen(false)}
        aria-label="Close announcement"
        className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full hover:bg-white/15"
      >
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  );
}

function toggleTheme() {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try {
    localStorage.setItem('moraya.theme', next);
  } catch {
    /* storage can be blocked: the theme still changes for this visit */
  }
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', next === 'dark' ? '#161a1f' : '#ffffff');
}

function ThemeToggle() {
  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label="Switch light or dark theme"
      className="flex h-11 w-11 items-center justify-center rounded-lg border border-line bg-surface text-ink hover:border-primary"
    >
      <Moon size={18} aria-hidden="true" className="dark:hidden" />
      <Sun size={18} aria-hidden="true" className="hidden dark:block" />
    </button>
  );
}

function SiteLogo({ height }: { height: number }) {
  return (
    <a href="/" className="flex items-center gap-3" aria-label="Moraya Land Surveyors home">
      <img src="/moraya-logo.svg" alt="Moraya Land Surveyors logo" height={height} style={{ height, width: 'auto' }} className="dark:hidden" />
      <img src="/moraya-logo-dark.svg" alt="" aria-hidden="true" height={height} style={{ height, width: 'auto' }} className="hidden dark:block" />
      <span className="hidden text-[13px] font-semibold tracking-[0.1em] text-ink xl:block">
        MORAYA LAND SURVEYORS
      </span>
    </a>
  );
}

export function Header() {
  const [open, setOpen] = useState(false);
  const drawerRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    drawerRef.current?.querySelector<HTMLElement>('a,button')?.focus();

    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
        toggleRef.current?.focus();
        return;
      }
      if (event.key !== 'Tab' || !drawerRef.current) return;
      const items = [
        toggleRef.current,
        ...Array.from(drawerRef.current.querySelectorAll<HTMLElement>('a,button')),
      ].filter((el): el is HTMLElement => !!el);
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    function onResize() {
      if (window.innerWidth >= 1024) setOpen(false);
    }

    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
    };
  }, [open]);

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-surface/90 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-[1180px] items-center justify-between gap-3 px-4 sm:px-6">
        <SiteLogo height={40} />

        <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
          {NAV.map((item) => (
            <a key={item.href} href={item.href} className="rounded-lg px-3 py-2.5 text-sm font-medium text-ink hover:text-primary">
              {item.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <ThemeToggle />
          <a href={SITE.appLoginUrl} className={`${BTN_OUTLINE} hidden lg:inline-flex`}>
            <Lock size={16} aria-hidden="true" />
            Employee Login
          </a>
          <a href={`tel:${SITE.phone.tel}`} className={`${BTN_PRIMARY} hidden sm:inline-flex`}>
            <Phone size={16} aria-hidden="true" />
            Call Now
          </a>
          <button
            ref={toggleRef}
            type="button"
            className="flex h-11 w-11 items-center justify-center rounded-lg border border-line bg-surface text-ink lg:hidden"
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label={open ? 'Close menu' : 'Open menu'}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
          </button>
        </div>
      </div>

      {open ? (
        <div
          id="mobile-menu"
          ref={drawerRef}
          className="fixed inset-x-0 bottom-0 top-16 z-40 overflow-y-auto border-t border-line bg-surface px-4 pb-[calc(var(--safe-bottom)+1.5rem)] pt-4 lg:hidden"
        >
          <nav aria-label="Mobile" className="flex flex-col">
            {NAV.map((item) => (
              <a key={item.href} href={item.href} onClick={() => setOpen(false)} className="flex min-h-12 items-center border-b border-line text-base font-medium text-ink">
                {item.label}
              </a>
            ))}
          </nav>
          <div className="mt-5 grid gap-3">
            <a href={`tel:${SITE.phone.tel}`} className={BTN_PRIMARY}>
              <Phone size={16} aria-hidden="true" />
              Call Now
            </a>
            <a href={whatsappUrl()} target="_blank" rel="noopener" className={`${BTN} bg-[#25D366] text-[#06260f] hover:brightness-95`}>
              <MessageCircle size={16} aria-hidden="true" />
              WhatsApp
            </a>
            <a href={SITE.appLoginUrl} className={BTN_OUTLINE}>
              <Lock size={16} aria-hidden="true" />
              Employee Login
            </a>
          </div>
        </div>
      ) : null}
    </header>
  );
}

/** WhatsApp and back-to-top buttons, fixed at the bottom right. */
export function FloatingActions() {
  const sentinel = useRef<HTMLDivElement>(null);
  const [showTop, setShowTop] = useState(false);

  useEffect(() => {
    const el = sentinel.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => setShowTop(!entry?.isIntersecting));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  function toTop() {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
  }

  return (
    <>
      <div ref={sentinel} aria-hidden="true" className="pointer-events-none absolute left-0 top-[400px] h-px w-px" />
      <div className="fixed bottom-[calc(var(--safe-bottom)+1rem)] right-4 z-30 flex flex-col items-end gap-3">
        {showTop ? (
          <button type="button" onClick={toTop} aria-label="Back to top" className="flex h-11 w-11 items-center justify-center rounded-full bg-primary text-white shadow-pop hover:bg-primary-hover">
            <ArrowUp size={20} aria-hidden="true" />
          </button>
        ) : null}
        <a
          href={whatsappUrl()}
          target="_blank"
          rel="noopener"
          aria-label="WhatsApp Us"
          className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[#25D366] px-3.5 text-sm font-semibold text-[#06260f] shadow-pop hover:brightness-95 sm:px-5"
        >
          <MessageCircle size={22} aria-hidden="true" />
          <span className="hidden sm:inline">WhatsApp Us</span>
        </a>
      </div>
    </>
  );
}

export function Footer() {
  return (
    <footer className="border-t border-line bg-surface">
      <div className="mx-auto grid max-w-[1180px] gap-10 px-4 py-12 sm:px-6 md:grid-cols-2 lg:grid-cols-4">
        <div>
          <SiteLogo height={40} />
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-muted">
            Land surveyors in Pune. Survey by electronic total station and G.P.S. for building construction, roads, water supply and irrigation.
          </p>
          <ul className="mt-4 flex flex-wrap gap-2">
            {SITE.registrations.map((r) => (
              <li key={r} className="rounded-full border border-line px-3 py-1 text-xs font-medium text-ink">{r}</li>
            ))}
          </ul>
        </div>

        <nav aria-label="Quick links">
          <h2 className="text-sm font-semibold text-ink">Quick Links</h2>
          <ul className="mt-4 space-y-1 text-sm text-muted">
            {NAV.map((item) => (
              <li key={item.href}><a href={item.href} className="inline-flex min-h-9 items-center hover:text-primary">{item.label}</a></li>
            ))}
            <li><a href={AREAS_PATH} className="inline-flex min-h-9 items-center hover:text-primary">Service Areas</a></li>
            <li><a href={SITE.appLoginUrl} className="inline-flex min-h-9 items-center hover:text-primary">Employee Login</a></li>
          </ul>
        </nav>

        <nav aria-label="Services">
          <h2 className="text-sm font-semibold text-ink">Services</h2>
          <ul className="mt-4 space-y-1 text-sm text-muted">
            {SERVICES.map((s) => (
              <li key={s.slug}><a href={servicePath(s.slug)} className="inline-flex min-h-9 items-center hover:text-primary">{s.name}</a></li>
            ))}
          </ul>
        </nav>

        <div>
          <h2 className="text-sm font-semibold text-ink">Contact Details</h2>
          <address className="mt-4 space-y-3 text-sm not-italic text-muted">
            <p className="flex gap-2"><MapPin size={16} className="mt-0.5 shrink-0" aria-hidden="true" />{fullAddress()}</p>
            <p className="flex gap-2"><Phone size={16} className="mt-0.5 shrink-0" aria-hidden="true" /><a href={`tel:${SITE.phone.tel}`} className="hover:text-primary">{SITE.phone.display}</a></p>
            <p className="flex gap-2"><MessageCircle size={16} className="mt-0.5 shrink-0" aria-hidden="true" /><a href={whatsappUrl()} target="_blank" rel="noopener" className="hover:text-primary">WhatsApp</a></p>
            {SITE.email ? (
              <p className="flex gap-2"><Mail size={16} className="mt-0.5 shrink-0" aria-hidden="true" /><a href={`mailto:${SITE.email}`} className="hover:text-primary">{SITE.email}</a></p>
            ) : null}
          </address>
        </div>
      </div>

      <nav aria-label="Service areas" className="border-t border-line">
        <div className="mx-auto max-w-[1180px] px-4 py-5 sm:px-6">
          <h2 className="text-sm font-semibold text-ink">Service Areas</h2>
          <ul className="mt-2 flex flex-wrap gap-x-5 text-sm text-muted">
            {AREAS.map((a) => (
              <li key={a.slug}><a href={areaPath(a.slug)} className="inline-flex min-h-9 items-center hover:text-primary">{areaH1(a)}</a></li>
            ))}
          </ul>
        </div>
      </nav>

      <div className="border-t border-line">
        <div className="mx-auto flex max-w-[1180px] flex-col gap-2 px-4 py-5 pb-24 text-xs text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:pb-5">
          <p>© <span suppressHydrationWarning>{new Date().getFullYear()}</span> Moraya Land Surveyors. All rights reserved.</p>
          <p className="flex gap-4">
            <a href="/contact" className="hover:text-primary">Contact Us</a>
            <a href="/privacy" className="hover:text-primary">Privacy Policy</a>
            <a href="/terms" className="hover:text-primary">Terms of Service</a>
          </p>
        </div>
      </div>
    </footer>
  );
}
