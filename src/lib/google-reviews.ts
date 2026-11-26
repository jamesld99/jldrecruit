import { siteConfig } from "@/lib/constants";
import { reviewFixtureEnabled, reviewsFetchEnabled } from "@/lib/enquiry";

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
      publishedAt: "2026-11-26T00:00:00.000Z",
    },
  ],
  mapsUrl: siteConfig.googleReviewsUrl,
  writeReviewUrl: siteConfig.googleWriteReviewUrl,
  syncedAt: "2026-11-26T00:00:00.000Z",
};

type PlacesReview = {
  rating?: number;
  text?: { text?: string };
  relativePublishTimeDescription?: string;
  publishTime?: string;
  flagContentUri?: string;
  googleMapsUri?: string;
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

function parseReview(review: PlacesReview): GoogleReview | null {
  const authorName = review.authorAttribution?.displayName?.trim();
  const rating = review.rating;

  if (!authorName || !rating) {
    return null;
  }

  const text = review.text?.text?.trim();

  return {
    authorName,
    authorPhotoUrl: review.authorAttribution?.photoUri,
    authorUri: review.authorAttribution?.uri,
    rating,
    text: text || "Rated this business on Google.",
    relativeTime: review.relativePublishTimeDescription ?? "",
    ...(review.publishTime ? { publishedAt: review.publishTime.slice(0, 10) } : {}),
    ...(review.flagContentUri ? { flagContentUri: review.flagContentUri } : {}),
    ...(review.googleMapsUri ? { googleMapsUri: review.googleMapsUri } : {}),
  };
}

async function fetchGoogleReviewsFromApi(): Promise<GoogleReviewsData | null> {
  const placeId = getPlaceId();
  const apiKey = getApiKey();

  if (!placeId || !apiKey) {
    return null;
  }

  const response = await fetch(`https://places.googleapis.com/v1/places/${placeId}`, {
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": apiKey,
      "X-Goog-FieldMask": "displayName,rating,userRatingCount,googleMapsUri,reviews.rating,reviews.text,reviews.relativePublishTimeDescription,reviews.publishTime,reviews.authorAttribution,reviews.flagContentUri,reviews.googleMapsUri",
    },
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error("Google Places API did not return reviews.");
  }

  const data = (await response.json()) as PlacesDetailsResponse;
  const reviews = (data.reviews ?? [])
    .map(parseReview)
    .filter((review): review is GoogleReview => review !== null);

  if (!data.rating || !data.userRatingCount || reviews.length === 0) {
    console.warn("Google Places returned no usable reviews:", {
      placeId,
      rating: data.rating,
      userRatingCount: data.userRatingCount,
      rawReviewCount: data.reviews?.length ?? 0,
      parsedReviewCount: reviews.length,
    });
    return null;
  }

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

export function preserveProviderOrder<T>(reviews: T[]) {
  return reviews;
}

export async function getGoogleReviews(): Promise<GoogleReviewsData | null> {
  if (!reviewsFetchEnabled()) {
    return null;
  }

  try {
    return await fetchGoogleReviewsFromApi();
  } catch {
    console.error("Google reviews sync failed.");
    return null;
  }
}

export async function getGoogleReviewsDisplay(): Promise<GoogleReviewsDisplay | null> {
  if (reviewFixtureEnabled()) {
    return { mode: "reviews", data: reviewFixture, fixture: true };
  }

  const reviews = await getGoogleReviews();

  if (reviews && reviews.reviews.length > 0) {
    return { mode: "reviews", data: reviews };
  }

  const mapsUrl = getGoogleMapsUrl();

  if (mapsUrl) {
    return {
      mode: "link",
      link: {
        mapsUrl,
        writeReviewUrl: getGoogleWriteReviewUrl(),
      },
    };
  }

  return null;
}
