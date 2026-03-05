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

async function plan() {
  const now = new Date();
  const weekOf = getMonday(now);
  const season = getSeason(now);
  const monthName = now.toLocaleString('en-US', { month: 'long' });

  // Gather context from DB
  const existingPosts = db.prepare('SELECT title, pillar, url FROM existing_posts').all();
  const plannedPosts = db.prepare('SELECT title, pillar, status FROM content_calendar').all();
  const topKeywords = db.prepare('SELECT keyword, search_volume, difficulty, pillar, opportunity_score FROM keywords ORDER BY opportunity_score DESC LIMIT 50').all();

  const pillarCounts = {};
  [...existingPosts, ...plannedPosts].forEach(p => {
    pillarCounts[p.pillar] = (pillarCounts[p.pillar] || 0) + 1;
  });

  const systemPrompt = `${VOICE_PROFILE}

You are the content strategist for AILEEN Magazine (aileenlavin.com).
Your job is to plan a week of content that balances SEO opportunity with editorial quality.

Current content inventory:
- Existing posts: ${existingPosts.length} (${JSON.stringify(pillarCounts)})
- Planned/in-progress: ${plannedPosts.length}

Existing post titles: ${existingPosts.map(p => p.title).join(', ') || 'None yet'}
Planned post titles: ${plannedPosts.map(p => p.title).join(', ') || 'None yet'}

Top keywords by opportunity:
${topKeywords.map(k => `- "${k.keyword}" (vol: ${k.search_volume}, diff: ${k.difficulty}, pillar: ${k.pillar})`).join('\n')}

Current month: ${monthName}
Season: ${season}

Rules:
- Plan 3 new posts per week
- Balance across pillars (travel, style, food, lifestyle)
- Prioritize keywords with high opportunity scores
- Avoid duplicating existing or planned content
- Each brief should include a clear angle and target word count (1500-2500)
- Also recommend 1-2 existing posts to refresh if any exist
- Return VALID JSON only, no markdown fences`;

  const userPrompt = `Generate a content plan for the week of ${weekOf}. Return JSON with this exact structure:
{
  "newPosts": [
    {
      "title": "string",
      "targetKeyword": "string",
      "secondaryKeywords": ["string"],
      "pillar": "travel|style|food|lifestyle",
      "contentType": "new_post|roundup|guide",
      "brief": "string describing the angle, key points, and structure",
      "estimatedWordCount": number
    }
  ],
  "refreshes": [
    {
      "existingPostTitle": "string",
      "reason": "string",
      "recommendations": "string"
    }
  ]
}`;

  console.log('  Calling Claude to generate content plan...');
  const raw = await generate(systemPrompt, userPrompt, { maxTokens: 4096 });

  // Parse JSON — handle possible markdown fences
  let parsed;
  try {
    const jsonStr = raw.replace(/```json?\n?/g, '').replace(/```\n?/g, '').trim();
    parsed = JSON.parse(jsonStr);
  } catch (err) {
    console.error('  Failed to parse planner response as JSON. Raw output saved for debugging.');
    const debugPath = path.join('output', 'plans', `week-${weekOf}-raw.txt`);
    fs.writeFileSync(debugPath, raw);
    throw new Error(`JSON parse failed: ${err.message}`);
  }

  // Insert new posts into content_calendar
  const insertPost = db.prepare(`
    INSERT INTO content_calendar (title, slug, target_keyword, secondary_keywords, content_type, pillar, status, scheduled_date, brief)
    VALUES (?, ?, ?, ?, ?, ?, 'planned', ?, ?)
  `);

  for (const post of parsed.newPosts || []) {
    const slug = post.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    insertPost.run(
      post.title,
      slug,
      post.targetKeyword,
      JSON.stringify(post.secondaryKeywords || []),
      post.contentType || 'new_post',
      post.pillar,
      weekOf,
      JSON.stringify({ ...post, estimatedWordCount: post.estimatedWordCount || 2000 })
    );
  }

  // Flag existing posts for refresh
  const updateRefresh = db.prepare('UPDATE existing_posts SET needs_refresh = 1, refresh_priority = 2 WHERE title = ?');
  for (const refresh of parsed.refreshes || []) {
    updateRefresh.run(refresh.existingPostTitle);
  }

  // Write readable summary
  let summary = `# Content Plan — Week of ${weekOf}\n`;
  summary += `Season: ${season} | Month: ${monthName}\n\n`;
  summary += `## New Posts\n\n`;
  for (const post of parsed.newPosts || []) {
    summary += `### ${post.title}\n`;
    summary += `- **Keyword:** ${post.targetKeyword}\n`;
    summary += `- **Pillar:** ${post.pillar}\n`;
    summary += `- **Type:** ${post.contentType}\n`;
    summary += `- **Word count:** ~${post.estimatedWordCount || 2000}\n`;
    summary += `- **Brief:** ${post.brief}\n\n`;
  }
  if (parsed.refreshes && parsed.refreshes.length > 0) {
    summary += `## Refresh Recommendations\n\n`;
    for (const r of parsed.refreshes) {
      summary += `### ${r.existingPostTitle}\n`;
      summary += `- **Reason:** ${r.reason}\n`;
      summary += `- **Recommendations:** ${r.recommendations}\n\n`;
    }
  }

  const outPath = path.join('output', 'plans', `week-${weekOf}.md`);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, summary);

  return { weekOf, newPosts: parsed.newPosts?.length || 0, refreshes: parsed.refreshes?.length || 0, outPath };
}

module.exports = { plan };
