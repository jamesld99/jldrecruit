import { readFileSync } from "node:fs";
import { reviewsFetchEnabled } from "../src/lib/enquiry.ts";
import { loadPublicReviews, PLACES_REVIEW_FIELD_MASK, reviewsFromPlacesPayload } from "../src/lib/google-reviews.ts";
import { reviewPageStart, reviewsOnPage, visibleReviewCount } from "../src/lib/review-carousel.ts";
import {
  emptyReviewQuota,
  githubReviewQuotaStore,
  memoryReviewQuotaStore,
  productionReviewQuotaStore,
  reserveReviewSlot,
  reviewRequestLimits,
} from "../src/lib/review-quota.ts";

function fail(message: string): never {
  throw new Error(message);
}

if (visibleReviewCount(375) !== 1 || visibleReviewCount(639) !== 1) fail("A narrow screen did not show one review");
if (visibleReviewCount(640) !== 2 || visibleReviewCount(1023) !== 2) fail("A tablet did not show two reviews");
if (visibleReviewCount(1024) !== 3 || visibleReviewCount(1440) !== 3) fail("A desktop did not show three reviews");

const desktop = [0];
desktop.push(reviewPageStart(desktop[0], 5, 3, 1));
desktop.push(reviewPageStart(desktop[1], 5, 3, 1));
if (desktop.join(",") !== "0,3,3") fail(`Desktop did not advance three reviews: ${desktop.join(",")}`);
const lastGroup = reviewsOnPage(5, 3, 3);
if (lastGroup.from !== 3 || lastGroup.to !== 5) fail("The last desktop group repeated earlier reviews");
if (reviewPageStart(3, 5, 3, -1) !== 0) fail("Desktop did not return to the first group");

const tablet = [0, reviewPageStart(0, 5, 2, 1)];
tablet.push(reviewPageStart(tablet[1], 5, 2, 1));
tablet.push(reviewPageStart(tablet[2], 5, 2, 1));
if (tablet.join(",") !== "0,2,4,4") fail(`Tablet did not advance two reviews: ${tablet.join(",")}`);
if (reviewsOnPage(5, 2, 4).to !== 5) fail("The last tablet group was padded");

if (reviewPageStart(0, 4, 1, 1) !== 1 || reviewPageStart(3, 4, 1, 1) !== 3) fail("A single card did not advance one review");
if (reviewPageStart(0, 2, 3, 1) !== 0) fail("A short list advanced past its last review");

const payload = {
  displayName: { text: "JLD Recruit Ltd" },
  rating: 5,
  userRatingCount: 9,
  googleMapsUri: "https://maps.example/place",
  reviews: [
    { rating: 5, text: { text: "First" }, authorAttribution: { displayName: "Alex" }, googleMapsUri: "https://maps.example/1", relativePublishTimeDescription: "a week ago" },
    { rating: 4, text: { text: "" }, authorAttribution: { displayName: "Blair" }, googleMapsUri: "https://maps.example/2" },
    { rating: 5, authorAttribution: { displayName: "Casey" } },
    { rating: 3, text: { text: "Translated" }, originalText: { text: "Original" }, authorAttribution: { displayName: "Drew", photoUri: "https://lh3.googleusercontent.com/a/example" }, googleMapsUri: "https://maps.example/4", flagContentUri: "https://maps.example/flag", visitDate: { year: 2026, month: 11 } },
    { rating: 5, text: { text: "Unsafe" }, authorAttribution: { displayName: "Eden" }, googleMapsUri: "javascript:alert(1)" },
  ],
};
const parsed = reviewsFromPlacesPayload(payload, "place");
if (!parsed || parsed.reviews.map((review) => review.authorName).join(",") !== "Alex,Blair,Drew") {
  fail("Google's review order was changed or a review without a source link was kept");
}
if (parsed.reviews[1].text !== "") fail("A rating without comments was given invented review text");
if (!parsed.reviews[2].translated || !parsed.reviews[2].flagContentUri || parsed.reviews[2].visitLabel !== "Visited November 2026") {
  fail("Translation, the report link or the visit month was dropped");
}
if (parsed.reviews[2].authorPhotoUrl !== "https://lh3.googleusercontent.com/a/example") fail("A Google author photo was dropped");
if (parsed.reviews.some((review) => review.authorName === "Eden")) fail("A review without an https source link was kept");
if (PLACES_REVIEW_FIELD_MASK.includes("reviewSummary") || !PLACES_REVIEW_FIELD_MASK.includes("reviews.googleMapsUri")) {
  fail("The Places field mask requested a summary or omitted the review source");
}

const secret = "local-proof-key";
if (JSON.stringify(parsed).includes(secret)) fail("A review payload contained the API key");

