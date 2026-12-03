import { readFileSync } from "node:fs";
import { reviewsFetchEnabled } from "../src/lib/enquiry.ts";
import { GET } from "../src/app/api/google-reviews/route.ts";
import { loadPublicReviews, PLACES_REVIEW_FIELD_MASK, reviewViewAllowed, reviewViewToken, reviewsFromPlacesPayload } from "../src/lib/google-reviews.ts";
import { reviewPageStart, reviewsOnPage, visibleReviewCount } from "../src/lib/review-carousel.ts";
import {
  emptyReviewQuota,
  memoryReviewQuotaStore,
  quotaFromUnknown,
  reserveReviewSlot,
  reviewQuotaDecision,
  reviewQuotaIsUsable,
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
    { rating: 1, text: { text: "Poor" }, authorAttribution: { displayName: "Eden" }, googleMapsUri: "https://maps.example/5" },
    { rating: 5, text: { text: "Unsafe" }, authorAttribution: { displayName: "Fran" }, googleMapsUri: "javascript:alert(1)" },
  ],
};
const parsed = reviewsFromPlacesPayload(payload, "place");
if (!parsed || parsed.reviews.map((review) => review.authorName).join(",") !== "Alex,Blair,Drew,Eden") {
  fail("Google's review order was changed, a low rating was removed, or a review without a source link was kept");
}
if (parsed.reviews[1].text !== "") fail("A rating without comments was given invented review text");
if (!parsed.reviews[2].translated || !parsed.reviews[2].flagContentUri || parsed.reviews[2].visitLabel !== "Visited November 2026") {
  fail("Translation, the report link or the visit month was dropped");
}
if (parsed.reviews[2].authorPhotoUrl !== "https://lh3.googleusercontent.com/a/example") fail("A Google author photo was dropped");
if (parsed.reviews.some((review) => review.authorName === "Fran")) fail("A review without an https source link was kept");
if (parsed.reviews.at(-1)?.rating !== 1) fail("A one-star review was removed");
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
const reviewCopy = readFileSync(new URL("../src/components/GoogleReviews.tsx", import.meta.url), "utf8");
const reviewSources = [
  "src/lib/google-reviews.ts",
  "src/lib/review-quota.ts",
  "src/app/api/google-reviews/route.ts",
  "src/components/GoogleReviewsLive.tsx",
].map((path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8")).join("\n");
if (liveClient.includes("GOOGLE_PLACES_API_KEY") || liveClient.includes("REVIEW_QUOTA_TOKEN")) {
  fail("The browser component can see a private credential");
}
if (reviewSources.includes("api.github.com") || reviewSources.includes("REVIEW_QUOTA_TOKEN")) {
  fail("The website still depends on a GitHub token");
}
if (!reviewCopy.includes("Low ratings are not removed") || reviewCopy.includes("does not sort or filter")) {
  fail("The review notice still claims that nothing is left out");
}
if (reviewRequestLimits.daily !== 32 || reviewRequestLimits.daily * 31 !== reviewRequestLimits.period) {
  fail("The documented Cloud quota is not 32 a day inside a 31-day month");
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

const quotaCases = [
  { day: "2026-12-03", dayCount: 1, period: "2026-11", periodCount: 1 },
  { day: "2026-12-04", dayCount: 0, period: "2026-12", periodCount: 0 },
  { day: "", dayCount: 1, period: "", periodCount: 0 },
  { day: "", dayCount: 0, period: "", periodCount: 2 },
  { day: "2026-12-03", dayCount: 4, period: "2026-12", periodCount: 3 },
  { day: "2026-13-03", dayCount: 0, period: "2026-12", periodCount: 0 },
  { day: "2026-12-03", dayCount: 0, period: "", periodCount: 0 },
];
if (quotaCases.some((state) => reviewQuotaIsUsable(state, now))) fail("An inconsistent quota state was accepted");
if (!reviewQuotaIsUsable(emptyReviewQuota(), now)) fail("An empty quota was rejected");
if (!reviewQuotaIsUsable({ day: "2026-12-01", dayCount: 2, period: "2026-12", periodCount: 4 }, now)) {
  fail("A past day inside the current month was rejected");
}
if (quotaFromUnknown({ day: "2026-12-03", dayCount: "1", period: "2026-12", periodCount: 1 }, now) !== null) {
  fail("A string counter was accepted");
}
if (reviewQuotaDecision({ day: "2026-12-03", dayCount: reviewRequestLimits.daily, period: "2026-12", periodCount: reviewRequestLimits.daily }, now, reviewRequestLimits).reason !== "daily") {
  fail("A full daily allowance was not rejected");
}
if (reviewQuotaDecision({ day: "2026-12-01", dayCount: 1, period: "2026-12", periodCount: reviewRequestLimits.period }, now, reviewRequestLimits).reason !== "period") {
  fail("A full monthly allowance was not rejected");
}

try {
  process.env.GOOGLE_REVIEWS_FETCH = "on";
  process.env.VERCEL_ENV = "preview";
  if (reviewsFetchEnabled()) fail("A preview deployment was allowed to call Places");
  const previewCalls = recordingTransport();
  const preview = await loadPublicReviews({ transport: previewCalls.transport });
  if (preview?.mode !== "link" || previewCalls.calls() !== 0) fail("A preview request called Places");

  process.env.VERCEL_ENV = "production";
  process.env.GOOGLE_REVIEWS_FETCH = "approved";
  if (reviewsFetchEnabled()) fail("A value other than on enabled Places");
  process.env.GOOGLE_REVIEWS_FETCH = "on";
  if (!reviewsFetchEnabled()) fail("Production retrieval did not recognise the on switch");

  let failedCalls = 0;
  const failedResult = await loadPublicReviews({
    transport: async () => {
      failedCalls += 1;
      throw new Error("provider down");
    },
  });
  if (failedResult?.mode !== "link" || failedCalls !== 1) fail("A provider error was retried");

  const shown = recordingTransport();
  const shownResult = await loadPublicReviews({ transport: shown.transport });
  if (shownResult?.mode !== "reviews" || shown.calls() !== 1 || shownResult.data.reviews[0].authorName !== "Alex") {
    fail("A provider response did not show the first review");
  }
  if (JSON.stringify(shownResult).includes(secret)) fail("The public review response contained the API key");

  const shared = memoryReviewQuotaStore(emptyReviewQuota(), now);
  const limits = { daily: 1, period: 1 };
  const [first, second] = await Promise.all([
    reserveReviewSlot(shared, now, limits),
    reserveReviewSlot(shared, now, limits),
  ]);
  if ([first, second].filter((result) => result.allowed).length !== 1 || shared.snapshot().dayCount !== 1) {
    fail("Two concurrent reservations were both granted");
  }
  const contested = await reserveReviewSlot({
    async read() {
      return { sha: "1", state: emptyReviewQuota() };
    },
    async write() {
      return { ok: false };
    },
  }, now, reviewRequestLimits);
  if (contested.allowed) fail("A rejected reservation still allowed a request");
  const invalidReservation = await reserveReviewSlot(
    memoryReviewQuotaStore({ day: "2026-12-04", dayCount: 0, period: "2026-12", periodCount: 0 }, now),
    now,
    reviewRequestLimits
  );
  if (invalidReservation.allowed || invalidReservation.reason !== "invalid") fail("A future-dated quota was reserved");

  const token = reviewViewToken(secret, new Date());
  const browserHeaders = {
    "x-jld-review-view": token,
    "sec-fetch-site": "same-origin",
    "sec-fetch-mode": "cors",
    "sec-fetch-dest": "empty",
  };
  if (!reviewViewAllowed(new Request("https://www.jldrecruit.co.uk/api/google-reviews", { headers: browserHeaders }), new Date(), secret)) {
    fail("A same-origin page request was refused");
  }
  if (reviewViewAllowed(new Request("https://www.jldrecruit.co.uk/api/google-reviews"), new Date(), secret)) {
    fail("A request without the page token was allowed");
  }
  process.env.GOOGLE_PLACES_API_KEY = secret;
  const originalFetch = globalThis.fetch;
  let placesCalls = 0;
  globalThis.fetch = async (input) => {
    if (String(input).includes("places.googleapis.com")) {
      placesCalls += 1;
      return new Response("quota", { status: 429 });
    }
    return originalFetch(input);
  };
  try {
    const blocked = await GET(new Request("https://www.jldrecruit.co.uk/api/google-reviews"));
    const blockedBody = await blocked.json() as { mode?: string };
    const allowedRequest = await GET(new Request("https://www.jldrecruit.co.uk/api/google-reviews", { headers: browserHeaders }));
    const allowedBody = await allowedRequest.json() as { mode?: string };
    if (blockedBody.mode !== "link" || allowedBody.mode !== "link" || placesCalls !== 1) {
      fail("The public route called Places without a page token or retried an exhausted quota");
    }
    if (JSON.stringify(allowedBody).includes(secret)) fail("The route response contained the API key");
  } finally {
    globalThis.fetch = originalFetch;
  }
} finally {
  await restore();
}

console.log("Review checks passed.");
