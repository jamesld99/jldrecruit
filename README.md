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

A local production preview can use `ENQUIRY_TRANSPORT=mock`. That mock is refused when any Vercel hosting variable is present. A successful hosted form response requires Resend to accept the message.

## Vacancies

Open roles live in `src/lib/vacancies.ts`. Keep the current job IDs, slugs and order. A new vacancy needs its own publication date. Do not reuse 12 November 2026 for a role that was not part of that migration. The default closing date for a new vacancy is 120 days. The closing day remains open until the start of the next UK calendar day.

Closing, extending and reopening use `src/lib/vacancy-lifecycle.ts`. Do not show publication dates on the public pages. Do not publish a client name, a street address or a full postcode.

The filled Macclesfield role stays as a private 200 page with no JobPosting and no application form. Historical unknown job URLs stay as 404s unless a redirect is separately approved.

## Insights, locations and the sitemap

Insights are in `src/lib/insights.ts`. Check the destination and meaning of a source before linking it. Do not leave editorial notes in the public article. Location pages are in `src/lib/location-pages.ts`. A role based in another town may be shown as nearby, and the advert keeps its own workplace.

The sitemap does not use `lastmod`. Do not add a page only to make the sitemap larger.

## Search notifications

Both external senders are off unless `DISCOVERY_INDEXNOW` or `DISCOVERY_GOOGLE` is exactly `on` and the matching secret exists. The workflow file is `.github/workflows/search-notifications.yml`. It is scheduled four times a day, but it does nothing until it is pushed and a protected `discovery-state` branch already exists. This repository does not create that branch.

The runner fails if that state is missing. It claims the state with a conditional Git update before it sends, and it stores each provider result separately. IndexNow HTTP 202 stays pending ownership verification. A successful IndexNow call does not clear a Google retry. An interruption after a provider has accepted a call, but before the state commit is stored, can produce a duplicate send on recovery. Recover by reading the claim and the provider response, then record the receipt before running again.

Google can use a short-lived access token or a service-account JSON in `GOOGLE_INDEXING_SERVICE_ACCOUNT`. The service account is exchanged for a fresh token on each run. Do not commit either value. IndexNow uses `INDEXNOW_KEY`. The key file must be reachable at `https://www.jldrecruit.co.uk/<key>.txt`.

The Vercel route `/api/jobs/revalidate` checks the live pages and revalidates them. It does not send search notifications.

## Reviews and the registered office

The public site uses the Google review link. The carousel code stays off on a hosted deployment and during the production build. It also stays off unless a daily request limit of 1 to 50 is set. Do not turn the Places request on from this repository.

The company information page does not yet show a registered office. Publish an address only after it has been approved and checked.

## Deployment and rollback

Review the production build before a release. The current public deployment remains the 12 November 2026 deployment until a later release is approved. Rolling back a future release means promoting that earlier deployment. It does not mean rewriting Git history.

Dependency updates should keep `npm audit` and `npm audit --omit=dev` at zero findings. Do not use `npm audit fix --force`.

## Security notes that remain

The Content Security Policy still allows inline scripts and styles. Next.js writes those into prerendered pages, and a nonce cannot be added to HTML that is already built. Forcing every page to render dynamically would be required for a nonce and is not an acceptable trade for this site. The policy still blocks objects, inline event handlers and unexpected image hosts. A hash of the framework scripts would change on every build, so it is not fixed in the configuration.

The application rate limit is local to one server process. A proposed Vercel firewall rule, not applied, is eight POST requests per ten minutes per address for `/api/enquiry/employer`, `/api/enquiry/candidate` and `/api/enquiry/application`. It must not apply to ordinary page views. Confirm the team plan before treating that rule as included. JLD Recruit is a commercial business.

GitHub-hosted minutes for the proposed notification schedule are not assumed to be free. Four runs a day with a three-minute limit is up to 372 minutes in a 31-day month, before a manual recovery run.