const homepage = readFileSync(new URL("../src/app/page.tsx", import.meta.url), "utf8");
const schemaUse = readFileSync(new URL("../src/lib/schema.ts", import.meta.url), "utf8");
if (homepage.includes("AggregateRating") || homepage.includes("getGoogleReviewsSchema") || homepage.includes("loadPublicReviews")) {
  fail("The homepage render waits for Places or emits review structured data");
}
if (!schemaUse.includes("export function getGoogleReviewsSchema")) fail("The unused review schema helper disappeared");
const appPages = readFileSync(new URL("../src/app/page.tsx", import.meta.url), "utf8");
if (appPages.includes("getGoogleReviewsSchema")) fail("Review structured data was added to the homepage");
const liveClient = readFileSync(new URL("../src/components/GoogleReviewsLive.tsx", import.meta.url), "utf8");
if (liveClient.includes("GOOGLE_PLACES_API_KEY") || liveClient.includes("REVIEW_QUOTA_TOKEN")) {
  fail("The browser component can see a private credential");
}

function recordingTransport(body = payload) {
  let calls = 0;
  return {
    calls: () => calls,
    transport: async () => {
      calls += 1;
      return body;
    },
  };
}

const now = new Date("2026-12-03T12:00:00.000Z");
const savedFetch = process.env.GOOGLE_REVIEWS_FETCH;
const savedEnv = process.env.VERCEL_ENV;
const savedKey = process.env.GOOGLE_PLACES_API_KEY;

async function restore() {
  if (savedFetch === undefined) delete process.env.GOOGLE_REVIEWS_FETCH;
  else process.env.GOOGLE_REVIEWS_FETCH = savedFetch;
  if (savedEnv === undefined) delete process.env.VERCEL_ENV;
  else process.env.VERCEL_ENV = savedEnv;
  if (savedKey === undefined) delete process.env.GOOGLE_PLACES_API_KEY;
  else process.env.GOOGLE_PLACES_API_KEY = savedKey;
}

