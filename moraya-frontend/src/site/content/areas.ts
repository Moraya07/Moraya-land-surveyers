/*
 * Service-area pages: /service-areas and /service-areas/<slug>.
 *
 * Anti-doorway rule (Master Prompt T18): an area gets a page only when it has
 * 400+ words of its own, useful text. Never copy one area and swap the name.
 * Write what is really different there: kinds of land, typical jobs, which
 * services people ask for. No fake addresses, no local offices, no claims of
 * past clients. The office stays in Shivane, Pune.
 *
 * src/site/content/areas.test.ts checks the word count and the overlap
 * between pages. To add an area: add an object below, keep it inside the
 * Pune region, and run the tests.
 */

export interface AreaFaq {
  q: string;
  a: string;
}

export interface AreaService {
  /** Slug of a service in services.ts. */
  slug: string;
  /** One sentence: why this survey is common in this area. */
  why: string;
}

export interface Area {
  /** Address part: /service-areas/<slug>. */
  slug: string;
  /** Name as people say it, for example "Pimpri-Chinchwad". */
  name: string;
  /** City is used for Pune and Pimpri-Chinchwad, Place for the rest. */
  kind: 'City' | 'Place';
  /** Main keyword, for example "land surveyor in Baner". */
  keyword: string;
  /** Full <title>, 60 characters at most. */
  metaTitle: string;
  /** 155 characters at most. */
  metaDescription: string;
  /** Always 2 paragraphs. The first one holds the main keyword. */
  intro: readonly [string, string];
  /** Always 2 paragraphs about the land and the sites in this area. */
  land: readonly [string, string];
  /** What people usually get surveyed here. 4 or 5 short items. */
  typicalJobs: readonly string[];
  /** Services that are common here. 4 or 5 items. */
  services: readonly AreaService[];
  /** Papers and details to keep ready. 3 or 4 short items. */
  keepReady: readonly string[];
  /** 2 or 3 questions with answers that are true for this area only. */
  faqs: readonly AreaFaq[];
  /** Slugs of 2 or 3 nearby areas. */
  nearby: readonly string[];
}

export const AREAS_PATH = '/service-areas';
export const areaPath = (slug: string): string => `${AREAS_PATH}/${slug}`;
export const areaH1 = (area: Pick<Area, 'name'>): string => `Land Surveyor in ${area.name}`;

