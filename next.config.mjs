/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // pdfkit reads its own data files at runtime, so it must stay an external (not bundled) package.
  serverExternalPackages: ["pdfkit"],
  // The invoice PDF route embeds fonts from /assets/fonts; make sure they ship with the deployment.
  outputFileTracingIncludes: { "/api/invoices/[id]/pdf": ["./assets/fonts/**"] },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
