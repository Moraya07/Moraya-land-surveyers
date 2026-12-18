import { useRef, useState } from 'react';
import { ArrowRight, MapPin, MessageCircle, Phone, Play, ShieldCheck, Satellite } from 'lucide-react';

import { ABOUT, EQUIPMENT, FAQS, HERO, VIDEO, WHY } from '../content/copy';
import { PROJECTS } from '../content/projects';
import { SERVICES, servicePath } from '../content/services';
import { SITE, whatsappUrl } from '../content/site';
import { BTN_PRIMARY } from './Chrome';

function SectionHead({ label, title, id, center = true }: { label: string; title: string; id: string; center?: boolean }) {
  return (
    <div className={center ? 'mx-auto max-w-2xl text-center' : ''}>
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">{label}</p>
      <h2 id={id} className="mt-3 text-[28px] font-bold leading-tight tracking-tight text-ink sm:text-[34px] lg:text-[40px]">
        {title}
      </h2>
    </div>
  );
}

const WRAP = 'mx-auto w-full max-w-[1180px] px-4 sm:px-6';

/* ---------- HERO (always dark) ---------- */
export function Hero() {
  return (
    <section aria-labelledby="hero-title" className="hero-bg relative overflow-hidden bg-[#0c0c0c] text-white">
      <div className={`${WRAP} relative grid min-h-[calc(100svh-6.5rem)] items-center gap-10 py-12 lg:grid-cols-[1.4fr_1fr] lg:gap-14 lg:py-16`}>
        <div>
          <p className="inline-flex max-w-full items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-white">
            <MapPin size={14} aria-hidden="true" className="shrink-0 text-brand-light" />
            {HERO.badge}
          </p>

          <h1 id="hero-title" className="mt-5 text-[34px] font-extrabold leading-[1.1] tracking-tight text-balance sm:text-5xl lg:text-[44px] xl:text-[52px]">
            <span className="block">{HERO.line1}</span>
            <span className="block text-brand-light">{HERO.line2}</span>
          </h1>

          <p className="mt-5 max-w-xl text-base leading-relaxed text-white/80 sm:text-lg">{HERO.text}</p>

          <div className="mt-8 flex flex-col items-stretch gap-3 sm:flex-row sm:items-center">
            <a href="#contact" className={`${BTN_PRIMARY} !min-h-12 !px-6`}>Get a Quote</a>
            <a href={PROJECTS.length ? '#projects' : '#services'} className="inline-flex min-h-12 items-center justify-center rounded-lg border border-white/40 px-6 text-sm font-semibold text-white hover:bg-white/10">
              {PROJECTS.length ? 'View Our Work' : 'View Our Services'}
            </a>
            <a href={whatsappUrl()} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center justify-center text-sm font-medium text-white/80 underline-offset-4 hover:text-white hover:underline">
              or WhatsApp us
            </a>
          </div>

          <hr className="my-8 border-white/15" />

          <dl className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4">
            {SITE.stats.map((s) => (
              <div key={s.label}>
                <dt className="sr-only">{s.label}</dt>
                <dd className="text-[28px] font-extrabold leading-none text-brand-light sm:text-3xl">{s.value}</dd>
                <dd className="mt-1.5 text-xs font-semibold uppercase tracking-widest text-white/70">{s.label}</dd>
              </div>
            ))}
          </dl>

          <p aria-hidden="true" className="scroll-hint mt-8 hidden text-[10px] font-semibold uppercase tracking-[0.3em] text-white/50 lg:flex">
            Scroll
            <span className="scroll-hint-line" />
          </p>
        </div>

        <div className="relative mx-auto w-full max-w-[420px]">
          <div aria-hidden="true" className="absolute -inset-6 rounded-[32px] bg-brand/30 blur-3xl" />
          <div className="relative aspect-[4/3] overflow-hidden rounded-2xl border border-white/10 lg:aspect-[9/14]">
            <img
              src={HERO.image}
              alt={HERO.imageAlt}
              width={640}
              height={1138}
              sizes="(min-width:1024px) 420px, 100vw"
              className="h-full w-full object-cover"
              {...{ fetchpriority: 'high' }}
            />
            <p className="absolute bottom-3 left-3 rounded-full bg-black/60 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur">
              {HERO.chip}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------- ABOUT ---------- */
const ABOUT_ROWS = [
  { icon: Satellite, text: 'Total station and DGPS survey' },
  { icon: ShieldCheck, text: 'Udyam registered, Shop Act licence' },
  { icon: MapPin, text: 'Serving Pune and all India' },
] as const;

export function About() {
  return (
    <section id="about" aria-labelledby="about-title" className="scroll-mt-20 bg-page py-16 lg:py-24">
      <div className={`${WRAP} grid items-center gap-12 lg:grid-cols-2 lg:gap-16`}>
        <div className="relative mx-auto w-full max-w-[440px] lg:mx-0">
          <div aria-hidden="true" className="absolute -left-3 -top-3 h-full w-full rounded-br-3xl rounded-tl-[64px] rounded-bl-lg rounded-tr-lg border-2 border-primary/60" />
          <img
            src={ABOUT.image}
            alt={ABOUT.imageAlt}
            width={640}
            height={1138}
            loading="lazy"
            decoding="async"
            className="relative aspect-[4/5] w-full rounded-tl-[64px] rounded-bl-lg rounded-br-lg rounded-tr-lg object-cover"
          />
          <p className="absolute -bottom-4 right-4 rounded-xl bg-primary px-4 py-3 text-xs font-extrabold tracking-wide text-white shadow-pop">
            {ABOUT.badge}
          </p>
        </div>

        <div>
          <SectionHead label={ABOUT.label} title={ABOUT.title} id="about-title" center={false} />
          <p className="mt-5 text-base leading-relaxed text-muted">{ABOUT.p1}</p>
          <p className="mt-4 text-base leading-relaxed text-muted">{ABOUT.p2}</p>
          <ul className="mt-6 space-y-3">
            {ABOUT_ROWS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-sm font-medium text-ink">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary"><Icon size={20} aria-hidden="true" /></span>
                {text}
              </li>
            ))}
          </ul>
          <ul className="mt-6 flex flex-wrap gap-2">
            {ABOUT.chips.map((c) => (
              <li key={c} className="rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink">{c}</li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

/* ---------- SERVICES ---------- */
export function Services() {
  return (
    <section id="services" aria-labelledby="services-title" className="scroll-mt-20 bg-surface py-16 lg:py-24">
      <div className={WRAP}>
        <SectionHead label="OUR SERVICES" title="Survey Services for Every Project" id="services-title" />
        <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {SERVICES.map(({ slug, name, short, icon: Icon }) => (
            <li key={slug} className="flex">
              <a
                href={servicePath(slug)}
                className="service-card group flex w-full flex-col rounded-xl border border-line bg-page p-5"
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-primary-soft text-primary"><Icon size={22} aria-hidden="true" /></span>
                <h3 className="mt-4 text-md font-semibold text-ink">{name}</h3>
                <p className="mt-1.5 flex-1 text-sm leading-relaxed text-muted">{short}</p>
                <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary">
                  Learn more <ArrowRight size={15} aria-hidden="true" className="transition-transform group-hover:translate-x-0.5" />
                </span>
              </a>
            </li>
          ))}
          <li className="flex flex-col justify-center rounded-xl bg-brand p-6 text-white sm:col-span-2">
            <h3 className="text-xl font-bold">Need a different survey?</h3>
            <p className="mt-2 text-sm text-white/90">Tell us about your site. We will guide you to the right survey.</p>
            <div className="mt-5 flex flex-col gap-3 sm:flex-row">
              <a href={`tel:${SITE.phone.tel}`} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-white px-5 text-sm font-semibold text-brand-dark hover:bg-white/90">
                <Phone size={16} aria-hidden="true" /> Call
              </a>
              <a href={whatsappUrl()} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-white/70 px-5 text-sm font-semibold text-white hover:bg-white/10">
                <MessageCircle size={16} aria-hidden="true" /> WhatsApp
              </a>
            </div>
          </li>
        </ul>
      </div>
    </section>
  );
}

/* ---------- WHY CHOOSE US ---------- */
export function WhyUs() {
  return (
    <section aria-labelledby="why-title" className="bg-page py-16 lg:py-24">
      <div className={WRAP}>
        <SectionHead label="THE MORAYA ADVANTAGE" title="Why Choose Us" id="why-title" />
        <ul className="mx-auto mt-12 grid max-w-4xl gap-4 md:grid-cols-2">
          {WHY.map((item, i) => (
            <li key={item.title} className="relative overflow-hidden rounded-xl border border-line bg-surface p-6 shadow-card">
              <span aria-hidden="true" className="absolute right-4 top-2 select-none text-5xl font-extrabold text-ink/[0.06]">{String(i + 1).padStart(2, '0')}</span>
              <h3 className="relative max-w-[80%] text-md font-semibold text-ink">{item.title}</h3>
              <p className="relative mt-2 max-w-[85%] text-sm leading-relaxed text-muted">{item.text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* ---------- VIDEO ---------- */
export function VideoSection() {
  const ref = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);

  if (!VIDEO.src) return null;

  function play() {
    const video = ref.current;
    if (!video) return;
    // Phones get the small file. (The <source media> attribute is ignored by browsers.)
    if (window.matchMedia('(max-width: 640px)').matches && !video.dataset.swapped) {
      video.dataset.swapped = '1';
      video.src = VIDEO.srcMobile;
      video.load();
    }
    setStarted(true);
    void video.play();
  }

  return (
    <section aria-labelledby="video-title" className="hero-bg bg-[#0c0c0c] text-white py-16 lg:py-24">
      <div className={`${WRAP} grid items-center gap-10 lg:grid-cols-2 lg:gap-16`}>
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-light">SEE OUR WORK</p>
          <h2 id="video-title" className="mt-3 text-[28px] font-bold leading-tight tracking-tight sm:text-[34px] lg:text-[40px]">Watch Us in Action</h2>
          <p className="mt-4 max-w-md text-base leading-relaxed text-white/80">{VIDEO.description}</p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <a href="#contact" className={BTN_PRIMARY}>Get a Quote</a>
            <a href={whatsappUrl()} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-white/40 px-5 text-sm font-semibold text-white hover:bg-white/10">
              <MessageCircle size={16} aria-hidden="true" /> WhatsApp
            </a>
          </div>
        </div>

        <div className="relative mx-auto w-full max-w-[340px] overflow-hidden rounded-3xl border border-white/15 shadow-[0_24px_60px_rgba(0,0,0,0.5)]">
          <video
            ref={ref}
            controls
            playsInline
            preload="none"
            poster={VIDEO.poster}
            width={576}
            height={1024}
            aria-label={VIDEO.title}
            className="block aspect-[9/16] w-full bg-black object-cover"
          >
            <source src={VIDEO.src} type="video/mp4" />
          </video>
          {!started ? (
            <button
              type="button"
              onClick={play}
              aria-label="Play video"
              className="absolute inset-0 flex items-center justify-center bg-black/20"
            >
              <span className="flex h-16 w-16 items-center justify-center rounded-full bg-primary text-white shadow-pop"><Play size={28} aria-hidden="true" className="ml-1" fill="currentColor" /></span>
            </button>
          ) : null}
        </div>
      </div>
    </section>
  );
}

/* ---------- EQUIPMENT ---------- */
export function Equipment() {
  return (
    <section id="equipment" aria-labelledby="equipment-title" className="scroll-mt-20 bg-surface py-16 lg:py-24">
      <div className={WRAP}>
        <SectionHead label="OUR TOOLS" title="Equipment We Use" id="equipment-title" />
        <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {EQUIPMENT.map(({ name, line, icon: Icon, image, alt }) => (
            <li key={name} className="overflow-hidden rounded-xl border border-line bg-page">
              <div className="flex aspect-[4/3] items-center justify-center bg-white">
                {image ? (
                  <img src={image} alt={alt ?? name} width={480} height={853} loading="lazy" decoding="async" className="h-full w-full object-contain" />
                ) : (
                  <span className="flex h-20 w-20 items-center justify-center rounded-2xl bg-brand/10 text-brand"><Icon size={40} aria-hidden="true" /></span>
                )}
              </div>
              <div className="p-5">
                <h3 className="text-md font-semibold text-ink">{name}</h3>
                <p className="mt-1 text-sm text-muted">{line}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* ---------- FAQ (native <details>, works without JavaScript) ---------- */
export function Faq() {
  return (
    <section id="faq" aria-labelledby="faq-title" className="scroll-mt-20 bg-page py-16 lg:py-24">
      <div className={WRAP}>
        <SectionHead label="COMMON QUESTIONS" title="Frequently Asked Questions" id="faq-title" />
        <div className="mx-auto mt-12 grid max-w-5xl items-start gap-3 md:grid-cols-2">
          {FAQS.map((item) => (
            <details key={item.q} className="faq group rounded-xl border border-line bg-surface">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 px-5 py-3 text-sm font-semibold text-ink">
                {item.q}
                <span aria-hidden="true" className="faq-icon shrink-0 text-2xl font-light leading-none text-primary">+</span>
              </summary>
              <p className="px-5 pb-5 text-sm leading-relaxed text-muted">{item.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