const pune: Area = {
  slug: 'pune',
  name: 'Pune',
  kind: 'City',
  keyword: 'land surveyor in Pune',
  metaTitle: 'Land Survey in Pune City and Shivane | Moraya Land Surveyors',
  metaDescription:
    'Land survey across Pune city by Moraya Land Surveyors, from our Shivane office. Boundary, topographic and construction survey with total station and G.P.S.',
  intro: [
    'Moraya Land Surveyors is a land survey company based in Shivane, Pune. If you need a land surveyor in Pune, our team visits your plot, measures it with electronic total station and G.P.S., and gives you clear drawings. We have worked since 2021, on jobs that range from a small house plot to a long road or pipeline route.',
    'This page is for anyone who needs a surveyor anywhere in Pune city. The city has crowded old lanes, new townships, hill slopes and river banks, and each kind of site needs its own survey plan. Below we explain what we usually see, which services people ask for, and how to get started.',
  ],
  land: [
    'Pune grew around the meeting point of the Mula and Mutha rivers. The older parts of the city have small plots, shared walls and buildings that are many decades old. In these lanes the main job is often a careful boundary survey and an area check, because the papers may be old and there is very little open space to work in.',
    'Newer parts of Pune, and the edges that keep spreading outwards, have larger plots and farmland that is turning into housing. The city also has hills such as Vetal Tekdi and Taljai, and many sites on or near slopes need level data before design starts. Because Pune land can be flat, sloping or close to a nala or a river, we visit first and then choose the method.',
  ],
  typicalJobs: [
    'Boundary and area survey of a residential or commercial plot before purchase.',
    'Topographic and contour survey of a sloping site for an architect or builder.',
    'Setting out walls and columns for a new building, and checking levels as it rises.',
    'Plot sub-division of a larger parcel into smaller plots with roads and open space.',
    'Road, drainage or pipeline route survey for a private layout or a utility line.',
  ],
  services: [
    { slug: 'boundary-survey', why: 'The most common request in older parts of the city, where plot lines have faded over the years.' },
    { slug: 'topographic-survey', why: 'Needed for sites on slopes and for any plan that depends on true ground levels.' },
    { slug: 'construction-survey', why: 'Used when a building is going up on a tight plot and every wall must sit in the right place.' },
    { slug: 'plot-sub-division', why: 'Asked for when a landowner on the city edge wants to divide a larger piece of land.' },
    { slug: 'dgps-total-station-survey', why: 'Gives one reliable set of control points when a large or complicated site needs them.' },
  ],
  keepReady: [
    'The sale deed or agreement, and any earlier plan of the land.',
    'The property card for an urban plot, or the 7/12 extract for farmland.',
    'A location pin from your phone, sent on WhatsApp before our visit.',
  ],
  faqs: [
    {
      q: 'Is there a land surveyor near me in Pune?',
      a: 'If your site is anywhere in Pune city, yes. Our office is in Shivane and we travel to the site. Whether you search for a surveyor, a land surveyer or a land survey company, the first step is the same. Call or WhatsApp us with a location pin, and we will plan the visit.',
    },
    {
      q: 'Do you need to see the plot before you give advice?',
      a: 'For most jobs, yes. A short site visit tells us about access, slope, trees, walls and nearby buildings, and that decides the method and the time needed. For simple questions, a call and a few photos can be enough to start.',
    },
    {
      q: 'Do you work outside Pune city?',
      a: 'Yes. We serve all India. Pimpri-Chinchwad, Hinjewadi, Wakad, Baner, Kothrud, Hadapsar and Wagholi each have their own page, and for any other place you can call us and we will talk about your site.',
    },
  ],
  nearby: ['kothrud', 'baner', 'hadapsar'],
};

const pimpriChinchwad: Area = {
  slug: 'pimpri-chinchwad',
  name: 'Pimpri-Chinchwad',
  kind: 'City',
  keyword: 'land surveyor in Pimpri-Chinchwad',
  metaTitle: 'Land Surveyor in Pimpri-Chinchwad | Moraya Land Surveyors',
  metaDescription:
    'Land surveyor for Pimpri-Chinchwad: factory sites, plots and pipeline routes surveyed with total station and G.P.S. by Moraya Land Surveyors, Pune.',
  intro: [
    'Looking for a land surveyor in Pimpri-Chinchwad? Moraya Land Surveyors works from Shivane, Pune, and takes up survey jobs in the twin city and the areas around it. We measure with electronic total station and G.P.S. and give you drawings that an engineer, architect or buyer can use straight away.',
    'Pimpri-Chinchwad has its own municipal corporation and a character different from the rest of Pune. It mixes factories, workshops, old villages and large housing areas. The survey that suits a factory yard is not the survey that suits a small residential plot, so we begin by asking what the drawing will be used for.',
  ],
  land: [
    'The industrial belt around Pimpri, Chinchwad and Bhosari has many factory sheds, storage yards and workshops. Owners here often need a survey when they extend a unit, merge two plots or plan a new shed. Existing machines, pipes and drains must be shown in the right place, so measured detail matters more than a quick sketch.',
    'Away from the factories, areas such as Nigdi, Akurdi, Ravet, Tathawade, Moshi and Chikhali are filling up with housing. The land near the Pavana and Indrayani rivers can be low-lying in places, so levels are checked with care. Along the edges you can still find farm plots that owners want to measure, divide or sell.',
  ],
  typicalJobs: [
    'Layout survey of a factory plot before a new shed or extension is designed.',
    'Existing-site survey that records buildings, pits, pipes and drains inside an industrial unit.',
    'Boundary survey of a residential plot in Nigdi, Akurdi or a nearby society area.',
    'Route survey for a water or drainage pipeline inside a housing project.',
    'Plot sub-division of farmland at the edge of the city.',
  ],
  services: [
    { slug: 'topographic-survey', why: 'Records levels and existing features inside factory yards and open plots, as the base for new design.' },
    { slug: 'pipeline-survey', why: 'Useful for water, drainage and process lines that have to cross yards and roads.' },
    { slug: 'boundary-survey', why: 'Helps when two plots are merged or when a compound wall must follow the true line.' },
    { slug: 'construction-survey', why: 'Sets out columns and walls for new sheds, godowns and apartment blocks.' },
  ],
  keepReady: [
    'The layout or sanction plan, if the plot is inside an industrial or housing area.',
    'Details of existing buildings and lines that must appear on the drawing.',
    'The name of the person at the site who can open gates and show access.',
  ],
  faqs: [
    {
      q: 'Can you survey inside a working factory?',
      a: 'Yes. Tell us when the plant runs, what safety rules apply and which areas we must avoid. We plan the field work around your operations and keep our team out of moving traffic and machinery.',
    },
    {
      q: 'Do you cover areas like Ravet, Moshi and Chikhali?',
      a: 'Yes. We take survey work across the twin city and the villages around it. Send a location pin on WhatsApp and we will confirm the plan for your site.',
    },
  ],
  nearby: ['wakad', 'hinjewadi', 'pune'],
};

