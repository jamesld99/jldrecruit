export type InsightSection = {
  heading: string;
  body: string;
};

export type InsightArticle = {
  slug: string;
  title: string;
  metaTitle?: string;
  description: string;
  category: "Salary Guide" | "Recruitment Insight";
  planned: boolean;
  sections?: InsightSection[];
  references?: { label: string; href: string }[];
  relatedLinks?: { label: string; href: string }[];
  sourceScope?: { pedestrianDoorPayIsNotGateEngineerPay?: boolean };
};

const liftEngineerSalaryGuide: InsightSection[] = [
  {
    heading: "Typical lift engineer salaries in the UK (2026)",
    body:
      "The National Careers Service profile for a lift engineer, which also covers lift service technicians and escalator engineers, shows £22,000 a year for a starter and £45,000 a year for an experienced worker. That figure was checked on 26 November 2026. It is one national profile for installation, service and repair together. It is not a separate average for service, installation or modernisation, and it is not a London rate.\n\nThese JLD Recruit adverts were on the site on 12 November 2026 and are the current examples while they remain open. The London lift service and call-out advert is £42,500 to £50,000. The North Wales and North West service advert is £40,000 to £45,000. The lift installation advert covering Liverpool, Manchester and Stoke is up to £50,000. The Midlands lift service manager advert was closed on 3 December 2026. It had been advertised from £50,000 and is not a current vacancy. Those are individual adverts, not a national average. Overtime and call-out pay are separate from the advertised basic figure.",
  },
  {
    heading: "What drives pay differences",
    body:
      "Pay moves with the actual work. A service engineer on a planned route is not paid on the same basis as an installation or modernisation engineer, and a service manager is a different job again. Manufacturer training can widen the equipment someone can cover, but there is no single published premium for a named manufacturer.\n\nThe National Careers Service also says lift engineers may work evenings, weekends and bank holidays, typically 40 to 45 hours a week. Call-out and overtime should be described separately from basic pay. Geography matters, but this guide does not claim a percentage difference between London and other regions, because the national profile does not publish one.",
  },
  {
    heading: "Service vs installation vs modernisation",
    body:
      "Service work, installation and modernisation are different briefs. A service engineer maintaining a planned route and attending breakdowns is not doing the same job as an installation or modernisation engineer. The Health and Safety Executive distinguishes a statutory thorough examination from routine servicing and maintenance. This guide does not treat one as the other, and it does not claim a share of the recruitment market or a fixed pay premium for any of these roles.\n\nWhen you brief a lift vacancy, separate basic pay, the patch and on-call. An installation role should not be described as a service-engineer job with installation duties added on. This guide does not say what “the top of the market” pays.",
  },
  {
    heading: "How to use this guide",
    body:
      "Use the National Careers Service profile as the national background, then compare it with the actual service, installation or management role. The current JLD Recruit adverts above are examples, not a promise of what every employer pays.\n\nIf you are hiring, send the area, the type of lift work and the salary through the contact form. Current lift vacancies are on the jobs page, and the separate article, Why Lift Engineers Are Difficult To Recruit, explains why a mixed brief takes longer.",
  },
];

