import { ArrowRight, Check, MapPin, MessageCircle, Phone } from 'lucide-react';

import {
  AREAS,
  AREAS_INDEX,
  AREAS_PATH,
  AREA_BLURBS,
  AREA_PROCESS,
  areaH1,
  areaPath,
  findArea,
  type Area,
} from '../content/areas';
import { SERVICES, findService, servicePath } from '../content/services';
import { SITE, whatsappUrl } from '../content/site';
import { Breadcrumbs } from './Breadcrumbs';
import { BTN_OUTLINE, BTN_PRIMARY } from './Chrome';

const WRAP = 'mx-auto w-full max-w-[1180px] px-4 sm:px-6';
const H1 = 'mt-4 text-[32px] font-extrabold leading-[1.15] tracking-tight text-ink text-balance sm:text-4xl lg:text-[40px]';
const H2 = 'text-[24px] font-bold leading-tight tracking-tight text-ink sm:text-[28px]';
const CHIP =
  'inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-surface px-4 text-sm font-medium text-ink transition-colors hover:border-primary hover:text-primary';

const whatsappFor = (place: string) => whatsappUrl(`Hello Moraya Land Surveyors, I need a land survey in ${place}.`);

function CheckList({ items }: { items: readonly string[] }) {
  return (
    <ul className="mt-5 grid gap-3">
      {items.map((item) => (
        <li key={item} className="flex gap-3 text-base leading-relaxed text-muted">
          <span className="mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary">
            <Check size={13} aria-hidden="true" strokeWidth={3} />
          </span>
          {item}
        </li>
      ))}
    </ul>
  );
}

function ContactCard({ place }: { place: string }) {
  return (
    <aside aria-labelledby="area-quote-title" className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
      <div className="rounded-xl border border-line bg-surface p-6 shadow-card lg:sticky lg:top-24">
        <h2 id="area-quote-title" className="text-xl font-bold text-ink">Talk to a surveyor</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Tell us your site and the survey you need. We will call you back and guide you.
        </p>
        <div className="mt-5 grid gap-3">
          <a href={`tel:${SITE.phone.tel}`} className={BTN_PRIMARY}>
            <Phone size={16} aria-hidden="true" /> Call {SITE.phone.display}
          </a>
          <a href={whatsappFor(place)} target="_blank" rel="noopener" className={BTN_OUTLINE}>
            <MessageCircle size={16} aria-hidden="true" /> WhatsApp us
          </a>
          <a href="/#contact" className={BTN_OUTLINE}>
            Send an enquiry <ArrowRight size={16} aria-hidden="true" />
          </a>
        </div>
        <p className="mt-5 flex items-start gap-2 text-xs leading-relaxed text-muted">
          <MapPin size={14} aria-hidden="true" className="mt-0.5 shrink-0" />
          Our office is in Shivane, Pune. We travel to your site. We serve all India.
        </p>
      </div>
    </aside>
  );
}

function CtaBand({ title }: { title: string }) {
  return (
    <section aria-labelledby="area-cta-title" className="bg-[#d71f26] py-12 text-white">
      <div className={`${WRAP} flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between`}>
        <div>
          <h2 id="area-cta-title" className="text-[24px] font-bold leading-tight sm:text-[28px]">{title}</h2>
          <p className="mt-2 max-w-xl text-sm text-white/90">
            Call or WhatsApp Moraya Land Surveyors, or send an enquiry. Tell us the survey type and the project location.
          </p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row">
          <a href="/#contact" className="inline-flex min-h-11 items-center justify-center rounded-lg bg-white px-5 text-sm font-semibold text-[#b5171d] hover:bg-white/90">
            Send an enquiry
          </a>
          <a href={`tel:${SITE.phone.tel}`} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-white/70 px-5 text-sm font-semibold text-white hover:bg-white/10">
            <Phone size={16} aria-hidden="true" /> Call
          </a>
          <a href={whatsappUrl()} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-white/70 px-5 text-sm font-semibold text-white hover:bg-white/10">
            <MessageCircle size={16} aria-hidden="true" /> WhatsApp
          </a>
        </div>
      </div>
    </section>
  );
}

