import { ukWideMessage } from "./constants";
import { locationEmployerPrompts } from "./location-briefs";

export type LocationPageContent = {
  slug: string;
  metaTitle: string;
  metaDescription: string;
  keywords: string[];
  role: string;
  location: string;
  region: string;
  heroTitle: string;
  heroDescription: string;
  overview: string[];
  roles: string[];
  faqs: { question: string; answer: string }[];
  relatedLinks: { label: string; href: string }[];
};

function locationCoverageNote(location: string): string {
  return `${ukWideMessage} If you are hiring in ${location}, you deal directly with James.`;
}

function acrossRegionPhrase(location: string, region: string) {
  const normalizedLocation = location.toLowerCase();
  const normalizedRegion = region.toLowerCase().replace(/^the /, "");

  if (normalizedLocation === normalizedRegion) {
    return `across ${location}`;
  }

  return `across ${region}`;
}

function buildVehicleTechnicianLocation(
  location: string,
  region: string,
  slugSuffix: string,
  extraOverview?: string
): LocationPageContent {
  const slug = `vehicle-technician-recruitment-${slugSuffix}`;
  return {
    slug,
    role: "Vehicle Technician",
    location,
    region,
    metaTitle: `Vehicle Technician Recruitment ${location}`,
    metaDescription: `Vehicle technician and MOT tester recruitment in ${location}, ${region}. JLD Recruit Ltd finds skilled mechanics and workshop staff for garages and motor groups.`,
    keywords: [
      `vehicle technician jobs ${location}`,
      `MOT tester recruitment ${location}`,
      `mechanic jobs ${region}`,
      `garage recruitment ${location}`,
    ],
    heroTitle: `Vehicle Technician Recruitment ${location}`,
    heroDescription: `Specialist vehicle technician and MOT tester recruitment in ${location} and ${acrossRegionPhrase(location, region)}. We help garages, dealerships and motor groups find skilled mechanics through proactive sourcing and headhunting.`,
    overview: [
      `Recruiting skilled vehicle technicians in ${location} is competitive. Good mechanics and MOT testers are in demand, and the best candidates are often already employed — which is why a proactive recruitment approach matters.`,
      `JLD Recruit Ltd supports employers in ${location} and ${acrossRegionPhrase(location, region)} with permanent vehicle technician recruitment, MOT tester sourcing and workshop staff hiring. You deal directly with James — no call centres, no generic job board service.`,
      `We headhunt, screen and shortlist candidates who match your workshop requirements, salary expectations and team culture. Whether you need one technician or multiple MOT testers, we provide honest communication throughout.`,
      extraOverview ||
        `We also support motor groups and employers across ${region} and nationwide with automotive recruitment for prestige specialists, diagnostic technicians and workshop supervisors.`,
      locationCoverageNote(location),
    ],
    roles: [
      "Vehicle Technicians",
      "MOT Testers",
      "Diagnostic Technicians",
      "Master Technicians",
      "Mobile Vehicle Technicians",
    ],
    faqs: [
      {
        question: `Do you recruit vehicle technicians in ${location}?`,
        answer: `Yes. We actively recruit vehicle technicians, MOT testers and workshop mechanics in ${location} and across ${region}. View our current jobs page for live vacancies or contact us to discuss your hiring needs.`,
      },
      {
        question: "Is your service free for candidates?",
        answer:
          "Yes. Our recruitment service is free for candidates. We are paid by employers when a successful placement is made.",
      },
    ],
    relatedLinks: [
      { label: "View Current Jobs", href: "/jobs" },
      { label: "Vehicle Technician Recruitment", href: "/recruitment/vehicle-technician-recruitment" },
      { label: "Automotive Recruitment", href: "/recruitment/automotive-recruitment" },
    ],
  };
}