const fireSecuritySalaryGuide: InsightSection[] = [
  {
    heading: "Typical fire & security engineer salaries in the UK (2026)",
    body:
      "The National Careers Service profile for a security systems installer, which includes fire alarms, intruder alarms, CCTV and access control, shows £24,000 a year for a starter and £45,000 a year for an experienced worker. That figure was checked on 26 November 2026. A fire safety engineer is a different National Careers Service profile, concerned with building design and fire strategy, and its £26,000 to £70,000 range must not be used as the pay for a fire alarm or security installation engineer.\n\nThese JLD Recruit adverts were on the site on 12 November 2026, except the Barnstaple role, which has been on the site since 21 May 2026. They remain the examples while they are open. Barnstaple is advertised at £34,000 to £42,000. Liverpool is £28,000 to £36,000. Manchester is £40,000 to £50,000. Hale is up to £45,000. Castleford starts from £36,000. These are individual vacancies, not a national average. On-call or standby pay, where a role has it, is separate from the basic salary.",
  },
  {
    heading: "What affects fire & security pay",
    body:
      "Check certifications and the relevant standards against the actual package. Ask which British Standards apply, including BS 5839 where the work is fire detection, and which qualifications the site actually requires, such as FIA units, an ECS card or CSCS. Compare the systems, the qualification and the responsibility on the offer in front of you.\n\nThe national profiles do not publish a regional percentage. A package in one city can differ from another. Treat any London or South East difference as something to check on that offer, not as a published premium.\n\nMaintenance and installation can be packaged differently. A maintenance round may exchange some basic pay for predictable hours. Installation and commissioning may add travel, a project bonus or overtime. If a site needs security clearance, say so in the brief and compare that package on its own. This guide does not turn clearance into a fixed premium.",
  },
  {
    heading: "CCTV, access control and intruder alarms",
    body:
      "An engineer who can programme, test and commission intruder alarms, CCTV and access control is a different brief from a single-system role. Ask whether the package reflects that breadth. This guide does not state a separate premium for it.\n\nSome permanent vacancies ask for more than one system, especially where an engineer covers several kinds of site. IP networking and system integration belong in the brief only when the work needs them.\n\nState whether the day is installation or maintenance, commercial or domestic, and how much travel is expected. The hiring guide sets out a short brief you can send.",
  },
  {
    heading: "Next steps for employers and candidates",
    body:
      "Use the National Careers Service range as background, then price the actual mix of systems, travel and call-out. Do not treat one South West advert as the UK rate.\n\nJLD Recruit Ltd recruits fire alarm, intruder, CCTV and access control engineers on a permanent basis. The practical hiring notes are in How To Recruit Fire & Security Engineers. Current vacancies are on the jobs page, and employers can send a brief through the contact form.",
  },
];

const vehicleTechnicianSalaryGuide: InsightSection[] = [
  {
    heading: "Typical vehicle technician salaries in the UK (2026)",
    body:
      "The National Careers Service profile for a motor mechanic, which uses light vehicle technician as an alternative title, shows £22,000 a year for a starter and £42,000 a year for an experienced worker. That figure was checked on 26 November 2026. The National Careers Service figure is not an MOT tester average, a prestige workshop average, or a bonus.\n\nThe open examples below were on the site on 12 November 2026, apart from Bournemouth and the two MOT adverts, which have been on the site since 14 May 2026. Bournemouth is £32,000 to £40,000. Ilkeston is £32,000 to £38,000. Poulton-le-Fylde is £34,000 to £40,000. The Barnstaple and Torquay MOT adverts are £30,000 to £50,000. Southampton is advertised at £41,440. The Macclesfield advert is closed. It was advertised at £32,000 to £44,000 and is not a current vacancy. That is the advertised range, not confirmation of a placement or a final salary. Productivity bonuses and overtime are separate from these basic figures.",
  },
  {
    heading: "MOT testers, diagnostics and workshop seniority",
    body:
      "The Barnstaple and Torquay MOT adverts, on the site since 14 May 2026, are £30,000 to £50,000. That is the band on those two adverts. It is not a count of how many employers advertise that range, and it is not a separate MOT premium.\n\nDiagnostic work, prestige workshops and main-dealer roles need their own comparison. This guide does not state a diagnostic or prestige premium. Use the basic pay on the advert you are comparing.\n\nA master technician, team leader or mentor may be offered more than a standard technician by the same employer. Ask for that difference on the offer rather than treating it as a national band.",
  },
  {
    heading: "Regional and employer differences",
    body:
      "This guide does not claim that regional pay differences are narrowing, and it does not treat one group of adverts as a market rate. Separate MOT testing, diagnostics and general workshop work when you compare a package. The Bournemouth independent workshop advert is £32,000 to £40,000 and is one dated example, not a South West average.\n\nA useful brief says whether Saturdays are worked, how basic pay differs from bonus or overtime, and which MOT class is required. The Devon page, the Bournemouth advert, and the Barnstaple and Torquay MOT adverts are linked while those vacancies remain open.",
  },
  {
    heading: "Using this guide to hire or job hunt",
    body:
      "Use the National Careers Service range as the national background, then compare the dated adverts above. Those adverts are examples from JLD Recruit, not a survey of every employer. Total earnings may be higher where overtime, productivity bonuses or shift allowances apply.\n\nEmployers looking for vehicle technicians, MOT testers or diagnostic specialists can submit a vacancy via our contact page. Candidates should browse our current automotive jobs or register interest with a CV — our service is free for job seekers and focuses on permanent placements UK-wide.",
  },
];

