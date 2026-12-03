import { siteConfig } from "@/lib/constants";
import { reviewFixtureEnabled, reviewsFetchEnabled } from "@/lib/enquiry";
import { productionReviewQuotaStore, reserveReviewSlot, reviewRequestLimits, type ReviewQuotaStore } from "@/lib/review-quota";

export type GoogleReview = {
  authorName: string;
  authorPhotoUrl?: string;
  authorUri?: string;
  rating: number;
  text: string;
  relativeTime: string;
  publishedAt?: string;
  flagContentUri?: string;
  googleMapsUri?: string;
  translated?: boolean;
  visitLabel?: string;
};

export type GoogleReviewsData = {
  placeName: string;
  rating: number;
  totalReviews: number;
  reviews: GoogleReview[];
  mapsUrl: string;
  writeReviewUrl: string;
  syncedAt: string;
};

export type GoogleReviewsLink = {
  mapsUrl: string;
  writeReviewUrl: string;
};

export type GoogleReviewsDisplay =
  | { mode: "reviews"; data: GoogleReviewsData; fixture?: boolean }
  | { mode: "link"; link: GoogleReviewsLink };

const reviewFixture: GoogleReviewsData = {
  placeName: "JLD Recruit Ltd",
  rating: 5,
  totalReviews: 1,
  reviews: [
    {
      authorName: "Example reviewer",
      rating: 5,
      text: "Synthetic review used only to check the carousel layout. This is not a customer review.",
      relativeTime: "Layout sample",
      publishedAt: "2026-11-26",
      googleMapsUri: siteConfig.googleReviewsUrl,
    },
  ],
  mapsUrl: siteConfig.googleReviewsUrl,
  writeReviewUrl: siteConfig.googleWriteReviewUrl,
  syncedAt: "2026-11-26T00:00:00.000Z",
};

type PlacesReview = {
  rating?: number;
  text?: { text?: string };
  originalText?: { text?: string };
  relativePublishTimeDescription?: string;
  publishTime?: string;
  flagContentUri?: string;
  googleMapsUri?: string;
  visitDate?: { year?: number; month?: number } | string;
  authorAttribution?: {
    displayName?: string;
    photoUri?: string;
    uri?: string;
  };
};

type PlacesDetailsResponse = {
  displayName?: { text?: string };
  rating?: number;
  userRatingCount?: number;
  googleMapsUri?: string;
  reviews?: PlacesReview[];
};

export const PLACES_REVIEW_FIELD_MASK = [
  "displayName",
  "rating",
  "userRatingCount",
  "googleMapsUri",
  "reviews.rating",
  "reviews.text",
  "reviews.originalText",
  "reviews.relativePublishTimeDescription",
  "reviews.publishTime",
  "reviews.authorAttribution",
  "reviews.flagContentUri",
  "reviews.googleMapsUri",
  "reviews.visitDate",
].join(",");

function getPlaceId() {
  return process.env.GOOGLE_PLACE_ID?.trim() || siteConfig.googlePlaceId;
}

function getApiKey() {
  return process.env.GOOGLE_PLACES_API_KEY?.trim() || "";
}

function getGoogleMapsUrl() {
  return (
    process.env.GOOGLE_REVIEWS_URL?.trim() ||
    siteConfig.googleReviewsUrl.trim() ||
    ""
  );
}

function getGoogleWriteReviewUrl() {
  return (
    process.env.GOOGLE_WRITE_REVIEW_URL?.trim() ||
    siteConfig.googleWriteReviewUrl.trim() ||
    `${getGoogleMapsUrl().replace(/\/$/, "")}/review`
  );
}

export function publicReviewLink(): GoogleReviewsLink | null {
  const mapsUrl = getGoogleMapsUrl();
  if (!mapsUrl) return null;
  return { mapsUrl, writeReviewUrl: getGoogleWriteReviewUrl() };
}

function buildMapsUrl(placeId: string) {
  const reviewsUrl = getGoogleMapsUrl();
  return (
    reviewsUrl ||
    `https://www.google.com/maps/search/?api=1&query=JLD%20Recruit%20Ltd&query_place_id=${placeId}`
  );
}

function buildWriteReviewUrl(placeId: string) {
  return `https://search.google.com/local/writereview?placeid=${placeId}`;
}

function httpsUrl(value: string | undefined) {
  const url = value?.trim();
  if (!url || !/^https:\/\/[^\s]+$/i.test(url)) return undefined;
  return url;
}

function authorPhotoUrl(value: string | undefined) {
  const url = httpsUrl(value);
  if (!url) return undefined;
  try {
    const host = new URL(url).hostname;
    if (!/^lh[3-6]\.googleusercontent\.com$/.test(host)) return undefined;
    return url;
  } catch {
    return undefined;
  }
}

