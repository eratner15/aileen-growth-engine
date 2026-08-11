#!/usr/bin/env node

const { Command } = require('commander');
const chalk = require('chalk');
const program = new Command();

program
  .name('aileen')
  .description('AILEEN Growth Engine — Content automation for aileenlavin.com')
  .version('1.0.0');

// ── plan ──────────────────────────────────────────────
program
  .command('plan')
  .description('Generate this week\'s content plan')
  .action(async () => {
    console.log(chalk.bold('\n  Content Planner\n'));
    try {
      const { plan } = require('./agents/planner');
      const result = await plan();
      console.log(chalk.green(`  ${result.newPosts} new posts planned for week of ${result.weekOf}`));
      if (result.refreshes > 0) console.log(chalk.yellow(`  ${result.refreshes} posts flagged for refresh`));
      console.log(`\n  Plan saved: ${chalk.cyan(result.outPath)}`);
      console.log(chalk.dim('  Next step: Run "aileen write" to draft the first post.\n'));
    } catch (err) {
      console.error(chalk.red(`  Error: ${err.message}\n`));
      process.exit(1);
    }
  });

// ── write ─────────────────────────────────────────────
program
  .command('write')
  .description('Write the next planned blog post')
  .option('--id <id>', 'Write a specific post by calendar ID')
  .action(async (opts) => {
    console.log(chalk.bold('\n  Blog Writer\n'));
    try {
      const { write } = require('./agents/writer');
      const result = await write(opts.id ? parseInt(opts.id) : null);
      const c = result.check;
      console.log(chalk.green(`  Done (${c.words.toLocaleString()} words)`));
      console.log(`  SEO check: ${c.issues.length === 0 ? chalk.green('all passed') : chalk.yellow(c.issues.join(', '))}`);
      console.log(`  H2s: ${c.h2Count} total, ${c.h2sWithKeyword} with keyword`);
      console.log(`\n  Draft saved: ${chalk.cyan(result.outPath)}`);
      console.log(chalk.dim('  Next step: Open the draft, review it, edit for your voice, then publish!\n'));
    } catch (err) {
      console.error(chalk.red(`  Error: ${err.message}\n`));
      process.exit(1);
    }
  });

// ── pins ──────────────────────────────────────────────
program
  .command('pins')
  .description('Generate Pinterest pins for posts')
  .option('--id <id>', 'Generate pins for a specific post')
  .option('--type <type>', 'Source type: calendar or existing', 'calendar')
  .action(async (opts) => {
    console.log(chalk.bold('\n  Pinterest Pin Generator\n'));
    try {
      const { generatePins, pinsForUnpinned } = require('./agents/pinner');
      if (opts.id) {
        const result = await generatePins(opts.type, parseInt(opts.id));
        console.log(chalk.green(`  ${result.pinCount} pins generated`));
        console.log(`  Saved: ${chalk.cyan(result.outPath)}\n`);
      } else {
        const results = await pinsForUnpinned();
        if (results.length === 0) {
          console.log(chalk.yellow('  No posts without pins found. Use --id to target a specific post.\n'));
        } else {
          for (const r of results) {
            console.log(chalk.green(`  ${r.pinCount} pins → ${r.outPath}`));
          }
          console.log('');
        }
      }
    } catch (err) {
      console.error(chalk.red(`  Error: ${err.message}\n`));
      process.exit(1);
    }
  });

// ── audit ─────────────────────────────────────────────
program
  .command('audit')
  .description('Audit existing posts for SEO')
  .option('--id <id>', 'Audit a specific post')
  .action(async (opts) => {
    console.log(chalk.bold('\n  SEO Auditor\n'));
    try {
      const { audit } = require('./agents/auditor');
      const results = await audit(opts.id ? parseInt(opts.id) : null);
      for (const r of results) {
        const scoreColor = r.seoScore >= 70 ? chalk.green : r.seoScore >= 50 ? chalk.yellow : chalk.red;
        console.log(`  ${scoreColor(`${r.seoScore}/100`)} — ${r.title}`);
        console.log(`  Report: ${chalk.cyan(r.outPath)}`);
      }
      console.log('');
    } catch (err) {
      console.error(chalk.red(`  Error: ${err.message}\n`));
      process.exit(1);
    }
  });

