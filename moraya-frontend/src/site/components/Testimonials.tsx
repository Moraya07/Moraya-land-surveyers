import { Quote, Star } from 'lucide-react';

import { TESTIMONIALS, type Testimonial } from '../content/testimonials';
import { SITE } from '../content/site';
import { BTN_OUTLINE } from './Chrome';

const WRAP = 'mx-auto w-full max-w-[1180px] px-4 sm:px-6';

export function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');
}

function Stars({ rating }: { rating: number }) {
  return (
    <p className="flex gap-0.5 text-[#f5a623]">
      <span className="sr-only">Rated {rating} out of 5</span>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} size={16} aria-hidden="true" fill={n <= rating ? 'currentColor' : 'none'} className={n <= rating ? '' : 'text-line'} />
      ))}
    </p>
  );
}

function Card({ item }: { item: Testimonial }) {
  const who = item.company ? `${item.role}, ${item.company}` : item.role;
  return (
    <li className="relative w-full rounded-xl border border-line bg-surface p-6 shadow-card sm:w-[calc(50%-0.625rem)] lg:w-[calc(33.333%-0.84rem)]">
      <Quote size={36} aria-hidden="true" className="absolute right-4 top-4 text-ink/10" />
      <figure className="flex h-full flex-col">
        {item.rating ? <Stars rating={item.rating} /> : null}
        <blockquote className={`flex-1 text-base italic leading-relaxed text-ink ${item.rating ? 'mt-3' : ''}`}>
          {item.quote}
        </blockquote>
        <figcaption className="mt-5 flex items-center gap-3">
          <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary-soft text-sm font-bold text-primary">
            {initials(item.name)}
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-semibold text-ink">{item.name}</span>
            <span className="block text-xs text-muted">{who}</span>
          </span>
        </figcaption>
      </figure>
    </li>
  );
}

/**
 * Real client quotes, in the prerendered HTML. Left out while there are none.
 * Plain visible text only: no Review or AggregateRating schema on your own site.
 */
export function Testimonials() {
  if (TESTIMONIALS.length === 0) return null;
  const reviewsUrl: string = SITE.googleReviewsUrl;

  return (
    <section id="testimonials" aria-labelledby="testimonials-title" className="scroll-mt-20 bg-surface py-16 lg:py-24">
      <div className={WRAP}>
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">CLIENT FEEDBACK</p>
          <h2 id="testimonials-title" className="mt-3 text-[28px] font-bold leading-tight tracking-tight text-ink sm:text-[34px] lg:text-[40px]">
            What Clients Say About Us
          </h2>
        </div>

        {/* Flex with centred wrapping: 1, 2, 3, 4 or 6 cards never leave a broken row. */}
        <ul className="mt-12 flex flex-wrap justify-center gap-5">
          {TESTIMONIALS.map((t) => <Card key={`${t.name}-${t.date}`} item={t} />)}
        </ul>

        {reviewsUrl ? (
          <p className="mt-10 text-center">
            <a href={reviewsUrl} target="_blank" rel="noopener" className={BTN_OUTLINE}>
              <Star size={16} aria-hidden="true" className="text-[#f5a623]" fill="currentColor" />
              See all Google reviews
            </a>
          </p>
        ) : null}
      </div>
    </section>
  );
}
