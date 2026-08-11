const http = require('http');
const url = require('url');

const PORT = process.env.AILEEN_API_PORT || 3001;

function createServer() {
  const server = http.createServer(async (req, res) => {
    // CORS headers for local admin pages
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const parsed = url.parse(req.url, true);
    const path = parsed.pathname;

    // JSON response helper
    const json = (data, status = 200) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(data));
    };

    // Read POST body
    const readBody = () => new Promise((resolve) => {
      let body = '';
      req.on('data', chunk => body += chunk);
      req.on('end', () => {
        try { resolve(JSON.parse(body)); }
        catch { resolve({}); }
      });
    });

    try {
      // ── Health check ──
      if (path === '/api/health') {
        return json({ status: 'ok', engine: 'aileen-growth-engine', version: '1.0.0' });
      }

      // ── Status ──
      if (path === '/api/status') {
        const db = require('./db');
        const planned = db.prepare("SELECT COUNT(*) as c FROM content_calendar WHERE status = 'planned'").get().c;
        const drafted = db.prepare("SELECT COUNT(*) as c FROM content_calendar WHERE status = 'drafted'").get().c;
        const published = db.prepare("SELECT COUNT(*) as c FROM content_calendar WHERE status = 'published'").get().c;
        const existingCount = db.prepare("SELECT COUNT(*) as c FROM existing_posts").get().c;
        const totalPins = db.prepare("SELECT COUNT(*) as c FROM pins").get().c;
        const latestSnapshot = db.prepare("SELECT total_sessions FROM snapshots ORDER BY week_of DESC LIMIT 1").get();
        return json({
          pipeline: { planned, drafted, published, existing: existingCount },
          pins: { total: totalPins },
          sessions: latestSnapshot?.total_sessions || 0,
        });
      }

      // ── Plan ──
      if (path === '/api/plan' && req.method === 'POST') {
        const { plan } = require('./agents/planner');
        const result = await plan();
        return json({ success: true, ...result });
      }

      // ── Write ──
      if (path === '/api/write' && req.method === 'POST') {
        const body = await readBody();
        const { write } = require('./agents/writer');
        const result = await write(body.id ? parseInt(body.id) : null);
        return json({ success: true, ...result });
      }

      // ── Pins ──
      if (path === '/api/pins' && req.method === 'POST') {
        const body = await readBody();
        const { generatePins, pinsForUnpinned } = require('./agents/pinner');
        if (body.id) {
          const result = await generatePins(body.type || 'calendar', parseInt(body.id));
          return json({ success: true, ...result });
        } else {
          const results = await pinsForUnpinned();
          return json({ success: true, count: results.length, results });
        }
      }

      // ── Audit ──
      if (path === '/api/audit' && req.method === 'POST') {
        const body = await readBody();
        const { audit } = require('./agents/auditor');
        const results = await audit(body.id ? parseInt(body.id) : null);
        return json({ success: true, results });
      }

      // ── Newsletter ──
      if (path === '/api/newsletter' && req.method === 'POST') {
        const { newsletter } = require('./agents/newsletter');
        const result = await newsletter();
        return json({ success: true, ...result });
      }

      // ── Voice Check ──
      if (path === '/api/voice-check' && req.method === 'POST') {
        const body = await readBody();
        if (!body.file) return json({ error: 'file parameter required' }, 400);
        const fs = require('fs');
        if (!fs.existsSync(body.file)) return json({ error: `File not found: ${body.file}` }, 404);
        const content = fs.readFileSync(body.file, 'utf8');
        const { validateVoice } = require('./voice-validator');
        const result = await validateVoice(content, { skipLLM: body.skipLLM });
        return json({ success: true, ...result });
      }

      // ── Deploy ──
      if (path === '/api/deploy' && req.method === 'POST') {
        const body = await readBody();
        if (!body.slug) return json({ error: 'slug parameter required' }, 400);
        const { deploy } = require('./deploy');
        const result = deploy(body.slug, { draft: body.draft });
        return json({ success: true, ...result });
      }

      // ── Publish ──
      if (path === '/api/publish' && req.method === 'POST') {
        const { publish } = require('./deploy');
        publish();
        return json({ success: true, message: 'Site built and deployed' });
      }

      // ── Import Astro ──
      if (path === '/api/import-astro' && req.method === 'POST') {
        const db = require('./db');
        const { importAstro } = require('./deploy');
        const count = importAstro(db);
        return json({ success: true, imported: count });
      }

      // ── Keywords (read) ──
      if (path === '/api/keywords') {
        const db = require('./db');
        const keywords = db.prepare(
          'SELECT keyword, search_volume, difficulty, pillar, opportunity_score FROM keywords WHERE assigned_post_id IS NULL ORDER BY opportunity_score DESC LIMIT 20'
        ).all();
        return json({ keywords });
      }

      // ── Pipeline (read) ──
      if (path === '/api/pipeline') {
        const db = require('./db');
        const items = db.prepare(
          'SELECT id, title, slug, target_keyword, pillar, status, scheduled_date, word_count FROM content_calendar ORDER BY scheduled_date DESC LIMIT 50'
        ).all();
        return json({ items });
      }

      // ── Title Generation ──
      if (path === '/api/titles' && req.method === 'POST') {
        const body = await readBody();
        if (!body.keyword) return json({ error: 'keyword required' }, 400);
        const { generateTitleOptions } = require('./ai-service');
        const result = await generateTitleOptions(body.keyword, body.topic || body.keyword);
        return json({ success: true, titles: result });
      }

      // ── Meta Description Generation ──
      if (path === '/api/meta' && req.method === 'POST') {
        const body = await readBody();
        if (!body.title) return json({ error: 'title required' }, 400);
        const { generateMetaDescriptions } = require('./ai-service');
        const result = await generateMetaDescriptions(body.title, body.keyword || '');
        return json({ success: true, meta: result });
      }

      // ── FAQ Generation ──
      if (path === '/api/faq' && req.method === 'POST') {
        const body = await readBody();
        if (!body.title) return json({ error: 'title required' }, 400);
        const { generateFAQ } = require('./ai-service');
        const result = await generateFAQ(body.title, body.keyword || '', body.content || '');
        return json({ success: true, faq: result });
      }

      // ── Outline Generation ──
      if (path === '/api/outline' && req.method === 'POST') {
        const body = await readBody();
        if (!body.title) return json({ error: 'title required' }, 400);
        const { generateOutline } = require('./ai-service');
        const result = await generateOutline(body.title, body.keyword || '', body.contentType || 'article');
        return json({ success: true, outline: result });
      }

      // ── Internal Link Suggestions ──
      if (path === '/api/suggest-links' && req.method === 'POST') {
        const body = await readBody();
        if (!body.title) return json({ error: 'title required' }, 400);
        const db = require('./db');
        const existingPosts = db.prepare('SELECT title, slug, url, pillar FROM existing_posts LIMIT 50').all();
        const { suggestInternalLinks } = require('./ai-service');
        const result = await suggestInternalLinks(body.title, body.pillar || '', existingPosts);
        return json({ success: true, links: result });
      }

      // ── Social Caption Generation ──
      if (path === '/api/social' && req.method === 'POST') {
        const body = await readBody();
        if (!body.title) return json({ error: 'title required' }, 400);
        const { generateSocialCaptions } = require('./ai-service');
        const platform = body.platform || body.type || 'instagram';
        const result = await generateSocialCaptions(body.title, body.excerpt || '', platform.replace('-caption', ''));
        return json({ success: true, platform, captions: result });
      }

      // ── Commerce Blurb ──
      if (path === '/api/commerce-blurb' && req.method === 'POST') {
        const body = await readBody();
        if (!body.product) return json({ error: 'product required' }, 400);
        const { generateCommerceBlurb } = require('./ai-service');
        const result = await generateCommerceBlurb(body.product, body.type || '', body.context || '');
        return json({ success: true, blurb: result });
      }

      // ── Refresh Suggestions ──
      if (path === '/api/refresh' && req.method === 'POST') {
        const body = await readBody();
        if (!body.title) return json({ error: 'title required' }, 400);
        const { generateRefreshSuggestions } = require('./ai-service');
        const result = await generateRefreshSuggestions(body.title, body.content || '', body.date || '');
        return json({ success: true, suggestions: result });
      }

      // ── Follow-Up Ideas ──
      if (path === '/api/follow-ups' && req.method === 'POST') {
        const body = await readBody();
        if (!body.title) return json({ error: 'title required' }, 400);
        const db = require('./db');
        const existingPosts = db.prepare('SELECT title, pillar FROM existing_posts LIMIT 50').all();
        const { suggestFollowUps } = require('./ai-service');
        const result = await suggestFollowUps(body.title, body.pillar || '', body.destinations || [], existingPosts);
        return json({ success: true, followUps: result });
      }

      // ── Rewrite for Voice ──
      if (path === '/api/rewrite' && req.method === 'POST') {
        const body = await readBody();
        if (!body.text) return json({ error: 'text required' }, 400);
        const { rewriteForVoice } = require('./ai-service');
        const result = await rewriteForVoice(body.text, body.contentType || 'article');
        return json({ success: true, rewritten: result });
      }

      // ── Post Monetization Audit ──
      if (path === '/api/audit-monetization' && req.method === 'POST') {
        const body = await readBody();
        if (!body.content) return json({ error: 'content required' }, 400);
        const { generate } = require('./claude');
        const fs = require('fs');
        const auditPrompt = fs.readFileSync(require('path').join(__dirname, '..', 'prompts', 'seo', 'post-audit.txt'), 'utf8');
        const prompt = auditPrompt.replace('{content}', body.content).replace('{keyword}', body.keyword || '');
        const result = await generate(prompt, 'Audit this post for monetization and SEO gaps.');
        return json({ success: true, audit: result });
      }

      // ── Hotel Pitch ──
      if (path === '/api/hotel-pitch' && req.method === 'POST') {
        const body = await readBody();
        if (!body.hotel) return json({ error: 'hotel name required' }, 400);
        const { generate } = require('./claude');
        const fs = require('fs');
        const template = fs.readFileSync(require('path').join(__dirname, '..', 'prompts', 'outreach', 'hotel-pitch.txt'), 'utf8');
        const prompt = template.replace('{hotelName}', body.hotel).replace('{location}', body.location || '').replace('{season}', body.season || 'spring');
        const result = await generate(prompt, 'Write a hotel partnership pitch email.');
        return json({ success: true, pitch: result });
      }

      // ── Brand DM ──
      if (path === '/api/brand-dm' && req.method === 'POST') {
        const body = await readBody();
        if (!body.brand) return json({ error: 'brand name required' }, 400);
        const { generate } = require('./claude');
        const fs = require('fs');
        const template = fs.readFileSync(require('path').join(__dirname, '..', 'prompts', 'outreach', 'brand-dm.txt'), 'utf8');
        const prompt = template.replace(/{brandName}/g, body.brand).replace('{productName}', body.product || '').replace('{blogPostUrl}', body.postUrl || '');
        const result = await generate(prompt, 'Write a brand partnership DM.');
        return json({ success: true, dm: result });
      }

      // ── Instagram Post ──
      if (path === '/api/instagram' && req.method === 'POST') {
        const body = await readBody();
        if (!body.title) return json({ error: 'title required' }, 400);
        const { generate } = require('./claude');
        const fs = require('fs');
        const template = fs.readFileSync(require('path').join(__dirname, '..', 'prompts', 'social', 'instagram-post.txt'), 'utf8');
        const prompt = template.replace('{title}', body.title).replace('{keyPoints}', body.keyPoints || body.excerpt || '');
        const result = await generate(prompt, 'Create an Instagram post for this blog content.');
        return json({ success: true, instagram: result });
      }

      // ── Weekly Scorecard ──
      if (path === '/api/scorecard') {
        const db = require('./db');
        const now = new Date();
        const weekAgo = new Date(now - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
        const postsThisWeek = db.prepare("SELECT COUNT(*) as c FROM content_calendar WHERE status = 'published' AND published_date >= ?").get(weekAgo).c;
        const pinsThisWeek = db.prepare("SELECT COUNT(*) as c FROM pins WHERE created_at >= ?").get(weekAgo).c;
        const totalPosts = db.prepare("SELECT COUNT(*) as c FROM existing_posts").get().c;
        const totalPins = db.prepare("SELECT COUNT(*) as c FROM pins").get().c;
        const unmonetized = db.prepare("SELECT COUNT(*) as c FROM existing_posts WHERE seo_score IS NULL OR seo_score < 50").get().c;
        return json({
          weekOf: weekAgo,
          postsPublished: postsThisWeek,
          weeklyTarget: 14,
          pinsCreated: pinsThisWeek,
          pinTarget: 42,
          totalPosts,
          totalPins,
          postsNeedingAudit: unmonetized
        });
      }

      // ── 404 ──
      json({ error: 'Not found' }, 404);

    } catch (err) {
      console.error(`API error: ${err.message}`);
      json({ error: err.message }, 500);
    }
  });

  return server;
}

function startServer() {
  const server = createServer();
  server.listen(PORT, () => {
    console.log(`  AILEEN API server running at http://localhost:${PORT}`);
    console.log(`  Admin dashboard can now use interactive features.`);
    console.log(`\n  Endpoints:`);
    console.log(`    GET  /api/health      — Health check`);
    console.log(`    GET  /api/status      — Pipeline status`);
    console.log(`    GET  /api/keywords    — Top unused keywords`);
    console.log(`    GET  /api/pipeline    — Content calendar`);
    console.log(`    POST /api/plan        — Generate content plan`);
    console.log(`    POST /api/write       — Write next post`);
    console.log(`    POST /api/pins        — Generate Pinterest pins`);
    console.log(`    POST /api/audit       — Run SEO audit`);
    console.log(`    POST /api/newsletter  — Draft newsletter`);
    console.log(`    POST /api/voice-check — Check voice alignment`);
    console.log(`    POST /api/deploy      — Deploy draft to Astro`);
    console.log(`    POST /api/publish     — Build + deploy to Cloudflare`);
    console.log(`    POST /api/import-astro — Import Astro posts to DB`);
    console.log(`\n  Press Ctrl+C to stop.\n`);
  });
  return server;
}

module.exports = { createServer, startServer };