try {
  process.env.GOOGLE_REVIEWS_FETCH = "on";
  process.env.VERCEL_ENV = "preview";
  if (reviewsFetchEnabled()) fail("A preview deployment was allowed to call Places");
  const previewCalls = recordingTransport();
  const preview = await loadPublicReviews({ now, store: memoryReviewQuotaStore(), transport: previewCalls.transport });
  if (preview?.mode !== "link" || previewCalls.calls() !== 0) fail("A preview request consumed the production allowance");

  process.env.VERCEL_ENV = "production";
  process.env.GOOGLE_REVIEWS_FETCH = "approved";
  if (reviewsFetchEnabled()) fail("A value other than on enabled Places");
  process.env.GOOGLE_REVIEWS_FETCH = "on";
  if (!reviewsFetchEnabled()) fail("Production retrieval did not recognise the on switch");

  const missing = recordingTransport();
  const missingResult = await loadPublicReviews({ now, store: null, transport: missing.transport });
  if (missingResult?.mode !== "link" || missing.calls() !== 0) fail("A missing quota store still called Places");

  const invalid = recordingTransport();
  const invalidStore = memoryReviewQuotaStore({ day: "2026-13-03", dayCount: 0, period: "2026-12", periodCount: 0 });
  const invalidResult = await loadPublicReviews({ now, store: invalidStore, transport: invalid.transport });
  if (invalidResult?.mode !== "link" || invalid.calls() !== 0) fail("An invalid quota was accepted");

  const exhausted = recordingTransport();
  const exhaustedStore = memoryReviewQuotaStore({ day: "2026-12-03", dayCount: reviewRequestLimits.daily, period: "2026-12", periodCount: 1 });
  const exhaustedResult = await loadPublicReviews({ now, store: exhaustedStore, transport: exhausted.transport });
  if (exhaustedResult?.mode !== "link" || exhausted.calls() !== 0) fail("An exhausted daily quota still called Places");

  const periodCalls = recordingTransport();
  const periodStore = memoryReviewQuotaStore({ day: "2026-12-01", dayCount: 0, period: "2026-12", periodCount: reviewRequestLimits.period });
  const periodResult = await loadPublicReviews({ now, store: periodStore, transport: periodCalls.transport });
  if (periodResult?.mode !== "link" || periodCalls.calls() !== 0) fail("An exhausted monthly quota still called Places");

  let unavailableCalls = 0;
  const unavailable = await loadPublicReviews({
    now,
    store: { async read() { throw new Error("quota store down"); }, async write() { return { ok: false }; } },
    transport: async () => {
      unavailableCalls += 1;
      return payload;
    },
  });
  if (unavailable?.mode !== "link" || unavailableCalls !== 0) fail("An unavailable quota store still called Places");

  const failedStore = memoryReviewQuotaStore(emptyReviewQuota());
  let failedCalls = 0;
  const failedResult = await loadPublicReviews({
    now,
    store: failedStore,
    transport: async () => {
      failedCalls += 1;
      throw new Error("provider down");
    },
  });
  if (failedResult?.mode !== "link" || failedCalls !== 1 || failedStore.snapshot().dayCount !== 1) {
    fail("A provider error was retried or did not keep the reserved slot");
  }

  const shown = recordingTransport();
  const shownStore = memoryReviewQuotaStore(emptyReviewQuota());
  const shownResult = await loadPublicReviews({ now, store: shownStore, transport: shown.transport });
  if (shownResult?.mode !== "reviews" || shown.calls() !== 1 || shownResult.data.reviews[0].authorName !== "Alex") {
    fail("A reserved request did not show the provider's first review");
  }
  if (JSON.stringify(shownResult).includes(secret)) fail("The public review response contained the API key");

  const shared = memoryReviewQuotaStore(emptyReviewQuota());
  const limits = { daily: 1, period: 1 };
  const [first, second] = await Promise.all([
    reserveReviewSlot(shared, now, limits),
    reserveReviewSlot(shared, now, limits),
  ]);
  const allowed = [first, second].filter((result) => result.allowed);
  if (allowed.length !== 1 || shared.snapshot().dayCount !== 1) fail("Two concurrent requests reserved the same last slot");

  process.env.VERCEL_ENV = "preview";
  process.env.REVIEW_QUOTA_TOKEN = "local-token";
  process.env.REVIEW_QUOTA_REPO = "jamesld99/jldrecruit";
  if (productionReviewQuotaStore() !== null) fail("Preview built a production quota store");
  delete process.env.REVIEW_QUOTA_TOKEN;
  delete process.env.REVIEW_QUOTA_REPO;

  const quotaBody = Buffer.from(JSON.stringify(emptyReviewQuota())).toString("base64");
  let puts = 0;
  const github = githubReviewQuotaStore({
    repo: "jamesld99/jldrecruit",
    ref: "review-quota",
    token: "local-token",
    fetchImpl: async (input, init) => {
      const url = String(input);
      if (!url.startsWith("https://api.github.com/repos/jamesld99/jldrecruit/contents/quota.json")) {
        fail("The quota store contacted an unexpected host");
      }
      const headers = new Headers(init?.headers);
      if (headers.get("authorization") !== "Bearer local-token") fail("The quota store omitted its token");
      if ((init?.method ?? "GET") === "GET") {
        return new Response(JSON.stringify({ sha: "abc", encoding: "base64", content: quotaBody }), { status: 200 });
      }
      puts += 1;
      const sent = JSON.parse(String(init?.body)) as { content?: string; sha?: string; message?: string };
      const decoded = Buffer.from(sent.content ?? "", "base64").toString("utf8");
      if (decoded.includes("review") || sent.message?.includes("review text")) fail("The quota write stored review content");
      if (sent.sha !== "abc") return new Response("conflict", { status: 409 });
      return new Response("{}", { status: 200 });
    },
  });
  const reserved = await reserveReviewSlot(github, now, reviewRequestLimits);
  if (!reserved.allowed || puts !== 1) fail("The shared quota did not accept one reservation");
  const conflicted = githubReviewQuotaStore({
    repo: "jamesld99/jldrecruit",
    ref: "review-quota",
    token: "local-token",
    fetchImpl: async (_input, init) => {
      if ((init?.method ?? "GET") === "GET") {
        return new Response(JSON.stringify({ sha: "abc", encoding: "base64", content: quotaBody }), { status: 200 });
      }
      return new Response("conflict", { status: 409 });
    },
  });
  const lost = await reserveReviewSlot(conflicted, now, reviewRequestLimits);
  if (lost.allowed) fail("A lost compare-and-swap still allowed a provider request");
  process.env.GOOGLE_REVIEWS_FETCH = "on";
  process.env.VERCEL_ENV = "production";
  let conflictCalls = 0;
  const conflictedDisplay = await loadPublicReviews({
    now,
    store: conflicted,
    transport: async () => {
      conflictCalls += 1;
      return payload;
    },
  });
  if (conflictedDisplay?.mode !== "link" || conflictCalls !== 0) fail("A lost compare-and-swap still called Places");

  if (productionReviewQuotaStore({
    VERCEL_ENV: "production",
    REVIEW_QUOTA_TOKEN: "local-token",
    REVIEW_QUOTA_REPO: "jamesld99/jldrecruit",
    REVIEW_QUOTA_REF: "refs/heads/review-quota",
  }) !== null) fail("A quota ref containing a path was accepted");
  const routeSource = readFileSync(new URL("../src/app/api/google-reviews/route.ts", import.meta.url), "utf8");
  if (!routeSource.includes("no-store") || routeSource.includes("GOOGLE_PLACES_API_KEY")) {
    fail("The reviews route can be cached or can see the API key");
  }
} finally {
  await restore();
}

console.log("Review checks passed.");
