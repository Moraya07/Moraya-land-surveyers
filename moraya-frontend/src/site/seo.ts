import { AREAS, AREAS_INDEX, AREAS_PATH, areaH1, areaPath, type Area } from './content/areas';
import { AUTHOR, BLOG_POSTS, BLOG_PATH, blogPath, bodyWords, type BlogPost } from './content/blog';
import { FAQS, VIDEO } from './content/copy';
import { SERVICES, servicePath, type Service } from './content/services';
import { SITE } from './content/site';

export interface PageHead {
  title: string;
  description: string;
  canonical: string;
  jsonLd: object[];
  /** Open Graph type. Default "website". */
  ogType?: 'website' | 'article';
  /** Absolute image address for link previews. Default: og-default.jpg. */
  image?: string;
  /** Article dates, YYYY-MM-DD. */
  published?: string;
  modified?: string;
}

const abs = (p: string) => `${SITE.url}${p}`;

function professionalService() {
  return {
    '@context': 'https://schema.org',
    '@type': 'ProfessionalService',
    '@id': `${SITE.url}/#business`,
    name: SITE.name,
    alternateName: 'Moraya Land Surveyor',
    url: SITE.url,
    logo: abs('/pwa-512x512.png'),
    image: abs('/og-default.jpg'),
    telephone: SITE.phone.display,
    ...(SITE.email ? { email: SITE.email } : {}),
    address: {
      '@type': 'PostalAddress',
      streetAddress: SITE.address.line,
      addressLocality: SITE.address.city,
      addressRegion: SITE.address.region,
      postalCode: SITE.address.postalCode,
      addressCountry: SITE.address.country,
    },
    areaServed: { '@type': 'Country', name: 'India' },
    foundingDate: String(SITE.foundedYear),
    hasOfferCatalog: {
      '@type': 'OfferCatalog',
      name: 'Land survey services',
      itemListElement: SERVICES.map((s) => ({
        '@type': 'Offer',
        itemOffered: { '@type': 'Service', name: s.name, description: s.short },
      })),
    },
    ...(Object.values(SITE.social).length ? { sameAs: Object.values(SITE.social) } : {}),
  };
}

const website = () => ({
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  name: SITE.name,
  url: SITE.url,
});

/** FAQPage JSON-LD. Pass the same list that the page shows. */
export function faqPage(items: readonly { q: string; a: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  };
}

/** BreadcrumbList JSON-LD. The last item is the current page. */
export function breadcrumbList(items: readonly { name: string; path: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: item.name,
      item: abs(item.path),
    })),
  };
}

/** Service JSON-LD for one /services/<slug> page. */
export function serviceSchema(service: Service) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Service',
    name: service.name,
    serviceType: service.name,
    description: service.metaDescription,
    url: abs(servicePath(service.slug)),
    provider: {
      '@type': 'ProfessionalService',
      '@id': `${SITE.url}/#business`,
      name: SITE.name,
      url: SITE.url,
    },
    areaServed: [
      { '@type': 'City', name: SITE.address.city },
      { '@type': 'Country', name: 'India' },
    ],
  };
}

const video = () => ({
  '@context': 'https://schema.org',
  '@type': 'VideoObject',
  name: VIDEO.title,
  description: VIDEO.description,
  thumbnailUrl: abs(VIDEO.poster),
  uploadDate: VIDEO.uploadDate,
  contentUrl: abs(VIDEO.src),
  duration: VIDEO.duration,
});

export const homeHead = (): PageHead => ({
  title: 'Land Surveyor in Pune | Moraya Land Surveyors',
  description:
    'Moraya Land Surveyors, Pune: boundary, topographic, road and pipeline survey with total station and DGPS. Serving all India. Call +91 73489 08461.',
  canonical: abs('/'),
  jsonLd: [professionalService(), website(), faqPage(FAQS), video()],
});

export const privacyHead = (): PageHead => ({
  title: 'Privacy Policy | Moraya Land Surveyors',
  description: 'How Moraya Land Surveyors collects and uses the details you send through the enquiry form.',
  canonical: abs('/privacy'),
  jsonLd: [
    breadcrumbList([
      { name: 'Home', path: '/' },
      { name: 'Privacy Policy', path: '/privacy' },
    ]),
  ],
});

export const termsHead = (): PageHead => ({
  title: 'Terms of Service | Moraya Land Surveyors',
  description: 'Simple terms for using the Moraya Land Surveyors website and enquiry form.',
  canonical: abs('/terms'),
  jsonLd: [
    breadcrumbList([
      { name: 'Home', path: '/' },
      { name: 'Terms of Service', path: '/terms' },
    ]),
  ],
});

export const serviceHead = (service: Service): PageHead => ({
  title: service.metaTitle,
  description: service.metaDescription,
  canonical: abs(servicePath(service.slug)),
  jsonLd: [
    serviceSchema(service),
    breadcrumbList([
      { name: 'Home', path: '/' },
      { name: 'Services', path: '/#services' },
      { name: service.name, path: servicePath(service.slug) },
    ]),
    faqPage(service.faqs),
  ],
});

