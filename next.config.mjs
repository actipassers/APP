/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    // ExcelJS is server-only and has optional S3 readers that are not used by
    // this app. Externalizing it avoids bundling those unused optional imports.
    serverComponentsExternalPackages: ["exceljs"],
  },
};

export default nextConfig;
