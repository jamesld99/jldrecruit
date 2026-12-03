"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { GoogleReview } from "@/lib/google-reviews";
import { reviewPageStart, reviewsOnPage, visibleReviewCount } from "@/lib/review-carousel";

function preserveProviderOrder<T>(reviews: T[]) {
  return reviews;
}

function StarRating({ rating }: { rating: number }) {
  return (
    <p className="flex items-center gap-0.5">
      <span className="sr-only">{rating} out of 5 stars</span>
      <span className="flex items-center gap-0.5" aria-hidden="true">
        {Array.from({ length: 5 }, (_, index) => {
          const filled = rating >= index + 1;

          return (
            <svg
              key={index}
              className={`h-4 w-4 ${filled ? "text-amber-500" : "text-navy-300"}`}
              viewBox="0 0 20 20"
              fill="currentColor"
            >
              <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
            </svg>
          );
        })}
      </span>
    </p>
  );
}

function ReviewCard({ review, hidden }: { review: GoogleReview; hidden: boolean }) {
  const name = review.authorUri ? (
    <a
      href={review.authorUri}
      target="_blank"
      rel="noopener noreferrer"
      className="block font-semibold text-navy-900 underline-offset-2 hover:text-brand-700 hover:underline"
    >
      {review.authorName}
    </a>
  ) : (
    <p className="font-semibold text-navy-900">{review.authorName}</p>
  );

  return (
    <article
      data-review-card
      inert={hidden}
      aria-hidden={hidden}
      className="flex h-auto min-h-full snap-start flex-col rounded-2xl border border-brand-100 bg-white p-6 card-shadow flex-[0_0_100%] sm:flex-[0_0_calc((100%-1.5rem)/2)] lg:flex-[0_0_calc((100%-3rem)/3)]"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          {review.authorPhotoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={review.authorPhotoUrl}
              alt=""
              className="h-10 w-10 shrink-0 rounded-full object-cover"
              loading="lazy"
            />
          ) : (
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-700">
              {review.authorName.charAt(0)}
            </div>
          )}
          <div className="min-w-0">
            {name}
            {review.relativeTime ? (
              <p className="text-xs text-navy-700">{review.relativeTime}</p>
            ) : null}
          </div>
        </div>
        <StarRating rating={review.rating} />
      </div>
      {review.text ? (
        <p className="mt-4 text-sm leading-relaxed text-navy-800">{review.text}</p>
      ) : (
        <p className="mt-4 text-sm leading-relaxed text-navy-700">Google did not include written comments with this rating.</p>
      )}
      {review.translated ? (
        <p className="mt-3 text-xs leading-relaxed text-navy-700">Google supplied a translation. The original wording is on Google Maps.</p>
      ) : null}
      {review.visitLabel ? (
        <p className="mt-2 text-xs text-navy-700">{review.visitLabel}</p>
      ) : null}
      {review.googleMapsUri ? (
        <a href={review.googleMapsUri} target="_blank" rel="noopener noreferrer" className="mt-4 text-xs font-medium text-brand-700 underline-offset-2 hover:underline">
          View this review on Google
        </a>
      ) : null}
      {review.flagContentUri ? (
        <a href={review.flagContentUri} target="_blank" rel="noopener noreferrer" className="mt-4 text-xs font-medium text-brand-700 underline-offset-2 hover:underline">
          Report this review on Google
        </a>
      ) : null}
    </article>
  );
}

function ArrowButton({
  direction,
  label,
  disabled,
  onClick,
}: {
  direction: "previous" | "next";
  label: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-brand-200 bg-white text-navy-900 shadow-sm transition hover:border-brand-400 hover:text-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 disabled:cursor-not-allowed disabled:opacity-40"
    >
      <svg className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
        {direction === "previous" ? (
          <path
            fillRule="evenodd"
            d="M11.78 4.22a.75.75 0 0 1 0 1.06L7.06 10l4.72 4.72a.75.75 0 1 1-1.06 1.06l-5.25-5.25a.75.75 0 0 1 0-1.06l5.25-5.25a.75.75 0 0 1 1.06 0Z"
            clipRule="evenodd"
          />
        ) : (
          <path
            fillRule="evenodd"
            d="M8.22 4.22a.75.75 0 0 1 1.06 0l5.25 5.25a.75.75 0 0 1 0 1.06l-5.25 5.25a.75.75 0 1 1-1.06-1.06L12.94 10 8.22 5.28a.75.75 0 0 1 0-1.06Z"
            clipRule="evenodd"
          />
        )}
      </svg>
    </button>
  );
}

