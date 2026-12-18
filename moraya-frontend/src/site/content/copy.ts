import { Plane, Satellite, type LucideIcon } from 'lucide-react';
import { SERVICES } from './services';

export const HERO = {
  badge: 'Since 2021 · Udyam Registered · Pune, India',
  line1: 'Land Surveyors in Pune',
  line2: 'Accurate Surveys, All India',
  text: 'Survey by electronic total station and G.P.S. for building construction, roads, water supply and irrigation projects.',
  image: '/images/total-station-survey-pune.webp',
  imageAlt: 'Electronic total station on a tripod during a land survey in Pune',
  chip: 'Total station survey, Pune',
} as const;

export const ABOUT = {
  label: 'WHO WE ARE',
  title: 'Land Surveying You Can Rely On',
  p1: 'Moraya Land Surveyors is a land survey company based in Pune, Maharashtra. We started in 2021 and have completed more than 200 projects for over 30 clients. If you need a land surveyor in Pune or anywhere in India, we can help.',
  p2: 'We survey with electronic total station and G.P.S. Our work covers building construction, roads, water supply and irrigation. We keep every measurement clear and every drawing simple to use.',
  badge: '6+ YEARS OF SERVICE',
  image: '/images/land-survey-field-pune.webp',
  imageAlt: 'Land survey site in a coconut grove near Pune, filmed by the Moraya Land Surveyors team',
  chips: ['Udyam Registered', 'Shop Act Licence', 'Since 2021'],
} as const;

export const WHY = [
  { title: '6+ Years of Experience', text: 'We started in 2021 and have completed more than 200 projects.' },
  { title: 'Registered Business', text: 'Moraya Land Surveyors is Udyam registered and holds a Shop Act licence.' },
  { title: 'Modern Equipment', text: 'We use electronic total station and G.P.S. for accurate measurement.' },
  { title: 'Clear Drawings', text: 'Drawings and area details are made simple to read and easy to use.' },
  { title: 'All India Service', text: 'Our base is Pune. We take survey projects across India.' },
  { title: 'Simple Process', text: 'Tell us about your site. We visit, survey and deliver. You stay informed.' },
] as const;

export const VIDEO = {
  src: '/video/moraya-survey.mp4',
  srcMobile: '/video/moraya-survey-mobile.mp4',
  poster: '/images/total-station-survey-pune-poster.webp',
  title: 'Moraya Land Surveyors: a survey day with electronic total station',
  description: 'A real survey day with our electronic total station in the field.',
  duration: 'PT9S',
  uploadDate: '2026-12-18', // date the video was added to this site
} as const;

export interface Equipment {
  name: string;
  line: string;
  icon: LucideIcon;
  image?: string;
  alt?: string;
}

export const EQUIPMENT: readonly Equipment[] = [
  {
    name: 'Electronic Total Station',
    line: 'Exact angle and distance measurement.',
    icon: Satellite,
    image: '/images/total-station-survey-pune-poster.webp',
    alt: 'Electronic total station on a tripod',
    },
  { name: 'DGPS (G.P.S.)', line: 'Satellite positioning for accurate control points.', icon: Satellite },
  { name: 'Drone', line: 'Aerial survey for large or hard-to-reach sites.', icon: Plane },
];

export const FAQS = [
  { q: 'What survey services do you offer?', a: 'We do boundary survey, topographic survey, contour mapping, road survey, pipeline survey, water supply and irrigation survey, building construction survey, DGPS and total station survey, plot sub-division and drone survey.' },
  { q: 'Do you work outside Pune?', a: 'Yes. Our office is in Pune and we take survey projects across India.' },
  { q: 'Are you a registered business?', a: 'Yes. Moraya Land Surveyors is Udyam registered and holds a Shop Act licence.' },
  { q: 'How long does a survey take?', a: 'It depends on the size of the site, the ground and the type of survey. After we know your site details, we tell you the time needed.' },
  { q: 'What will I receive at the end?', a: 'You receive drawings and area or level details for your project, as agreed before the work starts. The exact list depends on the survey type.' },
  { q: 'Which method do you use: total station or DGPS?', a: 'We use electronic total station and G.P.S. The best method depends on your site and the accuracy you need. We guide you.' },
  { q: 'What is a land surveyor?', a: 'A land surveyor measures land and marks boundaries, levels and site features, then prepares drawings from the measurements. These are used for buying, dividing, planning and building on land.' },
  { q: 'How do I get a quote?', a: 'Call or WhatsApp +91 73489 08461, or send the enquiry form. Tell us the type of survey and the project location.' },
] as const;

export const SERVICE_OPTIONS = [
  ...SERVICES.map((s) => ({ value: s.slug, label: s.name })),
  { value: 'other', label: 'Other' },
];

