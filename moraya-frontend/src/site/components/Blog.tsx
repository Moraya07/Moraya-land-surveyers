import { Fragment, type ReactNode } from 'react';
import { ArrowRight, BookOpen, Calendar, ChevronRight, Clock, Phone, MessageCircle } from 'lucide-react';

import {
  AUTHOR,
  BLOG_POSTS,
  BLOG_PATH,
  blogPath,
  formatDate,
  headingId,
  readingMinutes,
  tableOfContents,
  type BlogBlock,
  type BlogPost,
} from '../content/blog';
import { findService, servicePath } from '../content/services';
import { SITE, whatsappUrl } from '../content/site';
import { BTN_OUTLINE } from './Chrome';

const WRAP = 'mx-auto w-full max-w-[1180px] px-4 sm:px-6';
const H2 = 'text-[24px] font-bold leading-tight tracking-tight text-ink sm:text-[28px]';
const LINK = 'font-medium text-primary underline underline-offset-2 hover:text-primary-hover';

/** How many newest articles the home page shows. */
const HOME_COUNT = 3;

/* ---------- text with [anchor](/path) links ---------- */
const LINK_PATTERN = /\[([^\]]+)\]\((\/[^)]*)\)/g;

function Inline({ text, linkClass = LINK }: { text: string; linkClass?: string }): ReactNode {
  const parts: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(LINK_PATTERN)) {
    const start = match.index ?? 0;
    if (start > last) parts.push(text.slice(last, start));
    parts.push(
      <a key={start} href={match[2]} className={linkClass}>
        {match[1]}
      </a>,
    );
    last = start + match[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts.map((part, i) => <Fragment key={i}>{part}</Fragment>);
}

function Block({ block }: { block: BlogBlock }) {
  switch (block.type) {
    case 'h2':
      return (
        <h2 id={headingId(block.text)} className={`${H2} mt-12 scroll-mt-24`}>
          {block.text}
        </h2>
      );
    case 'h3':
      return (
        <h3 id={headingId(block.text)} className="mt-8 scroll-mt-24 text-xl font-semibold text-ink">
          {block.text}
        </h3>
      );
    case 'p':
      return (
        <p className="mt-4 text-base leading-[1.75] text-muted sm:text-lg sm:leading-[1.75]">
          <Inline text={block.text} />
        </p>
      );
    case 'ul':
    case 'ol': {
      const Tag = block.type;
      return (
        <Tag className={`mt-4 space-y-2.5 pl-6 text-base leading-[1.7] text-muted sm:text-lg ${block.type === 'ul' ? 'list-disc' : 'list-decimal'} marker:font-semibold marker:text-primary`}>
          {block.items.map((item) => (
            <li key={item} className="pl-1">
              <Inline text={item} />
            </li>
          ))}
        </Tag>
      );
    }
    case 'callout':
      return (
        <aside className="mt-8 rounded-xl border border-line border-l-4 border-l-primary bg-primary-soft p-5">
          <p className="text-sm font-bold uppercase tracking-wider text-primary">{block.title}</p>
          <p className="mt-2 text-base leading-relaxed text-ink">
            <Inline text={block.text} />
          </p>
        </aside>
      );
  }
}

/* ---------- cards ---------- */
function PostMeta({ post }: { post: BlogPost }) {
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
      <span className="inline-flex items-center gap-1.5">
        <Calendar size={13} aria-hidden="true" />
        <time dateTime={post.date}>{formatDate(post.date)}</time>
      </span>
      <span className="inline-flex items-center gap-1.5">
        <Clock size={13} aria-hidden="true" />
        {readingMinutes(post)} min read
      </span>
    </p>
  );
}

/** The real image when the post has one, otherwise a brand-colour tile with the service icon. */
function PostPicture({ post }: { post: BlogPost }) {
  if (post.image) {
    return (
      <img
        src={post.image.src}
        alt={post.image.alt}
        width={1200}
        height={675}
        loading="lazy"
        decoding="async"
        className="aspect-[16/9] w-full object-cover"
      />
    );
  }
  const Icon = findService(post.relatedServices[0] ?? '')?.icon ?? BookOpen;
  return (
    <div aria-hidden="true" className="flex aspect-[16/9] w-full items-center justify-center bg-[#d71f26]">
      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white/15 text-white">
        <Icon size={32} />
      </span>
    </div>
  );
}

