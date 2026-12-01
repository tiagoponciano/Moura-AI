import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";

/**
 * No nonces: they would force every page into dynamic rendering. Inline
 * scripts stay allowed for Next's bootstrap and next-themes; external
 * scripts only from Google's sign-in client; frames also from Google Docs for
 * the CBMSC form preview. See client/docs/security-headers.md.
 */
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https://accounts.google.com${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline' https://accounts.google.com",
  "img-src 'self' blob: data: https://*.googleusercontent.com",
  "font-src 'self'",
  `connect-src 'self' blob: https://accounts.google.com ${supabaseUrl}`.trim(),
  "frame-src https://accounts.google.com https://docs.google.com blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains",
  },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
];

const nextConfig: NextConfig = {
  // Read from disk by these routes; public/ is not traced by default.
  outputFileTracingIncludes: {
    "/api/documents/generate": ["./public/templates/**/*"],
    "/api/documents/chat": ["./public/templates/**/*"],
    "/api/documents/projects/[id]/proposal": [
      "./public/templates/proposal/**/*",
    ],
  },
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
};

export default nextConfig;