const hinjewadi: Area = {
  slug: 'hinjewadi',
  name: 'Hinjewadi',
  kind: 'Place',
  keyword: 'land surveyor in Hinjewadi',
  metaTitle: 'Land Surveyor in Hinjewadi | Moraya Land Surveyors',
  metaDescription:
    'Land surveyor in Hinjewadi, Pune: topographic, contour and construction survey for campuses, towers and layouts with total station and G.P.S.',
  intro: [
    'A land surveyor in Hinjewadi usually works on large sites. The area is known for the Rajiv Gandhi Infotech Park and for the housing that has grown up to serve it. Moraya Land Surveyors takes up survey work here from our Shivane office, using electronic total station and G.P.S. for measured, usable drawings.',
    'Hinjewadi is a place where land is changing fast. Roads are widened, campuses are extended and new residential towers rise on plots that were farmland not long ago. Surveys in this area often have to match a tight design schedule, so we agree the drawings and the delivery plan before we start.',
  ],
  land: [
    'The ground around Hinjewadi is not always flat. Many sites near the villages of Maan, Marunji, Nere and Sus sit on gentle slopes that fall towards nalas or rise towards the hills. A contour map gives the designer the real shape of the land, so cut and fill, drainage and road gradients can be planned before any work begins.',
    'Sites here are also big. A campus or a township may cover many acres, and several teams may work on it over a long time. For such land we set up fixed control points with G.P.S., so that every later survey, setting-out and level check refers to the same reference. This avoids small errors adding up between one phase and the next.',
  ],
  typicalJobs: [
    'Topographic and contour survey of a large plot before a campus or township is designed.',
    'Setting out of tower columns and basement lines for a residential project.',
    'Road alignment and level survey for internal roads and approach roads.',
    'Survey of storm-water paths and drains, to plan where water will leave the site.',
    'Boundary survey of a plot before purchase, in an area where prices are high.',
  ],
  services: [
    { slug: 'contour-mapping', why: 'Shows the slope of the land, which matters on many plots near the hills.' },
    { slug: 'dgps-total-station-survey', why: 'Provides one control network for big sites that are built in phases.' },
    { slug: 'construction-survey', why: 'Keeps tower columns, basements and road edges in the right place.' },
    { slug: 'drone-survey', why: 'Covers large open parcels quickly, when walking the whole site would take days.' },
    { slug: 'road-survey', why: 'Used for the internal and approach roads that every new project needs.' },
  ],
  keepReady: [
    'The extent of the land and the survey or gat numbers of each parcel.',
    'The architect or engineer who will use the drawings, so we can match their format.',
    'The date by which the drawings are needed.',
  ],
  faqs: [
    {
      q: 'Can you survey a site of many acres?',
      a: 'Yes. For large land we may combine G.P.S. control points, total station work and, where it suits the site, a drone survey. We explain the plan before the work starts, together with the drawings you will receive.',
    },
    {
      q: 'Will the drawings work with my architect software?',
      a: 'Tell us which format your architect or engineer prefers when you book. We agree the file types and the scale before the field work, so that the drawings can be opened and used without redrawing.',
    },
    {
      q: 'Do you survey on hill slopes near Hinjewadi?',
      a: 'Yes. Slopes are common near Hinjewadi. We plan the survey so that levels are taken at enough points to show the ground properly, and we note walls, nalas and trees that affect design.',
    },
  ],
  nearby: ['wakad', 'baner', 'pimpri-chinchwad'],
};