function PostCard({ post, level }: { post: BlogPost; level: 'h2' | 'h3' }) {
  const Heading = level;
  return (
    <li className="flex">
      <a
        href={blogPath(post.slug)}
        className="post-card group flex w-full flex-col overflow-hidden rounded-xl border border-line bg-surface"
      >
        <PostPicture post={post} />
        <div className="flex flex-1 flex-col p-5">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">{post.category}</p>
          <Heading className="mt-2 text-lg font-semibold leading-snug text-ink">{post.title}</Heading>
          <p className="mt-2 flex-1 text-sm leading-relaxed text-muted">{post.excerpt}</p>
          <div className="mt-4 flex items-center justify-between gap-3">
            <PostMeta post={post} />
          </div>
          <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary">
            Read article <ArrowRight size={15} aria-hidden="true" className="transition-transform group-hover:translate-x-0.5" />
          </span>
        </div>
      </a>
    </li>
  );
}

/* ---------- home page section ---------- */
export function BlogSection() {
  const posts = BLOG_POSTS.slice(0, HOME_COUNT);
  if (posts.length === 0) return null;

  return (
    <section id="blog" aria-labelledby="blog-title" className="scroll-mt-20 bg-page py-16 lg:py-24">
      <div className={WRAP}>
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">INSIGHTS AND GUIDES</p>
          <h2 id="blog-title" className="mt-3 text-[28px] font-bold leading-tight tracking-tight text-ink sm:text-[34px] lg:text-[40px]">
            Latest From Our Blog
          </h2>
        </div>

        <ul className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {posts.map((post) => (
            <PostCard key={post.slug} post={post} level="h3" />
          ))}
        </ul>

        <p className="mt-10 text-center">
          <a href={BLOG_PATH} className={BTN_OUTLINE}>
            View all articles <ArrowRight size={16} aria-hidden="true" />
          </a>
        </p>
      </div>
    </section>
  );
}

/* ---------- shared bits for the two blog pages ---------- */
function Breadcrumb({ current }: { current: string }) {
  const link = 'inline-flex min-h-11 items-center hover:text-primary hover:underline';
  return (
    <nav aria-label="Breadcrumb">
      <ol className="flex flex-wrap items-center gap-x-1 text-sm text-muted">
        <li><a href="/" className={link}>Home</a></li>
        <li aria-hidden="true"><ChevronRight size={14} /></li>
        {current === 'Blog' ? (
          <li aria-current="page" className="font-medium text-ink">Blog</li>
        ) : (
          <>
            <li><a href={BLOG_PATH} className={link}>Blog</a></li>
            <li aria-hidden="true"><ChevronRight size={14} /></li>
            <li aria-current="page" className="min-w-0 max-w-[16rem] truncate font-medium text-ink sm:max-w-md">{current}</li>
          </>
        )}
      </ol>
    </nav>
  );
}

function CtaBand({ title, text }: { title: string; text: string }) {
  const white = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-white/70 px-5 text-sm font-semibold text-white hover:bg-white/10';
  return (
    <section aria-labelledby="blog-cta-title" className="bg-[#d71f26] py-12 text-white">
      <div className={`${WRAP} flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between`}>
        <div>
          <h2 id="blog-cta-title" className="text-[24px] font-bold leading-tight sm:text-[28px]">{title}</h2>
          <p className="mt-2 max-w-xl text-sm text-white/90">{text}</p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row">
          <a href="/#contact" className="inline-flex min-h-11 items-center justify-center rounded-lg bg-white px-5 text-sm font-semibold text-[#b5171d] hover:bg-white/90">
            Send an enquiry
          </a>
          <a href={`tel:${SITE.phone.tel}`} className={white}>
            <Phone size={16} aria-hidden="true" /> Call
          </a>
          <a href={whatsappUrl()} target="_blank" rel="noopener" className={white}>
            <MessageCircle size={16} aria-hidden="true" /> WhatsApp
          </a>
        </div>
      </div>
    </section>
  );
}

/* ---------- /blog ---------- */
export function BlogIndexPage() {
  return (
    <>
      <div className="bg-page pb-16 pt-3 lg:pb-24">
        <div className={WRAP}>
          <Breadcrumb current="Blog" />
          <p className="mt-6 text-xs font-bold uppercase tracking-[0.18em] text-primary">INSIGHTS AND GUIDES</p>
          <h1 className="mt-3 max-w-3xl text-[32px] font-extrabold leading-[1.15] tracking-tight text-ink text-balance sm:text-4xl lg:text-[40px]">
            Land Survey Articles and Guides
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-muted sm:text-lg">
            Simple, practical guides from Moraya Land Surveyors in Pune. Learn what each survey is, what you receive and how to prepare before you book.
          </p>

          <ul className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {BLOG_POSTS.map((post) => (
              <PostCard key={post.slug} post={post} level="h2" />
            ))}
          </ul>
        </div>
      </div>
      <CtaBand
        title="Have a survey question?"
        text="Call or WhatsApp Moraya Land Surveyors, or send an enquiry. Tell us the survey type and the project location."
      />
    </>
  );
}