// ── newsletter ────────────────────────────────────────
program
  .command('newsletter')
  .description('Generate this week\'s newsletter')
  .action(async () => {
    console.log(chalk.bold('\n  Newsletter Writer\n'));
    try {
      const { newsletter } = require('./agents/newsletter');
      const result = await newsletter();
      console.log(chalk.green(`  "The AILEEN Edit" drafted for week of ${result.weekOf}`));
      console.log(`  Subject: ${result.subject}`);
      console.log(`\n  Saved: ${chalk.cyan(result.outPath)}`);
      console.log(chalk.dim('  Next step: Personalize it and send via Mailchimp.\n'));
    } catch (err) {
      console.error(chalk.red(`  Error: ${err.message}\n`));
      process.exit(1);
    }
  });

// ── status ────────────────────────────────────────────
program
  .command('status')
  .description('Show the growth engine dashboard')
  .action(() => {
    try {
      const db = require('./db');

      const planned = db.prepare("SELECT COUNT(*) as c FROM content_calendar WHERE status = 'planned'").get().c;
      const drafted = db.prepare("SELECT COUNT(*) as c FROM content_calendar WHERE status = 'drafted'").get().c;
      const published = db.prepare("SELECT COUNT(*) as c FROM content_calendar WHERE status = 'published'").get().c;
      const existingCount = db.prepare("SELECT COUNT(*) as c FROM existing_posts").get().c;
      const totalPublished = published + existingCount;
      const nextUp = db.prepare("SELECT title FROM content_calendar WHERE status = 'planned' ORDER BY scheduled_date ASC LIMIT 1").get();

      const draftPins = db.prepare("SELECT COUNT(*) as c FROM pins WHERE status = 'draft'").get().c;
      const totalPins = db.prepare("SELECT COUNT(*) as c FROM pins").get().c;

      const postsAudited = db.prepare("SELECT COUNT(*) as c FROM existing_posts WHERE last_audited IS NOT NULL").get().c;
      const needsRefresh = db.prepare("SELECT COUNT(*) as c FROM existing_posts WHERE needs_refresh = 1").get().c;
      const avgScore = db.prepare("SELECT AVG(seo_score) as avg FROM existing_posts WHERE seo_score IS NOT NULL").get().avg;

      const latestNewsletter = db.prepare("SELECT status, week_of FROM newsletters ORDER BY created_at DESC LIMIT 1").get();

      const latestSnapshot = db.prepare("SELECT total_sessions FROM snapshots ORDER BY week_of DESC LIMIT 1").get();
      const sessions = latestSnapshot ? latestSnapshot.total_sessions : 0;
      const goalPct = Math.min(100, Math.round((sessions / 50000) * 100));
      const barFill = Math.round(goalPct / 5);
      const bar = '\u2588'.repeat(barFill) + '\u2591'.repeat(20 - barFill);

      console.log('');
      console.log(chalk.bold('  AILEEN Growth Engine \u2014 Status'));
      console.log(chalk.dim('  \u2500'.repeat(45)));
      console.log('');
      console.log(chalk.bold('  Content Pipeline'));
      console.log(`  \u251C\u2500 Planned:    ${planned} posts`);
      console.log(`  \u251C\u2500 Drafted:    ${drafted} posts (ready for review)`);
      console.log(`  \u251C\u2500 Published:  ${totalPublished} posts total`);
      console.log(`  \u2514\u2500 Next up:    ${nextUp ? `"${nextUp.title}"` : 'None planned'}`);
      console.log('');
      console.log(chalk.bold('  Pinterest'));
      console.log(`  \u251C\u2500 Draft pins:       ${draftPins} (awaiting approval)`);
      console.log(`  \u2514\u2500 Total pins:       ${totalPins}`);
      console.log('');
      console.log(chalk.bold('  SEO'));
      console.log(`  \u251C\u2500 Posts audited:  ${postsAudited} / ${existingCount}`);
      console.log(`  \u251C\u2500 Need refresh:   ${needsRefresh} posts`);
      console.log(`  \u2514\u2500 Avg SEO score:  ${avgScore ? Math.round(avgScore) : '-'} / 100`);
      console.log('');
      console.log(chalk.bold('  Newsletter'));
      console.log(`  \u2514\u2500 Latest: ${latestNewsletter ? `${latestNewsletter.status} (week of ${latestNewsletter.week_of})` : 'None yet'}`);
      console.log('');
      console.log(chalk.bold('  50K Session Goal'));
      console.log(`  \u2514\u2500 [${bar}] ~${sessions.toLocaleString()} / 50,000`);
      console.log('');
      console.log(chalk.dim('  Review drafts:     output/drafts/'));
      console.log(chalk.dim('  Review pins:       output/pins/'));
      console.log(chalk.dim('  Review newsletter: output/newsletters/'));
      console.log('');
    } catch (err) {
      console.error(chalk.red(`  Error: ${err.message}\n`));
      process.exit(1);
    }
  });