const wakad: Area = {
  slug: 'wakad',
  name: 'Wakad',
  kind: 'Place',
  keyword: 'land surveyor in Wakad',
  metaTitle: 'Land Surveyor in Wakad, Pune | Moraya Land Surveyors',
  metaDescription:
    'Land surveyor in Wakad, Pune: boundary survey, construction survey and plot sub-division for housing sites and plots, by Moraya Land Surveyors.',
  intro: [
    'If you are searching for a land surveyor in Wakad, Moraya Land Surveyors can help from our office in Shivane. We measure plots and building sites with electronic total station and G.P.S., and we explain each drawing in simple words, so that you know what the lines and numbers mean.',
    'Wakad sits between Hinjewadi and Pimpri-Chinchwad, close to the highway, and it has become one of the busiest housing areas in the Pune region. People here are often buyers, small developers and families building their own homes. Most of them want one thing from a survey: a clear answer about what the land really is.',
  ],
  land: [
    'Much of Wakad is already built up with apartment societies, but open plots remain, and many of them are being bought and sold. A buyer who sees an open plot between two buildings should know its true size and shape before paying. A boundary survey in Wakad often finds that the plot on the ground is a little different from the plot on paper, and it is better to learn this early.',
    'Builders in this area usually work on tight, rectangular plots with several floors planned. That makes accurate setting out important. The basement line, the column grid and the building edge must all sit inside the plot with the right gaps. A small error at the start can mean a notice, a delay or a redesign later.',
  ],
  typicalJobs: [
    'Boundary and area check of an open plot before a purchase is finalised.',
    'Setting out of a basement line and column grid for a new apartment building.',
    'Level check of a floor slab or plinth during construction.',
    'Plot sub-division of a larger holding that the owner wants to sell in parts.',
    'Survey of a society compound for a new gate, wall or drain.',
  ],
  services: [
    { slug: 'boundary-survey', why: 'The first step for most buyers of open plots, to confirm size, shape and corners.' },
    { slug: 'construction-survey', why: 'Fits the many apartment projects that need exact setting out on small plots.' },
    { slug: 'plot-sub-division', why: 'Used when an owner wants to divide a larger holding into saleable plots.' },
    { slug: 'topographic-survey', why: 'Gives levels for drainage and plinth heights when a site has an uneven surface.' },
  ],
  keepReady: [
    'The sale deed or agreement and the plan that the plot is sold under.',
    'Photos of the plot and a pin from your phone.',
    'The approved building plan, if construction is about to begin.',
  ],
  faqs: [
    {
      q: 'I am buying a plot in Wakad. When should I call you?',
      a: 'Call before you pay a large advance. A boundary survey can confirm the area and the corners while you can still ask questions or change your mind. Keep the papers handy so that we can compare them with the land.',
    },
    {
      q: 'Can you set out my building in one visit?',
      a: 'A small building may be marked in one visit. A larger one needs several, since we return to check the plinth and floor levels as work goes up. We tell you the number of visits when we know the plan.',
    },
  ],
  nearby: ['hinjewadi', 'pimpri-chinchwad', 'baner'],
};

