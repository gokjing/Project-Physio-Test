/** @type {import('next').NextConfig} */
const nextConfig = {
  distDir: process.env.NEXT_DIST_DIR || '.next',
  async redirects() {
    return [
      { source: '/crm/dashboard', destination: '/crm/partners-hub', permanent: false },
      { source: '/crm/overview', destination: '/crm/partners-hub', permanent: false },
      { source: '/crm/clients-profile', destination: '/performance/clients-profile', permanent: false },
      { source: '/crm/calendar', destination: '/crm/partners-hub', permanent: false },
      { source: '/crm/partners', destination: '/crm/partners-hub', permanent: false },
      { source: '/crm/contacts', destination: '/crm/partners-hub', permanent: false },
      { source: '/crm/calendar-to-dos', destination: '/crm/partners-hub', permanent: false },
      { source: '/crm/tasks', destination: '/crm/partners-hub', permanent: false },
      { source: '/crm/to-dos', destination: '/crm/partners-hub', permanent: false },
      { source: '/crm/reports', destination: '/crm/referral-performance', permanent: false },
    ];
  },
};

export default nextConfig;
