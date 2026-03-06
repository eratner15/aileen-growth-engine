const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ASTRO_SITE_DIR = path.resolve(__dirname, '..', '..', 'aileen-site');
const CONTENT_DIR = path.join(ASTRO_SITE_DIR, 'src', 'content', 'posts');

const REQUIRED_FIELDS = ['title', 'metaDescription', 'targetKeyword', 'pillar', 'date', 'image', 'imageAlt', 'excerpt'];
const VALID_PILLARS = ['travel', 'style', 'recipes', 'lifestyle'];
const VALID_CONTENT_TYPES = ['article', 'restaurant-guide', 'hotel-review', 'travel-guide', 'style-guide', 'recipe', 'the-edit', 'destination-hub'];

function parseFrontmatter(content) {
  const match = content.match(/^---\n([\s\S]*?)\n---/);
  if (!match) return null;
  const fm = {};
  for (const line of match[1].split('\n')) {
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim();
    let val = line.slice(idx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (val === 'true') val = true;
    if (val === 'false') val = false;
    fm[key] = val;
  }
  return fm;
}

function deploy(slug, { draft = false } = {}) {
  const draftPath = path.join('output', 'drafts', `${slug}.md`);
  if (!fs.existsSync(draftPath)) {
    throw new Error(`Draft not found: ${draftPath}`);
  }

  const content = fs.readFileSync(draftPath, 'utf8');
  const fm = parseFrontmatter(content);
  if (!fm) {
    throw new Error('No frontmatter found in draft');
  }

  // Validate required fields
  const missing = REQUIRED_FIELDS.filter(f => !fm[f]);
  if (missing.length > 0) {
    throw new Error(`Missing frontmatter fields: ${missing.join(', ')}`);
  }

  // Validate pillar
  if (!VALID_PILLARS.includes(fm.pillar)) {
    throw new Error(`Invalid pillar "${fm.pillar}". Must be one of: ${VALID_PILLARS.join(', ')}`);
  }

  // Validate content type if present
  if (fm.contentType && !VALID_CONTENT_TYPES.includes(fm.contentType)) {
    console.warn(`  Warning: Unknown contentType "${fm.contentType}". Valid types: ${VALID_CONTENT_TYPES.join(', ')}`);
  }

  // Set draft status if requested
  let finalContent = content;
  if (draft && fm.draft !== true) {
    finalContent = content.replace(/^draft:\s*false/m, 'draft: true');
  }

  // Copy to Astro content directory
  const destDir = path.join(CONTENT_DIR, fm.pillar);
  fs.mkdirSync(destDir, { recursive: true });
  const destPath = path.join(destDir, `${slug}.md`);
  fs.writeFileSync(destPath, finalContent);

  return { slug, pillar: fm.pillar, destPath, draft: !!draft };
}

function publish() {
  // Build Astro site
  execSync('npm run build', { cwd: ASTRO_SITE_DIR, stdio: 'inherit' });

  // Deploy to Cloudflare
  execSync('npx wrangler deploy', { cwd: ASTRO_SITE_DIR, stdio: 'inherit' });
}

function importAstro(db) {
  const pillars = ['travel', 'style', 'recipes', 'lifestyle'];
  let imported = 0;

  const insert = db.prepare(`
    INSERT OR IGNORE INTO existing_posts (title, slug, url, pillar, published_date, word_count, meta_description)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  for (const pillar of pillars) {
    const dir = path.join(CONTENT_DIR, pillar);
    if (!fs.existsSync(dir)) continue;

    for (const file of fs.readdirSync(dir).filter(f => f.endsWith('.md'))) {
      const content = fs.readFileSync(path.join(dir, file), 'utf8');
      const fm = parseFrontmatter(content);
      if (!fm || fm.draft === true) continue;

      const slug = file.replace(/\.md$/, '');
      const url = `https://cafecito-ai.com/magazine/${pillar}/${slug}/`;
      const wordCount = content.split(/\s+/).length;

      insert.run(fm.title, slug, url, pillar, fm.date || null, wordCount, fm.metaDescription || null);
      imported++;
    }
  }

  return imported;
}

module.exports = { deploy, publish, importAstro };
