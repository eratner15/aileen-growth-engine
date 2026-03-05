const fs = require('fs');
const path = require('path');
const db = require('../db');
const { generate } = require('../claude');
const VOICE_PROFILE = require('../voice');

function getMonday(date) {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  d.setDate(diff);
  return d.toISOString().split('T')[0];
}

function getSeason(date) {
  const month = new Date(date).getMonth();
  if (month >= 2 && month <= 4) return 'spring';
  if (month >= 5 && month <= 7) return 'summer';
  if (month >= 8 && month <= 10) return 'fall';
  return 'winter';
}

async function newsletter() {
  const now = new Date();
  const weekOf = getMonday(now);
  const season = getSeason(now);

  // Gather recent posts
  const recentCalendar = db.prepare(`
    SELECT title, slug, published_url FROM content_calendar
    WHERE status IN ('drafted', 'reviewed', 'published')
    ORDER BY updated_at DESC LIMIT 5
  `).all();

  const recentExisting = db.prepare(`
    SELECT title, url FROM existing_posts
    ORDER BY published_date DESC LIMIT 5
  `).all();

  const recentPosts = [
    ...recentCalendar.map(p => ({ title: p.title, url: p.published_url || `https://aileenlavin.com/${p.slug}` })),
    ...recentExisting.map(p => ({ title: p.title, url: p.url })),
  ].slice(0, 6);

  const systemPrompt = `${VOICE_PROFILE}

You are writing "The AILEEN Edit" — the weekly newsletter from AILEEN Magazine.
The newsletter voice is slightly more personal and intimate than the blog.

NEWSLETTER STRUCTURE:
1. Warm, personal greeting (1-2 sentences)
2. "This Week on AILEEN" — featured post with short teaser
3. "Worth Your Time" — 2-3 other recent posts, one sentence each
4. "The Edit" — 3-5 curated product picks with [AFFILIATE: product description] tags
5. Personal note placeholder: "[AILEEN'S NOTE: Add a personal thought here]"
6. Simple sign-off

Keep it under a 5-minute read.
Include 3-5 affiliate opportunities woven naturally.
Subject line: personal, intriguing, not clickbait.

Return VALID JSON only, no markdown fences.`;

  const userPrompt = `Write this week's AILEEN Edit newsletter.
Week of: ${weekOf}
Season: ${season}
Recent posts:
${recentPosts.map(p => `- "${p.title}" (${p.url})`).join('\n') || '- No recent posts yet'}

Return JSON:
{
  "subjectLine": "string",
  "previewText": "string (40-90 chars)",
  "bodyMarkdown": "string (full newsletter in markdown)"
}`;

  console.log('  Generating newsletter...');
  const raw = await generate(systemPrompt, userPrompt, { maxTokens: 4096 });

  let parsed;
  try {
    const jsonStr = raw.replace(/```json?\n?/g, '').replace(/```\n?/g, '').trim();
    parsed = JSON.parse(jsonStr);
  } catch (err) {
    const debugPath = path.join('output', 'newsletters', `week-${weekOf}-raw.txt`);
    fs.mkdirSync(path.dirname(debugPath), { recursive: true });
    fs.writeFileSync(debugPath, raw);
    throw new Error(`Failed to parse newsletter JSON: ${err.message}. Raw output saved to ${debugPath}`);
  }

  // Save to DB
  db.prepare(`
    INSERT INTO newsletters (week_of, subject, preview_text, body_markdown)
    VALUES (?, ?, ?, ?)
  `).run(weekOf, parsed.subjectLine, parsed.previewText, parsed.bodyMarkdown);

  // Write to file
  let md = `# The AILEEN Edit — Week of ${weekOf}\n\n`;
  md += `**Subject:** ${parsed.subjectLine}\n`;
  md += `**Preview:** ${parsed.previewText}\n\n`;
  md += `---\n\n`;
  md += parsed.bodyMarkdown;

  const outPath = path.join('output', 'newsletters', `week-${weekOf}.md`);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, md);

  return { weekOf, subject: parsed.subjectLine, outPath };
}

module.exports = { newsletter };
