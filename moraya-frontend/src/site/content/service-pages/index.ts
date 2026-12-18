import type { ServicePageContent } from './types';
import { boundarySurvey } from './boundary-survey';
import { constructionSurvey } from './construction-survey';
import { contourMapping } from './contour-mapping';
import { dgpsTotalStationSurvey } from './dgps-total-station-survey';
import { droneSurvey } from './drone-survey';
import { pipelineSurvey } from './pipeline-survey';
import { plotSubDivision } from './plot-sub-division';
import { roadSurvey } from './road-survey';
import { topographicSurvey } from './topographic-survey';
import { waterSupplyIrrigationSurvey } from './water-supply-irrigation-survey';

export type { ServicePageContent, ServiceFaq, ServiceStep } from './types';

export const SERVICE_PAGES: Readonly<Record<string, ServicePageContent>> = {
  'boundary-survey': boundarySurvey,
  'topographic-survey': topographicSurvey,
  'contour-mapping': contourMapping,
  'road-survey': roadSurvey,
  'pipeline-survey': pipelineSurvey,
  'water-supply-irrigation-survey': waterSupplyIrrigationSurvey,
  'construction-survey': constructionSurvey,
  'dgps-total-station-survey': dgpsTotalStationSurvey,
  'plot-sub-division': plotSubDivision,
  'drone-survey': droneSurvey,
};
