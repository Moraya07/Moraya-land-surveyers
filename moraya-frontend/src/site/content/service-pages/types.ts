export interface ServiceFaq {
  q: string;
  a: string;
}

export interface ServiceStep {
  title: string;
  text: string;
}

/** Text for one /services/<slug> page. All copy lives here, never in components. */
export interface ServicePageContent {
  /** Primary keyword. Must appear in the H1, the first paragraph and the meta tags. */
  keyword: string;
  h1: string;
  /** Full <title>, 60 characters at most. */
  metaTitle: string;
  /** 155 characters at most. */
  metaDescription: string;
  intro: readonly [string, string];
  whatYouGet: readonly string[];
  whenYouNeedIt: readonly string[];
  /** Always 4 steps: site visit and scope, field survey, data processing and drawings, delivery and support. */
  process: readonly [ServiceStep, ServiceStep, ServiceStep, ServiceStep];
  /** Always 3 questions. */
  faqs: readonly [ServiceFaq, ServiceFaq, ServiceFaq];
  /** Always 3 other service slugs. */
  related: readonly [string, string, string];
}
