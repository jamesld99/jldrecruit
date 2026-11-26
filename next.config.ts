import type { NextConfig } from "next";

// Next.js reads a per-request nonce from the CSP header and can apply it to its own
// scripts. A nonce cannot be written into pages that are prerendered, and putting
// headers() in the root layout would make every page dynamic. JSON-LD is rendered
// as an inline script in that same HTML, so script-src keeps 'unsafe-inline' for
// those static responses. style-src keeps 'unsafe-inline' because the App Router
// emits inline style tags. Image hosts are limited to this site and the Google
// hosts used for a review portrait. script-src-attr blocks inline event handlers.
// object-src blocks plugins.
const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  htmlLimitedBots: /.*/,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          {
            key: "Content-Security-Policy",
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-inline' https://va.vercel-scripts.com",
              "style-src 'self' 'unsafe-inline'",
              "img-src 'self' data: https://lh3.googleusercontent.com https://lh4.googleusercontent.com https://lh5.googleusercontent.com https://lh6.googleusercontent.com",
              "font-src 'self'",
              "connect-src 'self' https://vitals.vercel-insights.com https://va.vercel-scripts.com",
              "object-src 'none'",
              "script-src-attr 'none'",
              "frame-ancestors 'self'",
              "base-uri 'self'",
              "form-action 'self'",
            ].join("; "),
          },
        ],
      },
    ];
  },
  async redirects() {
    return [
      {
        source: "/services/contract-recruitment",
        destination: "/services/permanent-recruitment",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