/* ---------- /blog/<slug> ---------- */
function RelatedServices({ post }: { post: BlogPost }) {
  const services = post.relatedServices.flatMap((slug) => {
    const s = findService(slug);
    return s ? [s] : [];
  });
  if (services.length === 0) return null;
  return (
    <aside aria-labelledby="related-services-title" className="mt-14 rounded-xl border border-line bg-surface p-6">
      <h2 id="related-services-title" className="text-xl font-bold text-ink">Related services</h2>
      <ul className="mt-4 grid gap-3">
        {services.map(({ slug, name, short, icon: Icon }) => (
          <li key={slug}>
            <a href={servicePath(slug)} className="service-card group flex items-start gap-4 rounded-lg border border-line bg-page p-4">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
                <Icon size={22} aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-base font-semibold text-ink">{name}</span>
                <span className="mt-1 block text-sm leading-relaxed text-muted">{short}</span>
              </span>
              <ArrowRight size={16} aria-hidden="true" className="mt-1 hidden shrink-0 text-primary sm:block" />
            </a>
          </li>
        ))}
      </ul>
    </aside>
  );
}

function MoreArticles({ post }: { post: BlogPost }) {
  const others = BLOG_POSTS.filter((p) => p.slug !== post.slug).slice(0, 3);
  if (others.length === 0) return null;
  return (
    <section aria-labelledby="more-title" className="bg-surface py-14 lg:py-20">
      <div className={WRAP}>
        <h2 id="more-title" className={H2}>Keep reading</h2>
        <ul className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {others.map((p) => (
            <PostCard key={p.slug} post={p} level="h3" />
          ))}
        </ul>
        <p className="mt-8">
          <a href={BLOG_PATH} className={BTN_OUTLINE}>
            View all articles <ArrowRight size={16} aria-hidden="true" />
          </a>
        </p>
      </div>
    </section>
  );
}

export function BlogPostPage({ post }: { post: BlogPost }) {
  const toc = tableOfContents(post);
  const changed = post.updated !== post.date;
  return (
    <>
      <article className="bg-page pb-16 pt-3 lg:pb-24">
        <div className={WRAP}>
          <Breadcrumb current={post.title} />
          <div className="mx-auto max-w-[760px]">
            <p className="mt-6 text-xs font-bold uppercase tracking-[0.18em] text-primary">{post.category}</p>
            <h1 className="mt-3 text-[32px] font-extrabold leading-[1.15] tracking-tight text-ink text-balance sm:text-4xl lg:text-[40px]">
              {post.title}
            </h1>
            <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted">
              <span className="inline-flex items-center gap-1.5">
                <Calendar size={15} aria-hidden="true" />
                <time dateTime={post.date}>{formatDate(post.date)}</time>
              </span>
              {changed ? (
                <span>
                  Updated <time dateTime={post.updated}>{formatDate(post.updated)}</time>
                </span>
              ) : null}
              <span className="inline-flex items-center gap-1.5">
                <Clock size={15} aria-hidden="true" />
                {readingMinutes(post)} min read
              </span>
              <span>By {AUTHOR}</span>
            </div>

            {post.image ? (
              <img
                src={post.image.src}
                alt={post.image.alt}
                width={1200}
                height={675}
                className="mt-8 aspect-[16/9] w-full rounded-xl border border-line object-cover"
              />
            ) : null}

            {toc.length > 1 ? (
              <nav aria-labelledby="toc-title" className="mt-8 rounded-xl border border-line bg-surface p-5">
                <p id="toc-title" className="text-sm font-bold uppercase tracking-wider text-ink">In this article</p>
                <ol className="mt-3 space-y-1 text-sm">
                  {toc.map((item) => (
                    <li key={item.id}>
                      <a href={`#${item.id}`} className="inline-flex min-h-9 items-center text-muted hover:text-primary hover:underline">
                        {item.text}
                      </a>
                    </li>
                  ))}
                </ol>
              </nav>
            ) : null}

            <div className="[&>*:first-child]:mt-8">
              {post.body.map((block, i) => (
                <Block key={i} block={block} />
              ))}
            </div>

            <RelatedServices post={post} />
          </div>
        </div>
      </article>

      <MoreArticles post={post} />
      <CtaBand
        title="Need a survey in Pune?"
        text="Call or WhatsApp Moraya Land Surveyors, or send an enquiry. Tell us the survey type and the project location."
      />
    </>
  );
}