const insightArticleRecords: InsightArticle[] = [
  {
    slug: "lift-engineer-salary-guide-2026",
    title: "Lift Engineer Salary Guide 2026",
    description:
      "UK lift engineer salary ranges for 2026 — service, repair, installation and modernisation roles by experience level, region and qualification.",
    category: "Salary Guide",
    planned: false,
    sections: liftEngineerSalaryGuide,
  },
  {
    slug: "fire-security-engineer-salary-guide-2026",
    title: "Fire & Security Engineer Salary Guide 2026",
    description:
      "Fire alarm, CCTV, access control and security engineer salaries UK-wide for 2026 — typical ranges and what drives pay.",
    category: "Salary Guide",
    planned: false,
    sections: fireSecuritySalaryGuide,
  },
  {
    slug: "refrigeration-engineer-salary-guide-2026",
    title: "Refrigeration Engineer Salary Guide 2026",
    description:
      "How UK refrigeration, air conditioning and HVAC pay is published, and how to separate basic pay from call-out.",
    category: "Salary Guide",
    planned: false,
    sections: [
      {
        heading: "The published UK ranges are not one job",
        body:
          "The National Careers Service profile for a refrigeration and air-conditioning installer, which also uses air-conditioning engineer and HVAC engineer as alternative titles, shows £25,000 a year for a starter and £45,000 a year for an experienced worker. That figure was checked on 26 November 2026. It covers fitting, servicing and repair of cooling systems in buildings, storage and transport.\n\nCommercial refrigeration service, air conditioning service and wider HVAC work still need to be recruited as the job they actually are. A Welsh salary range is not quoted because it is not part of the National Careers Service profile used here.",
      },
      {
        heading: "Qualifications, travel and call-out",
        body:
          "The National Careers Service says a valid F-gas certificate is required if the work uses fluorinated greenhouse gases. It also lists a Level 3 refrigeration, air conditioning and heat pump apprenticeship among the training routes. Do not ask for that certificate when the role does not handle those gases.\n\nTypical hours on the same profile are 40 to 48 a week, and the work can include an on-call rota. Call-out, travel and allowances should be written separately from basic pay. A national starter-to-experienced range does not include those extras.",
      },
      {
        heading: "What a current advert shows",
        body:
          "JLD Recruit advertised an air conditioning service engineer role in Cambridge at £40,000 to £50,000 on 12 November 2026. It remains the current air conditioning example while that vacancy is open. It is one permanent service advert, not a national refrigeration average.\n\nIf you are hiring, describe the equipment, the area and whether there is call-out, then use the employer form. The refrigeration recruitment page and the article on what makes the brief hard to fill explain the distinctions.",
      },
    ],
  },
  {
    slug: "gate-engineer-salary-guide-2026",
    title: "Gate Engineer Salary Guide 2026",
    description:
      "How automatic door, gate and industrial door pay differs, and which UK figure can be cited.",
    category: "Salary Guide",
    planned: false,
    sections: [
      {
        heading: "There is no single official gate engineer average",
        body:
          "The National Careers Service does not publish a gate engineer, industrial door engineer or roller shutter salary profile. The Skills England occupation OCC0373, checked on 26 November 2026, is a powered pedestrian door installer and service engineer. Its occupational map shows a median of £39,236 a year. That figure covers automatic sliding, swing, folding, balanced and revolving pedestrian doors. It is not a starter-to-experienced range, and it is not the pay for vehicle gates, barriers or industrial roller shutters.",
      },
      {
        heading: "Installation and service are different offers",
        body:
          "An installer who measures openings, fits drives and commissions a new door is doing different work from a service engineer who repairs faults on an existing gate or shutter. When you compare an offer, separate basic pay, the rota, travel and call-out. A pedestrian door figure should stay with pedestrian doors. It is not the pay for a gate, barrier or industrial shutter.",
      },
      {
        heading: "Current advertised examples",
        body:
          "These JLD Recruit adverts were on the site on 12 November 2026 and remain the examples while they are open. They are not a market average. Great Brickhill gate installation and groundworks starts from £30,000. Milton Keynes automated gate installation starts from £40,000. Castleford automated gate and barrier work starts from £40,000. Royston automated gate service is £38,000 to £42,000. The senior industrial door engineer in Milton Keynes is £40,000 to £50,000. Stockton industrial door and roller shutter work is advertised at £20 per hour. The Stockton figure is hourly. It is not an annual salary and has not been converted into one.\n\nEmployers can send the real brief through the contact form. The gate and door recruitment page sets out the disciplines we cover.",
      },
    ],
  },
  {
    slug: "hgv-technician-salary-guide-2026",
    title: "HGV Technician Salary Guide 2026",
    description:
      "The official UK range for heavy vehicle technicians, and how it differs from a workshop advert.",
    category: "Salary Guide",
    planned: false,
    sections: [
      {
        heading: "The official heavy vehicle range",
        body:
          "The National Careers Service profile for a heavy vehicle technician, which uses HGV mechanic and LGV technician as alternative titles, shows £26,000 a year for a starter and £55,000 a year for an experienced worker. That figure was checked on 26 November 2026. The profile covers lorries, trailers, transporters, forklifts, buses and coaches. It is not a rate for every workshop, and it is not a Scotland-only or Glasgow-only figure. Typical hours are 40 to 50 a week, including days, nights or weekends on a rota. Some jobs may need an HGV driving licence. That requirement should be stated only when the role needs it.",
      },
      {
        heading: "Basic pay, overtime and a current advert",
        body:
          "On 12 November 2026 the Tipton HGV mechanic and technician advert was £40,000 to £50,000, and it remains that example while the vacancy is open. That sits inside the experienced part of the national profile. It is one West Midlands workshop advert, not the UK average and not a Glasgow rate. The Preston advert, also on the site on 12 November 2026, is described as approximately £24.60 per hour depending on experience, so it is not used here as a confirmed basic rate.\n\nCheck four things on the offer: basic pay, the shift, call-out, and any premium. A regional premium belongs in the offer only when the employer can evidence it. Overtime, weekend work and a bonus stay separate from basic pay unless the employer has confirmed that they are included.",
      },
      {
        heading: "Scotland and the rest of the UK",
        body:
          "If you are hiring an HGV technician in Glasgow or elsewhere in Scotland, use the same recruitment service as England, Wales and Northern Ireland. Start with HGV recruitment in Glasgow. That page does not add a Glasgow office or a separate Scottish pay scale. No official Scottish workshop average was found for this guide.\n\nSend the workshop, fleet or mobile brief through the employer form, or start from the HGV recruitment page.",
      },
    ],
  },
  {
    slug: "vehicle-technician-salary-guide-2026",
    title: "Vehicle Technician Salary Guide 2026",
    description:
      "Vehicle technician, MOT tester and diagnostic technician salaries in the UK for 2026 — independent garages, motor groups and prestige workshops.",
    category: "Salary Guide",
    planned: false,
    sections: vehicleTechnicianSalaryGuide,
  },
  {
    slug: "why-lift-engineers-are-difficult-to-recruit",
    title: "Why Lift Engineers Are Difficult To Recruit",
    description:
      "Practical reasons lift service, installation and modernisation roles take longer to fill, and what employers can change.",
    category: "Recruitment Insight",
    planned: false,
    sections: [
      {
        heading: "The roles are not interchangeable",
        body:
          "A lift service engineer who covers a planned route and breakdowns is not the same hire as an installation engineer or a modernisation engineer. A service patch is the route they cover. A fixed base is where they start. Employers get a slower shortlist when the advert mixes those duties, or when it asks for every manufacturer and every qualification at once. Routine servicing is also not a statutory thorough examination. The Health and Safety Executive explains that difference, and the salary guide links it.",
      },
      {
        heading: "What usually slows a search",
        body:
          "Many capable engineers are already employed and will not reply to a general advert. The search also slows when the location, call-out pattern or travel is unclear, or when the package is described only as competitive. Candidates need the area, the type of equipment, whether the role is service or installation, and a real salary range before they will speak.",
      },
      {
        heading: "What employers can change",
        body:
          "Separate service, installation and modernisation when they are different jobs. Say which area the engineer will cover and whether night or weekend call-out is part of the role. Give a salary range that matches that work. JLD Recruit then speaks to engineers directly rather than waiting for applications. If you are hiring, send the role through the employer form and we will tell you quickly if the brief is realistic.",
      },
    ],
  },
  {
    slug: "how-to-recruit-fire-security-engineers",
    title: "How To Recruit Fire & Security Engineers",
    description:
      "How to write a fire and security vacancy so the right engineers can be found.",
    category: "Recruitment Insight",
    planned: false,
    sections: [
      {
        heading: "Name the systems",
        body:
          "Fire alarm, intruder alarm, CCTV and access control are different skills. An engineer who commissions one of them is not automatically the right person for all four. Say which systems the role covers, whether the work is installation, service or both, and whether the engineer works from a van in a set area.",
      },
      {
        heading: "Ask for evidence that matches the job",
        body:
          "Useful evidence is recent hands-on work on the stated systems, a clean driving licence where the role is mobile, and any manufacturer or inspection experience the site actually needs. A long list of every possible certificate puts off good engineers. Keep the essentials in the requirements and move the rest to desirable.",
      },
      {
        heading: "The employer next step",
        body:
          "A usable brief can be this short: the systems, whether the work is service, installation or commissioning, the towns in the patch, any call-out, the qualifications the site actually requires, the salary range, and when you need someone to start. JLD Recruit uses that to approach engineers who are not sitting on job boards. Send it through the employer form, or start from the fire and security recruitment page.",
      },
    ],
  },
  {
    slug: "why-refrigeration-engineers-are-in-short-supply",
    title: "What Makes a Refrigeration Recruitment Brief Hard to Fill",
    metaTitle: "Hard-to-Fill Refrigeration Recruitment Briefs",
    description:
      "What to put in a refrigeration or air conditioning brief, and which official sources do not establish a national shortage.",
    category: "Recruitment Insight",
    planned: false,
    sections: [
      {
        heading: "Refrigeration and air conditioning are not one job",
        body:
          "Commercial refrigeration, air conditioning service and wider HVAC work overlap, but an engineer who services supermarket plant is not always the person who services office air conditioning. Adverts that say refrigeration and HVAC without saying which equipment, which customers or which area produce the wrong applications and miss the right people.",
      },
      {
        heading: "What makes the search harder",
        body:
          "The work is often mobile, with call-out and travel. Engineers who already have a manageable round will not move for an unclear patch or an unnamed package. F-gas and manufacturer experience matter for some roles and not for others, so they should be stated only when the job needs them. The National Careers Service and F-gas guidance explain the occupation and the qualification. They do not establish a national shortage, so this article does not quote one.",
      },
      {
        heading: "A practical response",
        body:
          "Describe the equipment, the area and the call-out pattern, and give a salary that matches that work. Separate basic pay from overtime and allowances. If you need a refrigeration or air conditioning engineer, use the employer form and the refrigeration recruitment page. We will recruit against the real job rather than a general engineering label.",
      },
    ],
  },
];

