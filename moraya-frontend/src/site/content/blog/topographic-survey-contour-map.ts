import type { BlogPost } from './types';

export const topographicSurveyContourMap: BlogPost = {
  slug: 'topographic-survey-contour-map',
  title: 'Topographic Survey and Contour Map Explained',
  metaTitle: 'Topographic Survey and Contour Map | Moraya Land Surveyors',
  metaDescription:
    'What a topographic survey shows, how a contour map is read and when you need each one. A plain-English guide from Moraya Land Surveyors in Pune.',
  excerpt:
    'A topographic survey records the shape and features of the ground. A contour map shows its levels. Learn how to read one and when you need it.',
  date: '2026-12-07',
  updated: '2026-12-07',
  category: 'Topographic survey',
  relatedServices: ['topographic-survey', 'contour-mapping', 'construction-survey'],
  body: [
    { type: 'h2', text: 'What is a topographic survey?' },
    {
      type: 'p',
      text: 'A topographic survey records the shape of the ground and everything on it. The surveyor measures the height of the land at many points, and also records features such as buildings, walls, roads, drains, trees, wells and electric poles. The result is a plan that shows the site as it really is today.',
    },
    {
      type: 'p',
      text: 'Architects and engineers use this plan to design on land that slopes, dips or rises. Without it, a designer has to guess the levels. With it, they can place a building, a road or a drain at the right height and know how much soil must be cut or filled. If you need a [topographic survey in Pune](/services/topographic-survey), this guide shows you what the survey contains and how to use it.',
    },

    { type: 'h2', text: 'What is a contour map?' },
    {
      type: 'p',
      text: 'A contour map is a drawing that shows the height of land using lines. Each line, called a contour, joins points that have the same level above a chosen reference. Imagine slicing a hill horizontally at every one metre of height. The edge of each slice, seen from above, is a contour line.',
    },
    {
      type: 'p',
      text: 'Contour maps are often drawn as part of a topographic survey, because the survey already measures the levels that the lines are made from. When the main need is to understand the rise and fall of the land, the work is called [contour mapping](/services/contour-mapping). The map then becomes the centre of the drawing set.',
    },

    { type: 'h2', text: 'How to read a contour map' },
    {
      type: 'p',
      text: 'Reading a contour map is easy once you know four simple rules.',
    },
    {
      type: 'ol',
      items: [
        'Lines close together mean a steep slope. Lines far apart mean gentle or nearly flat ground.',
        'Every line has a level. The surveyor labels the thicker lines, called index contours, and the thinner lines between them follow at the agreed interval.',
        'Closed circles mean a hill top or a low spot. The numbers tell you which one it is.',
        'Contour lines never cross each other. If you see two lines meeting, the ground there is a vertical wall or a cliff.',
      ],
    },
    {
      type: 'p',
      text: 'The contour interval is the height difference between one line and the next. A smaller interval shows more detail but needs more measurements. The right interval depends on the project and on how steep the site is. We agree it with you before the survey starts.',
    },
    {
      type: 'callout',
      title: 'Spot levels',
      text: 'Besides lines, a good drawing shows spot levels: small numbers at key points such as a gate, a corner, a road edge or the lowest point of a nala. Spot levels give the exact height where the lines cannot.',
    },

    { type: 'h2', text: 'What a topographic survey includes' },
    {
      type: 'ul',
      items: [
        'The site boundary, so the plan fits your plot.',
        'Spot levels measured across the site at a spacing that suits the ground.',
        'Existing buildings, compound walls, gates and roads.',
        'Drains, nalas, culverts, wells and other water features.',
        'Trees, poles and other objects that will affect the design.',
        'Contour lines drawn from the measured levels, if your project needs them.',
        'Benchmark details, so the same levels can be used again later.',
        'A north arrow, scale and legend, so that the drawing is easy to read.',
      ],
    },

    { type: 'h2', text: 'How the work is done' },
    {
      type: 'p',
      text: 'The team first visits the site and agrees the area to be covered and the detail needed. They fix control points and a benchmark. Then they walk the site with an electronic total station and a prism, or with G.P.S. in open areas, recording the position and level of each point. The points are chosen to follow the shape of the ground, which means more points on slopes and breaks, and fewer on flat areas.',
    },
    {
      type: 'p',
      text: 'The field data is processed on a computer. The points are plotted, the features are drawn and the contour lines are generated and checked against the spot levels. A surveyor reviews the drawing against the field notes before it is released. For very large or hard-to-reach sites, aerial mapping can be added, with ground points used to check it.',
    },

    { type: 'h2', text: 'When do you need a topographic survey or contour map?' },
    {
      type: 'ul',
      items: [
        'Before an architect designs a house, building or layout on sloping land.',
        'Before planning roads, drains and water lines inside a plot or colony.',
        'To work out how much earth must be cut or filled before construction.',
        'To plan drainage, so that rain water flows away from the building and not towards it.',
        'To choose the best position for a building on uneven ground.',
        'When applying for design work that asks for a levelled site plan.',
      ],
    },
    {
      type: 'p',
      text: 'Which approvals or documents are needed for your project depends on the place and the type of project. Please check with your local authority or design professional about what they require.',
    },

    { type: 'h2', text: 'Topographic survey, contour map and construction' },
    {
      type: 'p',
      text: 'The topographic survey is usually the first survey on a construction project. It tells the designer what the ground is like. Once the design is ready, a [building construction survey](/services/construction-survey) takes the design back to the ground, marking walls, columns and levels. The two surveys are linked by the same control points and benchmark, so they agree with each other.',
    },

    { type: 'h2', text: 'Getting the most from your drawing' },
    {
      type: 'ul',
      items: [
        'Tell the surveyor what the drawing will be used for, so the detail is right.',
        'Share your plot papers or boundary drawing, if you have them.',
        'Mention any known features: buried pipes, old wells or filled areas.',
        'Ask for the file format your architect or engineer prefers.',
        'Keep the benchmark details. They let another surveyor work from the same levels later.',
      ],
    },

    { type: 'h2', text: 'Common questions' },
    { type: 'h3', text: 'Is a topographic survey the same as a boundary survey?' },
    {
      type: 'p',
      text: 'No. A boundary survey finds the edges and area of the land. A topographic survey records the levels and features on it. Many projects need both, and the boundary can be shown on the topographic plan.',
    },
    { type: 'h3', text: 'Can I get a contour map without a full topographic survey?' },
    {
      type: 'p',
      text: 'Yes. If the main need is the shape of the land, the survey can focus on levels and contours, with only the main features. Tell us what you need and we will plan the work to match.',
    },
    { type: 'h3', text: 'Do I need to be on site?' },
    {
      type: 'p',
      text: 'It helps to be present, or to send someone, at the start to show the boundaries and the area to be covered. After that, the team can work on their own.',
    },

    { type: 'h2', text: 'Ask us about your site' },
    {
      type: 'p',
      text: 'Tell us the location and the purpose of your project, and we will explain which survey suits it. [Send an enquiry](/#contact) or call Moraya Land Surveyors in Pune.',
    },
  ],
};
