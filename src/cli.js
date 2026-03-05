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

program.parse();
