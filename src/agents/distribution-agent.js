// distributionAgentService
// CLI: evan social <slug>, evan pins <slug> (enhances existing pinner)
const fs = require('fs');
const path = require('path');
const { generate } = require('../claude');
const { getAllPosts } = require('./archive');

async function generateSocialCopy(slug) {
  const posts = getAllPosts();
  const post = posts.find(p => p.slug === slug);
  if (!post) throw new Error(`Post not found: ${slug}`);

  const system = `You are a social media strategist for EVAN, a personal media brand by Evan Ratner. Generate social media copy for multiple platforms. Return ONLY valid JSON:
{
  "twitter": [{"text": "tweet text", "hook": "what angle"}, {"text": "tweet text", "hook": "what angle"}, {"text": "tweet text", "hook": "what angle"}],
  "instagram": [{"caption": "caption", "hashtags": ["tag1"]}, {"caption": "caption", "hashtags": ["tag1"]}, {"caption": "caption", "hashtags": ["tag1"]}],
  "linkedin": [{"text": "post text"}, {"text": "post text"}],
  "pinterest": [{"title": "pin title max 100 chars", "description": "200-400 chars", "textOverlay": "2-4 words", "board": "board name"}, {"title": "pin title max 100 chars", "description": "200-400 chars", "textOverlay": "2-4 words", "board": "board name"}, {"title": "pin title max 100 chars", "description": "200-400 chars", "textOverlay": "2-4 words", "board": "board name"}, {"title": "pin title max 100 chars", "description": "200-400 chars", "textOverlay": "2-4 words", "board": "board name"}, {"title": "pin title max 100 chars", "description": "200-400 chars", "textOverlay": "2-4 words", "board": "board name"}, {"title": "pin title max 100 chars", "description": "200-400 chars", "textOverlay": "2-4 words", "board": "board name"}, {"title": "pin title max 100 chars", "description": "200-400 chars", "textOverlay": "2-4 words", "board": "board name"}, {"title": "pin title max 100 chars", "description": "200-400 chars", "textOverlay": "2-4 words", "board": "board name"}]
}
Voice: Confident, editorial. No generic AI tone. No "let's dive in" or "game-changer".`;

  const user = `Title: ${post.frontmatter.title}\nExcerpt: ${post.frontmatter.excerpt || ''}\nContent: ${post.body.slice(0, 2000)}`;

  const response = await generate(system, user, { maxTokens: 4096 });
  const jsonMatch = response.match(/\{[\s\S]*\}/);
  if (!jsonMatch) throw new Error('No JSON in response');
  const result = JSON.parse(jsonMatch[0]);

  const outputDir = path.join(__dirname, '..', '..', 'output', 'social');
  fs.mkdirSync(outputDir, { recursive: true });
  const outPath = path.join(outputDir, `${slug}-social.json`);
  fs.writeFileSync(outPath, JSON.stringify(result, null, 2));

  // Also save readable markdown
  let md = `# Social Copy: ${post.frontmatter.title}\n\n`;
  if (result.twitter) {
    md += `## Twitter/X\n`;
    result.twitter.forEach((t, i) => { md += `### Option ${i + 1}\n${t.text}\n\n`; });
  }
  if (result.instagram) {
    md += `## Instagram\n`;
    result.instagram.forEach((t, i) => { md += `### Option ${i + 1}\n${t.caption}\n${(t.hashtags || []).map(h => '#' + h).join(' ')}\n\n`; });
  }
  if (result.linkedin) {
    md += `## LinkedIn\n`;
    result.linkedin.forEach((t, i) => { md += `### Option ${i + 1}\n${t.text}\n\n`; });
  }
  if (result.pinterest) {
    md += `## Pinterest\n`;
    result.pinterest.forEach((p, i) => { md += `### Pin ${i + 1}\n**Title:** ${p.title}\n**Description:** ${p.description}\n**Overlay:** ${p.textOverlay}\n**Board:** ${p.board}\n\n`; });
  }

  const mdPath = path.join(outputDir, `${slug}-social.md`);
  fs.writeFileSync(mdPath, md);

  return { slug, title: post.frontmatter.title, platforms: Object.keys(result), outPath: mdPath };
}

async function generateNewsletterCopy(options = {}) {
  const posts = getAllPosts();

  // Get top evergreen posts + recent posts for newsletter
  const evergreen = posts
    .filter(p => (p.frontmatter.evergreenScore || 0) > 60 && !p.frontmatter.newsletterIncluded)
    .sort((a, b) => (b.frontmatter.evergreenScore || 0) - (a.frontmatter.evergreenScore || 0))
    .slice(0, 3);

  const recent = posts
    .sort((a, b) => new Date(b.frontmatter.date).getTime() - new Date(a.frontmatter.date).getTime())
    .slice(0, 5);

  const system = `You are writing "The EVAN Edit" newsletter for Evan Ratner's personal media brand.
Structure:
1. Quick personal intro (1-2 sentences)
2. Featured piece (the most compelling recent post)
3. "Worth Your Time" — 2-3 posts with one-sentence summaries
4. "From the Archive" — 1-2 evergreen re-shares
5. Sign-off

Tone: Direct, slightly warmer than the blog. Like emailing a smart friend.
Return ONLY valid JSON:
{
  "subjectLine": "subject",
  "previewText": "preview text 40-90 chars",
  "bodyMarkdown": "full newsletter in markdown"
}`;

  const postSummaries = [...recent, ...evergreen].map(p =>
    `- "${p.frontmatter.title}" (${p.pillar}) — ${p.frontmatter.excerpt || 'No excerpt'} [/${p.pillar}/${p.slug}/]`
  ).join('\n');

  const user = `Write this week's newsletter using these posts:\n${postSummaries}`;

  const response = await generate(system, user, { maxTokens: 4096 });
  const jsonMatch = response.match(/\{[\s\S]*\}/);
  if (!jsonMatch) throw new Error('No JSON');
  const result = JSON.parse(jsonMatch[0]);

  const outputDir = path.join(__dirname, '..', '..', 'output', 'newsletters');
  fs.mkdirSync(outputDir, { recursive: true });
  const outPath = path.join(outputDir, `evan-edit-${new Date().toISOString().split('T')[0]}.md`);
  fs.writeFileSync(outPath, `# ${result.subjectLine}\n\n*Preview: ${result.previewText}*\n\n---\n\n${result.bodyMarkdown}`);

  return { subject: result.subjectLine, outPath };
}

module.exports = { generateSocialCopy, generateNewsletterCopy };
