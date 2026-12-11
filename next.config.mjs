/** @type {import('next').NextConfig} */
const nextConfig = {
  // One less response header on every request.
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          // Same value Vercel injects, plus includeSubDomains (Dec 4, 2026).
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
          // Report-only since Dec 4, 2026: blocks nothing; browsers
          // evaluate the policy and log violations in the console (no
          // report endpoint wired yet). Enforcement is a later decision.
          {
            key: "Content-Security-Policy-Report-Only",
            value:
              "default-src 'self'; script-src 'self' 'unsafe-inline' https://js.stripe.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob: https:; connect-src 'self' https://api.stripe.com https://tile.openstreetmap.org https://nominatim.openstreetmap.org; frame-src https://js.stripe.com https://hooks.stripe.com; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'",
          },
        ],
      },
    ];
  },
  images: {
    // AVIF first (smaller than WebP for the logo lockup where browsers
    // support it); WebP remains the fallback.
    formats: ["image/avif", "image/webp"],
  },
};
export default nextConfig;
