import { loadPublicReviews } from "@/lib/google-reviews";

export const dynamic = "force-dynamic";

export async function GET() {
  const display = await loadPublicReviews();
  return Response.json(display ?? { mode: "link" }, {
    headers: { "cache-control": "private, no-store" },
  });
}
