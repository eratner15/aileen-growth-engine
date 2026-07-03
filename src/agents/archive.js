// archiveAgentService
// CLI commands: evan classify, evan refresh-brief <slug>
// Reads all posts from the Astro content directory (~/aileen-site/src/content/posts/)
// For `classify`: reads each post's frontmatter + body, calls Claude to score on 5 axes (evergreen 0-100, distribution 0-100, monetization 0-100, derivative 0-100, urgency 0-100)
// Also assigns classification buckets and suggests derivatives/affiliates
// Writes scores back to frontmatter
// For `refresh-brief`: reads a specific post, generates a detailed refresh brief with specific suggestions

const fs = require('fs');
const path = require('path');
const { generate } = require('../claude');

const SITE_CONTENT_PATH = path.join(__dirname, '..', '..', '..', 'aileen-site', 'src', 'content', 'posts');

function parseFrontmatter(content) {
  const match = content.match(/^---\n([\s\S]*?)\n---/);
  if (!match) return { frontmatter: {}, body: content };
  const lines = match[1].split('\n');
  const fm = {};
  // Simple YAML parser for our needs
  let currentKey = null;
  let currentArray = null;
  for (const line of lines) {
    const kvMatch = line.match(/^(\w+):\s*(.*)/);
    if (kvMatch) {
      currentKey = kvMatch[1];
      const val = kvMatch[2].trim();
      if (val === '') {
        currentArray = null;
      } else if (val.startsWith('[') && val.endsWith(']')) {
        fm[currentKey] = val === '[]' ? [] : val.slice(1, -1).split(',').map(s => s.trim().replace(/^["']|["']$/g, ''));
      } else if (val === 'true') fm[currentKey] = true;
      else if (val === 'false') fm[currentKey] = false;
      else if (/^\d+$/.test(val)) fm[currentKey] = parseInt(val);
      else fm[currentKey] = val.replace(/^["']|["']$/g, '');
      currentArray = null;
    } else if (line.match(/^\s+-\s+/)) {
      if (currentKey && !Array.isArray(fm[currentKey])) fm[currentKey] = [];
      if (currentKey) fm[currentKey].push(line.replace(/^\s+-\s+/, '').replace(/^["']|["']$/g, ''));
    }
  }
  const body = content.slice(match[0].length).trim();
  return { frontmatter: fm, body, raw: match[0] };
}

function getAllPosts() {
  const posts = [];
  const pillars = fs.readdirSync(SITE_CONTENT_PATH).filter(f =>
    fs.statSync(path.join(SITE_CONTENT_PATH, f)).isDirectory()
  );
  for (const pillar of pillars) {
    const pillarPath = path.join(SITE_CONTENT_PATH, pillar);
    const files = fs.readdirSync(pillarPath).filter(f => f.endsWith('.md'));
    for (const file of files) {
      const filePath = path.join(pillarPath, file);
      const content = fs.readFileSync(filePath, 'utf8');
      const { frontmatter, body } = parseFrontmatter(content);
      posts.push({
        slug: file.replace('.md', ''),
        pillar,
        filePath,
        frontmatter,
        body: body.slice(0, 3000), // truncate for API
        fullContent: content,
      });
    }
  }
  return posts;
}

async function classify() {
  const posts = getAllPosts();
  console.log(`  Found ${posts.length} posts to classify`);

  const results = [];
  // Process in batches of 5 to avoid rate limits
  for (let i = 0; i < posts.length; i += 5) {
    const batch = posts.slice(i, i + 5);
    const batchResults = await Promise.all(batch.map(async (post) => {
      try {
        const system = `You are a content strategist analyzing blog posts for a personal media brand called EVAN (by Evan Ratner).
Analyze this post and return ONLY valid JSON with these fields:
{
  "evergreenScore": 0-100 (how timeless is this topic?),
  "distributionScore": 0-100 (how shareable/redistributable?),
  "monetizationScore": 0-100 (natural affiliate/product tie-ins?),
  "derivativeScore": 0-100 (can this become a guide/resource/tool page?),
  "urgencyScore": 0-100 (how urgently should this be refreshed/acted on?),
  "opportunitySummary": "one-line summary of the biggest opportunity",
  "contentType": "essay|guide|experiment|tool-page|resource-page|playbook|article",
  "evergreenClass": "evergreen-flagship|evergreen-needs-refresh|archive-only|derivative-candidate|seo-derivative-candidate|affiliate-candidate|newsletter-reshare|social-reshare|playbook-candidate|low-priority",
  "classificationBuckets": ["bucket1", "bucket2"],
  "refreshPriority": "high|medium|low|none",
  "monetizationPotential": "high|medium|low|none",
  "derivativePotential": "high|medium|low|none",
  "suggestedDerivatives": ["derivative idea 1", "derivative idea 2"],
  "suggestedAffiliates": ["product/tool 1", "product/tool 2"],
  "suggestedTags": ["tag1", "tag2", "tag3"]
}`;

        const user = `Title: ${post.frontmatter.title || 'Unknown'}
Pillar: ${post.pillar}
Date: ${post.frontmatter.date || 'Unknown'}
Current tags: ${(post.frontmatter.tags || post.frontmatter.destinations || []).join(', ')}

Content preview:
${post.body}`;

        const response = await generate(system, user, { maxTokens: 1024 });

        // Parse JSON from response
        const jsonMatch = response.match(/\{[\s\S]*\}/);
        if (!jsonMatch) throw new Error('No JSON in response');
        const scores = JSON.parse(jsonMatch[0]);

        // Update frontmatter in the file
        updateFrontmatter(post.filePath, post.fullContent, scores);

        console.log(`  Classified: ${post.frontmatter.title} (evergreen: ${scores.evergreenScore}, monetization: ${scores.monetizationScore})`);
        return { slug: post.slug, pillar: post.pillar, ...scores };
      } catch (err) {
        console.error(`  Failed to classify ${post.slug}: ${err.message}`);
        return { slug: post.slug, error: err.message };
      }
    }));
    results.push(...batchResults);
    if (i + 5 < posts.length) {
      await new Promise(r => setTimeout(r, 1000)); // Rate limit pause
    }
  }

  // Write summary
  const outputDir = path.join(__dirname, '..', '..', 'output', 'classifications');
  fs.mkdirSync(outputDir, { recursive: true });
  const outPath = path.join(outputDir, `classify-${new Date().toISOString().split('T')[0]}.json`);
  fs.writeFileSync(outPath, JSON.stringify(results, null, 2));

  const successful = results.filter(r => !r.error);
  return {
    total: posts.length,
    classified: successful.length,
    errors: results.length - successful.length,
    outPath,
  };
}

function updateFrontmatter(filePath, content, scores) {
  const match = content.match(/^---\n([\s\S]*?)\n---/);
  if (!match) return;

  let fm = match[1];

  const fieldsToUpdate = {
    evergreenScore: scores.evergreenScore,
    distributionScore: scores.distributionScore,
    monetizationScore: scores.monetizationScore,
    derivativeScore: scores.derivativeScore,
    urgencyScore: scores.urgencyScore,
    opportunitySummary: `"${(scores.opportunitySummary || '').replace(/"/g, '\\"')}"`,
    refreshPriority: `"${scores.refreshPriority || 'none'}"`,
    evergreenClass: `"${scores.evergreenClass || 'archive-only'}"`,
    monetizationPotential: `"${scores.monetizationPotential || 'none'}"`,
    derivativePotential: `"${scores.derivativePotential || 'none'}"`,
    status: '"classified"',
  };

  if (scores.contentType && scores.contentType !== 'article') {
    fieldsToUpdate.contentType = `"${scores.contentType}"`;
  }

  for (const [key, value] of Object.entries(fieldsToUpdate)) {
    const regex = new RegExp(`^${key}:.*$`, 'm');
    if (regex.test(fm)) {
      fm = fm.replace(regex, `${key}: ${value}`);
    } else {
      fm += `\n${key}: ${value}`;
    }
  }

  // Handle arrays
  const arrayFields = {
    classificationBuckets: scores.classificationBuckets || [],
    suggestedDerivatives: scores.suggestedDerivatives || [],
    suggestedAffiliates: scores.suggestedAffiliates || [],
  };

  for (const [key, arr] of Object.entries(arrayFields)) {
    const regex = new RegExp(`^${key}:.*$`, 'm');
    const value = arr.length > 0 ? `[${arr.map(s => `"${s}"`).join(', ')}]` : '[]';
    if (regex.test(fm)) {
      fm = fm.replace(regex, `${key}: ${value}`);
    } else {
      fm += `\n${key}: ${value}`;
    }
  }

  // Handle tags update
  if (scores.suggestedTags && scores.suggestedTags.length > 0) {
    const tagsRegex = /^tags:.*$/m;
    const tagsValue = `[${scores.suggestedTags.map(s => `"${s}"`).join(', ')}]`;
    if (tagsRegex.test(fm)) {
      fm = fm.replace(tagsRegex, `tags: ${tagsValue}`);
    } else {
      fm += `\ntags: ${tagsValue}`;
    }
  }

  const body = content.slice(match[0].length);
  const updated = `---\n${fm}\n---${body}`;
  fs.writeFileSync(filePath, updated);
}

async function refreshBrief(slug) {
  const posts = getAllPosts();
  const post = posts.find(p => p.slug === slug);
  if (!post) throw new Error(`Post not found: ${slug}`);

  const system = `You are a content strategist for EVAN, a personal media brand by Evan Ratner. Generate a detailed refresh brief for this post. Include:
1. What's dated and needs updating
2. Internal links to add (suggest specific topics)
3. Monetization opportunities (affiliate products, tools to recommend)
4. SEO improvements (title options, meta description, FAQ to add)
5. Distribution plan (Pinterest pin ideas, newsletter re-share angle, social copy)
6. Derivative content ideas (guide version, resource page, etc.)

Be specific and actionable.`;

  const user = `Title: ${post.frontmatter.title}
Pillar: ${post.pillar}
Date: ${post.frontmatter.date}
Current scores: evergreen=${post.frontmatter.evergreenScore || 'unscored'}, monetization=${post.frontmatter.monetizationScore || 'unscored'}

Full content:
${post.body}`;

  const brief = await generate(system, user, { maxTokens: 4096 });

  const outputDir = path.join(__dirname, '..', '..', 'output', 'refresh-briefs');
  fs.mkdirSync(outputDir, { recursive: true });
  const outPath = path.join(outputDir, `${slug}-refresh.md`);
  fs.writeFileSync(outPath, `# Refresh Brief: ${post.frontmatter.title}\n\n${brief}`);

  return { slug, title: post.frontmatter.title, outPath };
}

module.exports = { classify, refreshBrief, getAllPosts, parseFrontmatter };