function buildHgvLocation(city: string, slugSuffix: string, region = "UK"): LocationPageContent {
  return {
    slug: `hgv-recruitment-${slugSuffix}`,
    role: "HGV Technician",
    location: city,
    region,
    metaTitle: `HGV Technician Recruitment ${city}`,
    metaDescription: `HGV and commercial vehicle technician recruitment in ${city}. Fleet maintenance engineers, trailer technicians and workshop mechanics across the UK.`,
    keywords: [
      `HGV technician jobs ${city}`,
      `commercial vehicle mechanic ${city}`,
      `HGV recruitment ${city}`,
    ],
    heroTitle: `HGV Technician Recruitment ${city}`,
    heroDescription: `HGV and commercial vehicle technician recruitment in ${city} and surrounding areas. We find skilled fleet maintenance engineers and workshop mechanics for transport operators and commercial vehicle workshops.`,
    overview: [
      `HGV technician recruitment in ${city} requires understanding of heavy vehicle diagnostics, fleet maintenance and the certifications relevant to commercial workshops.`,
      `JLD Recruit Ltd recruits HGV technicians, commercial vehicle mechanics and fleet maintenance engineers for workshops and transport operators in ${city} and across the UK.`,
      `Our proactive headhunting approach reaches employed technicians who may be open to the right opportunity — particularly valuable for hard-to-fill fleet and workshop roles.`,
      `Permanent HGV recruitment for workshops and transport operators in ${city} and across the UK.`,
      ...(city === "Glasgow"
        ? [
            "Employers looking for an HGV mechanic or technician in Glasgow, or elsewhere in Scotland, can brief James here. The same search covers England, Wales and Northern Ireland.",
          ]
        : []),
      locationCoverageNote(city),
    ],
    roles: [
      "HGV Technicians",
      "Commercial Vehicle Mechanics",
      "Fleet Maintenance Engineers",
      "Trailer Technicians",
    ],
    faqs: [
      {
        question: `Do you recruit HGV technicians in ${city}?`,
        answer: `Yes. We support HGV and commercial vehicle technician recruitment in ${city} and nationwide. Contact James to discuss your vacancy requirements.`,
      },
    ],
    relatedLinks: [
      { label: "HGV Recruitment", href: "/recruitment/hgv-recruitment" },
      { label: "HGV technician salary guide", href: "/insights/hgv-technician-salary-guide-2026" },
      { label: "Current Jobs", href: "/jobs" },
    ],
  };
}

function buildLiftLocation(city: string, slugSuffix: string): LocationPageContent {
  return {
    slug: `lift-engineer-recruitment-${slugSuffix}`,
    role: "Lift Engineer",
    location: city,
    region: "UK",
    metaTitle: `Lift Engineer Recruitment ${city}`,
    metaDescription: `Lift engineer recruitment in ${city}. Service, installation and maintenance engineers for lift companies and building services providers.`,
    keywords: [
      `lift engineer jobs ${city}`,
      `escalator engineer recruitment ${city}`,
      `lift engineer recruitment ${city}`,
    ],
    heroTitle: `Lift Engineer Recruitment ${city}`,
    heroDescription: `Specialist lift engineer recruitment in ${city}. We find service engineers, installation engineers and escalator engineers for lift companies and building services businesses.`,
    overview: [
      `Lift engineer recruitment in ${city} demands sector-specific knowledge. Employers need engineers with relevant safety training, product experience and the ability to work independently on service and installation projects.`,
      `JLD Recruit Ltd recruits lift engineers, escalator engineers and lift service engineers for companies in ${city} and across the UK through proactive sourcing and headhunting.`,
      `We understand the difference between service, repair and installation roles — and we screen candidates for the qualifications and experience your business requires.`,
      locationCoverageNote(city),
    ],
    roles: [
      "Lift Service Engineers",
      "Lift Repair Engineers",
      "Lift Installation Engineers",
      "Lift Modernisation Engineers",
    ],
    faqs: [
      {
        question: `Do you recruit lift engineers in ${city}?`,
        answer: `Yes. We provide lift engineer recruitment support in ${city} and nationwide for service, maintenance and installation roles.`,
      },
    ],
    relatedLinks: [
      { label: "Lift Engineer Recruitment", href: "/recruitment/lift-engineer-recruitment" },
      { label: "Gate & Door Recruitment", href: "/recruitment/gate-door-recruitment" },
    ],
  };
}