// ── import-posts ──────────────────────────────────────
program
  .command('import-posts')
  .description('Import existing posts from WordPress')
  .action(async () => {
    console.log(chalk.bold('\n  WordPress Post Importer\n'));
    try {
      const config = require('./config');
      if (!config.wpSiteUrl) {
        console.log(chalk.yellow('  WordPress not configured. Add these to your .env file:'));
        console.log(chalk.dim('    WP_SITE_URL=https://aileenlavin.com'));
        console.log(chalk.dim('    WP_USERNAME=your-username'));
        console.log(chalk.dim('    WP_APP_PASSWORD=your-app-password\n'));
        console.log('  To get an app password:');
        console.log(chalk.dim('    WordPress Dashboard > Users > Profile > Application Passwords > Add New\n'));
        return;
      }

      const db = require('./db');
      let page = 1;
      let totalImported = 0;

      while (true) {
        const url = `${config.wpSiteUrl}/wp-json/wp/v2/posts?per_page=100&page=${page}&_fields=id,title,slug,link,date,content,excerpt,categories`;
        const headers = {};
        if (config.wpUsername && config.wpAppPassword) {
          headers['Authorization'] = 'Basic ' + Buffer.from(`${config.wpUsername}:${config.wpAppPassword}`).toString('base64');
        }

        let res;
        try {
          res = await fetch(url, { headers });
        } catch (err) {
          console.error(chalk.red(`  Failed to connect to WordPress: ${err.message}`));
          break;
        }

        if (!res.ok) {
          if (res.status === 400 && page > 1) break; // Past last page
          console.error(chalk.red(`  WordPress API error: ${res.status} ${res.statusText}`));
          break;
        }

        const posts = await res.json();
        if (posts.length === 0) break;

        const insert = db.prepare(`
          INSERT OR IGNORE INTO existing_posts (title, slug, url, published_date, word_count, pillar)
          VALUES (?, ?, ?, ?, ?, ?)
        `);

        for (const post of posts) {
          const title = post.title?.rendered || post.title;
          const wordCount = (post.content?.rendered || '').split(/\s+/).length;
          insert.run(title, post.slug, post.link, post.date?.split('T')[0], wordCount, 'lifestyle');
          totalImported++;
        }

        console.log(`  Page ${page}: ${posts.length} posts imported`);
        page++;
      }

      console.log(chalk.green(`\n  Total imported: ${totalImported} posts\n`));
    } catch (err) {
      console.error(chalk.red(`  Error: ${err.message}\n`));
      process.exit(1);
    }
  });

// ── seed-keywords ─────────────────────────────────────
program
  .command('seed-keywords')
  .description('Load keyword research from seeds/keywords.json')
  .action(() => {
    console.log(chalk.bold('\n  Keyword Seeder\n'));
    try {
      const fs = require('fs');
      const path = require('path');
      const db = require('./db');

      const seedPath = path.join(__dirname, '..', 'seeds', 'keywords.json');
      if (!fs.existsSync(seedPath)) {
        console.error(chalk.red('  seeds/keywords.json not found.\n'));
        process.exit(1);
      }

      const data = JSON.parse(fs.readFileSync(seedPath, 'utf8'));
      const insert = db.prepare(`
        INSERT OR IGNORE INTO keywords (keyword, search_volume, difficulty, pillar, intent, opportunity_score)
        VALUES (?, ?, ?, ?, ?, ?)
      `);

      let count = 0;
      for (const [pillar, keywords] of Object.entries(data)) {
        for (const kw of keywords) {
          const score = kw.difficulty > 0 ? kw.volume / kw.difficulty : kw.volume;
          insert.run(kw.keyword, kw.volume, kw.difficulty, pillar, 'informational', score);
          count++;
        }
      }

      console.log(chalk.green(`  ${count} keywords loaded across ${Object.keys(data).length} pillars`));
      console.log(chalk.dim('  Next step: Run "aileen plan" to generate a content plan.\n'));
    } catch (err) {
      console.error(chalk.red(`  Error: ${err.message}\n`));
      process.exit(1);
    }
  });

