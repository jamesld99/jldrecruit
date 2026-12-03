import { loadPublicReviews, reviewViewAllowed } from "@/lib/google-reviews";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const headers = { "cache-control": "private, no-store" };
  if (!reviewViewAllowed(request, new Date())) {
    return Response.json({ mode: "link" }, { headers });
  }
  const display = await loadPublicReviews();
  return Response.json(display ?? { mode: "link" }, { headers });
}