function buildFireSecurityLocation(
  location: string,
  slugSuffix: string,
  region = "UK"
): LocationPageContent {
  return {
    slug: `fire-security-recruitment-${slugSuffix}`,
    role: "Fire & Security Engineer",
    location,
    region,
    metaTitle: `Fire & Security Engineer Recruitment ${location}`,
    metaDescription: `Fire and security engineer recruitment in ${location}. Installation, commissioning and service engineers for fire alarm, CCTV and access control systems.`,
    keywords: [
      `fire and security engineer jobs ${location}`,
      `fire alarm engineer recruitment ${location}`,
      `CCTV engineer jobs ${location}`,
    ],
    heroTitle: `Fire & Security Engineer Recruitment ${location}`,
    heroDescription: `Fire and security engineer recruitment in ${location}. We recruit installation, commissioning and service engineers for fire detection, CCTV, access control and intruder alarm systems.`,
    overview: [
      `Fire and security recruitment in ${location} requires engineers who understand relevant British Standards, system programming, fault finding and the practical realities of commercial installations.`,
      `JLD Recruit Ltd recruits fire alarm engineers, security engineers, CCTV installers and access control engineers for growing companies in ${location} and across ${region}.`,
      `We use proactive sourcing to reach experienced engineers — including those not actively applying on job boards — for both installation and maintenance roles.`,
      locationCoverageNote(location),
    ],
    roles: [
      "Fire Alarm Engineers",
      "Security Engineers",
      "CCTV Installers",
      "Access Control Engineers",
      "Commissioning Engineers",
    ],
    faqs: [
      {
        question: `Do you recruit fire and security engineers in ${location}?`,
        answer: `Yes. We actively recruit fire and security engineers in ${location}. Check our jobs page for current vacancies or contact us about your hiring requirements.`,
      },
    ],
    relatedLinks: [
      { label: "Fire & Security Recruitment", href: "/recruitment/fire-security-recruitment" },
      { label: "Current Jobs", href: "/jobs" },
    ],
  };
}

function buildRefrigerationLocation(
  location: string,
  slugSuffix: string
): LocationPageContent {
  return {
    slug: `refrigeration-recruitment-${slugSuffix}`,
    role: "Refrigeration Engineer",
    location,
    region: slugSuffix === "south-west" ? "South West" : "UK",
    metaTitle: `Refrigeration Engineer Recruitment ${location}`,
    metaDescription: `Refrigeration, HVAC and air conditioning engineer recruitment in ${location}. Chiller, F-Gas and service engineers UK-wide.`,
    keywords: [
      `refrigeration engineer jobs ${location}`,
      `HVAC recruitment ${location}`,
      `air conditioning engineer ${location}`,
      `refrigeration recruitment ${location}`,
    ],
    heroTitle: `Refrigeration Engineer Recruitment ${location}`,
    heroDescription: `Refrigeration, HVAC and air conditioning engineer recruitment in ${location}. We find chiller engineers, F-Gas technicians and service engineers for commercial and industrial clients UK-wide.`,
    overview: [
      `Refrigeration and HVAC recruitment in ${location} requires engineers with relevant F-Gas qualifications, commercial system experience and strong service skills.`,
      `JLD Recruit Ltd recruits refrigeration engineers, chiller engineers, air conditioning engineers and HVAC technicians for service companies and contractors in ${location} and across the UK.`,
      `Our proactive headhunting approach helps employers reach experienced engineers who are not always visible on job boards.`,
      locationCoverageNote(location),
    ],
    roles: [
      "Refrigeration Engineers",
      "HVAC Engineers",
      "Chiller Engineers",
      "Air Conditioning Engineers",
      "Commercial Refrigeration Engineers",
    ],
    faqs: [
      {
        question: `Do you recruit refrigeration engineers in ${location}?`,
        answer: `Yes. We provide refrigeration and HVAC recruitment support in ${location} and nationwide. Contact James to discuss your vacancy.`,
      },
    ],
    relatedLinks: [
      { label: "Refrigeration Recruitment", href: "/recruitment/refrigeration-recruitment" },
      { label: "Current Jobs", href: "/jobs" },
    ],
  };
}

