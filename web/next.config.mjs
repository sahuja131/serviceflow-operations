/** @type {import('next').NextConfig} */
const config = {
  output: "export",
  images: { unoptimized: true },
  experimental: { cpus: 2 },
};
export default config;
