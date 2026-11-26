/** One employer question for each geographical page. These do not add offices or placements. */
export const locationEmployerPrompts: Record<string, string> = {
  "vehicle-technician-recruitment-devon":
    "Tell us which Devon town the workshop is in, which MOT classes you need and how often Saturdays are worked. The county page lists Barnstaple and Torquay when those adverts are open, and each town also has its own page.",
  "vehicle-technician-recruitment-cornwall":
    "For a Cornwall workshop, tell us the town, whether the job includes MOT testing, and the basic pay and rota. A Devon vacancy stays on the Devon pages.",
  "vehicle-technician-recruitment-plymouth":
    "Hiring for a Plymouth garage? Tell us if this is a workshop role, a mobile role or a mix, and which diagnostic work is expected. A role based in another Devon town is labelled nearby and keeps that town.",
  "vehicle-technician-recruitment-exeter":
    "Start with the Exeter workshop base, the vehicle mix and the weekend rota so a candidate can judge the commute. Barnstaple and Torquay keep their own names when they are shown as nearby.",
  "vehicle-technician-recruitment-torquay":
    "For a Torbay workshop, say whether the role is mainly MOT and servicing or whether it also includes fault finding and repairs. The open Torquay advert is linked while it is current.",
  "vehicle-technician-recruitment-barnstaple":
    "For a north Devon workshop, give the Barnstaple base, the MOT class, and which of the regular workshop duties the technician takes on.",
  "vehicle-technician-recruitment-bournemouth":
    "Brief the workshop type, the weekday pattern and the split between diagnostics and servicing. The current Bournemouth example is an independent workshop role, and its hours are the hours on that advert.",
  "vehicle-technician-recruitment-macclesfield":
    "Discuss a new Macclesfield workshop brief, whether the work is servicing, diagnostics or MOT testing. The filled historic role is an archive, not an open application.",
  "vehicle-technician-recruitment-bristol":
    "For a Bristol or West of England workshop, include the type of garage, MOT authorisation if it is required, and how much of the job is diagnostics.",
  "hgv-recruitment-nottingham":
    "Is the Nottinghamshire requirement for one depot or for technicians covering several sites? Include the shift pattern, the vehicle mix and any trailer work. This page does not invent a local vacancy count.",
  "hgv-recruitment-birmingham":
    "For a West Midlands fleet workshop, give the actual depot town, the fleet types, the shift structure and the diagnostics needed. A Tipton vacancy is a separate West Midlands job, not a Birmingham workplace.",
  "hgv-recruitment-manchester":
    "Tell us whether the technician works in one Greater Manchester workshop or covers a mobile maintenance patch, and which shifts or call-outs apply.",
  "hgv-recruitment-leeds":
    "For a Leeds or West Yorkshire workshop, name the depot and the time split between routine inspections, trailer work and diagnostics.",
  "hgv-recruitment-london":
    "For a London depot vacancy, include the base, any site-to-site call-out patch, the travel terms and the shift handover. This page does not imply a fixed London premium.",
  "hgv-recruitment-devon":
    "For Devon fleet work, say which depot the technician starts from and whether the role covers several workshops or roadside call-outs. Light-vehicle recruitment is a separate search.",
  "hgv-recruitment-glasgow":
    "Recruiting a permanent HGV technician for a Scottish workshop? Give the depot town, whether the shift is days or nights, and whether trailer diagnostics or mobile cover is part of the job. The same UK service covers England, Wales and Northern Ireland.",
  "lift-engineer-recruitment-london":
    "A London service brief should give the route patch, the equipment, the call-out rota, and whether travel is part of paid time.",
  "lift-engineer-recruitment-birmingham":
    "Tell us if an engineer will be based around Birmingham or if the work is a wider Midlands or M6 service patch, and whether the role is technical or supervisory. A Midlands manager example is a regional brief, not a Birmingham city job.",
  "lift-engineer-recruitment-manchester":
    "Tell us what part of the assignment is in Greater Manchester and where the engineer travels for installation or service. An advert that names Liverpool, Manchester and Stoke-on-Trent is regional coverage and keeps all three cities.",
  "lift-engineer-recruitment-glasgow":
    "For a Scottish lift vacancy, separate the Glasgow workplace from a service route or projects further afield, and say whether the work is service, repair or modernisation.",
  "lift-engineer-recruitment-devon":
    "Start with the Devon service-route towns, the lift types and how the engineer shares call-out. This page does not imply a current Devon vacancy or a past placement.",
  "fire-security-recruitment-birmingham":
    "For a Birmingham alarm or security vacancy, tell us the main systems, whether the workload is service or installation, and any site-access requirements. The wider Midlands page is a different brief.",
  "fire-security-recruitment-manchester":
    "How much of the Manchester job is planned servicing, fault finding or commissioning, and does the patch extend to other towns? The workplace stays on the candidate link.",
  "fire-security-recruitment-devon":
    "For a Devon brief, tell us where the engineer is based, the split between fire, intruder and CCTV, and how far they travel. Barnstaple keeps its own town on the advert.",
  "fire-security-recruitment-cornwall":
    "For Cornwall service work, identify the towns covered, the systems, and the journeys that are part of the call-out rota. Devon is a separate page.",
  "fire-security-recruitment-london":
    "List the London boroughs covered, the alarm, CCTV and access systems, and how the work is divided between installation and service. A fire systems vacancy is not a lift vacancy, and Essex is not London.",
  "fire-security-recruitment-essex":
    "Where is the engineer based, which Essex sites do they cover, and do they maintain intruder alarms, CCTV or fire alarms? Gate recruitment in Colchester is a different trade.",
  "fire-security-recruitment-yorkshire":
    "Set out the Yorkshire patch, the systems and any commissioning responsibilities. Castleford stays Castleford on the advert.",
  "fire-security-recruitment-cheshire":
    "Describe the Cheshire workplace or the adjacent travel patch, and any separate North West commissioning coverage. The Hale advert names Hale. Hale is often described with the Cheshire postal area, while Hale Ward is in Trafford, so this page does not treat it as a Manchester city vacancy.",
  "fire-security-recruitment-dorset":
    "Tell us which Dorset towns the service engineer covers and whether call-out, fire detection or security systems are the main priority.",
  "fire-security-recruitment-barnstaple":
    "For Barnstaple and north Devon, tell us which systems the engineers maintain and which jobs are installation or commissioning. The Devon county page is the wider brief.",
  "fire-security-recruitment-midlands":
    "For a regional Midlands installation or service vacancy, give the base, the actual coverage area, and whether the specialism is fire or security. Birmingham has its own page when the workplace is the city.",
  "refrigeration-recruitment-london":
    "For London facilities, say whether the job centres on retail refrigeration, chillers or air-conditioning servicing, and give the travel and call-out arrangements. F-gas applies only where the work involves those gases.",
  "refrigeration-recruitment-birmingham":
    "What equipment is used at the workplace, is the work planned service or installation, and which West Midlands sites are covered?",
  "refrigeration-recruitment-bristol":
    "For a Bristol cold store, food retail or air-conditioning brief, describe the main plant, whether weekend response is expected, and the actual sites. A wider South West brief uses the South West page.",
  "refrigeration-recruitment-south-west":
    "Give the service territory, the base and the equipment mix, especially if the vacancy crosses counties. Bristol remains the city page. Say “in the South West”, not a shortened regional label.",
  "gate-engineer-recruitment-london":
    "Is the London brief for gates and barriers, powered pedestrian doors or industrial shutters? Include the site type and the travel or call-out. A pedestrian-door pay figure is not the pay for gate or shutter work.",
  "gate-engineer-recruitment-midlands":
    "Describe the Midlands patch, the systems, and whether the permanent role installs, services or repairs the equipment. A Milton Keynes vacancy keeps Milton Keynes as its town.",
  "gate-engineer-recruitment-colchester":
    "For a Colchester or Essex gate brief, include the sites, the gate or barrier systems, and the proportion of installation to service. This page does not imply a current Colchester vacancy.",
};
