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
