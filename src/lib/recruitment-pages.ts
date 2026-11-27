export type SeoPageContent = {
  slug: string;
  metaTitle: string;
  metaDescription: string;
  keywords: string[];
  heroEyebrow: string;
  heroTitle: string;
  heroDescription: string;
  overview: string[];
  whyChoose: { title: string; description: string }[];
  roles: string[];
  faqs: { question: string; answer: string }[];
  relatedLinks: { label: string; href: string }[];
  employerPaths?: { label: string; href: string }[];
  vacancyNote?: string;
  absoluteTitle?: boolean;
};

const sharedWhyChoose = [
  {
    title: "Specialist engineering recruitment",
    description:
      "We focus on lift, fire & security, gate & door, refrigeration and automotive engineering roles — not generic office recruitment.",
  },
  {
    title: "Direct access to James",
    description:
      "No call centres or hand-offs. You deal directly with your recruiter throughout the entire hiring process.",
  },
  {
    title: "Proactive headhunting",
    description:
      "We do not wait for applications. We use targeted outreach, LinkedIn sourcing and headhunting to reach the right candidates.",
  },
  {
    title: "Fixed fee recruitment available",
    description:
      "Transparent, fair fees without corporate markups. We agree terms upfront so there are no surprises.",
  },
];

export const recruitmentPages: SeoPageContent[] = [
  {
    slug: "automotive-recruitment",
    metaTitle: "Automotive & HGV Recruitment UK",
    metaDescription:
      "Automotive and HGV recruitment for vehicle technicians, MOT testers, diagnostic technicians, master technicians, HGV mechanics and mobile vehicle technicians UK-wide.",
    keywords: [
      "automotive recruitment agency",
      "vehicle technician recruitment",
      "HGV technician recruitment",
      "vehicle technician recruitment UK",
    ],
    heroEyebrow: "Automotive & HGV Recruitment",
    heroTitle: "Automotive & HGV Recruitment",
    heroDescription:
      "UK automotive recruitment for garages, dealerships and fleet workshops. Light vehicle and MOT hiring, and HGV workshop hiring, each have their own page.",
    overview: [
      "This is the broader page for permanent automotive recruitment. It is for garages, dealerships and fleet workshops, not for manufacturing, OEM engineering or car sales.",
      "Choose the workshop before you send the brief. Light vehicle, diagnostics and MOT testing stay on the vehicle technician page. A heavy commercial workshop stays on the HGV page. Both links are the next step, and the two searches keep their own URLs.",
      "Discuss a vacancy with James and tell him the workplace, the vehicles and whether the hire is a one-off or a repeated workshop need. Permanent recruitment is the service. Temporary cover is not.",
      "We recruit permanently for garages, dealerships, fleet operators and motor groups across England, Scotland, Wales and Northern Ireland.",
    ],
    employerPaths: [
      { label: "Light vehicle and MOT tester recruitment", href: "/recruitment/vehicle-technician-recruitment" },
      { label: "HGV and fleet workshop recruitment", href: "/recruitment/hgv-recruitment" },
      { label: "Discuss an automotive vacancy with James", href: "/contact" },
    ],
    whyChoose: sharedWhyChoose,
    roles: [
      "Vehicle Technicians",
      "MOT Testers",
      "Diagnostic Technicians",
      "Master Technicians",
      "HGV Technicians",
      "Mobile Vehicle Technicians",
    ],
    faqs: [
      {
        question: "What automotive roles do you recruit for?",
        answer:
          "We recruit vehicle technicians, mechanics, MOT testers, diagnostic technicians, workshop supervisors, prestige specialists and fleet maintenance staff for garages, dealerships and motor groups across the UK.",
      },
      {
        question: "Do you recruit for independent garages?",
        answer:
          "Yes. We work with independent garages, family-run motor businesses and larger motor groups. Our personal, direct service suits owner-managed businesses particularly well.",
      },
    ],
    relatedLinks: [
      { label: "Hire a vehicle technician or MOT tester", href: "/recruitment/vehicle-technician-recruitment" },
      { label: "Recruit HGV technicians for a fleet workshop", href: "/recruitment/hgv-recruitment" },
      { label: "Vehicle technician salary guide", href: "/insights/vehicle-technician-salary-guide-2026" },
      { label: "Devon vehicle technicians", href: "/locations/vehicle-technician-recruitment-devon" },
      { label: "Discuss an automotive vacancy with James", href: "/contact" },
    ],
  },
  {
    slug: "vehicle-technician-recruitment",
    metaTitle: "Vehicle Technician Recruitment UK",
    metaDescription:
      "Vehicle technician recruitment for garages, dealerships and motor groups. MOT testers, diagnostic technicians and workshop staff across Devon, Cornwall and the UK.",
    keywords: [
      "vehicle technician recruitment",
      "MOT tester recruitment",
      "garage technician jobs",
      "vehicle technician jobs Devon",
    ],
    heroEyebrow: "Vehicle Technician Recruitment",
    heroTitle: "Vehicle Technician & MOT Tester Recruitment",
    heroDescription:
      "Hiring a vehicle technician or MOT tester? This page is for permanent workshop roles at garages, dealerships and motor groups across the UK.",
    overview: [
      "Tell James the workshop, whether the role is MOT and repair, diagnostics or servicing, which MOT class and authorisation are required, and whether Saturdays are worked. Keep basic pay and any bonus separate.",
      "We headhunt, source and screen vehicle technicians, MOT testers and diagnostic specialists who match your workshop, the vehicles it sees, and the salary you can offer.",
      "Devon and Dorset each have current workshop examples. The Barnstaple and Torquay MOT adverts stay on those towns, and the Bournemouth advert stays in Bournemouth. A candidate registers separately from this employer brief.",
      "Whether you need one technician for a stable long-term role or several MOT testers for a motor group, you deal directly with James.",
    ],
    employerPaths: [
      { label: "Devon workshops", href: "/locations/vehicle-technician-recruitment-devon" },
      { label: "Bournemouth workshop advert", href: "/jobs/motor-vehicle-technician-bournemouth" },
      { label: "Barnstaple MOT advert", href: "/jobs/vehicle-technician-mot-barnstaple" },
      { label: "Torquay MOT advert", href: "/jobs/vehicle-technician-mot-torquay" },
      { label: "Vehicle technician salary guide", href: "/insights/vehicle-technician-salary-guide-2026" },
      { label: "Candidates: register separately", href: "/job-seekers" },
    ],
    whyChoose: sharedWhyChoose,
    roles: [
      "Vehicle Technicians",
      "MOT Testers",
      "Diagnostic Technicians",
      "Light Vehicle Technicians",
      "Workshop Mechanics",
      "Master Technicians",
    ],
    faqs: [
      {
        question: "Do you recruit MOT testers?",
        answer:
          "Yes. MOT tester recruitment is a regular part of our automotive work. We recruit both qualified MOT testers and experienced technicians where MOT qualification is desirable but not essential.",
      },
      {
        question: "Which areas do you cover for vehicle technician recruitment?",
        answer:
          "We recruit vehicle technicians across the UK with strong activity in Devon, Cornwall, Dorset, the Midlands, London and major cities. View our location pages or current jobs for active vacancies.",
      },
    ],
    relatedLinks: [
      { label: "Devon", href: "/locations/vehicle-technician-recruitment-devon" },
      { label: "Cornwall", href: "/locations/vehicle-technician-recruitment-cornwall" },
      { label: "Vehicle technician salary guide", href: "/insights/vehicle-technician-salary-guide-2026" },
      { label: "HGV recruitment", href: "/recruitment/hgv-recruitment" },
      { label: "Discuss a vehicle technician vacancy with James", href: "/contact" },
      { label: "View Current Jobs", href: "/jobs" },
    ],
  },
  {
    slug: "hgv-recruitment",
    metaTitle: "HGV Technician Recruitment UK",
    metaDescription:
      "HGV and commercial vehicle technician recruitment for workshops, fleet operators and transport businesses across the UK.",
    keywords: [
      "HGV technician recruitment",
      "commercial vehicle mechanic recruitment",
      "HGV recruitment agency",
      "fleet maintenance recruitment",
    ],
    heroEyebrow: "HGV Recruitment",
    heroTitle: "HGV & Commercial Vehicle Technician Recruitment",
    heroDescription:
      "Recruitment for HGV technicians, commercial vehicle mechanics, fleet maintenance engineers and trailer technicians across workshops and transport operators UK-wide.",
    overview: [
      "HGV and commercial vehicle technician recruitment requires sector-specific knowledge. Employers need candidates who understand heavy vehicle diagnostics, fleet maintenance schedules, trailer systems and the certifications relevant to commercial workshops.",
      "JLD Recruit Ltd recruits HGV technicians and commercial vehicle mechanics for independent workshops, fleet maintenance teams and transport operators who need reliable, experienced technical staff.",
      "Our proactive sourcing approach reaches candidates who may not be actively searching — including employed technicians open to the right opportunity.",
      "We support permanent HGV recruitment UK-wide for workshops, fleet operators and transport businesses.",
      "Separate a depot workshop, a fleet workshop and mobile coverage, and say whether the role needs trailer work, diagnostics or a particular shift. This page is permanent HGV technician recruitment. It is not HGV driver recruitment, emergency recovery or temporary cover. Light vehicle and MOT hiring stays on the vehicle technician page.",
      "To brief the vacancy, use the contact form and name the depot town, the service patch and the travel. Employers in Wales and Northern Ireland start here and on the UK coverage guide, because those nations do not have a separate city page. Scotland can start from the Glasgow page. That page does not add a Glasgow office.",
    ],
    employerPaths: [
      { label: "Discuss an HGV vacancy with James", href: "/contact" },
      { label: "UK coverage, including Wales", href: "/uk-coverage#wales" },
      { label: "Northern Ireland briefing route", href: "/uk-coverage#northern-ireland" },
      { label: "HGV recruitment in Glasgow", href: "/locations/hgv-recruitment-glasgow" },
      { label: "HGV technician salary guide", href: "/insights/hgv-technician-salary-guide-2026" },
    ],
    whyChoose: sharedWhyChoose,
    roles: [
      "HGV Technicians",
      "Commercial Vehicle Mechanics",
      "Fleet Maintenance Engineers",
      "Trailer Technicians",
      "PCV Technicians",
    ],
    faqs: [
      {
        question: "Do you recruit HGV technicians nationwide?",
        answer:
          "Yes. We cover HGV and commercial vehicle technician recruitment across England, Scotland, Wales and Northern Ireland, including Glasgow, the Midlands, London, Manchester, Leeds, Birmingham, Nottingham and the South West.",
      },
    ],
    relatedLinks: [
      { label: "HGV recruitment in Glasgow", href: "/locations/hgv-recruitment-glasgow" },
      { label: "HGV technician salary guide", href: "/insights/hgv-technician-salary-guide-2026" },
      { label: "Vehicle technician recruitment", href: "/recruitment/vehicle-technician-recruitment" },
      { label: "Automotive recruitment", href: "/recruitment/automotive-recruitment" },
    ],
  },
  {
    slug: "lift-engineer-recruitment",
    metaTitle: "Lift Engineer Recruitment Agency UK | JLD Recruit",
    absoluteTitle: true,
    metaDescription:
      "Lift engineer recruitment agency for service, repair, installation and modernisation roles. NVQ Level 3 and Level 4 lift engineers UK-wide.",
    keywords: [
      "lift engineer recruitment",
      "lift recruitment agency",
      "lift service engineer jobs",
      "NVQ lift engineer recruitment",
    ],
    heroEyebrow: "Lift Engineer Recruitment",
    heroTitle: "Lift Engineer Recruitment",
    heroDescription:
      "Specialist lift engineer recruitment for service, repair, installation and maintenance roles with lift companies and building services providers across the UK.",
    overview: [
      "A service route, repairs, installation and modernisation are different briefs. Tell James the equipment, the patch, the call-out rota and whether a qualification such as NVQ is genuinely required. Routine servicing is not the same job as a statutory thorough examination. The salary guide links the Health and Safety Executive explanation, and the hiring article sets out why a mixed brief takes longer.",
      "We recruit lift engineers, escalator engineers, lift service engineers and installation engineers for lift companies, building services providers and maintenance contractors.",
      "Our headhunting approach reaches experienced lift engineers who may not be actively applying online — particularly important for hard-to-fill service and installation roles.",
      "Whether you need a lift service engineer in London, Birmingham, Manchester or the South West, you deal directly with James. A service patch is the route the engineer covers. A fixed base is where they start. An advert that names several cities is wider coverage, not one reporting base.",
    ],
    vacancyNote:
      "A service patch is the route an engineer covers. A fixed base is the place they start from. An advert that names several cities is wider coverage, not one reporting base.",
    employerPaths: [
      { label: "Why lift roles take longer to fill", href: "/insights/why-lift-engineers-are-difficult-to-recruit" },
      { label: "Lift salary guide and thorough examination", href: "/insights/lift-engineer-salary-guide-2026" },
      { label: "Discuss a lift vacancy with James", href: "/contact" },
    ],
    whyChoose: sharedWhyChoose,
    roles: [
      "Lift Service Engineers",
      "Lift Repair Engineers",
      "Lift Installation Engineers",
      "Lift Modernisation Engineers",
      "NVQ Level 3 Lift Engineers",
      "NVQ Level 4 Lift Engineers",
    ],
    faqs: [
      {
        question: "What lift engineering roles do you recruit for?",
        answer:
          "We recruit lift service engineers, lift repair engineers, lift installation engineers, lift modernisation engineers, and NVQ Level 3 and Level 4 lift engineers for lift companies and building services businesses across the UK.",
      },
    ],
    relatedLinks: [
      { label: "Lift Engineer Jobs London", href: "/locations/lift-engineer-recruitment-london" },
      { label: "Lift Engineer Jobs Birmingham", href: "/locations/lift-engineer-recruitment-birmingham" },
      { label: "Lift engineer salary guide", href: "/insights/lift-engineer-salary-guide-2026" },
      { label: "Lift Engineer Jobs Glasgow", href: "/locations/lift-engineer-recruitment-glasgow" },
      { label: "Gate & Door Recruitment", href: "/recruitment/gate-door-recruitment" },
    ],
  },
  {
    slug: "fire-security-recruitment",
    metaTitle: "Fire & Security Recruitment UK",
    metaDescription:
      "Fire and security recruitment for fire alarm engineers, security engineers, CCTV, access control and intruder alarm engineers UK-wide.",
    keywords: [
      "fire and security recruitment",
      "fire alarm engineer recruitment",
      "CCTV engineer recruitment",
      "security engineer jobs",
    ],
    heroEyebrow: "Fire & Security Recruitment",
    heroTitle: "Fire & Security Engineer Recruitment",
    heroDescription:
      "Recruitment for fire alarm engineers, security engineers, CCTV installers and access control engineers for installation, commissioning and maintenance roles across the UK.",
    overview: [
      "This page is for fire alarm, detection and electronic security recruitment: CCTV, access control, intruder alarms, commissioning and maintenance. It is not fire strategy or building-design consultancy. A useful brief names the systems, whether the work is service or installation, and the patch or on-call rota.",
      "We recruit fire alarm engineers, security engineers, CCTV installers and access control engineers for growing fire and security companies, integrators and maintenance providers.",
      "From installation and commissioning engineers to service and maintenance specialists, we use proactive sourcing to reach candidates with the right mix of experience and qualifications.",
      "The service covers employers across the UK, including Devon, Cornwall, the Midlands, London and Birmingham. A live vacancy is only a role on the jobs list. Current examples include Barnstaple, Liverpool, Manchester and the surrounding area, Castleford, Hale, and a North West commissioning brief.",
    ],
    employerPaths: [
      { label: "How to brief a fire and security vacancy", href: "/insights/how-to-recruit-fire-security-engineers" },
      { label: "Fire and security salary guide", href: "/insights/fire-security-engineer-salary-guide-2026" },
      { label: "Current fire and security jobs", href: "/jobs" },
      { label: "Discuss a fire and security vacancy with James", href: "/contact" },
    ],
    whyChoose: sharedWhyChoose,
    roles: [
      "Fire Alarm Engineers",
      "Security Engineers",
      "Installation Engineers",
      "Service Engineers",
      "Commissioning Engineers",
      "Small Works Engineers",
      "CCTV, Access Control and Intruder Alarm Engineers",
    ],
    faqs: [
      {
        question: "Do you recruit fire and security commissioning engineers?",
        answer:
          "Yes. We regularly recruit installation and commissioning engineers experienced with fire detection, CCTV, access control and intruder alarm systems for commercial and industrial projects.",
      },
    ],
    relatedLinks: [
      { label: "Fire & Security Jobs London", href: "/locations/fire-security-recruitment-london" },
      { label: "Fire & Security Jobs Birmingham", href: "/locations/fire-security-recruitment-birmingham" },
      { label: "Fire & Security Jobs Manchester", href: "/locations/fire-security-recruitment-manchester" },
      { label: "How to recruit fire and security engineers", href: "/insights/how-to-recruit-fire-security-engineers" },
      { label: "Current Jobs", href: "/jobs" },
    ],
  },
  {
    slug: "refrigeration-recruitment",
    metaTitle: "Refrigeration & HVAC Recruitment UK",
    metaDescription:
      "Refrigeration engineer recruitment and HVAC recruitment for chiller, air conditioning and commercial refrigeration engineers UK-wide.",
    keywords: [
      "refrigeration engineer recruitment",
      "HVAC recruitment",
      "air conditioning engineer jobs",
      "commercial refrigeration recruitment",
    ],
    heroEyebrow: "Refrigeration & HVAC Recruitment",
    heroTitle: "Refrigeration, Air Conditioning & HVAC Recruitment",
    heroDescription:
      "Recruitment for refrigeration engineers, air conditioning engineers, HVAC engineers and F-Gas qualified technicians across commercial, industrial and domestic sectors.",
    overview: [
      "Refrigeration recruitment covers commercial refrigeration, chillers and cold rooms. Tell James whether the work is planned service or installation, which sites are included, and whether call-out is part of the rota. F-gas qualifications matter only when the equipment contains those gases.",
      "Air conditioning recruitment is a separate brief. The current example is the Cambridge air conditioning service engineer advert, at £40,000 to £50,000, while that vacancy is open. It is one service role, not a national refrigeration rate.",
      "We recruit refrigeration, air conditioning and HVAC engineers for service companies, facilities management businesses and specialist contractors. Other building services are not part of this offer.",
    ],
    employerPaths: [
      { label: "Cambridge air conditioning service advert", href: "/jobs/air-conditioning-service-engineer-cambridge" },
      { label: "Refrigeration salary guide", href: "/insights/refrigeration-engineer-salary-guide-2026" },
      { label: "What makes the brief hard to fill", href: "/insights/why-refrigeration-engineers-are-in-short-supply" },
      { label: "Discuss a refrigeration vacancy with James", href: "/contact" },
    ],
    whyChoose: sharedWhyChoose,
    roles: [
      "Refrigeration Engineers",
      "HVAC Engineers",
      "Chiller Engineers",
      "Air Conditioning Engineers",
      "Commercial Refrigeration Engineers",
    ],
    faqs: [
      {
        question: "Do you recruit F-Gas qualified engineers?",
        answer:
          "Yes. F-Gas qualifications and relevant refrigeration or HVAC certifications are important criteria we assess when recruiting for technical roles in this sector.",
      },
    ],
    relatedLinks: [
      { label: "Refrigeration London", href: "/locations/refrigeration-recruitment-london" },
      { label: "Refrigeration Birmingham", href: "/locations/refrigeration-recruitment-birmingham" },
      { label: "Refrigeration Bristol", href: "/locations/refrigeration-recruitment-bristol" },
      { label: "Refrigeration salary guide", href: "/insights/refrigeration-engineer-salary-guide-2026" },
      { label: "Lift Engineer Recruitment", href: "/recruitment/lift-engineer-recruitment" },
    ],
  },
  {
    slug: "gate-door-recruitment",
    metaTitle: "Gate & Door Engineer Recruitment UK",
    metaDescription:
      "Gate engineer recruitment, automatic door engineer recruitment and industrial door engineer recruitment for installation, service and maintenance UK-wide.",
    keywords: [
      "gate engineer recruitment",
      "automatic door engineer recruitment",
      "industrial door engineer recruitment",
      "roller shutter engineer jobs",
    ],
    heroEyebrow: "Gate & Door Recruitment",
    heroTitle: "Gate & Door Engineer Recruitment",
    heroDescription:
      "Specialist recruitment for gate engineers, automatic door engineers, industrial door engineers and roller shutter engineers for installation, service and maintenance roles UK-wide.",
    overview: [
      "Automatic gates and barriers, industrial doors and shutters, and powered pedestrian doors are three different hiring briefs. Tell James the site type, whether the role is installation or service, the level of responsibility and the driving patch. The salary guide, checked against the Skills England pedestrian-door occupation on 26 November 2026, keeps that pay figure with pedestrian doors.",
      "We recruit gate engineers, automatic door engineers, industrial door engineers and roller shutter engineers for door companies, building services providers and maintenance contractors.",
      "Like lift engineering, these roles require specific product knowledge and safety awareness that generic recruiters overlook. We source candidates with relevant hands-on experience through proactive headhunting.",
      "We provide permanent gate and door engineer recruitment with proactive sourcing and headhunting for installation and service roles.",
    ],
    employerPaths: [
      { label: "Gate engineer salary guide", href: "/insights/gate-engineer-salary-guide-2026" },
      { label: "Milton Keynes gate installation advert", href: "/jobs/automated-gate-installation-engineer-milton-keynes" },
      { label: "Discuss a gate or door vacancy with James", href: "/contact" },
    ],
    whyChoose: sharedWhyChoose,
    roles: [
      "Gate Engineers",
      "Automatic Door Engineers",
      "Industrial Door Engineers",
      "Roller Shutter Engineers",
      "Barrier Engineers",
    ],
    faqs: [
      {
        question: "What gate and door engineering roles do you recruit for?",
        answer:
          "We recruit gate engineers, automatic door engineers, industrial door engineers and roller shutter engineers for installation, service and maintenance roles across the UK.",
      },
    ],
    relatedLinks: [
      { label: "Gate Engineer Jobs London", href: "/locations/gate-engineer-recruitment-london" },
      { label: "Gate engineer salary guide", href: "/insights/gate-engineer-salary-guide-2026" },
      { label: "Gate recruitment in Colchester", href: "/locations/gate-engineer-recruitment-colchester" },
      { label: "Gate Engineer Jobs Midlands", href: "/locations/gate-engineer-recruitment-midlands" },
      { label: "Lift Engineer Recruitment", href: "/recruitment/lift-engineer-recruitment" },
      { label: "Fire & Security Recruitment", href: "/recruitment/fire-security-recruitment" },
    ],
  },
];

export function getRecruitmentPage(slug: string) {
  return recruitmentPages.find((page) => page.slug === slug);
}