const baner: Area = {
  slug: 'baner',
  name: 'Baner',
  kind: 'Place',
  keyword: 'land surveyor in Baner',
  metaTitle: 'Land Surveyor in Baner, Pune | Moraya Land Surveyors',
  metaDescription:
    'Land surveyor in Baner, Pune: boundary survey, topographic survey and contour mapping for hillside plots and new buildings, by Moraya Land Surveyors.',
  intro: [
    'A good land surveyor in Baner needs to be comfortable with slopes. Moraya Land Surveyors takes up survey work here from Shivane, Pune. We use electronic total station and G.P.S. to measure plots, record levels and prepare drawings that architects and owners can work from.',
    'Baner lies on the west side of Pune, beside the Pashan and Balewadi areas, and it has a mix of old village plots and newer homes and offices. That mix creates surveys of two kinds: careful checks of small older plots, and wide level surveys of the larger parcels where new projects are planned.',
  ],
  land: [
    'Parts of Baner rise towards the hill that gives the area its name. On a hillside plot the ground may fall several metres across the site. A topographic survey in Baner records those levels, along with rock outcrops, retaining walls, trees and the path water takes in the rains. An architect can then design the building to suit the slope rather than fight it.',
    'In the older parts, plots were drawn by hand many years ago and have since been bought, divided and fenced. Walls may not follow the original lines. A boundary survey in Baner can show where the wall stands against the measured plot, so owners know whether a compound wall is inside or outside their land before they rebuild it.',
  ],
  typicalJobs: [
    'Contour survey of a hillside plot before the house or building is designed.',
    'Boundary survey of an older village plot before it is sold or redeveloped.',
    'Survey of retaining walls, steps and access paths on a sloping site.',
    'Setting out of a new bungalow or low-rise building on uneven ground.',
    'Level survey for drainage, so that rain water leaves the plot in the right direction.',
  ],
  services: [
    { slug: 'contour-mapping', why: 'Shows how the land rises and falls, which is the first question on a hillside plot.' },
    { slug: 'topographic-survey', why: 'Records walls, trees, rocks and levels together on one drawing for the design team.' },
    { slug: 'boundary-survey', why: 'Settles the true line on older plots where the compound walls have moved over time.' },
    { slug: 'construction-survey', why: 'Places the building correctly on sloping ground, where levels change from one corner to the next.' },
  ],
  keepReady: [
    'Any older plan or measurement sheet for the plot.',
    'A note of walls, wells or trees that must appear on the drawing.',
    'The level at which the road meets the plot, if you already know it.',
  ],
  faqs: [
    {
      q: 'How is a topographic survey in Baner planned and quoted?',
      a: 'The work depends on the size of the plot, the slope, how much detail is needed and how easy the site is to reach. We quote only after we understand the site. Call or WhatsApp us, and tell us the plot size and what the drawing is for.',
    },
    {
      q: 'Can you survey a steep or rocky plot?',
      a: 'Yes, in most cases. Electronic total station can measure points that are far apart or on uneven ground. If a part of the site is unsafe, we say so and plan around it. We do not take risks for a drawing.',
    },
    {
      q: 'Do I need a boundary survey if my wall is already built?',
      a: 'It is worth checking if you plan to sell, rebuild or add a floor. A wall that has stood for years may still be a little off the true line, and it is easier to learn this before a buyer or neighbour raises it.',
    },
  ],
  nearby: ['kothrud', 'hinjewadi', 'wakad'],
};