/** Row of links to every service area. Used on the home page and on service pages. */
export function AreaLinks({ title, id, heading = 'h2' }: { title: string; id: string; heading?: 'h2' | 'h3' }) {
  const Heading = heading;
  return (
    <section aria-labelledby={id} className="py-12 lg:py-16">
      <div className={WRAP}>
        <Heading id={id} className={heading === 'h2' ? H2 : 'text-xl font-bold text-ink'}>{title}</Heading>
        <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted">
          Our office is in Shivane, Pune. {AREAS_INDEX.allIndia}
        </p>
        <ul className="mt-6 flex flex-wrap gap-3">
          {AREAS.map((a) => (
            <li key={a.slug}>
              <a href={areaPath(a.slug)} className={CHIP}>
                <MapPin size={14} aria-hidden="true" className="text-primary" />
                {areaH1(a)}
              </a>
            </li>
          ))}
        </ul>
        <p className="mt-5 text-sm">
          <a href={AREAS_PATH} className="inline-flex min-h-11 items-center gap-1 font-semibold text-primary hover:underline">
            All service areas <ArrowRight size={15} aria-hidden="true" />
          </a>
        </p>
      </div>
    </section>
  );
}

/** One /service-areas/<slug> page. All text comes from content/areas.ts. */
export function AreaPage({ area }: { area: Area }) {
  const nearby = area.nearby.map((slug) => findArea(slug)).filter((a): a is Area => !!a);

  return (
    <>
      <div className="bg-page pb-14 pt-3 lg:pb-20">
        <div className={`${WRAP} grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1fr)_340px]`}>
          <div>
            <Breadcrumbs
              items={[
                { name: 'Home', href: '/' },
                { name: 'Service Areas', href: AREAS_PATH },
                { name: areaH1(area) },
              ]}
            />
            <h1 className={H1}>{areaH1(area)}</h1>
            {area.intro.map((p) => (
              <p key={p} className="mt-5 text-base leading-relaxed text-muted sm:text-lg">{p}</p>
            ))}
          </div>

          <ContactCard place={area.name} />

          <div className="space-y-14">
            <section aria-labelledby="land-title">
              <h2 id="land-title" className={H2}>Land and sites in {area.name}</h2>
              {area.land.map((p) => (
                <p key={p} className="mt-4 text-base leading-relaxed text-muted">{p}</p>
              ))}
            </section>

            <section aria-labelledby="jobs-title">
              <h2 id="jobs-title" className={H2}>Typical survey jobs in {area.name}</h2>
              <CheckList items={area.typicalJobs} />
            </section>

            <section aria-labelledby="services-title">
              <h2 id="services-title" className={H2}>Services people ask for in {area.name}</h2>
              <ul className="mt-6 grid gap-4 sm:grid-cols-2">
                {area.services.map(({ slug, why }) => {
                  const service = findService(slug);
                  if (!service) return null;
                  const Icon = service.icon;
                  return (
                    <li key={slug} className="flex">
                      <a href={servicePath(slug)} className="service-card group flex w-full flex-col rounded-xl border border-line bg-surface p-5">
                        <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-primary-soft text-primary">
                          <Icon size={22} aria-hidden="true" />
                        </span>
                        <h3 className="mt-4 text-md font-semibold text-ink">{service.name}</h3>
                        <p className="mt-1.5 flex-1 text-sm leading-relaxed text-muted">{why}</p>
                        <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary">
                          Learn more <ArrowRight size={15} aria-hidden="true" className="transition-transform group-hover:translate-x-0.5" />
                        </span>
                      </a>
                    </li>
                  );
                })}
              </ul>
            </section>

            <section aria-labelledby="process-title">
              <h2 id="process-title" className={H2}>How a survey in {area.name} works</h2>
              <ol className="mt-6 grid gap-4 sm:grid-cols-2">
                {AREA_PROCESS.map((step, i) => (
                  <li key={step.title} className="rounded-xl border border-line bg-surface p-5">
                    <span aria-hidden="true" className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-sm font-bold text-white">{i + 1}</span>
                    <h3 className="mt-3 text-md font-semibold text-ink">{step.title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-muted">{step.text}</p>
                  </li>
                ))}
              </ol>
            </section>

            <section aria-labelledby="ready-title">
              <h2 id="ready-title" className={H2}>Keep these ready</h2>
              <CheckList items={area.keepReady} />
            </section>

            <section aria-labelledby="faq-title">
              <h2 id="faq-title" className={H2}>Questions about survey in {area.name}</h2>
              <div className="mt-6 grid gap-3">
                {area.faqs.map((item) => (
                  <details key={item.q} className="faq group rounded-xl border border-line bg-surface">
                    <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 px-5 py-3 text-sm font-semibold text-ink">
                      {item.q}
                      <span aria-hidden="true" className="faq-icon shrink-0 text-2xl font-light leading-none text-primary">+</span>
                    </summary>
                    <p className="px-5 pb-5 text-sm leading-relaxed text-muted">{item.a}</p>
                  </details>
                ))}
              </div>
            </section>

            <section aria-labelledby="nearby-title">
              <h2 id="nearby-title" className={H2}>Nearby areas</h2>
              <ul className="mt-5 flex flex-wrap gap-3">
                {nearby.map((a) => (
                  <li key={a.slug}><a href={areaPath(a.slug)} className={CHIP}>{areaH1(a)}</a></li>
                ))}
                <li><a href={AREAS_PATH} className={CHIP}>All service areas</a></li>
              </ul>
            </section>
          </div>
        </div>
      </div>

      <CtaBand title={`Need a land surveyor in ${area.name}?`} />
    </>
  );
}

/** The /service-areas index page. */
export function AreasIndexPage() {
  return (
    <>
      <div className="bg-page pb-14 pt-3 lg:pb-20">
        <div className={WRAP}>
          <Breadcrumbs items={[{ name: 'Home', href: '/' }, { name: 'Service Areas' }]} />
          <h1 className={H1}>{AREAS_INDEX.h1}</h1>
          <p className="mt-5 max-w-3xl rounded-xl border border-line border-l-4 border-l-primary bg-primary-soft p-5 text-lg font-semibold text-ink">
            {AREAS_INDEX.allIndia}
          </p>
          {AREAS_INDEX.intro.map((p) => (
            <p key={p} className="mt-5 max-w-3xl text-base leading-relaxed text-muted sm:text-lg">{p}</p>
          ))}

          <section aria-labelledby="areas-title" className="mt-12">
            <h2 id="areas-title" className={H2}>Areas around Pune</h2>
            <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {AREAS.map((a) => (
                <li key={a.slug} className="flex">
                  <a href={areaPath(a.slug)} className="service-card group flex w-full flex-col rounded-xl border border-line bg-surface p-5">
                    <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-primary-soft text-primary">
                      <MapPin size={22} aria-hidden="true" />
                    </span>
                    <h3 className="mt-4 text-md font-semibold text-ink">{areaH1(a)}</h3>
                    <p className="mt-1.5 flex-1 text-sm leading-relaxed text-muted">{AREA_BLURBS[a.slug]}</p>
                    <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary">
                      See this area <ArrowRight size={15} aria-hidden="true" className="transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="other-title" className="mt-14 max-w-3xl">
            <h2 id="other-title" className={H2}>{AREAS_INDEX.otherCitiesTitle}</h2>
            <p className="mt-4 text-base leading-relaxed text-muted">{AREAS_INDEX.otherCities}</p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <a href={`tel:${SITE.phone.tel}`} className={BTN_PRIMARY}>
                <Phone size={16} aria-hidden="true" /> Call {SITE.phone.display}
              </a>
              <a href={whatsappUrl('Hello Moraya Land Surveyors, I need a land survey in my city.')} target="_blank" rel="noopener" className={BTN_OUTLINE}>
                <MessageCircle size={16} aria-hidden="true" /> WhatsApp us
              </a>
            </div>
          </section>

          <section aria-labelledby="what-title" className="mt-14">
            <h2 id="what-title" className={H2}>What we survey</h2>
            <ul className="mt-5 flex flex-wrap gap-3">
              {SERVICES.map((s) => (
                <li key={s.slug}><a href={servicePath(s.slug)} className={CHIP}>{s.name}</a></li>
              ))}
            </ul>
          </section>
        </div>
      </div>

      <CtaBand title="Need a land surveyor near you?" />
    </>
  );
}
