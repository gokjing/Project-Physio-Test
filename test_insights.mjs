import { getPerformanceInsights } from './lib/analytics/performance-insights.ts';

async function main() {
  try {
    const data = await getPerformanceInsights(
      'all',
      { from: '2026-01-01', to: '2026-06-15' }
    );
    console.log('Source Category Distribution:');
    console.log(JSON.stringify(data.source_category_distribution, null, 2));
    console.log('Sample rows:');
    // Let's print some sample rows in data
    console.log('KPIs:', data.kpis);
  } catch (error) {
    console.error('Error fetching insights:', error);
  }
}

main();
