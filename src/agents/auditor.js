const fs = require('fs');
const path = require('path');
const db = require('../db');
const { generate } = require('../claude');

async function audit(postId) {
  let posts;
  if (postId) {
    const post = db.prepare('SELECT * FROM existing_posts WHERE id = ?').get(postId);
    if (!post) throw new Error(`No existing post found with ID ${postId}`);
    posts = [post];
  } else {
    posts = db.prepare('SELECT * FROM existing_posts ORDER BY last_audited ASC NULLS FIRST LIMIT 5').all();
    if (posts.length === 0) throw new Error('No existing posts to audit. Run "aileen import-posts" first.');
  }

  const results = [];
  for (const post of posts) {
    console.log(`  Auditing: "${post.title}"...`);

    const systemPrompt = `You are an SEO specialist for luxury lifestyle blogs.

SEO BEST PRACTICES FOR LIFESTYLE BLOGS:
- Title should include primary keyword, under 60 chars
- Meta description should exist, 150-160 chars, include keyword
- H1 should match or closely match the title tag
- H2s should include semantic variations of the keyword
- Content should be 1500+ words for competitive keywords
- Internal links: at least 3 links to other posts on the site
- External links: 1-2 authoritative sources per post
- Images should have descriptive alt text

"Striking distance" concept: posts ranking positions 5-20 on Google
are the highest priority because small improvements can push them to page 1.

Return VALID JSON only, no markdown fences.`;

    const userPrompt = `Audit this blog post for SEO.
Title: ${post.title}
URL: ${post.url}
Current meta description: ${post.meta_description || 'None'}
Word count: ${post.word_count || 'Unknown'}
Pillar: ${post.pillar || 'Unknown'}
Target keyword: ${post.target_keyword || 'Unknown'}

Return JSON:
{
  "seoScore": number (1-100),
  "recommendations": [
    {"type": "string", "current": "string", "suggested": "string", "impact": "high|medium|low"}
  ],
  "priority": number (1=urgent, 2=high, 3=medium, 4=low),
  "estimatedTrafficImpact": "string"
}`;

    const raw = await generate(systemPrompt, userPrompt, { maxTokens: 2048 });

    let parsed;
    try {
      const jsonStr = raw.replace(/```json?\n?/g, '').replace(/```\n?/g, '').trim();
      parsed = JSON.parse(jsonStr);
    } catch (err) {
      console.error(`  Failed to parse audit for "${post.title}": ${err.message}`);
      continue;
    }

    // Update DB
    db.prepare(`
      UPDATE existing_posts
      SET seo_score = ?, needs_refresh = ?, refresh_priority = ?, last_audited = datetime('now')
      WHERE id = ?
    `).run(parsed.seoScore, parsed.seoScore < 70 ? 1 : 0, parsed.priority, post.id);

    // Write report
    const slug = post.slug || post.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    let report = `# SEO Audit — ${post.title}\n\n`;
    report += `URL: ${post.url}\n`;
    report += `Audited: ${new Date().toISOString().split('T')[0]}\n`;
    report += `SEO Score: **${parsed.seoScore}/100**\n`;
    report += `Priority: ${parsed.priority}\n`;
    report += `Estimated Traffic Impact: ${parsed.estimatedTrafficImpact}\n\n`;
    report += `## Recommendations\n\n`;
    for (const rec of parsed.recommendations || []) {
      report += `### ${rec.type} (${rec.impact} impact)\n`;
      report += `- **Current:** ${rec.current}\n`;
      report += `- **Suggested:** ${rec.suggested}\n\n`;
    }

    const outPath = path.join('output', 'audits', `${slug}-audit.md`);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, report);

    results.push({ title: post.title, seoScore: parsed.seoScore, priority: parsed.priority, outPath });
  }

  return results;
}

module.exports = { audit };
