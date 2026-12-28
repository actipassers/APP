/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    // ExcelJS is server-only and has optional S3 readers that are not used by
    // this app. Externalizing it avoids bundling those unused optional imports.
    serverComponentsExternalPackages: ["exceljs"],
    // The membership-ID route reads these server-side at request time. Include
    // them explicitly in the serverless function rather than relying on public
    // asset copying or the developer working directory.
    outputFileTracingIncludes: {
      "/api/applications/[id]/membership-id": [
        "./public/templates/CFRS-MEMB-ID-YOUR LAST NAME.pdf",
        "./public/acti-logo.jpg",
      ],
    },
  },
};

export default nextConfig;
