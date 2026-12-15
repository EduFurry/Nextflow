// @ts-check

/** @type {import('next').NextConfig} */
const nextConfig = {
  agentRules: false,
    experimental: {
    agentUpgrade: false,
  },
  typescript: {
    ignoreBuildErrors: false,
    tsconfigPath: 'tsconfig.json',
  },
  allowedDevOrigins: ['192.168.100.35'],
}

module.exports = nextConfig