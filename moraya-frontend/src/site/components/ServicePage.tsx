import { ArrowRight, Check, ChevronRight, MapPin, MessageCircle, Phone } from 'lucide-react';

import { blogPath } from '../content/blog';
import { guidesForService } from '../content/links';
import { findService, servicePath, type Service } from '../content/services';
import { SITE, whatsappUrl } from '../content/site';
import { AreaLinks } from './AreaPages';
import { BTN_OUTLINE, BTN_PRIMARY } from './Chrome';

const WRAP = 'mx-auto w-full max-w-[1180px] px-4 sm:px-6';
const H2 = 'text-[24px] font-bold leading-tight tracking-tight text-ink sm:text-[28px]';

const enquiryHref = (service: Service) => `/?service=${service.slug}#contact`;
const whatsappFor = (service: Service) =>
  whatsappUrl(`Hello Moraya Land Surveyors, I need ${service.name.toLowerCase()}.`);

function Breadcrumb({ service }: { service: Service }) {
  const link = 'inline-flex min-h-11 items-center hover:text-primary hover:underline';
  return (
    <nav aria-label="Breadcrumb">
      <ol className="flex flex-wrap items-center gap-x-1 text-sm text-muted">
        <li><a href="/" className={link}>Home</a></li>
        <li aria-hidden="true"><ChevronRight size={14} /></li>
        <li><a href="/#services" className={link}>Services</a></li>
        <li aria-hidden="true"><ChevronRight size={14} /></li>
        <li aria-current="page" className="font-medium text-ink">{service.name}</li>
      </ol>
    </nav>
  );
}

function QuoteCard({ service }: { service: Service }) {
  return (
    <aside aria-labelledby="quote-title" className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
      <div className="rounded-xl border border-line bg-surface p-6 shadow-card lg:sticky lg:top-24">
        <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-primary-soft text-primary">
          <service.icon size={22} aria-hidden="true" />
        </span>
        <h2 id="quote-title" className="mt-4 text-xl font-bold text-ink">Get a quote</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Tell us about your site. We will call you back and guide you to the right survey.
        </p>
        <div className="mt-5 grid gap-3">
          <a href={`tel:${SITE.phone.tel}`} className={BTN_PRIMARY}>
            <Phone size={16} aria-hidden="true" /> Call {SITE.phone.display}
          </a>
          <a href={whatsappFor(service)} target="_blank" rel="noopener" className={BTN_OUTLINE}>
            <MessageCircle size={16} aria-hidden="true" /> WhatsApp us
          </a>
          <a href={enquiryHref(service)} className={BTN_OUTLINE}>
            Send an enquiry <ArrowRight size={16} aria-hidden="true" />
          </a>
        </div>
        <p className="mt-5 flex items-start gap-2 text-xs leading-relaxed text-muted">
          <MapPin size={14} aria-hidden="true" className="mt-0.5 shrink-0" />
          Office in Shivane, Pune. We serve all India.
        </p>
      </div>
    </aside>
  );
}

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