function buildGateLocation(
  location: string,
  slugSuffix: string,
  region = "UK"
): LocationPageContent {
  return {
    slug: `gate-engineer-recruitment-${slugSuffix}`,
    role: "Gate Engineer",
    location,
    region,
    metaTitle: `Gate Engineer Recruitment ${location}`,
    metaDescription: `Gate, automatic door and industrial door engineer recruitment in ${location}. Installation, service and maintenance engineers UK-wide.`,
    keywords: [
      `gate engineer jobs ${location}`,
      `automatic door engineer recruitment ${location}`,
      `industrial door engineer ${location}`,
    ],
    heroTitle: `Gate Engineer Recruitment ${location}`,
    heroDescription: `Gate, automatic door and industrial door engineer recruitment in ${location}. We recruit installation, service and maintenance engineers for door companies and building services providers UK-wide.`,
    overview: [
      `Gate and door engineering recruitment in ${location} requires engineers with product knowledge across automatic doors, industrial doors, roller shutters and entrance systems.`,
      `JLD Recruit Ltd recruits gate engineers, automatic door engineers, industrial door engineers and roller shutter engineers for companies in ${location} and across ${region}.`,
      `Our headhunting approach reaches experienced engineers who may not be actively applying online — particularly valuable for hard-to-fill service roles.`,
      locationCoverageNote(location),
    ],
    roles: [
      "Gate Engineers",
      "Automatic Door Engineers",
      "Industrial Door Engineers",
      "Roller Shutter Engineers",
      "Barrier Engineers",
    ],
    faqs: [
      {
        question: `Do you recruit gate engineers in ${location}?`,
        answer: `Yes. We provide gate and door engineer recruitment support in ${location} and nationwide. Contact James to discuss your hiring requirements.`,
      },
    ],
    relatedLinks: [
      { label: "Gate & Door Recruitment", href: "/recruitment/gate-door-recruitment" },
      { label: "Current Jobs", href: "/jobs" },
    ],
  };
}

export const locationPages: LocationPageContent[] = [
  buildVehicleTechnicianLocation("Devon", "the South West", "devon"),
  buildVehicleTechnicianLocation("Cornwall", "the South West", "cornwall"),
  buildVehicleTechnicianLocation("Plymouth", "Devon", "plymouth"),
  buildVehicleTechnicianLocation("Exeter", "Devon", "exeter"),
  buildVehicleTechnicianLocation("Torquay", "Devon", "torquay"),
  buildVehicleTechnicianLocation("Barnstaple", "Devon", "barnstaple"),
  buildVehicleTechnicianLocation("Bournemouth", "Dorset", "bournemouth"),
  buildVehicleTechnicianLocation("Macclesfield", "Cheshire", "macclesfield"),
  buildHgvLocation("Nottingham", "nottingham"),
  buildHgvLocation("Birmingham", "birmingham"),
  buildHgvLocation("Manchester", "manchester"),
  buildHgvLocation("Leeds", "leeds"),
  buildHgvLocation("London", "london"),
  buildHgvLocation("Devon", "devon"),
  buildHgvLocation("Glasgow", "glasgow", "Scotland"),
  buildLiftLocation("London", "london"),
  buildLiftLocation("Birmingham", "birmingham"),
  buildLiftLocation("Manchester", "manchester"),
  buildLiftLocation("Glasgow", "glasgow"),
  buildLiftLocation("Devon", "devon"),
  buildFireSecurityLocation("Birmingham", "birmingham"),
  buildFireSecurityLocation("Manchester", "manchester"),
  buildFireSecurityLocation("Devon", "devon", "the South West"),
  buildFireSecurityLocation("Cornwall", "cornwall", "the South West"),
  buildFireSecurityLocation("London", "london"),
  buildFireSecurityLocation("Essex", "essex", "East Anglia"),
  buildFireSecurityLocation("Yorkshire", "yorkshire", "Yorkshire & Lancashire"),
  buildFireSecurityLocation("Cheshire", "cheshire", "the North West"),
  buildFireSecurityLocation("Dorset", "dorset", "the South West"),
  buildFireSecurityLocation("Barnstaple", "barnstaple", "Devon"),
  buildFireSecurityLocation("Midlands", "midlands"),
  buildRefrigerationLocation("London", "london"),
  buildRefrigerationLocation("Birmingham", "birmingham"),
  buildRefrigerationLocation("Bristol", "bristol"),
  buildRefrigerationLocation("South West", "south-west"),
  buildGateLocation("London", "london"),
  buildGateLocation("Midlands", "midlands"),
  buildGateLocation("Colchester", "colchester", "Essex"),
  buildVehicleTechnicianLocation("Bristol", "the West of England", "bristol"),
];