const kothrud: Area = {
  slug: 'kothrud',
  name: 'Kothrud',
  kind: 'Place',
  keyword: 'land surveyor in Kothrud',
  metaTitle: 'Land Surveyor in Kothrud, Pune | Moraya Land Surveyors',
  metaDescription:
    'Land surveyor in Kothrud, Pune: boundary survey and construction survey for old plots, society redevelopment and new buildings, by Moraya Land Surveyors.',
  intro: [
    'Moraya Land Surveyors serves Kothrud from our office in Shivane, which is close by on the western side of Pune. If you need a land surveyor in Kothrud, we can visit the plot, measure it with electronic total station and G.P.S., and prepare a drawing that shows the true size and shape of your property.',
    'Kothrud is one of the older and more settled suburbs of Pune. Families have lived here for decades, and many buildings are due for repair or rebuilding. Most survey requests we hear for this area are about certainty: how big is my plot, where is my boundary, and how much can be built.',
  ],
  land: [
    'Many Kothrud properties are bungalows, wadas and small housing societies built a long time ago. Over the years walls have been shifted, extra rooms have been added and neighbours have built right up to the line. When an owner wants to redevelop, the first need is a fresh measured plan. A boundary survey in Kothrud gives that plan, with side lengths, corners and area.',
    'Redevelopment is a major theme here. A society that wants to rebuild must know the exact area of its land, because the permitted built-up area depends on it. Where the old drawing and the ground disagree, it is much better to find that out before plans are submitted. We measure what is there and show it clearly, and we leave legal opinions to your lawyer.',
  ],
  typicalJobs: [
    'Area and boundary survey of a society plot before redevelopment is discussed.',
    'Measured drawing of an old bungalow or wada plot, with existing structures shown.',
    'Check of a compound wall against the true boundary before it is repaired.',
    'Setting out of a rebuilt structure on a narrow plot between neighbours.',
    'Level survey of a plot on the slopes near the Kothrud hills.',
  ],
  services: [
    { slug: 'boundary-survey', why: 'The request we hear most from owners of older plots who want to know where their land ends.' },
    { slug: 'construction-survey', why: 'Needed on narrow plots, where the walls of a new building must sit exactly within the line.' },
    { slug: 'topographic-survey', why: 'Records existing buildings, levels and features for a redevelopment design.' },
    { slug: 'dgps-total-station-survey', why: 'Helps when a larger society land has to be tied to fixed points and measured as a whole.' },
  ],
  keepReady: [
    'Old plans, the society or housing registration papers and the property card.',
    'A list of structures on the land that must appear on the drawing.',
    'The contact of the society secretary or the person who can give access.',
  ],
  faqs: [
    {
      q: 'My society plans redevelopment. Where does a survey fit in?',
      a: 'It fits at the very start. A measured survey tells the members and the developer how large the land is and what stands on it. The numbers can then be compared with the papers before any plan is prepared.',
    },
    {
      q: 'Will you need to enter my neighbour\u2019s property?',
      a: 'Sometimes we need a view or a measurement from a neighbouring side. We ask you to speak to the neighbour first, and we work politely and quickly. Where access is refused, we measure what we can reach and note the limit on the drawing.',
    },
  ],
  nearby: ['baner', 'pune', 'hinjewadi'],
};

const hadapsar: Area = {
  slug: 'hadapsar',
  name: 'Hadapsar',
  kind: 'Place',
  keyword: 'land surveyor in Hadapsar',
  metaTitle: 'Land Surveyor in Hadapsar, Pune | Moraya Land Surveyors',
  metaDescription:
    'Land surveyor in Hadapsar, Pune: DGPS survey, plot sub-division and road survey for industrial and housing land, by Moraya Land Surveyors.',
  intro: [
    'Hadapsar is on the eastern side of Pune, along the Solapur road, and Moraya Land Surveyors takes up land survey work there from the Shivane office. A land surveyor in Hadapsar is often asked to handle larger and flatter land than in the west of the city, so we plan the survey around size and speed as well as accuracy.',
    'The area is a mix of an older industrial estate, a large planned township, growing housing and open land on its edges towards Manjri, Fursungi and Mundhwa. Our work here follows that mix: warehouse and factory sites, residential plots and long strips of land for roads and utility lines.',
  ],
  land: [
    'Compared with the western hills, the ground around Hadapsar is mostly flat. That makes it easier to measure big areas fast, and it suits G.P.S. work well. A DGPS survey in Hadapsar can fix control points over a wide site, and a total station can then add the detail: the edges of sheds, gates, drains and compound walls.',
    'Land near the city edge is often held in large parcels, and owners are cutting them into plots for sale or for new projects. This is where plot sub-division is common. Owners need the outer boundary, the internal road lines and the individual plots drawn out, with areas that add up correctly. A clear drawing helps buyers understand what they are being offered.',
  ],
  typicalJobs: [
    'Survey of a warehouse or godown plot, with gates, sheds and truck paths shown.',
    'Sub-division of a larger parcel on the city edge into numbered plots with roads between them.',
    'Alignment and level survey for a new internal road or a widening.',
    'Route survey for a water line or drain across open land.',
    'Boundary survey of a plot in a residential area before a sale.',
  ],
  services: [
    { slug: 'dgps-total-station-survey', why: 'Suits the large, flat parcels where wide control and fast measurement both matter.' },
    { slug: 'plot-sub-division', why: 'Common on the eastern edge, where big parcels are divided into smaller plots.' },
    { slug: 'road-survey', why: 'Needed for new layouts and for roads that must be widened or levelled.' },
    { slug: 'pipeline-survey', why: 'Used for water and drainage lines that run a long way across open ground.' },
    { slug: 'drone-survey', why: 'Helps map very large, open parcels where walking every part would take too long.' },
  ],
  keepReady: [
    'The gat or survey numbers and the 7/12 extract for the land.',
    'The approximate area, so that we can plan the team and the time.',
    'Any sketch of how you want the plots or roads to run.',
  ],
  faqs: [
    {
      q: 'Is a drone survey useful in Hadapsar?',
      a: 'It can be, for large open parcels with few trees and buildings. It maps a wide area quickly. For plot corners and small details we still use total station on the ground. We will tell you which method, or which mix, suits your land.',
    },
    {
      q: 'How do you prepare a plot sub-division drawing?',
      a: 'We first measure the outer boundary, then mark the roads and plots on the drawing as you plan them, and calculate each area. We check that the plot areas add up to the total. You can then use the drawing for discussions with buyers or the authorities.',
    },
  ],
  nearby: ['wagholi', 'pune', 'kothrud'],
};

