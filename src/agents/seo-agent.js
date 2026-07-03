// seoAgentService
// CLI: evan seo-fix <slug>, evan enrich
const fs = require('fs');
const path = require('path');
const { generate } = require('../claude');
const { getAllPosts, parseFrontmatter } = require('./archive');

async function seoFix(slug) {
  const posts = getAllPosts();
  const post = posts.find(p => p.slug === slug);
  if (!post) throw new Error(`Post not found: ${slug}`);

  const allTitles = posts.map(p => `- ${p.frontmatter.title} (/${p.pillar}/${p.slug}/)`).join('\n');

  const system = `You are an SEO specialist for EVAN, a personal media brand. Analyze this post and return ONLY valid JSON:
{
  "titleOptions": ["title1", "title2", "title3", "title4", "title5"],
  "metaDescription": "150-160 char meta description with keyword",
  "targetKeyword": "primary keyword",
  "faq": [{"question": "q1", "answer": "a1"}, {"question": "q2", "answer": "a2"}],
  "internalLinks": [{"anchor": "text", "target": "/pillar/slug/", "context": "why this link"}],
  "schemaOpportunities": ["FAQPage", "HowTo"],
  "issues": ["issue1", "issue2"]
}`;

  const user = `Post: ${post.frontmatter.title}
URL: /${post.pillar}/${post.slug}/
Current meta: ${post.frontmatter.metaDescription || 'MISSING'}
Current keyword: ${post.frontmatter.targetKeyword || 'MISSING'}
Content: ${post.body}

Available posts for internal linking:
${allTitles}`;

  const response = await generate(system, user, { maxTokens: 2048 });
  const jsonMatch = response.match(/\{[\s\S]*\}/);
  if (!jsonMatch) throw new Error('No JSON in response');
  const result = JSON.parse(jsonMatch[0]);

  const outputDir = path.join(__dirname, '..', '..', 'output', 'seo');
  fs.mkdirSync(outputDir, { recursive: true });
  const outPath = path.join(outputDir, `${slug}-seo.json`);
  fs.writeFileSync(outPath, JSON.stringify(result, null, 2));

  return { slug, title: post.frontmatter.title, ...result, outPath };
}

async function enrich() {
  const posts = getAllPosts();
  const needsEnrichment = posts.filter(p => !p.frontmatter.metaDescription || !p.frontmatter.targetKeyword);
  console.log(`  ${needsEnrichment.length} posts need enrichment`);

  const results = [];
  for (let i = 0; i < needsEnrichment.length; i += 3) {
    const batch = needsEnrichment.slice(i, i + 3);
    const batchResults = await Promise.all(batch.map(async (post) => {
      try {
        const system = `You are an SEO specialist. For this blog post, generate ONLY valid JSON:
{
  "metaDescription": "150-160 chars, includes primary keyword",
  "targetKeyword": "primary search keyword for this content",
  "faq": [{"question": "q", "answer": "a"}]
}`;
        const user = `Title: ${post.frontmatter.title}\nPillar: ${post.pillar}\nContent: ${post.body.slice(0, 2000)}`;

        const response = await generate(system, user, { maxTokens: 1024 });
        const jsonMatch = response.match(/\{[\s\S]*\}/);
        if (!jsonMatch) throw new Error('No JSON');
        const enrichment = JSON.parse(jsonMatch[0]);

        // Update frontmatter
        const content = fs.readFileSync(post.filePath, 'utf8');
        const match = content.match(/^---\n([\s\S]*?)\n---/);
        if (match) {
          let fm = match[1];
          if (enrichment.metaDescription) {
            const desc = enrichment.metaDescription.replace(/"/g, '\\"');
            if (/^metaDescription:/m.test(fm)) {
              fm = fm.replace(/^metaDescription:.*$/m, `metaDescription: "${desc}"`);
            } else {
              fm += `\nmetaDescription: "${desc}"`;
            }
          }
          if (enrichment.targetKeyword) {
            if (/^targetKeyword:/m.test(fm)) {
              fm = fm.replace(/^targetKeyword:.*$/m, `targetKeyword: "${enrichment.targetKeyword}"`);
            } else {
              fm += `\ntargetKeyword: "${enrichment.targetKeyword}"`;
            }
          }
          const body = content.slice(match[0].length);
          fs.writeFileSync(post.filePath, `---\n${fm}\n---${body}`);
        }

        console.log(`  Enriched: ${post.frontmatter.title}`);
        return { slug: post.slug, ...enrichment };
      } catch (err) {
        console.error(`  Failed: ${post.slug}: ${err.message}`);
        return { slug: post.slug, error: err.message };
      }
    }));
    results.push(...batchResults);
    if (i + 3 < needsEnrichment.length) await new Promise(r => setTimeout(r, 1000));
  }

  return { total: needsEnrichment.length, enriched: results.filter(r => !r.error).length, results };
}

module.exports = { seoFix, enrich };