const pageFocus: Record<string, string> = {
  "vehicle-technician-recruitment-devon":
    "This Devon page is for garages and dealerships whose workshop is in the county, including a vacancy based in a Devon town such as Barnstaple. Plymouth, Exeter, Torquay and Barnstaple each have their own page because those commutes are not the same workplace.",
  "vehicle-technician-recruitment-cornwall":
    "Cornwall workshops sit west of the Tamar. A technician vacancy based in Plymouth is a Devon job and is not listed here as Cornwall work. Use this page for a Cornwall garage, MOT bay or dealership brief.",
  "vehicle-technician-recruitment-plymouth":
    "Plymouth is the city workshop search, covering garages and dealerships in the city and on the Devon side of the Tamar. A role based in Exeter, Torquay or Barnstaple is not a Plymouth job. If it is shown here, it is a nearby vacancy and keeps its own workplace.",
  "vehicle-technician-recruitment-exeter":
    "Exeter is the county-city search for mid and east Devon workshops. A role based in Exeter is the Exeter vacancy. A role based in Plymouth, Torquay or Barnstaple may be shown as nearby and keeps the town named on the advert.",
  "vehicle-technician-recruitment-torquay":
    "Torquay means a Torbay workshop on the south Devon coast. Barnstaple is north Devon. An open role based in one of those towns is not presented as a job in the other.",
  "vehicle-technician-recruitment-barnstaple":
    "Barnstaple is the north Devon workshop page. A current vehicle technician vacancy based in Barnstaple belongs here. Plymouth, Exeter and Torquay roles are nearby Devon vacancies, not Barnstaple jobs.",
  "vehicle-technician-recruitment-bournemouth":
    "Bournemouth is the Dorset coastal workshop page. The motor vehicle technician advert based in Bournemouth is the matching vacancy. Devon towns are a different county and stay on the Devon pages.",
  "vehicle-technician-recruitment-macclesfield":
    "Macclesfield is the Cheshire workshop page. The previous Macclesfield vacancy has been filled and is not an open application. This commercial page remains the place to brief a new Cheshire garage role.",
  "vehicle-technician-recruitment-bristol":
    "Bristol is the West of England city page for garages and dealerships in the city. It is separate from the Devon, Cornwall and South West county pages, which cover different workshops.",
  "hgv-recruitment-nottingham":
    "Nottingham is the East Midlands page for permanent HGV technicians and fleet workshop staff. It is not an HGV driver vacancy and it is not temporary cover. Birmingham is a separate West Midlands page.",
  "hgv-recruitment-birmingham":
    "Birmingham is the West Midlands page for permanent commercial-vehicle workshop recruitment. A Nottingham or Manchester workshop is a different depot and is not described as a Birmingham job.",
  "hgv-recruitment-manchester":
    "Manchester is the Greater Manchester page for permanent HGV technicians and fleet maintenance. Leeds is across the Pennines and has its own page. This is workshop recruitment, not driver recruitment.",
  "hgv-recruitment-leeds":
    "Leeds is the West Yorkshire page for permanent HGV and commercial workshop roles. Manchester and Birmingham keep their own pages. Driver vacancies and temporary staffing are not this search.",
  "hgv-recruitment-london":
    "London is the page for permanent HGV technicians based at London depots and workshops. A Midlands workshop vacancy stays on the Midlands page. This is not a search for HGV drivers.",
  "hgv-recruitment-devon":
    "Devon is the South West page for permanent HGV technicians and commercial workshops. A workshop outside Devon is not described as a Devon depot. Glasgow is the Scotland page.",
  "hgv-recruitment-glasgow":
    "Glasgow is the Scotland page for permanent HGV technicians and fleet workshops. Employers elsewhere in Scotland can brief James here. The same UK service covers England, Wales and Northern Ireland, and it does not recruit HGV drivers.",
  "lift-engineer-recruitment-london":
    "London is the page for lift service, repair and call-out engineers whose patch is in London. A current London lift advert is based in London. Devon and the other city pages are different patches.",
  "lift-engineer-recruitment-birmingham":
    "Birmingham is the West Midlands page for lift service, repair and installation. London call-out work is not a Birmingham job. The national lift page explains the disciplines James recruits.",
  "lift-engineer-recruitment-manchester":
    "Manchester is the Greater Manchester page for lift service and installation. A North Wales and North West role covers more than Manchester and keeps the area named on that vacancy.",
  "lift-engineer-recruitment-glasgow":
    "Glasgow is the Scotland page for lift service, repair and installation. There is no separate Edinburgh page. A Scotland brief comes to James here or through the national lift page.",
  "lift-engineer-recruitment-devon":
    "Devon is the county page for lift service, repair and installation across Devon and the wider South West. London, Birmingham, Manchester and Glasgow are separate patches with their own pages.",
  "fire-security-recruitment-birmingham":
    "Birmingham is the West Midlands city page for fire, intruder, CCTV and access-control engineers. The Midlands page is for a brief that is not limited to the city. Manchester and Cheshire have their own pages.",
  "fire-security-recruitment-manchester":
    "Manchester is the Greater Manchester page for fire and security installation, commissioning and service. Cheshire, including a Hale vacancy, is a different page. The workplace on the advert decides which page applies.",
  "fire-security-recruitment-devon":
    "Devon is the county page for fire, intruder, CCTV and access-control work based in Devon. Dorset is the neighbouring county and has its own page. Barnstaple also has a town page for north Devon.",
  "fire-security-recruitment-cornwall":
    "Cornwall is the page for fire and security engineers based west of the Tamar. A Devon vacancy is not automatically a Cornwall job. Installation and service briefs for Cornwall come to James here.",
  "fire-security-recruitment-london":
    "London is the page for fire and security engineers working across London boroughs on installation, commissioning and service. Essex and the Midlands are different searches with their own pages.",
  "fire-security-recruitment-essex":
    "Essex is the East Anglia page for fire and security installation and service. Colchester gate and door recruitment is a different trade and a different page. A London borough vacancy stays on the London page.",
  "fire-security-recruitment-yorkshire":
    "Yorkshire is the page for fire and security engineers based in Yorkshire, including a town such as Castleford when the advert says so. Lancashire is not added to this page unless the vacancy covers it.",
  "fire-security-recruitment-cheshire":
    "Cheshire is the page for a fire and security brief whose advert names Cheshire or a Cheshire workplace. The Hale security advert names Hale. Hale is often described with the Cheshire postal area, while Hale Ward is in Trafford, so this page does not rename that workplace as Manchester. A North West commissioning role is wider than one town.",
  "fire-security-recruitment-dorset":
    "Dorset is the page for fire and security employers whose work is based in Dorset. Devon is the neighbouring county and is briefed on the Devon page, not here.",
  "fire-security-recruitment-barnstaple":
    "Barnstaple is the north Devon town page for fire and security installation and service. The Devon county page covers the wider county. A Dorset brief does not belong on this town page.",
  "fire-security-recruitment-midlands":
    "The Midlands page is for a fire and security brief that covers the region rather than one city. Birmingham has its own page when the workplace is the city.",
  "refrigeration-recruitment-london":
    "London is the page for refrigeration, air-conditioning and HVAC service or installation based in London. Bristol and Birmingham have their own pages. F-gas is relevant only when the role handles those gases.",
  "refrigeration-recruitment-birmingham":
    "Birmingham is the West Midlands page for refrigeration and air-conditioning service and installation. London plant and Bristol cold storage are different workplaces and keep their own pages.",
  "refrigeration-recruitment-bristol":
    "Bristol is the page for refrigeration and air-conditioning employers serving the city, including food retail and cold storage based there. The South West regional page is for a brief wider than the city.",
  "refrigeration-recruitment-south-west":
    "The South West page is for a refrigeration or HVAC brief that is wider than one city. A vacancy based in Bristol can also appear on the Bristol page. Here it keeps Bristol as its workplace rather than being renamed as a regional job.",
  "gate-engineer-recruitment-london":
    "London is the page for gate, barrier, automatic door and industrial door installation, breakdown and planned service based in London. A pedestrian-door salary figure is not the pay for this work.",
  "gate-engineer-recruitment-midlands":
    "The Midlands page is for gate, barrier and industrial door employers across the region. A vacancy based in one town, such as Milton Keynes or Castleford, keeps that town on the vacancy and is not relabelled as the whole Midlands.",
  "gate-engineer-recruitment-colchester":
    "Colchester is the Essex page for gate, barrier and industrial door engineers, including employers who also cover the rest of East Anglia. Great Brickhill and Milton Keynes are different workplaces and stay on their own vacancies.",
};

