import type { BlogPost } from './types';

export const totalStationVsDgps: BlogPost = {
  slug: 'total-station-vs-dgps',
  title: 'Total Station vs DGPS: Which Survey Method Do You Need?',
  metaTitle: 'Total Station vs DGPS Survey | Moraya Land Surveyors',
  metaDescription:
    'Total station or DGPS? A simple comparison of how each works, where each is strongest and how surveyors often use both together on one project.',
  excerpt:
    'Total station and DGPS measure land in different ways. Learn what each does best, and why many projects use both.',
  date: '2026-12-04',
  updated: '2026-12-04',
  category: 'Survey methods',
  relatedServices: ['dgps-total-station-survey', 'topographic-survey', 'construction-survey'],
  body: [
    { type: 'h2', text: 'Two tools, two ways of measuring' },
    {
      type: 'p',
      text: 'When you ask for a survey, you may hear the surveyor talk about a total station or about DGPS. Both are modern instruments, and both give accurate results, but they measure land in different ways. Knowing the difference helps you understand why a surveyor chooses one, the other, or both for your site.',
    },
    {
      type: 'p',
      text: 'At Moraya Land Surveyors we work with electronic total station and G.P.S. Our [DGPS and total station survey](/services/dgps-total-station-survey) service uses them together where the site needs it. This article explains each method in plain words.',
    },

    { type: 'h2', text: 'How a total station works' },
    {
      type: 'p',
      text: 'An electronic total station is an instrument on a tripod. It measures angles and distances to a point, usually a prism held on a pole by the survey assistant. From the angle and the distance it works out the exact position and level of that point. The instrument stores each reading, so the data can be used later for drawings.',
    },
    {
      type: 'p',
      text: 'A total station needs a clear line of sight between the instrument and the point being measured. It also needs to be set up over a known point, or at a position that is fixed from known points. Because it measures from one setup to many points nearby, it is very good at detailed work in a limited area.',
    },
    { type: 'h3', text: 'Where a total station is strongest' },
    {
      type: 'ul',
      items: [
        'Plot corners, building corners and compound walls, where many points sit close together.',
        'Setting out: marking the positions of walls, columns and plot corners from a drawing.',
        'Sites with tall buildings or heavy tree cover, where the sky is blocked.',
        'Level work and detailed topographic survey of small and medium sites.',
        'Checking an existing structure against its drawing.',
      ],
    },

    { type: 'h2', text: 'How DGPS works' },
    {
      type: 'p',
      text: 'DGPS stands for differential G.P.S. An ordinary phone or handheld G.P.S. gives a position that can be off by several metres. DGPS improves on this. Receivers collect signals from satellites and a correction is applied, either from a base receiver placed on a known point or from a correction service. After this correction the position of each point becomes far more reliable.',
    },
    {
      type: 'p',
      text: 'DGPS does not need a line of sight between points. One person can walk across a large site with a receiver and record positions as they go. It does need a good view of the open sky, because the receiver must see enough satellites at the same time.',
    },
    { type: 'h3', text: 'Where DGPS is strongest' },
    {
      type: 'ul',
      items: [
        'Large, open sites such as farms, layouts and long road or pipeline corridors.',
        'Fixing control points that tie your site to a common coordinate system.',
        'Sites where the corners are far apart and not visible from each other.',
        'Quick positioning of points across wide areas.',
      ],
    },

    { type: 'h2', text: 'Side by side' },
    {
      type: 'ul',
      items: [
        'Measuring principle: the total station measures angle and distance from a setup point. DGPS measures position from satellite signals.',
        'Line of sight: the total station needs it. DGPS does not.',
        'Sky view: the total station does not need open sky. DGPS does.',
        'Best area: the total station suits detailed work close by. DGPS suits wide areas.',
        'Typical outputs: detailed plans, levels and setting out from the total station; control points and coordinates from DGPS.',
      ],
    },
    {
      type: 'callout',
      title: 'About accuracy',
      text: 'Accuracy depends on the instrument, the method, the number of readings, the weather and the site. We do not quote one number for every job. Before work starts we tell you what is realistic for your site and what the drawings will be used for.',
    },

    { type: 'h2', text: 'Why many projects use both' },
    {
      type: 'p',
      text: 'On many jobs the two methods work as a team. DGPS is used first to fix a few control points around the site, in the open, so that the whole survey sits in a reliable position. Then the total station is set up on those control points and measures all the detail: corners, walls, roads, trees, levels and so on. The control from DGPS keeps the work consistent. The detail from the total station keeps it precise.',
    },
    {
      type: 'p',
      text: 'This combined approach is common for large plots, layouts, road projects and industrial sites. It also means that a later survey of the same place can use the same control points, and the new drawings will fit over the old ones.',
    },

    { type: 'h2', text: 'Which method do you need?' },
    {
      type: 'p',
      text: 'Here are some simple examples. These are guides only, and the surveyor will confirm the best method after a site visit.',
    },
    {
      type: 'ul',
      items: [
        'A small residential plot in a built-up area: usually total station, with control points set from the nearest reliable reference.',
        'A large agricultural plot with open sky: DGPS for the corners and control, with a total station for detail where needed.',
        'A site with a building to be marked out for construction: total station for setting out walls and levels, as in a [building construction survey](/services/construction-survey).',
        'A site that needs ground levels for design: total station, with DGPS control. See [topographic survey](/services/topographic-survey) for what is measured.',
        'A long road or pipeline corridor: DGPS for control along the route, and total station for levels and cross-sections.',
      ],
    },

    { type: 'h2', text: 'Questions to ask your surveyor' },
    {
      type: 'p',
      text: 'Whichever surveyor you choose, a few questions help you understand the work:',
    },
    {
      type: 'ol',
      items: [
        'Which method will you use on my site, and why?',
        'How will you fix the control points, and will they stay marked on the ground?',
        'What reference or coordinate system will the drawings use?',
        'What will I receive at the end, and in which format?',
        'Can the same control be used if I need more survey later?',
      ],
    },
    {
      type: 'p',
      text: 'A good answer is simple and specific to your site. If the answer is vague, ask again.',
    },

    { type: 'h2', text: 'A note on drones' },
    {
      type: 'p',
      text: 'For very large or hard-to-reach land, a drone can also help. A drone covers wide areas quickly from the air, but it still needs ground control points, usually fixed with DGPS or total station. The three methods support each other rather than replace each other.',
    },

    { type: 'h2', text: 'Talk to us about your site' },
    {
      type: 'p',
      text: 'If you are not sure which method your project needs, you do not have to decide alone. [Send us an enquiry](/#contact) with the location and the purpose of the survey. We will tell you what we recommend and what you will receive.',
    },
  ],
};
