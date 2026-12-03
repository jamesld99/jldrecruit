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

Both external senders stay off until the owner turns them on. The workflow file is `.github/workflows/search-notifications.yml`. The notification job does not run unless the repository variable `DISCOVERY_EXECUTION` is exactly `on`. Until then it does not fetch a state branch, update delivery state or contact a provider. `DISCOVERY_GOOGLE` and `DISCOVERY_INDEXNOW` each have to be exactly `on` as well, so either provider can stay off while the other runs. A workflow dispatch whose operation is `authenticate` can run while those variables are off, and only from `main` on this repository. It requests one short-lived Indexing API token and stops. It does not fetch the ledger, change it, contact IndexNow or submit an indexing notification. `/api/jobs/revalidate` remains available and does not send notifications. The website `vercel.json` does not schedule it. Each new ledger commit also contains a `vercel.json` that disables automatic Vercel deployments for the `discovery-state` branch only. Vercel reads that file from the pushed commit. Existing ledger history is left unchanged. The workflow pins `actions/checkout` to `v7.0.1` and `actions/setup-node` to `v7.2.0`, and it does not use the npm cache.

A scheduled run notifies a change after the ledger baseline. It does not submit vacancies that were already open at the baseline. Those existing URLs are submitted only by a workflow dispatch whose initial submission input is `authorised`, and only after a `preview` run. Preview sends nothing. Each authorised run sends at most 20 URLs to each enabled provider and checks at most 40 pages. A later run starts after the last vacancy it considered. A URL that already has a receipt does not use that check budget, so a slow or partial run cannot leave the later vacancies unexamined forever. The runner checks the live canonical page and sends only when that page is the deployed release: the `jld-release` marker equals the commit this workflow checked out. It also has to be an open, complete vacancy that is indexable and still has JobPosting markup. Closed, expired, fixture, preview, duplicate, unchecked and unexpected-release URLs are left out.

If one provider is off, a vacancy publication, update, closure or reopening accepted by the other provider stays owed to the provider that was off. Turning that provider back on sends the stored event. It is not sent again to the provider that already accepted it.

The workflow allows one run in the group and publishes a short lease before a request. While that run still owns the branch tip, it may extend the same lease by one short step, and not past the job deadline. A moved tip or a different claim refuses the extension. A second run does not send while that lease is current. A reservation that is stored and then loses the lease before the request is released, so the notice stays pending. If the request has already left the process and the result is not stored, the receipt stays ambiguous and is not repeated automatically. A provider that accepted that request may already have it. This is not exactly-once delivery. Acceptance by IndexNow or the Indexing API is not indexing. IndexNow calls carry one URL each. A 429 or 5xx is stored with a next attempt time and is retried on a later run. A 400, 401, 403 or 422 is stored as rejected for that version. IndexNow HTTP 202 stays ownership-pending. The next run continues from the stored receipts, including notices that were still pending. If the processing budget ends while eligible notifications remain, the workflow stays successful, keeps the stored receipts, and reports partial completion. The summary names the accepted notifications, the outstanding notifications that were not attempted, and any ambiguous or unknown response that needs investigation.

Workflow dispatch `operation` chooses the action. `reconcile` is the scheduled action and the default. `authenticate` checks the short-lived Google token and sends nothing. `establish` creates the ledger from the checked-out release after the live homepage marker matches `github.sha`, then stops. It does not call IndexNow or Google. Run it once, after this release is the live deployment, with `DISCOVERY_EXECUTION` set to `on` and both provider variables left off. A second establish leaves the existing ledger unchanged. `inspect` prints receipts and owed provider events and sends nothing. `recover` changes one receipt and sends nothing: set `receipt_provider`, `receipt_url` and `receipt_version`. `receipt_action` `retry` authorises one later send for a rejected or ambiguous receipt, which is how a 401 or 403 is cleared after the credential or Search Console ownership is fixed. `accept` records one ownership-pending or investigated ambiguous receipt as accepted, without sending it. An ambiguous receipt is not retried unless that one receipt is given `retry`. Recovery does not reset the ledger and does not discard other receipts.

The same recovery can be run locally, still with no provider call, by `DISCOVERY_OPERATION=recover`, `DISCOVERY_PUBLISH=local`, `DISCOVERY_RECOVER_ACTION`, `DISCOVERY_RECOVER_PROVIDER`, `DISCOVERY_RECOVER_URL` and `DISCOVERY_RECOVER_VERSION`. `DISCOVERY_OPERATION=inspect` prints the ledger. `DISCOVERY_OPERATION=establish` with `DISCOVERY_PUBLISH=local` initialises a local ledger without contacting production or a provider. `DISCOVERY_OPERATION=authenticate` checks `GOOGLE_INDEXING_ACCESS_TOKEN` and does not need a ledger. The workflow command is `node --experimental-strip-types --import ./scripts/alias-register.mjs ./scripts/discovery-run.mts` with `DISCOVERY_STATE_REPO` pointing at the checkout and `DISCOVERY_EXPECTED_RELEASE` set to the 40-character commit that is actually deployed.

