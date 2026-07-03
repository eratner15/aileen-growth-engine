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

    const json = (data, status = 200) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(data));
    };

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
        return json({ status: 'ok', engine: 'evan-os', version: '2.0.0' });
      }

      // ── Status ──
      if (path === '/api/status') {
        try {
          const { getSystemStatus } = require('./agents/orchestrator');
          const status = getSystemStatus();
          return json({ success: true, ...status });
        } catch (e) {
          const db = require('./db');
          const planned = db.prepare("SELECT COUNT(*) as c FROM content_calendar WHERE status = 'planned'").get().c;
          const drafted = db.prepare("SELECT COUNT(*) as c FROM content_calendar WHERE status = 'drafted'").get().c;
          const published = db.prepare("SELECT COUNT(*) as c FROM content_calendar WHERE status = 'published'").get().c;
          const existingCount = db.prepare("SELECT COUNT(*) as c FROM existing_posts").get().c;
          const totalPins = db.prepare("SELECT COUNT(*) as c FROM pins").get().c;
          return json({
            pipeline: { planned, drafted, published, existing: existingCount },
            pins: { total: totalPins },
          });
        }
      }

      // ── Classify ──
      if (path === '/api/classify' && req.method === 'POST') {
        const { classify } = require('./agents/archive');
        const result = await classify();
        return json({ success: true, ...result });
      }

      // ── Enrich ──
      if (path === '/api/enrich' && req.method === 'POST') {
        const { enrich } = require('./agents/seo-agent');
        const result = await enrich();
        return json({ success: true, ...result });
      }

      // ── Refresh Brief ──
      if (path === '/api/refresh-brief' && req.method === 'POST') {
        const body = await readBody();
        if (!body.slug) return json({ error: 'slug parameter required' }, 400);
        const { refreshBrief } = require('./agents/archive');
        const result = await refreshBrief(body.slug);
        return json({ success: true, ...result });
      }

      // ── SEO Fix ──
      if (path === '/api/seo-fix' && req.method === 'POST') {
        const body = await readBody();
        if (!body.slug) return json({ error: 'slug parameter required' }, 400);
        const { seoFix } = require('./agents/seo-agent');
        const result = await seoFix(body.slug);
        return json({ success: true, ...result });
      }

      // ── Derivative ──
      if (path === '/api/derivative' && req.method === 'POST') {
        const body = await readBody();
        if (!body.slug) return json({ error: 'slug parameter required' }, 400);
        const { generateDerivative } = require('./agents/content-multiplication');
        const result = await generateDerivative(body.slug);
        return json({ success: true, ...result });
      }

      // ── Affiliate Suggest ──
      if (path === '/api/affiliate-suggest' && req.method === 'POST') {
        const body = await readBody();
        if (!body.slug) return json({ error: 'slug parameter required' }, 400);
        const { affiliateSuggest } = require('./agents/monetization-agent');
        const result = await affiliateSuggest(body.slug);
        return json({ success: true, ...result });
      }

      // ── Stack Page ──
      if (path === '/api/stack-page' && req.method === 'POST') {
        const body = await readBody();
        if (!body.topic) return json({ error: 'topic parameter required' }, 400);
        const { stackPage } = require('./agents/monetization-agent');
        const result = await stackPage(body.topic);
        return json({ success: true, ...result });
      }

      // ── Social ──
      if (path === '/api/social' && req.method === 'POST') {
        const body = await readBody();
        if (!body.slug) return json({ error: 'slug parameter required' }, 400);
        const { generateSocialCopy } = require('./agents/distribution-agent');
        const result = await generateSocialCopy(body.slug);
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

      // ── Newsletter ──
      if (path === '/api/newsletter' && req.method === 'POST') {
        const { generateNewsletterCopy } = require('./agents/distribution-agent');
        const result = await generateNewsletterCopy();
        return json({ success: true, ...result });
      }

      // ── Plan ──
      if (path === '/api/plan' && req.method === 'POST') {
        const { generatePlan } = require('./agents/performance-agent');
        const result = await generatePlan();
        return json({ success: true, ...result });
      }

      // ── Voice Check ──
      if (path === '/api/voice-check' && req.method === 'POST') {
        const body = await readBody();
        if (!body.file) return json({ error: 'file parameter required' }, 400);
        const fs = require('fs');
        if (!fs.existsSync(body.file)) return json({ error: `File not found: ${body.file}` }, 404);
        const { voiceCheck } = require('./agents/voice-guardian');
        const result = await voiceCheck(body.file, { skipLLM: body.skipLLM });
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

      // ── Suggestions (read) ──
      if (path === '/api/suggestions') {
        const db = require('./db');
        const suggestions = db.prepare(
          "SELECT * FROM suggestions WHERE status = 'pending' ORDER BY created_at DESC LIMIT 50"
        ).all();
        return json({ suggestions });
      }

      // ── Approve suggestion ──
      if (path === '/api/approve' && req.method === 'POST') {
        const body = await readBody();
        if (!body.id) return json({ error: 'id parameter required' }, 400);
        const db = require('./db');
        db.prepare("UPDATE suggestions SET status = 'approved', reviewed_at = datetime('now') WHERE id = ?").run(body.id);
        db.prepare("INSERT INTO approvals (suggestion_id, action, notes) VALUES (?, 'approved', ?)").run(body.id, body.notes || '');
        return json({ success: true });
      }

      // ── Reject suggestion ──
      if (path === '/api/reject' && req.method === 'POST') {
        const body = await readBody();
        if (!body.id) return json({ error: 'id parameter required' }, 400);
        const db = require('./db');
        db.prepare("UPDATE suggestions SET status = 'rejected', reviewed_at = datetime('now') WHERE id = ?").run(body.id);
        db.prepare("INSERT INTO approvals (suggestion_id, action, notes) VALUES (?, 'rejected', ?)").run(body.id, body.notes || '');
        return json({ success: true });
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
    console.log(`  EVAN OS API server running at http://localhost:${PORT}`);
    console.log(`  Admin dashboard can now use interactive features.`);
    console.log(`\n  Endpoints:`);
    console.log(`    GET  /api/health           — Health check`);
    console.log(`    GET  /api/status           — System status`);
    console.log(`    GET  /api/keywords         — Top unused keywords`);
    console.log(`    GET  /api/pipeline         — Content calendar`);
    console.log(`    GET  /api/suggestions      — Pending suggestions`);
    console.log(`    POST /api/classify         — Bulk classify all posts`);
    console.log(`    POST /api/enrich           — Bulk enrich frontmatter`);
    console.log(`    POST /api/refresh-brief    — Generate refresh brief`);
    console.log(`    POST /api/seo-fix          — Generate SEO improvements`);
    console.log(`    POST /api/derivative       — Generate derivative brief`);
    console.log(`    POST /api/affiliate-suggest — Suggest affiliates`);
    console.log(`    POST /api/stack-page       — Generate stack page`);
    console.log(`    POST /api/social           — Generate social copy`);
    console.log(`    POST /api/pins             — Generate Pinterest pins`);
    console.log(`    POST /api/newsletter       — Draft newsletter`);
    console.log(`    POST /api/plan             — Generate content plan`);
    console.log(`    POST /api/voice-check      — Check voice alignment`);
    console.log(`    POST /api/deploy           — Deploy draft to Astro`);
    console.log(`    POST /api/publish          — Build + deploy to CF`);
    console.log(`    POST /api/import-astro     — Import Astro posts`);
    console.log(`    POST /api/approve          — Approve suggestion`);
    console.log(`    POST /api/reject           — Reject suggestion`);
    console.log(`\n  Press Ctrl+C to stop.\n`);
  });
  return server;
}

module.exports = { createServer, startServer };
