# JLD Recruit Ltd

The public website for JLD Recruit Ltd. The canonical address is `https://www.jldrecruit.co.uk`.

The intended runtime for production and the search-notification workflow is Node.js 24. A newer local Node version can run the checks. This project does not set an `engines` limit that would stop that local install.

## Checks

```bash
npm ci
npm audit
npm audit --omit=dev
npx tsc --noEmit
npm run lint
npm run build
```

`npm run build` runs the regression check and then the Next.js production build. The check must pass without fixture switches. Do not set `VACANCY_EXPIRY_FIXTURE`, `VACANCY_CLOCK`, `DISCOVERY_INDEXNOW`, `DISCOVERY_GOOGLE` or `REVIEWS_FIXTURE` for a normal build.

A local production preview can use `JLD_LOCAL_QA=authorised` and `ENQUIRY_TRANSPORT=mock` together. Either value on its own does not enable mock delivery. Any variable whose name starts with `VERCEL` or `NOW_`, including `VERCEL_TARGET_ENV`, refuses the mock, the review sample, the vacancy fixture, the test clock and the development routes. A successful hosted form response requires Resend to accept the message.

## Vacancies

Open roles live in `src/lib/vacancies.ts`. Keep the current job IDs, slugs and order. A new vacancy needs its own publication date. Do not reuse 12 November 2026 for a role that was not part of that migration. The default closing date for a new vacancy is 120 days. The closing day remains open until the start of the next UK calendar day.

Closing, extending and reopening use `src/lib/vacancy-lifecycle.ts`. Do not show publication dates on the public pages. Do not publish a client name, a street address or a full postcode.

The filled Macclesfield role stays as a public page that returns HTTP 200, with `noindex`, no JobPosting and no application form. It is not a private page. Historical unknown job URLs stay as 404s unless a redirect is separately approved.

## Insights, locations and the sitemap

Insights are in `src/lib/insights.ts`. Check the destination and meaning of a source before linking it. Do not leave editorial notes in the public article. Location pages are in `src/lib/location-pages.ts`. A role based in another town may be shown as nearby, and the advert keeps its own workplace.

The sitemap does not use `lastmod`. Do not add a page only to make the sitemap larger.

## Search notifications

Both external senders stay off for the website release. The workflow file is `.github/workflows/search-notifications.yml`. Its job does not run unless the repository variable `DISCOVERY_EXECUTION` is exactly `on`. Until then it does not fetch a state branch, update delivery state, contact a provider or use a runner. The initial release does not need that variable.

The notification runner is not yet safe to activate. A claim is not a guarantee that only one runner sent, and an interruption after a provider accepts a call can send the same event again. Do not describe the current runner as having a shared claim before delivery. IndexNow and Google stay disabled. `/api/jobs/revalidate` remains available and does not send notifications. `vercel.json` does not schedule it.

The public site links to Google reviews. It does not call the Places API. A daily limit setting is not a shared request budget, and this release has no shared budget store.

Google can use a short-lived access token or a service-account JSON in `GOOGLE_INDEXING_SERVICE_ACCOUNT`. The service account is exchanged for a fresh token on each run. Do not commit either value. IndexNow uses `INDEXNOW_KEY`. The key file must be reachable at `https://www.jldrecruit.co.uk/<key>.txt`.

The Vercel route `/api/jobs/revalidate` checks the live pages and revalidates them. It does not send search notifications.

## Reviews and the registered office

The public site uses the Google review link. `reviewsFetchEnabled()` stays false. A number in `GOOGLE_REVIEWS_DAILY_LIMIT` does not create a shared budget and does not call Places.

The company information page names JLD Recruit Ltd, company number 17049874 and England and Wales. It publishes the current Companies House registered office in `registeredOfficeDisclosure`: Flat A, 615 Wolseley Road, Plymouth, United Kingdom, PL5 1JJ. Replace only that sentence when Companies House records a new office and James approves the wording. Do not copy the address into the footer, homepage, recruitment pages, metadata or LocalBusiness markup. It is not a recruitment office and clients and candidates are not invited to visit.

Local mock delivery and fixtures need both `JLD_LOCAL_QA=authorised` and `JLD_QA_BIND=127.0.0.1`. Any `VERCEL*` or `NOW_*` variable refuses them. A public-looking host also refuses the local success path. The Contact forms are rendered at request time, and a mail success needs a nonempty provider acceptance id.

## Deployment and rollback

Review the production build before a release. The current public deployment remains the 12 November 2026 deployment until a later release is approved. Rolling back a future release means promoting that earlier deployment. It does not mean rewriting Git history.

Dependency updates should keep `npm audit` and `npm audit --omit=dev` at zero findings. Do not use `npm audit fix --force`.

## Security notes that remain

The Content Security Policy still allows inline scripts and styles. Next.js writes those into prerendered pages, and a nonce cannot be added to HTML that is already built. Forcing every page to render dynamically would be required for a nonce and is not an acceptable trade for this site. The policy still blocks objects, inline event handlers and unexpected image hosts. A hash of the framework scripts would change on every build, so it is not fixed in the configuration. That hash approach remains a separate hardening proposal. It is not part of this release and has not been shown to be compatible with the production build.

The application rate limit is local to one server process. A proposed Vercel firewall rule, not applied, is eight POST requests per ten minutes per address for `/api/enquiry/employer`, `/api/enquiry/candidate` and `/api/enquiry/application`. It must not apply to ordinary page views. Confirm the team plan before treating that rule as included. JLD Recruit is a commercial business.

GitHub-hosted minutes for the proposed notification schedule are not assumed to be free. Four runs a day with a three-minute limit is up to 372 minutes in a 31-day month, before a manual recovery run.
