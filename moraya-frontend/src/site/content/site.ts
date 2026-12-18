/** Single source of truth for business facts. Nothing else may be claimed on the site. */
export const SITE = {
  name: 'Moraya Land Surveyors',
  url: 'https://morayalandsurveyors.com',
  tagline:
    'Survey by Electronic Total Station and G.P.S. Building construction, Road, water supply and irrigation.',
  foundedYear: 2021,
  phone: { display: '+91 73489 08461', tel: '+917348908461', wa: '917348908461' },
  email: '', // owner has not given one yet: hidden everywhere while empty
  address: {
    line: 'SR. NO. 85/1/13B, Paresh Tower, Fl. No. 305, Shivane, Kamate Wasti, Yamuna Nagar Road',
    city: 'Pune',
    region: 'Maharashtra',
    postalCode: '411023',
    country: 'IN',
  },
  stats: [
    { value: '6+', label: 'Years' },
    { value: '200+', label: 'Projects' },
    { value: '30+', label: 'Clients' },
    { value: 'All India', label: 'Service' },
  ],
  registrations: ['Udyam Registered', 'Shop Act Licence'],
  social: {} as Record<string, string>, // add real profile URLs when they exist
  googleReviewsUrl: '',
  googleMapsUrl: '',
  appLoginUrl: '/login',
} as const;

export const WA_DEFAULT_TEXT = 'Hello Moraya Land Surveyors, I need a survey.';

export function whatsappUrl(text: string = WA_DEFAULT_TEXT): string {
  return `https://wa.me/${SITE.phone.wa}?text=${encodeURIComponent(text)}`;
}

export function fullAddress(): string {
  const a = SITE.address;
  return `${a.line}, ${a.city} ${a.postalCode}`;
}

export function mapsUrl(): string {
  return (
    SITE.googleMapsUrl ||
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(fullAddress())}`
  );
}
