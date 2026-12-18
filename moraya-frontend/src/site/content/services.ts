import {
  Building2,
  Cable,
  Droplets,
  Layers,
  LayoutGrid,
  Map as MapIcon,
  Mountain,
  Plane,
  Route,
  Satellite,
  type LucideIcon,
} from 'lucide-react';

import { SERVICE_PAGES, type ServicePageContent } from './service-pages';

export interface Service extends ServicePageContent {
  slug: string;
  name: string;
  icon: LucideIcon;
  short: string;
}

type ServiceBase = Pick<Service, 'slug' | 'name' | 'icon' | 'short'>;

const BASE: readonly ServiceBase[] = [
  { slug: 'boundary-survey', name: 'Boundary Survey', icon: MapIcon, short: 'Plot boundaries marked on the ground and on drawings, with area calculation.' },
  { slug: 'topographic-survey', name: 'Topographic Survey', icon: Mountain, short: 'Ground levels and site features mapped for design, planning and layout.' },
  { slug: 'contour-mapping', name: 'Contour Mapping', icon: Layers, short: 'Contour maps that show the rise and fall of land, ready for design work.' },
  { slug: 'road-survey', name: 'Road Survey', icon: Route, short: 'Alignment, levels and cross-sections for new roads and road widening.' },
  { slug: 'pipeline-survey', name: 'Pipeline Survey', icon: Cable, short: 'Route survey with longitudinal and cross-section drawings for pipelines.' },
  { slug: 'water-supply-irrigation-survey', name: 'Water Supply and Irrigation Survey', icon: Droplets, short: 'Levels and route survey for water supply lines, canals and irrigation work.' },
  { slug: 'construction-survey', name: 'Building Construction Survey', icon: Building2, short: 'Setting out and level checks for buildings and site works.' },
  { slug: 'dgps-total-station-survey', name: 'DGPS and Total Station Survey', icon: Satellite, short: 'Accurate control points and measurements with DGPS and electronic total station.' },
  { slug: 'plot-sub-division', name: 'Plot Sub-Division', icon: LayoutGrid, short: 'Land divided into plots with clear boundaries, sizes and layout drawings.' },
  { slug: 'drone-survey', name: 'Drone Survey', icon: Plane, short: 'Aerial survey and mapping for large or hard-to-reach sites.' },
];

/** Home-page facts plus the full text of each /services/<slug> page. */
export const SERVICES: readonly Service[] = BASE.map((base) => {
  const page = SERVICE_PAGES[base.slug];
  if (!page) throw new Error(`Missing service page content for "${base.slug}".`);
  return { ...base, ...page };
});

export const servicePath = (slug: string): string => `/services/${slug}`;

export function findService(slug: string): Service | undefined {
  return SERVICES.find((s) => s.slug === slug);
}