const wagholi: Area = {
  slug: 'wagholi',
  name: 'Wagholi',
  kind: 'Place',
  keyword: 'land surveyor in Wagholi',
  metaTitle: 'Land Surveyor in Wagholi, Pune | Moraya Land Surveyors',
  metaDescription:
    'Land surveyor in Wagholi, Pune: boundary survey, plot sub-division and drone survey for farmland and new layouts, by Moraya Land Surveyors.',
  intro: [
    'Wagholi is on the Pune-Ahmednagar road, on the north-eastern edge of the city, and it is growing quickly. Moraya Land Surveyors takes up survey work here from the Shivane office. A land surveyor in Wagholi spends much of the time on open land: measuring farm plots, marking boundaries and preparing layouts for new homes.',
    'Many buyers look at Wagholi because plots here are often larger than in the crowded parts of Pune. Large, new and changing land also brings more risk of confusion, for example about the true area, access to the road or the line between two fields. A measured survey is a practical way to remove those doubts before money changes hands.',
  ],
  land: [
    'Much of the land around Wagholi began as farmland and is now being turned into plotted layouts and housing projects. Farm land is usually described by survey or gat numbers and a 7/12 extract, and the fields often have irregular shapes. A boundary survey in Wagholi takes those papers, measures the land on the ground and shows how the two compare.',
    'Because plots here are often sold in groups, the quality of the layout matters. Are the plots the size they were said to be? Does each one touch a road? Are the roads wide enough and in the right place? A survey checks these things plot by plot. For very large holdings a drone survey can map the whole area first, and total station work can then fix the corners.',
  ],
  typicalJobs: [
    'Boundary survey of a farm plot, with the shape and the area marked on the drawing.',
    'Check of a plotted layout, to see that each plot matches the size and position promised.',
    'Plot sub-division of a gat into smaller plots with internal roads.',
    'Aerial map of a large open holding, as a base for planning.',
    'Level survey for a new road that connects a layout to the main road.',
  ],
  services: [
    { slug: 'boundary-survey', why: 'The usual first step for anyone buying or selling a farm plot on the city edge.' },
    { slug: 'plot-sub-division', why: 'Asked for when a gat is divided into smaller plots with roads and open space.' },
    { slug: 'drone-survey', why: 'Maps big open holdings quickly and gives a clear picture of the whole area.' },
    { slug: 'topographic-survey', why: 'Records levels and natural drains across land that was farmed for years.' },
    { slug: 'road-survey', why: 'Sets the route and levels of access roads that connect new layouts to the highway.' },
  ],
  keepReady: [
    'The 7/12 extract and the gat or survey number of the land.',
    'The sale agreement, with the area as written in it.',
    'A pin from your phone at the entrance of the land.',
  ],
  faqs: [
    {
      q: 'Can you measure my farm plot if the boundary stones are missing?',
      a: 'Yes. We use the papers, the land records and the points that remain on the ground, such as walls, trees and nalas, to measure the land. Where a boundary is unclear, we mark what we find and note it on the drawing. We do not decide ownership.',
    },
    {
      q: 'Why does the area on the ground differ from my 7/12 extract?',
      a: 'The area on the ground can differ from the paper for many reasons, such as old measurements, rounding or changes over time. A survey tells you the measured area. If the difference is large, speak to a lawyer or the land records office.',
    },
    {
      q: 'Can you survey land that is still under crops?',
      a: 'Yes, though standing crops slow the work and can hide boundary marks. If you can, choose a time when the field is clear. Otherwise tell us the crop and the access path, and we will plan the visit to cause as little damage as possible.',
    },
  ],
  nearby: ['hadapsar', 'pune', 'pimpri-chinchwad'],
};

