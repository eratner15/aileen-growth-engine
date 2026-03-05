const fs = require('fs');
const path = require('path');
const db = require('../db');
const { generate } = require('../claude');
const VOICE_PROFILE = require('../voice');

const BOARD_MAP = {
  travel: 'Luxury Travel Guides',
  style: 'Timeless Style',
  food: 'Where to Eat',
  recipes: 'Elegant Recipes',
  lifestyle: 'Intentional Living',
  beauty: 'Timeless Style',
};

async function generatePins(sourceType, sourceId) {
  let post;
  if (sourceType === 'calendar') {
    post = db.prepare('SELECT * FROM content_calendar WHERE id = ?').get(sourceId);
  } else {
    post = db.prepare('SELECT * FROM existing_posts WHERE id = ?').get(sourceId);
  }
  if (!post) throw new Error(`No post found: ${sourceType} #${sourceId}`);

  const url = post.url || post.published_url || `https://aileenlavin.com/${post.slug || ''}`;
  const defaultBoard = BOARD_MAP[post.pillar] || 'AILEEN Magazine';

  const systemPrompt = `${VOICE_PROFILE}

You are creating Pinterest pins for AILEEN Magazine content.
Adapt Aileen's voice for Pinterest: shorter, punchier, search-optimized.

PINTEREST SEO RULES:
- Pin titles: max 100 characters, must include primary search keyword
- Pin descriptions: 200-400 characters, include 3-5 relevant keywords naturally
- Text overlay suggestions: short, bold, scannable (for pin image design)

PIN TITLE PATTERNS THAT CONVERT:
- "[Number] [Adjective] [Thing] in [Location] You Need to Try"
- "The [Adjective] Guide to [Topic] ([Year])"
- "Where to [Action] in [Location]: A [Qualifier] Guide"
- "[Number] [Thing] Worth [Action] in [Year]"

Each pin should have a DIFFERENT angle/hook on the same content.
Return VALID JSON only, no markdown fences.`;

  const userPrompt = `Generate 8 Pinterest pin variations for this blog post:
Title: ${post.title}
URL: ${url}
Pillar: ${post.pillar}
Target keyword: ${post.target_keyword || ''}

Return a JSON array: [{"pinTitle": "...", "pinDescription": "...", "textOverlay": "...", "board": "...", "imageStyle": "text_overlay|lifestyle|list|quote"}]`;

  console.log(`  Generating pins for "${post.title}"...`);
  const raw = await generate(systemPrompt, userPrompt, { maxTokens: 4096 });

  let pins;
  try {
    const jsonStr = raw.replace(/```json?\n?/g, '').replace(/```\n?/g, '').trim();
    pins = JSON.parse(jsonStr);
  } catch (err) {
    throw new Error(`Failed to parse pin JSON: ${err.message}`);
  }

  // Insert into DB
  const insertPin = db.prepare(`
    INSERT INTO pins (source_type, source_id, pin_title, pin_description, text_overlay, destination_url, board, image_style)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const pin of pins) {
    insertPin.run(
      sourceType,
      sourceId,
      pin.pinTitle,
      pin.pinDescription,
      pin.textOverlay || '',
      url,
      pin.board || defaultBoard,
      pin.imageStyle || 'text_overlay'
    );
  }

  // Write readable file
  const slug = post.slug || post.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  let md = `# Pinterest Pins — ${post.title}\n\n`;
  md += `URL: ${url}\n`;
  md += `Generated: ${new Date().toISOString().split('T')[0]}\n\n`;
  pins.forEach((pin, i) => {
    md += `## Pin ${i + 1}: ${pin.pinTitle}\n`;
    md += `**Description:** ${pin.pinDescription}\n`;
    md += `**Text Overlay:** ${pin.textOverlay || 'N/A'}\n`;
    md += `**Board:** ${pin.board || defaultBoard}\n`;
    md += `**Style:** ${pin.imageStyle || 'text_overlay'}\n\n`;
  });

  const outPath = path.join('output', 'pins', `${slug}-pins.md`);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, md);

  return { pinCount: pins.length, outPath, slug };
}

async function pinsForUnpinned() {
  // Find calendar posts without pins
  const calendarPosts = db.prepare(`
    SELECT c.id FROM content_calendar c
    WHERE c.status IN ('drafted', 'reviewed', 'published')
    AND c.id NOT IN (SELECT source_id FROM pins WHERE source_type = 'calendar')
  `).all();

  // Find existing posts without pins
  const existingPosts = db.prepare(`
    SELECT e.id FROM existing_posts e
    WHERE e.id NOT IN (SELECT source_id FROM pins WHERE source_type = 'existing')
  `).all();

  const results = [];
  for (const p of calendarPosts) {
    results.push(await generatePins('calendar', p.id));
  }
  for (const p of existingPosts) {
    results.push(await generatePins('existing', p.id));
  }

  return results;
}

module.exports = { generatePins, pinsForUnpinned };