The public site shows the Google review link. `GOOGLE_REVIEWS_FETCH` must be exactly `on` and the deployment must be production before a Places request can be considered. Preview and development never call Places. Review text is not stored. The website does not hold a GitHub token. Before the switch is turned on, the existing Google Cloud project needs a hard daily quota of 32 Place Details requests. That is Google's published way to remain inside the 1,000 free monthly events for Place Details Enterprise + Atmosphere, because 32 times 31 is 992. The £5 billing alert remains an alert, not a limit.

Google authentication uses Workload Identity Federation. The workflow calls `google-github-actions/auth` at commit `7c6bc770dae815cd3e89ee6cdf493a5fab2cc093` (release v3.0.0) to impersonate `jld-recruit-indexing@project-d074aff4-1ff1-48fb-a87.iam.gserviceaccount.com` and mint an access token. The token's only scope is `https://www.googleapis.com/auth/indexing`, its lifetime is 10 minutes, and it is passed only as an environment value to the runner. The action is set not to write a credentials file or export credential environment variables. The workflow does not use a service-account JSON key. A stored access token is not used either. IndexNow uses `INDEXNOW_KEY`. The key file must be reachable at `https://www.jldrecruit.co.uk/<key>.txt`.

The Vercel route `/api/jobs/revalidate` checks the live pages and revalidates them. It does not send search notifications.

## Reviews and the registered office

The homepage shows the Google review link until live retrieval is approved. `reviewsFetchEnabled()` is true only when `GOOGLE_REVIEWS_FETCH` is exactly `on` and `VERCEL_ENV` is `production`. The shared limit is the Places API daily quota in the existing Google Cloud project, set to 32 Place Details requests per day before activation. It resets at midnight Pacific time and applies to every server instance. A provider error or an exhausted quota leaves the link in place and does not retry. The public reviews route also requires the daily token rendered on the homepage and a same-origin fetch. Do not cache the reviews.

The company information page names JLD Recruit Ltd, company number 17049874 and England and Wales. It publishes the current Companies House registered office in `registeredOfficeDisclosure`: Flat A, 615 Wolseley Road, Plymouth, United Kingdom, PL5 1JJ. Replace only that sentence when Companies House records a new office and James approves the wording. Do not copy the address into the footer, homepage, recruitment pages, metadata or LocalBusiness markup. It is not a recruitment office and clients and candidates are not invited to visit.

Local mock delivery and fixtures need both `JLD_LOCAL_QA=authorised` and `JLD_QA_BIND=127.0.0.1`. Any `VERCEL*` or `NOW_*` variable refuses them. A public-looking host also refuses the local success path. The Contact forms are rendered at request time, and a mail success needs a nonempty provider acceptance id.

## Deployment and rollback

Review the production build before a release. The current public deployment is Vercel production deployment 8112061531, completed at 14:21 UTC on 27 November 2026 from commit 5963ed104d1721c46fe2116ed9052a57ed51c57b. A later candidate is not public until that deployment is promoted. Merging the pull request can create a different commit from the reviewed branch tip. After Vercel deploys that push, production pages carry `<meta name="jld-release">` from `VERCEL_GIT_COMMIT_SHA`. The notification workflow sets `DISCOVERY_EXPECTED_RELEASE` to `github.sha`, the commit that workflow checked out, and sends only when the live marker matches it. Compare the live marker with the deployment Vercel completed, not with the pre-merge candidate. The marker is absent on the current public deployment and appears when this release is deployed. Rolling back the next release means promoting deployment 8112061531 again. It does not mean rewriting Git history. The earlier production deployment 7744680656, commit da2b7853d6033e4c27105072460061087e74a1bb, completed at 17:30 UTC on 12 November 2026, remains available only if a rollback past 27 November is approved separately.

Dependency updates should keep `npm audit` and `npm audit --omit=dev` at zero findings. Do not use `npm audit fix --force`.

## Security notes that remain

The Content Security Policy still allows inline scripts and styles. Next.js writes those into prerendered pages, and a nonce cannot be added to HTML that is already built. Forcing every page to render dynamically would be required for a nonce and is not an acceptable trade for this site. The policy still blocks objects, inline event handlers and unexpected image hosts. A hash of the framework scripts would change on every build, so it is not fixed in the configuration. That hash approach remains a separate hardening proposal. It is not part of this release and has not been shown to be compatible with the production build.

The application rate limit is local to one server process. A proposed Vercel firewall rule, not applied, is eight POST requests per ten minutes per address for `/api/enquiry/employer`, `/api/enquiry/candidate` and `/api/enquiry/application`. It must not apply to ordinary page views. Confirm the team plan before treating that rule as included. JLD Recruit is a commercial business.

GitHub-hosted minutes for the proposed notification schedule are not assumed to be free. Four runs a day with a three-minute limit is up to 372 minutes in a 31-day month, before a manual recovery run.