function visitLabel(visitDate: PlacesReview["visitDate"]) {
  if (!visitDate) return undefined;
  if (typeof visitDate === "string") {
    const value = visitDate.trim();
    return value ? `Visited ${value}` : undefined;
  }
  const year = visitDate.year;
  const month = visitDate.month;
  if (typeof year !== "number" || typeof month !== "number" || !Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) return undefined;
  const names = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  return `Visited ${names[month - 1]} ${year}`;
}

function parseReview(review: PlacesReview): GoogleReview | null {
  const authorName = review.authorAttribution?.displayName?.trim();
  const rating = review.rating;
  const googleMapsUri = httpsUrl(review.googleMapsUri);
  if (!authorName || typeof rating !== "number" || rating < 1 || rating > 5 || !googleMapsUri) return null;
  const text = review.text?.text?.trim() || "";
  const original = review.originalText?.text?.trim();
  const reportUrl = httpsUrl(review.flagContentUri);
  const visited = visitLabel(review.visitDate);
  return {
    authorName,
    authorPhotoUrl: authorPhotoUrl(review.authorAttribution?.photoUri),
    authorUri: httpsUrl(review.authorAttribution?.uri),
    rating,
    text,
    relativeTime: review.relativePublishTimeDescription ?? "",
    ...(review.publishTime ? { publishedAt: review.publishTime.slice(0, 10) } : {}),
    ...(reportUrl ? { flagContentUri: reportUrl } : {}),
    googleMapsUri,
    ...(original && original !== text ? { translated: true } : {}),
    ...(visited ? { visitLabel: visited } : {}),
  };
}

export function preserveProviderOrder<T>(reviews: T[]) {
  return reviews;
}

export function reviewsFromPlacesPayload(data: PlacesDetailsResponse, placeId: string): GoogleReviewsData | null {
  const reviews = preserveProviderOrder(data.reviews ?? [])
    .map(parseReview)
    .filter((review): review is GoogleReview => review !== null);
  if (!data.rating || !data.userRatingCount || reviews.length === 0) return null;
  return {
    placeName: data.displayName?.text ?? "JLD Recruit Ltd",
    rating: data.rating,
    totalReviews: data.userRatingCount,
    reviews,
    mapsUrl: data.googleMapsUri ?? buildMapsUrl(placeId),
    writeReviewUrl: buildWriteReviewUrl(placeId),
    syncedAt: new Date().toISOString(),
  };
}

export async function fetchPlacesDetails(placeId: string, apiKey: string, fetchImpl: typeof fetch = fetch): Promise<PlacesDetailsResponse> {
  const response = await fetchImpl(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`, {
    headers: {
      "X-Goog-Api-Key": apiKey,
      "X-Goog-FieldMask": PLACES_REVIEW_FIELD_MASK,
    },
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Google Places did not return reviews.");
  return response.json() as Promise<PlacesDetailsResponse>;
}

/** Reserves one shared slot before the transport runs. Review text is not written anywhere. */
export async function presentGoogleReviews(options: {
  link: GoogleReviewsLink;
  now: Date;
  limits: { daily: number; period: number };
  store?: ReviewQuotaStore | null;
  transport?: ((placeId: string) => Promise<PlacesDetailsResponse>) | null;
}): Promise<GoogleReviewsDisplay> {
  const linkOnly = { mode: "link" as const, link: options.link };
  if (!reviewsFetchEnabled() || !options.store || !options.transport) return linkOnly;
  const reservation = await reserveReviewSlot(options.store, options.now, options.limits);
  if (!reservation.allowed) return linkOnly;
  try {
    const payload = await options.transport(getPlaceId());
    const data = reviewsFromPlacesPayload(payload, getPlaceId());
    if (!data) return linkOnly;
    return { mode: "reviews", data };
  } catch {
    return linkOnly;
  }
}

export function localReviewFixture(): GoogleReviewsDisplay | null {
  if (!reviewFixtureEnabled()) return null;
  return { mode: "reviews", data: reviewFixture, fixture: true };
}

export async function loadPublicReviews(overrides: {
  now?: Date;
  store?: ReviewQuotaStore | null;
  transport?: ((placeId: string) => Promise<PlacesDetailsResponse>) | null;
} = {}): Promise<GoogleReviewsDisplay | null> {
  const link = publicReviewLink();
  if (!link) return null;
  if (!reviewsFetchEnabled()) return { mode: "link", link };
  const liveTransport = overrides.transport === undefined;
  if (liveTransport && !getApiKey()) return { mode: "link", link };
  const store = overrides.store === undefined ? productionReviewQuotaStore() : overrides.store;
  if (!store) return { mode: "link", link };
  const transport = overrides.transport ?? (async (placeId: string) => fetchPlacesDetails(placeId, getApiKey()));
  return presentGoogleReviews({
    link,
    now: overrides.now ?? new Date(),
    limits: reviewRequestLimits,
    store,
    transport,
  });
}
