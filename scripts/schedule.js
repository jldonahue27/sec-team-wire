import { execSync } from 'node:child_process';

const FOUR_HOURS = 4 * 60 * 60 * 1000;

function runFetch() {
  console.log(`\n[${new Date().toLocaleString()}] Running fetch-news...`);
  try {
    execSync('node scripts/fetch-news.js', { stdio: 'inherit' });
  } catch (err) {
    console.error('fetch-news failed:', err.message);
  }
}

runFetch();
setInterval(runFetch, FOUR_HOURS);
console.log(`Scheduler running — refreshing every 4 hours. Leave this process running (Ctrl+C to stop).`);
