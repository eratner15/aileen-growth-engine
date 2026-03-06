const fs = require('fs');
const path = require('path');
const db = require('../db');
const { buildSystemPrompt } = require('../ai-service');
const { generate } = require('../claude');
const { ruleBasedCheck } = require('../voice-validator');

function qualityCheck(content, targetKeyword, targetWordCount) {
  const issues = [];
  const lower = content.toLowerCase();
  const words = content.split(/\s+/).length;
  const keywordLower = targetKeyword.toLowerCase();

  const firstLine = content.split('\n')[0] || '';
  if (!firstLine.toLowerCase().includes(keywordLower)) {
    issues.push('keyword NOT in title');
  }

  const first100 = content.split(/\s+/).slice(0, 100).join(' ').toLowerCase();
  if (!first100.includes(keywordLower)) {
    issues.push('keyword NOT in first 100 words');
  }

  const h2s = content.match(/^## .+$/gm) || [];
  const h2sWithKeyword = h2s.filter(h => h.toLowerCase().includes(keywordLower));
  if (h2sWithKeyword.length < 2) {
    issues.push(`keyword in only ${h2sWithKeyword.length}/2+ H2s`);
  }

  if (targetWordCount && (words < targetWordCount * 0.8 || words > targetWordCount * 1.2)) {
    issues.push(`word count ${words} outside 80-120% of target ${targetWordCount}`);
  }

  // Voice check (rule-based, fast)
  const voiceCheck = ruleBasedCheck(content);
  if (voiceCheck.issues.length > 0) {
    for (const vi of voiceCheck.issues) {
      issues.push(`[voice] ${vi.type}: ${vi.word || vi.phrase || ''}`);
    }
  }

  return { words, issues, h2Count: h2s.length, h2sWithKeyword: h2sWithKeyword.length, voiceScore: voiceCheck.score };
}

async function write(postId) {
  let post;
  if (postId) {
    post = db.prepare('SELECT * FROM content_calendar WHERE id = ?').get(postId);
    if (!post) throw new Error(`No post found with ID ${postId}`);
  } else {
    post = db.prepare("SELECT * FROM content_calendar WHERE status = 'planned' ORDER BY scheduled_date ASC LIMIT 1").get();
    if (!post) throw new Error('No planned posts found. Run "aileen plan" first.');
  }

  const brief = post.brief ? JSON.parse(post.brief) : {};
  const targetWordCount = brief.estimatedWordCount || 2000;
  const contentType = post.content_type || 'article';

  // Get existing posts for internal linking
  const existingPosts = db.prepare('SELECT title, url FROM existing_posts LIMIT 20').all();
  const publishedPosts = db.prepare("SELECT title, published_url FROM content_calendar WHERE status = 'published' AND published_url IS NOT NULL LIMIT 20").all();
  const allPosts = [...existingPosts, ...publishedPosts.map(p => ({ title: p.title, url: p.published_url }))];

  const internalLinks = allPosts.map(p => `- [${p.title}](${p.url})`).join('\n') || '(No existing posts yet)';

  // Build voice-conditioned, content-type-specific prompt
  const systemPrompt = buildSystemPrompt(contentType, {
    seo: `- Target keyword: "${post.target_keyword}"
- The target keyword MUST appear in the H1 title
- The target keyword MUST appear in the first 100 words
- The target keyword MUST appear naturally in at least 2 H2 subheadings
- Meta description: 150-160 characters including the keyword
- Meta title: under 60 characters`,
    internalLinks: `Include at least 3 links to other posts:\n${internalLinks}`,
  }) + `

AFFILIATE PLACEMENTS:
Where products are mentioned naturally, mark them with [AFFILIATE: product description].
Place product widgets at the end, not mid-narrative.

WORD COUNT TARGET: ${targetWordCount} words

Write the complete post in markdown. Start with YAML frontmatter:
---
title: "..."
metaDescription: "..."
targetKeyword: "${post.target_keyword}"
pillar: "${post.pillar}"
contentType: "${contentType}"
date: "${new Date().toISOString().split('T')[0]}"
image: "https://images.unsplash.com/photo-placeholder?w=1200&h=675&fit=crop"
imageAlt: "..."
excerpt: "..."
draft: true
featured: false
destinations: []
affiliateDisclosure: false
toc: false
faq: []
---`;

  const userPrompt = `Write a blog post for AILEEN Magazine.

Title: ${post.title}
Target keyword: ${post.target_keyword}
Secondary keywords: ${post.secondary_keywords || '[]'}
Pillar: ${post.pillar}
Content type: ${contentType}
Brief: ${brief.brief || post.title}

Write the complete post in markdown with frontmatter.`;

  console.log('  Generating draft...');
  const content = await generate(systemPrompt, userPrompt, { maxTokens: 8192 });

  const check = qualityCheck(content, post.target_keyword, targetWordCount);

  const slug = post.slug || post.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  const outPath = path.join('output', 'drafts', `${slug}.md`);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, content);

  db.prepare("UPDATE content_calendar SET status = 'drafted', word_count = ?, updated_at = datetime('now') WHERE id = ?")
    .run(check.words, post.id);

  return { post, check, outPath, slug };
}

module.exports = { write };
