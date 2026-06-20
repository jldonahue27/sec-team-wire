import 'dotenv/config';
import Parser from 'rss-parser';
import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const CFBD_API_KEY = process.env.CFBD_API_KEY;
if (!CFBD_API_KEY) {
  console.warn('Warning: CFBD_API_KEY not set in .env — schedule/roster lookups will be skipped.');
}

const TEAMS = [
  { code: 'ALA', name: 'Alabama', city: 'Tuscaloosa, AL', color: '#9e1b32', coach: 'Kalen DeBoer' },
  { code: 'AUB', name: 'Auburn', city: 'Auburn, AL', color: '#dd550c', coach: 'Alex Golesh' },
  { code: 'ARK', name: 'Arkansas', city: 'Fayetteville, AR', color: '#9d2235', coach: 'Ryan Silverfield' },
  { code: 'FLA', name: 'Florida', city: 'Gainesville, FL', color: '#fa4616', coach: 'Jon Sumrall' },
  { code: 'UGA', name: 'Georgia', city: 'Athens, GA', color: '#ba0c2f', coach: 'Kirby Smart' },
  { code: 'UK', name: 'Kentucky', city: 'Lexington, KY', color: '#0033a0', coach: 'Will Stein' },
  { code: 'LSU', name: 'LSU', city: 'Baton Rouge, LA', color: '#461d7c', coach: 'Lane Kiffin' },
  { code: 'MSST', name: 'Mississippi State', city: 'Starkville, MS', color: '#660000', coach: 'Jeff Lebby' },
  { code: 'MIZ', name: 'Missouri', city: 'Columbia, MO', color: '#f1b82d', coach: 'Eliah Drinkwitz' },
  { code: 'OLE', name: 'Ole Miss', city: 'Oxford, MS', color: '#ce1126', coach: 'Pete Golding' },
  { code: 'OU', name: 'Oklahoma', city: 'Norman, OK', color: '#841617', coach: 'Brent Venables' },
  { code: 'SC', name: 'South Carolina', city: 'Columbia, SC', color: '#73000a', coach: 'Shane Beamer' },
  { code: 'TENN', name: 'Tennessee', city: 'Knoxville, TN', color: '#ff8200', coach: 'Josh Heupel' },
  { code: 'TEX', name: 'Texas', city: 'Austin, TX', color: '#bf5700', coach: 'Steve Sarkisian' },
  { code: 'TAMU', name: 'Texas A&M', city: 'College Station, TX', color: '#500000', coach: 'Mike Elko' },
  { code: 'VAN', name: 'Vanderbilt', city: 'Nashville, TN', color: '#cfae70', coach: 'Clark Lea' }
];

const CATEGORY_KEYWORDS = [
  { cat: 'Recruiting', words: ['commit', 'recruit', 'signs', 'signing', 'four-star', 'five-star', 'three-star'] },
  { cat: 'Coaching', words: ['coach', 'coordinator', 'staff', 'hire', 'fired'] },
  { cat: 'Injuries', words: ['injury', 'injured', 'out for', 'surgery', 'cleared'] },
  { cat: 'Transfer portal', words: ['transfer portal', 'transfers'] },
  { cat: 'Schedule', words: ['kickoff', 'schedule', 'matchup', 'opponent'] },
  { cat: 'Roster', words: ['depth chart', 'roster', 'starter'] }
];

function categorize(text) {
  const lower = text.toLowerCase();
  for (const { cat, words } of CATEGORY_KEYWORDS) {
    if (words.some(w => lower.includes(w))) return cat;
  }
  return 'News';
}

function timeAgo(dateStr) {
  const diffMs = Date.now() - new Date(dateStr).getTime();
  const hours = Math.round(diffMs / 3_600_000);
  if (hours < 1) return 'just now';
  if (hours < 24) return `${hours} hr ago`;
  return `${Math.round(hours / 24)} day ago`;
}

const parser = new Parser({ timeout: 10000 });

async function fetchTeamNews(team) {
  const query = encodeURIComponent(`"${team.name}" football`);
  const url = `https://news.google.com/rss/search?q=${query}&hl=en-US&gl=US&ceid=US:en`;

  try {
    const feed = await parser.parseURL(url);
    const items = feed.items.slice(0, 8).map(item => {
      const text = `${item.title} ${item.contentSnippet || ''}`;
      return {
        cat: categorize(text),
        time: timeAgo(item.pubDate),
        headline: item.title.replace(/\s*-\s*[^-]+$/, ''),
        dek: (item.contentSnippet || '').slice(0, 160),
        link: item.link,
        source: item.title.match(/-\s*([^-]+)$/)?.[1]?.trim() || 'via Google News'
      };
    });

    return {
      code: team.code,
      name: team.name,
      city: team.city,
      color: team.color,
      coach: team.coach,
      hero: items[0]
        ? { tag: `${items[0].cat} · lead`, headline: items[0].headline, dek: items[0].dek, time: items[0].time }
        : { tag: 'No recent news', headline: `${team.name} — no fresh stories found`, dek: 'Check back after the next refresh.', time: '—' },
      feed: items.slice(1)
    };
  } catch (err) {
    console.error(`Failed to fetch news for ${team.name}:`, err.message);
    return { code: team.code, name: team.name, city: team.city, color: team.color, coach: team.coach, hero: null, feed: [] };
  }
}

async function main() {
  console.log(`Fetching news for ${TEAMS.length} SEC teams...`);
  const results = [];
  for (const team of TEAMS) {
    results.push(await fetchTeamNews(team));
    await new Promise(r => setTimeout(r, 400));
  }

  const outDir = path.resolve('data');
  await mkdir(outDir, { recursive: true });
  await writeFile(
    path.join(outDir, 'teams.json'),
    JSON.stringify({ generatedAt: new Date().toISOString(), teams: results }, null, 2)
  );

  console.log(`Wrote data/teams.json at ${new Date().toLocaleString()}`);
}

main();
