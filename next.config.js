/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  images: { remotePatterns: [{ protocol: "https", hostname: "**" }] },
  transpilePackages: ["@react-pdf/renderer"],
  experimental: {
    // the usage dashboard template is read from disk at request time
    outputFileTracingIncludes: { "/api/usage/dashboard": ["./src/lib/usage-template.html"] },
  },
};

module.exports = nextConfig;