function RelatedServices({ service }: { service: Service }) {
  const related = service.related
    .map((slug) => findService(slug))
    .filter((s): s is Service => !!s);
  return (
    <section aria-labelledby="related-title" className="bg-surface py-14 lg:py-20">
      <div className={WRAP}>
        <h2 id="related-title" className={H2}>Related survey services</h2>
        <ul className="mt-8 grid gap-4 md:grid-cols-3">
          {related.map(({ slug, name, short, icon: Icon }) => (
            <li key={slug} className="flex">
              <a href={servicePath(slug)} className="service-card group flex w-full flex-col rounded-xl border border-line bg-page p-5">
                <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-primary-soft text-primary"><Icon size={22} aria-hidden="true" /></span>
                <h3 className="mt-4 text-md font-semibold text-ink">{name}</h3>
                <p className="mt-1.5 flex-1 text-sm leading-relaxed text-muted">{short}</p>
                <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary">
                  Learn more <ArrowRight size={15} aria-hidden="true" className="transition-transform group-hover:translate-x-0.5" />
                </span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Guides({ service }: { service: Service }) {
  const guides = guidesForService(service.slug);
  if (!guides.length) return null;
  return (
    <section aria-labelledby="guides-title" className="py-14 lg:py-20">
      <div className={WRAP}>
        <h2 id="guides-title" className={H2}>Guides to read before you book</h2>
        <ul className="mt-8 grid gap-4 md:grid-cols-2">
          {guides.map((post) => (
            <li key={post.slug} className="flex">
              <a href={blogPath(post.slug)} className="service-card group flex w-full flex-col rounded-xl border border-line bg-surface p-5">
                <span className="text-xs font-semibold uppercase tracking-wider text-primary">{post.category}</span>
                <h3 className="mt-2 text-md font-semibold text-ink">{post.title}</h3>
                <p className="mt-1.5 flex-1 text-sm leading-relaxed text-muted">{post.excerpt}</p>
                <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary">
                  Read the guide <ArrowRight size={15} aria-hidden="true" className="transition-transform group-hover:translate-x-0.5" />
                </span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function CtaBand({ service }: { service: Service }) {
  return (
    <section aria-labelledby="cta-title" className="bg-[#d71f26] py-12 text-white">
      <div className={`${WRAP} flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between`}>
        <div>
          <h2 id="cta-title" className="text-[24px] font-bold leading-tight sm:text-[28px]">
            Need {service.name.toLowerCase()} in Pune?
          </h2>
          <p className="mt-2 max-w-xl text-sm text-white/90">
            Call or WhatsApp Moraya Land Surveyors, or send an enquiry. Tell us the survey type and the project location.
          </p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row">
          <a href={enquiryHref(service)} className="inline-flex min-h-11 items-center justify-center rounded-lg bg-white px-5 text-sm font-semibold text-[#b5171d] hover:bg-white/90">
            Send an enquiry
          </a>
          <a href={`tel:${SITE.phone.tel}`} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-white/70 px-5 text-sm font-semibold text-white hover:bg-white/10">
            <Phone size={16} aria-hidden="true" /> Call
          </a>
          <a href={whatsappFor(service)} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-white/70 px-5 text-sm font-semibold text-white hover:bg-white/10">
            <MessageCircle size={16} aria-hidden="true" /> WhatsApp
          </a>
        </div>
      </div>
    </section>
  );
}

/** One /services/<slug> page. All text comes from content/service-pages. */
export function ServicePage({ service }: { service: Service }) {
  return (
    <>
      <div className="bg-page pb-14 pt-3 lg:pb-20">
        <div className={`${WRAP} grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1fr)_340px]`}>
          <div>
            <Breadcrumb service={service} />
            <h1 className="mt-4 text-[32px] font-extrabold leading-[1.15] tracking-tight text-ink text-balance sm:text-4xl lg:text-[40px]">
              {service.h1}
            </h1>
            {service.intro.map((paragraph) => (
              <p key={paragraph} className="mt-5 text-base leading-relaxed text-muted sm:text-lg">{paragraph}</p>
            ))}
          </div>

          <QuoteCard service={service} />

          <div className="space-y-14">
            <section aria-labelledby="get-title">
              <h2 id="get-title" className={H2}>What you get</h2>
              <CheckList items={service.whatYouGet} />
            </section>

            <section aria-labelledby="when-title">
              <h2 id="when-title" className={H2}>When you need it</h2>
              <CheckList items={service.whenYouNeedIt} />
            </section>

            <section aria-labelledby="process-title">
              <h2 id="process-title" className={H2}>Our process</h2>
              <ol className="mt-6 grid gap-4 sm:grid-cols-2">
                {service.process.map((step, i) => (
                  <li key={step.title} className="rounded-xl border border-line bg-surface p-5">
                    <span aria-hidden="true" className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-sm font-bold text-white">{i + 1}</span>
                    <h3 className="mt-3 text-md font-semibold text-ink">{step.title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-muted">{step.text}</p>
                  </li>
                ))}
              </ol>
            </section>

            <section aria-labelledby="faq-title">
              <h2 id="faq-title" className={H2}>Questions about {service.name.toLowerCase()}</h2>
              <div className="mt-6 grid gap-3">
                {service.faqs.map((item) => (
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
          </div>
        </div>
      </div>

      <RelatedServices service={service} />
      <Guides service={service} />
      <AreaLinks id="service-areas-title" title={`${service.name} across Pune and nearby areas`} />
      <CtaBand service={service} />
    </>
  );
}