// ── seed-blueprint ────────────────────────────────────
program
  .command('seed-blueprint')
  .description('Load the 60-post content plan from the Final Blueprint')
  .action(() => {
    console.log(chalk.bold('\n  Blueprint Content Seeder\n'));
    try {
      const fs = require('fs');
      const path = require('path');
      const db = require('./db');

      const seedPath = path.join(__dirname, '..', 'seeds', 'blueprint-posts.json');
      if (!fs.existsSync(seedPath)) {
        console.error(chalk.red('  seeds/blueprint-posts.json not found.\n'));
        process.exit(1);
      }

      const data = JSON.parse(fs.readFileSync(seedPath, 'utf8'));
      const insert = db.prepare(`
        INSERT OR IGNORE INTO content_calendar (title, slug, target_keyword, content_type, pillar, status, word_count, notes)
        VALUES (?, ?, ?, ?, ?, 'planned', ?, ?)
      `);

      let count = 0;
      for (const [phase, posts] of Object.entries(data)) {
        for (const p of posts) {
          const slug = (p.title || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
          const type = p.content_type || 'article';
          insert.run(p.title, slug, p.target_keyword, type, p.pillar, p.word_count || 1500, p.notes || phase);
          count++;
        }
      }

      console.log(chalk.green(`  ${count} posts loaded into content calendar`));
      console.log(chalk.dim('  Includes: 5 Phase 1 money posts + 42 daily posts (weeks 2-4)'));
      console.log(chalk.dim('  Next step: Run "aileen write" to start drafting.\n'));
    } catch (err) {
      console.error(chalk.red(`  Error: ${err.message}\n`));
      process.exit(1);
    }
  });

// ── deploy ────────────────────────────────────────────
program
  .command('deploy')
  .description('Deploy a draft to the Astro site content directory')
  .requiredOption('--slug <slug>', 'Slug of the draft to deploy')
  .option('--draft', 'Deploy as draft (not visible on site)')
  .action((opts) => {
    console.log(chalk.bold('\n  Astro Deployer\n'));
    try {
      const { deploy } = require('./deploy');
      const result = deploy(opts.slug, { draft: opts.draft });
      console.log(chalk.green(`  Deployed to ${result.pillar}/${opts.slug}`));
      console.log(`  Path: ${chalk.cyan(result.destPath)}`);
      if (result.draft) console.log(chalk.yellow('  Status: draft (set draft: false to publish)'));
      console.log(chalk.dim('\n  Next step: Run "aileen publish" to build and deploy to Cloudflare.\n'));
    } catch (err) {
      console.error(chalk.red(`  Error: ${err.message}\n`));
      process.exit(1);
    }
  });

// ── publish ──────────────────────────────────────────
program
  .command('publish')
  .description('Build the Astro site and deploy to Cloudflare')
  .action(() => {
    console.log(chalk.bold('\n  Build & Deploy\n'));
    try {
      const { publish } = require('./deploy');
      publish();
      console.log(chalk.bold.green('\n  Site deployed to cafecito-ai.com/magazine\n'));
    } catch (err) {
      console.error(chalk.red(`  Error: ${err.message}\n`));
      process.exit(1);
    }
  });

// ── import-astro ─────────────────────────────────────
program
  .command('import-astro')
  .description('Import posts from Astro content directory into the database')
  .action(() => {
    console.log(chalk.bold('\n  Astro Content Importer\n'));
    try {
      const db = require('./db');
      const { importAstro } = require('./deploy');
      const count = importAstro(db);
      console.log(chalk.green(`  ${count} posts imported from Astro content directory`));
      console.log(chalk.dim('  Posts are now available for auditing and internal linking.\n'));
    } catch (err) {
      console.error(chalk.red(`  Error: ${err.message}\n`));
      process.exit(1);
    }
  });

// ── run-week ──────────────────────────────────────────
program
  .command('run-week')
  .description('Run the full weekly cycle: plan > write > pins > audit > newsletter')
  .action(async () => {
    console.log(chalk.bold('\n  AILEEN Weekly Run\n'));
    console.log(chalk.dim('  Running the full weekly cycle...\n'));

    try {
      // 1. Plan
      console.log(chalk.bold('  Step 1/5: Content Planning'));
      const { plan } = require('./agents/planner');
      const planResult = await plan();
      console.log(chalk.green(`  ${planResult.newPosts} posts planned\n`));

      // 2. Write
      console.log(chalk.bold('  Step 2/5: Writing First Post'));
      const { write } = require('./agents/writer');
      try {
        const writeResult = await write();
        console.log(chalk.green(`  Draft done (${writeResult.check.words} words) → ${writeResult.outPath}\n`));
      } catch (err) {
        console.log(chalk.yellow(`  Skipped: ${err.message}\n`));
      }

      // 3. Pins
      console.log(chalk.bold('  Step 3/5: Pinterest Pins'));
      const { pinsForUnpinned } = require('./agents/pinner');
      const pinResults = await pinsForUnpinned();
      console.log(chalk.green(`  ${pinResults.length} posts got new pins\n`));

      // 4. Audit
      console.log(chalk.bold('  Step 4/5: SEO Audits'));
      const { audit } = require('./agents/auditor');
      try {
        const auditResults = await audit();
        console.log(chalk.green(`  ${auditResults.length} posts audited\n`));
      } catch (err) {
        console.log(chalk.yellow(`  Skipped: ${err.message}\n`));
      }

      // 5. Newsletter
      console.log(chalk.bold('  Step 5/5: Newsletter'));
      const { newsletter } = require('./agents/newsletter');
      const nlResult = await newsletter();
      console.log(chalk.green(`  Newsletter drafted → ${nlResult.outPath}\n`));

      console.log(chalk.bold.green('  Weekly run complete!\n'));

      // Show status
      program.commands.find(c => c.name() === 'status').action();
    } catch (err) {
      console.error(chalk.red(`\n  Error: ${err.message}\n`));
      process.exit(1);
    }
  });

// ── voice-check ──────────────────────────────────────
program
  .command('voice-check <file>')
  .description('Run voice validation on a markdown file')
  .option('--skip-llm', 'Skip LLM-based scoring (faster, rule-based only)')
  .action(async (file, opts) => {
    const { validateVoice } = require('./voice-validator');
    const fs = require('fs');
    const content = fs.readFileSync(file, 'utf8');
    console.log('  Running voice validation...');
    const result = await validateVoice(content, { skipLLM: opts.skipLlm });
    console.log(`\n  Voice Score: ${result.final_score}/100`);
    console.log(`  Verdict: ${result.final_verdict}`);
    if (result.rule_based.issues.length > 0) {
      console.log('\n  Issues:');
      for (const issue of result.rule_based.issues) {
        console.log(`    - [${issue.severity}] ${issue.type}: ${issue.word || issue.phrase || issue.pattern || ''}`);
      }
    }
    if (result.llm_based) {
      console.log(`\n  LLM Score Breakdown:`);
      console.log(`    Tone: ${result.llm_based.tone.score}/20`);
      console.log(`    Specificity: ${result.llm_based.specificity.score}/20`);
      console.log(`    Rhythm: ${result.llm_based.rhythm.score}/20`);
      console.log(`    Confidence: ${result.llm_based.editorial_confidence.score}/20`);
      console.log(`    Anti-patterns: ${result.llm_based.anti_pattern_avoidance.score}/20`);
      if (result.llm_based.suggested_rewrites?.length > 0) {
        console.log('\n  Suggested Rewrites:');
        for (const r of result.llm_based.suggested_rewrites) {
          console.log(`    Original: "${r.original}"`);
          console.log(`    Suggested: "${r.suggested}"`);
          console.log(`    Reason: ${r.reason}\n`);
        }
      }
    }
  });

// ── titles ───────────────────────────────────────────
program
  .command('titles <keyword>')
  .description('Generate SEO title options for a keyword')
  .action(async (keyword) => {
    const { generateTitleOptions } = require('./ai-service');
    console.log('  Generating title options...');
    const result = await generateTitleOptions(keyword, keyword);
    console.log('\n' + result);
  });

// ── meta ─────────────────────────────────────────────
program
  .command('meta <title>')
  .option('-k, --keyword <keyword>', 'Target keyword')
  .description('Generate meta description options')
  .action(async (title, opts) => {
    const { generateMetaDescriptions } = require('./ai-service');
    console.log('  Generating meta descriptions...');
    const result = await generateMetaDescriptions(title, opts.keyword || title);
    console.log('\n' + result);
  });

// ── outline ──────────────────────────────────────────
program
  .command('outline <title>')
  .option('-k, --keyword <keyword>', 'Target keyword')
  .option('-t, --type <type>', 'Content type', 'article')
  .description('Generate article outline')
  .action(async (title, opts) => {
    const { generateOutline } = require('./ai-service');
    console.log('  Generating outline...');
    const result = await generateOutline(title, opts.keyword || title, opts.type);
    console.log('\n' + result);
  });

// ── faq ──────────────────────────────────────────────
program
  .command('faq <title>')
  .option('-k, --keyword <keyword>', 'Target keyword')
  .description('Generate FAQ suggestions')
  .action(async (title, opts) => {
    const { generateFAQ } = require('./ai-service');
    console.log('  Generating FAQ suggestions...');
    const result = await generateFAQ(title, opts.keyword || title);
    console.log('\n' + result);
  });

// ── social ───────────────────────────────────────────
program
  .command('social <title>')
  .option('-p, --platform <platform>', 'Platform (instagram, tiktok)', 'instagram')
  .description('Generate social media captions')
  .action(async (title, opts) => {
    const { generateSocialCaptions } = require('./ai-service');
    console.log(`  Generating ${opts.platform} captions...`);
    const result = await generateSocialCaptions(title, '', opts.platform);
    console.log('\n' + result);
  });

// ── rewrite ──────────────────────────────────────────
program
  .command('rewrite <file>')
  .option('-t, --type <type>', 'Content type', 'article')
  .description('Rewrite content for stronger voice alignment')
  .action(async (file, opts) => {
    const { rewriteForVoice } = require('./ai-service');
    const fs = require('fs');
    const content = fs.readFileSync(file, 'utf8');
    console.log('  Rewriting for voice alignment...');
    const result = await rewriteForVoice(content, opts.type);
    const outPath = file.replace('.md', '-rewritten.md');
    fs.writeFileSync(outPath, result);
    console.log(`  Rewritten version saved to: ${outPath}`);
  });

// ── refresh ──────────────────────────────────────────
program
  .command('refresh <file>')
  .description('Generate content refresh suggestions')
  .action(async (file) => {
    const { generateRefreshSuggestions } = require('./ai-service');
    const fs = require('fs');
    const content = fs.readFileSync(file, 'utf8');
    const dateMatch = content.match(/date:\s*"?(\d{4}-\d{2}-\d{2})"?/);
    const titleMatch = content.match(/title:\s*"([^"]+)"/);
    console.log('  Generating refresh suggestions...');
    const result = await generateRefreshSuggestions(
      titleMatch?.[1] || 'Unknown',
      content,
      dateMatch?.[1] || 'Unknown'
    );
    console.log('\n' + result);
  });

// ── follow-up ────────────────────────────────────────
program
  .command('follow-up <title>')
  .option('-p, --pillar <pillar>', 'Pillar', 'travel')
  .option('-d, --destinations <destinations>', 'Comma-separated destinations', '')
  .description('Suggest follow-up articles')
  .action(async (title, opts) => {
    const { suggestFollowUps } = require('./ai-service');
    const db = require('./db');
    const existingPosts = db.prepare('SELECT title, pillar, url FROM existing_posts LIMIT 30').all();
    const destinations = opts.destinations ? opts.destinations.split(',') : [];
    console.log('  Generating follow-up suggestions...');
    const result = await suggestFollowUps(title, opts.pillar, destinations, existingPosts);
    console.log('\n' + result);
  });

// ── serve ────────────────────────────────────────────
program
  .command('serve')
  .description('Start the API server for interactive admin dashboards')
  .option('-p, --port <port>', 'Port to listen on', '3001')
  .action((opts) => {
    if (opts.port) process.env.AILEEN_API_PORT = opts.port;
    console.log(chalk.bold('\n  AILEEN API Server\n'));
    const { startServer } = require('./server');
    startServer();
  });

program.parse();