export function GoogleReviewCarousel({ reviews }: { reviews: GoogleReview[] }) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const carouselId = useId();
  const [start, setStart] = useState(0);
  const [visible, setVisible] = useState(1);
  const [offset, setOffset] = useState(0);
  const pointerStart = useRef<number | null>(null);
  const ordered = preserveProviderOrder(reviews);

  const measure = useCallback(() => {
    const viewport = viewportRef.current;
    const card = viewport?.querySelector<HTMLElement>("[data-review-card]");
    const width = viewport?.clientWidth ?? (typeof window === "undefined" ? 0 : window.innerWidth);
    const count = card && viewport && card.offsetWidth > 0
      ? Math.max(1, Math.round((viewport.clientWidth + 24) / (card.offsetWidth + 24)))
      : visibleReviewCount(width);
    const cards = viewport?.querySelectorAll<HTMLElement>("[data-review-card]");
    const nextOffset = cards && cards.length > 0 ? (cards[Math.min(start, cards.length - 1)]?.offsetLeft ?? 0) : 0;
    setVisible((current) => current === count ? current : count);
    setOffset((current) => current === nextOffset ? current : nextOffset);
    setStart((current) => {
      const clamped = Math.min(current, Math.max(0, ordered.length - 1));
      return clamped === current ? current : clamped;
    });
  }, [ordered.length, start]);

  useEffect(() => {
    measure();
    const viewport = viewportRef.current;
    if (!viewport) return;
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [measure]);

  function move(direction: -1 | 1) {
    setStart((current) => reviewPageStart(current, ordered.length, visible, direction));
  }

  const atStart = start === 0;
  const atEnd = start + visible >= ordered.length;
  const page = reviewsOnPage(ordered.length, visible, start);

  return (
    <div className="mt-10">
      <div className="mb-4 flex items-center justify-end gap-3">
        <ArrowButton
          direction="previous"
          label="Show previous reviews"
          disabled={atStart}
          onClick={() => move(-1)}
        />
        <ArrowButton
          direction="next"
          label="Show next reviews"
          disabled={atEnd}
          onClick={() => move(1)}
        />
      </div>
      <div
        id={carouselId}
        ref={viewportRef}
        role="region"
        aria-roledescription="carousel"
        aria-label="Google reviews"
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft") {
            event.preventDefault();
            move(-1);
          }
          if (event.key === "ArrowRight") {
            event.preventDefault();
            move(1);
          }
        }}
        onPointerDown={(event) => {
          if (event.pointerType === "mouse" && event.button !== 0) return;
          pointerStart.current = event.clientX;
        }}
        onPointerUp={(event) => {
          if (pointerStart.current === null) return;
          const distance = event.clientX - pointerStart.current;
          pointerStart.current = null;
          if (Math.abs(distance) < 40) return;
          move(distance < 0 ? 1 : -1);
        }}
        onPointerCancel={() => {
          pointerStart.current = null;
        }}
        className="touch-pan-y overflow-hidden pb-1"
      >
        <p className="sr-only" aria-live="polite">
          {page.to > page.from ? `Showing reviews ${page.from + 1} to ${page.to} of ${ordered.length}` : "No Google reviews to show"}
        </p>
        <div
          className="flex gap-6 motion-safe:transition-transform motion-safe:duration-300"
          style={{ transform: `translateX(-${offset}px)` }}
        >
          {ordered.map((review, index) => (
            <ReviewCard
              key={`${review.authorName}-${review.publishedAt ?? "undated"}-${index}`}
              review={review}
              hidden={index < page.from || index >= page.to}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
