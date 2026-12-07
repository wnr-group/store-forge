import type { NextConfig } from "next";

// Product images are served from the public Supabase Storage bucket.
const supabaseHost = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").hostname;
  } catch {
    return null;
  }
})();

// Tenant subdomains in development (<store>.lvh.me:3000): Next blocks dev-only requests (HMR, client chunks
// loaded by dev tooling) from any origin other than localhost. Without this the page never hydrates and
// forms fall back to a plain browser submit. Hostname only: no scheme, no port. Ignored in production.
const rootHost = process.env.NEXT_PUBLIC_ROOT_DOMAIN?.trim().toLowerCase().split(":")[0];
const devOrigins = rootHost ? [rootHost, `*.${rootHost}`] : [];

const nextConfig: NextConfig = {
  allowedDevOrigins: devOrigins,
  // `next dev` prints every Server Action call WITH its arguments to the terminal. Several actions receive secrets (the Razorpay Key
  // Secret, team-member and reset passwords), so that line would put them in the server log. Development only; `next start` never
  // prints it. Request lines and errors are still logged.
  logging: { serverFunctions: false },
  // Server Action request bodies are capped at 1 MB by default, the same as the product import file limit (LIMITS.fileBytes in
  // lib/import/product-columns.ts). A file near that limit plus the multipart overhead would be refused by the transport before the
  // action runs, so the user would never see the actionable size message. 2 MB covers the file limit with room for the overhead;
  // the parser still enforces the real 1 MB file limit.
  experimental: { serverActions: { bodySizeLimit: "2mb" } },
  images: {
    // No `/_next/image` optimizer: images are resized and compressed in the browser before upload, and the loader picks
    // the stored variant that fits each srcset width (lib/images/loader.ts). Older images are served as they are.
    loader: "custom",
    loaderFile: "./lib/images/loader.ts",
    remotePatterns: supabaseHost
      ? [{ protocol: "https", hostname: supabaseHost, pathname: "/storage/v1/object/public/products/**" }]
      : [],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