const insightSupport: Record<string, Pick<InsightArticle, "references" | "relatedLinks" | "sourceScope">> = {
  "lift-engineer-salary-guide-2026": {
    references: [
      { label: "National Careers Service: Lift engineer", href: "https://nationalcareers.service.gov.uk/job-profiles/lift-engineer" },
      { label: "HSE: Thorough examinations and inspections of lifting equipment", href: "https://www.hse.gov.uk/work-equipment-machinery/thorough-examinations-lifting-equipment.htm" },
    ],
    relatedLinks: [
      { label: "Lift engineer recruitment", href: "/recruitment/lift-engineer-recruitment" },
      { label: "Why lift engineers are difficult to recruit", href: "/insights/why-lift-engineers-are-difficult-to-recruit" },
      { label: "London lift service and call-out engineer", href: "/jobs/lift-service-call-out-engineer-london" },
      { label: "Current jobs", href: "/jobs" },
    ],
  },
  "fire-security-engineer-salary-guide-2026": {
    references: [
      { label: "National Careers Service: Security systems installer", href: "https://nationalcareers.service.gov.uk/job-profiles/security-systems-installer" },
      { label: "National Careers Service: Fire safety engineer", href: "https://nationalcareers.service.gov.uk/job-profiles/fire-safety-engineer" },
    ],
    relatedLinks: [
      { label: "How to recruit fire and security engineers", href: "/insights/how-to-recruit-fire-security-engineers" },
      { label: "Fire and security recruitment", href: "/recruitment/fire-security-recruitment" },
      { label: "Current jobs", href: "/jobs" },
    ],
  },
  "vehicle-technician-salary-guide-2026": {
    references: [{ label: "National Careers Service: Motor mechanic", href: "https://nationalcareers.service.gov.uk/job-profiles/motor-mechanic" }],
    relatedLinks: [
      { label: "Vehicle technician recruitment", href: "/recruitment/vehicle-technician-recruitment" },
      { label: "Devon vehicle technicians", href: "/locations/vehicle-technician-recruitment-devon" },
      { label: "Bournemouth vehicle technician", href: "/jobs/motor-vehicle-technician-bournemouth" },
      { label: "Barnstaple MOT tester", href: "/jobs/vehicle-technician-mot-barnstaple" },
      { label: "Torquay MOT tester", href: "/jobs/vehicle-technician-mot-torquay" },
      { label: "Automotive recruitment", href: "/recruitment/automotive-recruitment" },
      { label: "Current jobs", href: "/jobs" },
    ],
  },
  "refrigeration-engineer-salary-guide-2026": {
    references: [
      { label: "National Careers Service: Refrigeration and air conditioning installer", href: "https://nationalcareers.service.gov.uk/job-profiles/refrigeration-and-air-conditioning-installer" },
      { label: "F-gas qualifications", href: "https://www.gov.uk/guidance/qualifications-required-to-work-on-equipment-containing-f-gas" },
    ],
    relatedLinks: [
      { label: "Cambridge air conditioning service engineer", href: "/jobs/air-conditioning-service-engineer-cambridge" },
      { label: "What makes a refrigeration brief hard to fill", href: "/insights/why-refrigeration-engineers-are-in-short-supply" },
      { label: "Refrigeration recruitment", href: "/recruitment/refrigeration-recruitment" },
      { label: "Current jobs", href: "/jobs" },
    ],
  },
  "gate-engineer-salary-guide-2026": {
    sourceScope: { pedestrianDoorPayIsNotGateEngineerPay: true },
    references: [{ label: "Skills England occupation OCC0373: powered pedestrian door installer and service engineer", href: "https://occupational-maps.skillsengland.education.gov.uk/maps/occupation/OCC0373" }],
    relatedLinks: [
      { label: "Milton Keynes automated gate installation", href: "/jobs/automated-gate-installation-engineer-milton-keynes" },
      { label: "Royston automated gate service", href: "/jobs/automated-gate-service-engineer-royston" },
      { label: "Stockton industrial door fitter", href: "/jobs/industrial-door-roller-shutter-fitter-stockton-on-tees" },
      { label: "Gate and door recruitment", href: "/recruitment/gate-door-recruitment" },
      { label: "Current jobs", href: "/jobs" },
    ],
  },
  "hgv-technician-salary-guide-2026": {
    references: [{ label: "National Careers Service: Heavy vehicle technician", href: "https://nationalcareers.service.gov.uk/job-profiles/heavy-vehicle-technician" }],
    relatedLinks: [
      { label: "HGV recruitment", href: "/recruitment/hgv-recruitment" },
      { label: "HGV mechanic in Tipton", href: "/jobs/hgv-mechanic-technician-tipton" },
      { label: "HGV recruitment in Glasgow", href: "/locations/hgv-recruitment-glasgow" },
      { label: "Current jobs", href: "/jobs" },
    ],
  },
  "why-lift-engineers-are-difficult-to-recruit": {
    references: [
      { label: "National Careers Service: Lift engineer", href: "https://nationalcareers.service.gov.uk/job-profiles/lift-engineer" },
      { label: "HSE: Thorough examinations and inspections of lifting equipment", href: "https://www.hse.gov.uk/work-equipment-machinery/thorough-examinations-lifting-equipment.htm" },
    ],
    relatedLinks: [
      { label: "Lift engineer salary guide", href: "/insights/lift-engineer-salary-guide-2026" },
      { label: "Lift engineer recruitment", href: "/recruitment/lift-engineer-recruitment" },
    ],
  },
  "how-to-recruit-fire-security-engineers": {
    references: [{ label: "National Careers Service: Security systems installer", href: "https://nationalcareers.service.gov.uk/job-profiles/security-systems-installer" }],
    relatedLinks: [
      { label: "Fire and security salary guide", href: "/insights/fire-security-engineer-salary-guide-2026" },
      { label: "Fire and security recruitment", href: "/recruitment/fire-security-recruitment" },
    ],
  },
  "why-refrigeration-engineers-are-in-short-supply": {
    references: [
      { label: "National Careers Service: Refrigeration and air conditioning installer", href: "https://nationalcareers.service.gov.uk/job-profiles/refrigeration-and-air-conditioning-installer" },
      { label: "F-gas qualifications", href: "https://www.gov.uk/guidance/qualifications-required-to-work-on-equipment-containing-f-gas" },
    ],
    relatedLinks: [
      { label: "Refrigeration salary guide", href: "/insights/refrigeration-engineer-salary-guide-2026" },
      { label: "Refrigeration recruitment", href: "/recruitment/refrigeration-recruitment" },
    ],
  },
};

export const insightArticles: InsightArticle[] = insightArticleRecords.map((article) => ({
  ...article,
  ...insightSupport[article.slug],
}));

export function getInsightArticle(slug: string) {
  return insightArticles.find((article) => article.slug === slug);
}

export function isInsightPublished(article: InsightArticle | undefined) {
  return Boolean(article && !article.planned && article.sections && article.sections.length > 0);
}

export function getPublishedInsightArticles() {
  return insightArticles.filter((article) => isInsightPublished(article));
}