/** Order here is the order on /service-areas, in the footer and in the sitemap. */
export const AREAS: readonly Area[] = [
  pune,
  pimpriChinchwad,
  hinjewadi,
  wakad,
  baner,
  kothrud,
  hadapsar,
  wagholi,
];

export function findArea(slug: string): Area | undefined {
  return AREAS.find((a) => a.slug === slug);
}

/** Short text for the cards on /service-areas. One line each, no repeated wording. */
export const AREA_BLURBS: Readonly<Record<string, string>> = {
  pune: 'Old city plots, hill slopes and new layouts across Pune, from our Shivane office.',
  'pimpri-chinchwad': 'Factory sites, housing plots and pipeline routes in the twin city.',
  hinjewadi: 'Large campus and township land, slopes and road work near the Infotech Park.',
  wakad: 'Open plots, apartment sites and plot sub-division near the highway.',
  baner: 'Hillside plots, older village land and new buildings on uneven ground.',
  kothrud: 'Old bungalow and society plots, and redevelopment surveys.',
  hadapsar: 'Flat eastern land: warehouses, plot sub-division, roads and pipelines.',
  wagholi: 'Farmland, plotted layouts and large open holdings on the Nagar road.',
};

/** Every word of text that belongs to one area page only (not the shared process or call-to-action). */
export function areaOwnText(area: Area): string {
  return [
    ...area.intro,
    ...area.land,
    ...area.typicalJobs,
    ...area.services.map((s) => s.why),
    ...area.keepReady,
    ...area.faqs.flatMap((f) => [f.q, f.a]),
  ].join(' ');
}

export const countWords = (text: string): number => text.split(/\s+/).filter(Boolean).length;

/** Same four steps on every area page. Kept short and generic, so it is not counted as area text. */
export const AREA_PROCESS: readonly { title: string; text: string }[] = [
  { title: 'Call or WhatsApp', text: 'Tell us the place, the plot size and what the drawing is for. Send a location pin if you can.' },
  { title: 'Site visit and scope', text: 'We visit, look at your papers and agree what will be measured and delivered.' },
  { title: 'Field survey and drawings', text: 'Our team measures with electronic total station and G.P.S., then prepares the drawings.' },
  { title: 'Delivery and support', text: 'We hand over the drawings, explain them, and answer questions from your architect or engineer.' },
];

/** Text for the /service-areas index page. */
export const AREAS_INDEX = {
  h1: 'Land Survey Service Areas in Pune and All India',
  metaTitle: 'Service Areas in Pune and All India | Moraya Land Surveyors',
  metaDescription:
    'Moraya Land Surveyors serves Pune, Pimpri-Chinchwad, Hinjewadi, Wakad, Baner, Kothrud, Hadapsar and Wagholi. We serve all India. Call us for your city.',
  /** The one sentence the Master Prompt asks for, word for word. */
  allIndia: 'We serve all India. Call us for your city.',
  intro: [
    'Moraya Land Surveyors is based in Shivane, Pune. Below are the parts of the Pune region where people ask for us most often. Each page explains the land and the surveys that are common in that area, so you can see what to expect before you call.',
    'Our office stays in Shivane. We do not run local offices in these areas. Our team travels to your site with electronic total station and G.P.S. equipment, and we agree the scope and the drawings with you before the field work starts.',
  ],
  otherCitiesTitle: 'Your city is not on this list?',
  otherCities:
    'We have pages only for places close to our office. That does not limit where we work. We take up land survey jobs in other cities and states too. Call or WhatsApp us with the city and the kind of survey you need, and we will tell you how we can help.',
} as const;
