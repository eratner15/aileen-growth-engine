// monetizationAgentService
// CLI: evan affiliate-suggest <slug>, evan stack-page <topic>
const fs = require('fs');
const path = require('path');
const { generate } = require('../claude');
const { getAllPosts } = require('./archive');

async function affiliateSuggest(slug) {
  const posts = getAllPosts();
  const post = posts.find(p => p.slug === slug);
  if (!post) throw new Error(`Post not found: ${slug}`);

  const system = `You are a monetization strategist for EVAN, a personal media brand. Analyze this post for affiliate and monetization opportunities. Return ONLY valid JSON:
{
  "affiliateProducts": [
    {"name": "Product Name", "brand": "Brand", "category": "category", "affiliateProgram": "Amazon Associates|Impact|ShareASale|Direct", "naturalPlacement": "where in the post this fits", "estimatedRelevance": "high|medium|low"}
  ],
  "ctaSuggestions": [
    {"type": "product-grid|booking-cta|resource-link|tool-recommendation", "placement": "where", "copy": "suggested CTA text"}
  ],
  "stackPageOpportunity": {"viable": true, "suggestedTitle": "title", "products": ["product1", "product2"]},
  "disclosureNeeded": true,
  "monetizationScore": 0
}`;

  const user = `Title: ${post.frontmatter.title}\nPillar: ${post.pillar}\nContent: ${post.body}`;

  const response = await generate(system, user, { maxTokens: 2048 });
  const jsonMatch = response.match(/\{[\s\S]*\}/);
  if (!jsonMatch) throw new Error('No JSON');
  const result = JSON.parse(jsonMatch[0]);

  const outputDir = path.join(__dirname, '..', '..', 'output', 'monetization');
  fs.mkdirSync(outputDir, { recursive: true });
  const outPath = path.join(outputDir, `${slug}-affiliates.json`);
  fs.writeFileSync(outPath, JSON.stringify(result, null, 2));

  return { slug, title: post.frontmatter.title, ...result, outPath };
}

async function stackPage(topic) {
  const system = `You are writing a "Best Tools/Products for X" resource page for EVAN, a personal media brand by Evan Ratner. Generate a complete draft. Return ONLY valid JSON:
{
  "title": "SEO-optimized title",
  "metaDescription": "150-160 chars",
  "targetKeyword": "primary keyword",
  "slug": "url-slug",
  "pillar": "business|tech|lifestyle|culture",
  "contentType": "affiliate-stack",
  "intro": "2-3 paragraph intro",
  "products": [
    {"name": "Product", "description": "2-3 sentences", "pros": ["pro1"], "cons": ["con1"], "pricing": "pricing info", "affiliateNote": "program to join"}
  ],
  "conclusion": "wrap-up paragraph",
  "faq": [{"question": "q", "answer": "a"}]
}`;

  const user = `Create a stack/resource page for: ${topic}`;

  const response = await generate(system, user, { maxTokens: 4096 });
  const jsonMatch = response.match(/\{[\s\S]*\}/);
  if (!jsonMatch) throw new Error('No JSON');
  const result = JSON.parse(jsonMatch[0]);

  // Generate markdown draft
  let md = `---\ntitle: "${result.title}"\nmetaDescription: "${result.metaDescription}"\ntargetKeyword: "${result.targetKeyword}"\npillar: "${result.pillar}"\ncontentType: "affiliate-stack"\ndate: "${new Date().toISOString().split('T')[0]}"\nauthor: "Evan Ratner"\ndraft: true\naffiliateDisclosure: true\n---\n\n`;
  md += result.intro + '\n\n';
  for (const p of result.products || []) {
    md += `## ${p.name}\n\n${p.description}\n\n`;
    if (p.pros?.length) md += `**Pros:** ${p.pros.join(', ')}\n\n`;
    if (p.cons?.length) md += `**Cons:** ${p.cons.join(', ')}\n\n`;
    if (p.pricing) md += `**Pricing:** ${p.pricing}\n\n`;
  }
  md += result.conclusion + '\n';

  const outputDir = path.join(__dirname, '..', '..', 'output', 'stack-pages');
  fs.mkdirSync(outputDir, { recursive: true });
  const outPath = path.join(outputDir, `${result.slug || topic.replace(/\s+/g, '-').toLowerCase()}.md`);
  fs.writeFileSync(outPath, md);

  return { title: result.title, slug: result.slug, productCount: (result.products || []).length, outPath };
}

module.exports = { affiliateSuggest, stackPage };