const publisher = () => ({
  '@type': 'Organization',
  '@id': `${SITE.url}/#business`,
  name: SITE.name,
  url: SITE.url,
  logo: { '@type': 'ImageObject', url: abs('/pwa-512x512.png') },
});

const postImage = (post: BlogPost) => abs(post.image?.src ?? '/og-default.jpg');

/** Article JSON-LD for one /blog/<slug> page. The author is the business. */
export function articleSchema(post: BlogPost) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: post.title,
    description: post.metaDescription,
    mainEntityOfPage: { '@type': 'WebPage', '@id': abs(blogPath(post.slug)) },
    url: abs(blogPath(post.slug)),
    image: [postImage(post)],
    datePublished: post.date,
    dateModified: post.updated,
    articleSection: post.category,
    wordCount: bodyWords(post),
    inLanguage: 'en-IN',
    author: { '@type': 'Organization', name: AUTHOR, url: SITE.url },
    publisher: publisher(),
  };
}

export const blogIndexHead = (): PageHead => ({
  title: 'Land Survey Blog and Guides | Moraya Land Surveyors',
  description:
    'Plain-English guides on boundary survey, topographic survey, contour maps, plot sub-division and road survey, from Moraya Land Surveyors in Pune.',
  canonical: abs(BLOG_PATH),
  jsonLd: [
    breadcrumbList([
      { name: 'Home', path: '/' },
      { name: 'Blog', path: BLOG_PATH },
    ]),
    {
      '@context': 'https://schema.org',
      '@type': 'Blog',
      name: `${SITE.name} blog`,
      url: abs(BLOG_PATH),
      publisher: publisher(),
      blogPost: BLOG_POSTS.map((p) => ({
        '@type': 'BlogPosting',
        headline: p.title,
        url: abs(blogPath(p.slug)),
        datePublished: p.date,
      })),
    },
  ],
});

export const postHead = (post: BlogPost): PageHead => ({
  title: post.metaTitle,
  description: post.metaDescription,
  canonical: abs(blogPath(post.slug)),
  ogType: 'article',
  image: postImage(post),
  published: post.date,
  modified: post.updated,
  jsonLd: [
    articleSchema(post),
    breadcrumbList([
      { name: 'Home', path: '/' },
      { name: 'Blog', path: BLOG_PATH },
      { name: post.title, path: blogPath(post.slug) },
    ]),
  ],
});

/** Service JSON-LD for one /service-areas/<slug> page. areaServed is that area only. */
export function areaServiceSchema(area: Area) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Service',
    name: `Land survey in ${area.name}`,
    serviceType: 'Land survey',
    description: area.metaDescription,
    url: abs(areaPath(area.slug)),
    provider: {
      '@type': 'ProfessionalService',
      '@id': `${SITE.url}/#business`,
      name: SITE.name,
      url: SITE.url,
    },
    areaServed: {
      '@type': area.kind,
      name: area.kind === 'City' ? area.name : `${area.name}, ${SITE.address.city}`,
    },
  };
}

export const areaHead = (area: Area): PageHead => ({
  title: area.metaTitle,
  description: area.metaDescription,
  canonical: abs(areaPath(area.slug)),
  jsonLd: [
    areaServiceSchema(area),
    breadcrumbList([
      { name: 'Home', path: '/' },
      { name: 'Service Areas', path: AREAS_PATH },
      { name: areaH1(area), path: areaPath(area.slug) },
    ]),
    faqPage(area.faqs),
  ],
});

export const areasIndexHead = (): PageHead => ({
  title: AREAS_INDEX.metaTitle,
  description: AREAS_INDEX.metaDescription,
  canonical: abs(AREAS_PATH),
  jsonLd: [
    breadcrumbList([
      { name: 'Home', path: '/' },
      { name: 'Service Areas', path: AREAS_PATH },
    ]),
    {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: 'Land survey service areas',
      itemListElement: AREAS.map((a, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name: areaH1(a),
        url: abs(areaPath(a.slug)),
      })),
    },
  ],
});

export const contactHead = (): PageHead => ({
  title: 'Contact Land Surveyor in Pune | Moraya Land Surveyors',
  description:
    'Contact Moraya Land Surveyors, Pune. Call or WhatsApp +91 73489 08461, or send an enquiry for a land survey quote. We serve all India.',
  canonical: abs('/contact'),
  jsonLd: [
    {
      '@context': 'https://schema.org',
      '@type': 'ContactPage',
      name: `Contact ${SITE.name}`,
      url: abs('/contact'),
      mainEntity: { '@type': 'ProfessionalService', '@id': `${SITE.url}/#business`, name: SITE.name, url: SITE.url },
    },
    breadcrumbList([
      { name: 'Home', path: '/' },
      { name: 'Contact', path: '/contact' },
    ]),
  ],
});