const guideForRole: Record<string, { label: string; href: string }> = {
  "Vehicle Technician": {
    label: "Vehicle technician salary guide",
    href: "/insights/vehicle-technician-salary-guide-2026",
  },
  "HGV Technician": {
    label: "HGV technician salary guide",
    href: "/insights/hgv-technician-salary-guide-2026",
  },
  "Lift Engineer": {
    label: "Lift engineer salary guide",
    href: "/insights/lift-engineer-salary-guide-2026",
  },
  "Fire & Security Engineer": {
    label: "How to recruit fire and security engineers",
    href: "/insights/how-to-recruit-fire-security-engineers",
  },
  "Refrigeration Engineer": {
    label: "Refrigeration salary guide",
    href: "/insights/refrigeration-engineer-salary-guide-2026",
  },
  "Gate Engineer": {
    label: "Gate engineer salary guide",
    href: "/insights/gate-engineer-salary-guide-2026",
  },
};

for (const page of locationPages) {
  const focus = pageFocus[page.slug];
  const prompt = locationEmployerPrompts[page.slug];
  if (!focus || !prompt) {
    throw new Error(`Missing location focus for ${page.slug}`);
  }
  const placeName = page.location === "South West" ? "the South West" : page.location;
  page.heroDescription = page.heroDescription.replaceAll(`in ${page.location}`, `in ${placeName}`);
  page.metaDescription = page.metaDescription.replaceAll(`in ${page.location}`, `in ${placeName}`);
  page.overview = [
    prompt,
    focus,
    `A vacancy based in ${placeName} is listed in this area. A vacancy that names several towns, or a wider patch, is listed as regional coverage. A vacancy based in another town is listed as nearby. The advert keeps its own workplace.`,
    locationCoverageNote(page.location),
  ];
  const extras = [
    { label: `Discuss a ${page.role.toLowerCase()} vacancy with James`, href: "/contact" },
    guideForRole[page.role],
    { label: "UK Coverage", href: "/uk-coverage" },
  ].filter((link): link is { label: string; href: string } => Boolean(link));
  for (const link of extras) {
    if (!page.relatedLinks.some((existing) => existing.href === link.href)) {
      page.relatedLinks.push(link);
    }
  }
}

