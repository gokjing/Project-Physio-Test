import { getPerformanceOverview } from './lib/analytics/performance-overview.ts';

async function main() {
  try {
    const data = await getPerformanceOverview(
      'd3b07384-d113-4956-a5d6-ec24d36ef5c3',
      { from: '2026-01-01', to: '2026-05-25' }
    );
    console.log('Monthly Performance Data:');
    console.log(JSON.stringify(data.monthly_performance, null, 2));
  } catch (error) {
    console.error('Error fetching performance:', error);
  }
}

main();
