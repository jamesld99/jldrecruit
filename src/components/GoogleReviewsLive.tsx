"use client";

import { useEffect, useState } from "react";
import { GoogleReviews, GoogleReviewsLinkCard } from "@/components/GoogleReviews";
import type { GoogleReviewsData, GoogleReviewsLink } from "@/lib/google-reviews";

export function GoogleReviewsLive({
  link,
  enabled,
  viewToken,
}: {
  link: GoogleReviewsLink;
  enabled: boolean;
  viewToken: string;
}) {
  const [reviews, setReviews] = useState<GoogleReviewsData | null>(null);

  useEffect(() => {
    if (!enabled || !viewToken) return;
    const controller = new AbortController();
    fetch("/api/google-reviews", {
      signal: controller.signal,
      cache: "no-store",
      headers: { "x-jld-review-view": viewToken },
    })
      .then((response) => response.ok ? response.json() : null)
      .then((body: { mode?: string; data?: GoogleReviewsData } | null) => {
        if (body?.mode === "reviews" && body.data && Array.isArray(body.data.reviews) && body.data.reviews.length > 0) {
          setReviews(body.data);
        }
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [enabled, viewToken]);

  if (reviews) return <GoogleReviews data={reviews} />;
  if (!link.mapsUrl) return null;
  return <GoogleReviewsLinkCard mapsUrl={link.mapsUrl} writeReviewUrl={link.writeReviewUrl} />;
}
