// contentMultiplicationService
// CLI: evan derivative <slug>
const fs = require('fs');
const path = require('path');
const { generate } = require('../claude');
const { getAllPosts } = require('./archive');

async function generateDerivative(slug) {
  const posts = getAllPosts();
  const post = posts.find(p => p.slug === slug);
  if (!post) throw new Error(`Post not found: ${slug}`);

  const system = `You are a content multiplication strategist for EVAN, a personal media brand. Analyze this post and propose derivative content. Return ONLY valid JSON:
{
  "derivatives": [
    {
      "type": "evergreen-guide|seo-search-derivative|resource-page|tool-roundup|affiliate-stack|playbook|follow-up-essay|cluster-expansion",
      "title": "proposed title",
      "targetKeyword": "keyword",
      "rationale": "why this derivative works",
      "outline": ["section 1", "section 2"],
      "estimatedWordCount": 1500,
      "monetizationAngle": "how to monetize",
      "priority": "high|medium|low"
    }
  ],
  "clusterExpansion": {
    "hubPage": "suggested hub/pillar page title",
    "relatedTopics": ["topic1", "topic2"]
  },
  "bestDerivative": 0
}`;

  const user = `Source post: ${post.frontmatter.title}
Pillar: ${post.pillar}
Scores: evergreen=${post.frontmatter.evergreenScore || 0}, derivative=${post.frontmatter.derivativeScore || 0}, monetization=${post.frontmatter.monetizationScore || 0}
Content: ${post.body}`;

  const response = await generate(system, user, { maxTokens: 4096 });
  const jsonMatch = response.match(/\{[\s\S]*\}/);
  if (!jsonMatch) throw new Error('No JSON');
  const result = JSON.parse(jsonMatch[0]);

  // Save results
  const outputDir = path.join(__dirname, '..', '..', 'output', 'derivatives');
  fs.mkdirSync(outputDir, { recursive: true });

  let md = `# Derivative Opportunities: ${post.frontmatter.title}\n\n`;
  for (const [i, d] of (result.derivatives || []).entries()) {
    const star = i === result.bestDerivative ? ' **(RECOMMENDED)**' : '';
    md += `## ${i + 1}. ${d.title}${star}\n`;
    md += `- **Type:** ${d.type}\n- **Keyword:** ${d.targetKeyword}\n- **Priority:** ${d.priority}\n- **Words:** ~${d.estimatedWordCount}\n`;
    md += `- **Rationale:** ${d.rationale}\n- **Monetization:** ${d.monetizationAngle}\n\n`;
    md += `**Outline:**\n${(d.outline || []).map(s => `1. ${s}`).join('\n')}\n\n---\n\n`;
  }

  const outPath = path.join(outputDir, `${slug}-derivatives.md`);
  fs.writeFileSync(outPath, md);
  fs.writeFileSync(outPath.replace('.md', '.json'), JSON.stringify(result, null, 2));

  return { slug, title: post.frontmatter.title, derivativeCount: (result.derivatives || []).length, outPath };
}

module.exports = { generateDerivative };
