/** @type {import('next').NextConfig} */
const nextConfig = {
  // Uploaded images can come from localhost API in dev or Azure Blob Storage in prod.
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