export const coverageAreas = [
  // Major cities — England
  "London",
  "Birmingham",
  "Manchester",
  "Leeds",
  "Liverpool",
  "Sheffield",
  "Bristol",
  "Newcastle",
  "Nottingham",
  "Leicester",
  "Coventry",
  "Southampton",
  "Portsmouth",
  "Brighton",
  "Reading",
  "Milton Keynes",
  "Oxford",
  "Cambridge",
  "Norwich",
  "Derby",
  "Stoke-on-Trent",
  "Wolverhampton",
  "Hull",
  "York",
  "Middlesbrough",
  "Sunderland",
  "Blackpool",
  "Preston",
  "Bolton",
  "Swindon",
  "Gloucester",
  "Cheltenham",
  "Bath",
  // Major cities — Scotland
  "Edinburgh",
  "Glasgow",
  "Aberdeen",
  "Dundee",
  // Major cities — Wales
  "Cardiff",
  "Swansea",
  // South West (core activity)
  "Devon",
  "Cornwall",
  "Plymouth",
  "Exeter",
  "Torquay",
  "Bournemouth",
  "Dorset",
  // Regions
  "Cheshire",
  "Lancashire",
  "Yorkshire",
  "Midlands",
  "North West",
  "North East",
  "South East",
  "East Anglia",
  "Wales",
  "Scotland",
];

export function getLocationPage(slug: string) {
  return locationPages.find((page) => page.slug === slug);
}

export function getLocationPageLinks() {
  return locationPages.map((page) => ({
    label: page.metaTitle,
    href: `/locations/${page.slug}`,
    role: page.role,
  }));
}
