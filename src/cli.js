#!/usr/bin/env node

const { Command } = require('commander');
const chalk = require('chalk');
const program = new Command();

program
  .name('evan')
  .description('EVAN OS Growth Engine — Marketing-first autonomous flywheel')
  .version('2.0.0');

// ── classify ─────────────────────────────────────────
program
  .command('classify')
  .description('Bulk classify all posts (10 buckets + 5 scores)')
  .action(async () => {
    console.log(chalk.bold('\n  Archive Reactivation — Classify\n'));
    try {
      const { classify } = require('./agents/archive');
      const result = await classify();
      console.log(chalk.green(`  ${result.classified}/${result.total} posts classified`));
      if (result.errors > 0) console.log(chalk.yellow(`  ${result.errors} errors`));
      console.log(`  Results: ${chalk.cyan(result.outPath)}\n`);
    } catch (err) {
      console.error(chalk.red(`  Error: ${err.message}\n`));
      process.exit(1);
    }
  });

// ── enrich ───────────────────────────────────────────
program
  .command('enrich')
  .description('Generate metaDescription, targetKeyword, FAQ for posts missing them')
  .action(async () => {
    console.log(chalk.bold('\n  SEO Enrichment\n'));
    try {
      const { enrich } = require('./agents/seo-agent');
      const result = await enrich();
      console.log(chalk.green(`  ${result.enriched}/${result.total} posts enriched\n`));
    } catch (err) {
      console.error(chalk.red(`  Error: ${err.message}\n`));
      process.exit(1);
    }
  });

// ── refresh-brief ────────────────────────────────────
program
  .command('refresh-brief <slug>')
  .description('Generate refresh instructions for a stale post')
  .action(async (slug) => {
    console.log(chalk.bold('\n  Refresh Brief Generator\n'));
    try {
      const { refreshBrief } = require('./agents/archive');
      const result = await refreshBrief(slug);
      console.log(chalk.green(`  Brief generated for "${result.title}"`));
      console.log(`  Saved: ${chalk.cyan(result.outPath)}\n`);
    } catch (err) {
      console.error(chalk.red(`  Error: ${err.message}\n`));
      process.exit(1);
    }
  });

// ── seo-fix ──────────────────────────────────────────
program
  .command('seo-fix <slug>')
  .description('Generate SEO improvements for a post')
  .action(async (slug) => {
    console.log(chalk.bold('\n  SEO Fix\n'));
    try {
      const { seoFix } = require('./agents/seo-agent');
      const result = await seoFix(slug);
      console.log(chalk.green(`  SEO analysis complete for "${result.title}"`));
      console.log(`  Title options: ${result.titleOptions?.length || 0}`);
      console.log(`  Issues found: ${result.issues?.length || 0}`);
      console.log(`  Saved: ${chalk.cyan(result.outPath)}\n`);
    } catch (err) {
      console.error(chalk.red(`  Error: ${err.message}\n`));
      process.exit(1);
    }
  });

// ── derivative ───────────────────────────────────────
program
  .command('derivative <slug>')
  .description('Generate derivative content brief from an existing post')
  .action(async (slug) => {
    console.log(chalk.bold('\n  Content Multiplication\n'));
    try {
      const { generateDerivative } = require('./agents/content-multiplication');
      const result = await generateDerivative(slug);
      console.log(chalk.green(`  ${result.derivativeCount} derivatives proposed for "${result.title}"`));
      console.log(`  Saved: ${chalk.cyan(result.outPath)}\n`);
    } catch (err) {
      console.error(chalk.red(`  Error: ${err.message}\n`));
      process.exit(1);
    }
  });

// ── affiliate-suggest ────────────────────────────────
program
  .command('affiliate-suggest <slug>')
  .description('Suggest affiliate products/tools for a post')
  .action(async (slug) => {
    console.log(chalk.bold('\n  Monetization Agent\n'));
    try {
      const { affiliateSuggest } = require('./agents/monetization-agent');
      const result = await affiliateSuggest(slug);
      console.log(chalk.green(`  ${(result.affiliateProducts || []).length} affiliate products suggested`));
      console.log(`  ${(result.ctaSuggestions || []).length} CTA suggestions`);
      console.log(`  Stack page viable: ${result.stackPageOpportunity?.viable ? 'Yes' : 'No'}`);
      console.log(`  Saved: ${chalk.cyan(result.outPath)}\n`);
    } catch (err) {
      console.error(chalk.red(`  Error: ${err.message}\n`));
      process.exit(1);
    }
  });

// ── stack-page ───────────────────────────────────────
program
  .command('stack-page <topic>')
  .description('Generate a "best tools for X" resource page draft')
  .action(async (topic) => {
    console.log(chalk.bold('\n  Stack Page Generator\n'));
    try {
      const { stackPage } = require('./agents/monetization-agent');
      const result = await stackPage(topic);
      console.log(chalk.green(`  "${result.title}" drafted with ${result.productCount} products`));
      console.log(`  Saved: ${chalk.cyan(result.outPath)}\n`);
    } catch (err) {
      console.error(chalk.red(`  Error: ${err.message}\n`));
      process.exit(1);
    }
  });

// ── social ───────────────────────────────────────────
program
  .command('social <slug>')
  .description('Generate social media copy for a post (all platforms)')
  .action(async (slug) => {
    console.log(chalk.bold('\n  Distribution — Social Copy\n'));
    try {
      const { generateSocialCopy } = require('./agents/distribution-agent');
      const result = await generateSocialCopy(slug);
      console.log(chalk.green(`  Social copy generated for "${result.title}"`));
      console.log(`  Platforms: ${result.platforms.join(', ')}`);
      console.log(`  Saved: ${chalk.cyan(result.outPath)}\n`);
    } catch (err) {
      console.error(chalk.red(`  Error: ${err.message}\n`));
      process.exit(1);
    }
  });

// ── pins (enhanced) ─────────────────────────────────
program
  .command('pins')
  .description('Generate Pinterest pins for posts')
  .option('--id <id>', 'Generate pins for a specific post')
  .option('--slug <slug>', 'Generate pins by slug (uses distribution agent)')
  .option('--type <type>', 'Source type: calendar or existing', 'calendar')
  .action(async (opts) => {
    console.log(chalk.bold('\n  Pinterest Pin Generator\n'));
    try {
      if (opts.slug) {
        const { generateSocialCopy } = require('./agents/distribution-agent');
        const result = await generateSocialCopy(opts.slug);
        console.log(chalk.green(`  Pinterest pins generated for "${result.title}"`));
        console.log(`  Saved: ${chalk.cyan(result.outPath)}\n`);
      } else {
        const { generatePins, pinsForUnpinned } = require('./agents/pinner');
        if (opts.id) {
          const result = await generatePins(opts.type, parseInt(opts.id));
          console.log(chalk.green(`  ${result.pinCount} pins generated`));
          console.log(`  Saved: ${chalk.cyan(result.outPath)}\n`);
        } else {
          const results = await pinsForUnpinned();
          if (results.length === 0) {
            console.log(chalk.yellow('  No posts without pins found.\n'));
          } else {
            for (const r of results) {
              console.log(chalk.green(`  ${r.pinCount} pins → ${r.outPath}`));
            }
            console.log('');
          }
        }
      }
    } catch (err) {
      console.error(chalk.red(`  Error: ${err.message}\n`));
      process.exit(1);
    }
  });

// ── newsletter ───────────────────────────────────────
program
  .command('newsletter')
  .description('Draft this week\'s EVAN Edit newsletter')
  .action(async () => {
    console.log(chalk.bold('\n  Newsletter — The EVAN Edit\n'));
    try {
      const { generateNewsletterCopy } = require('./agents/distribution-agent');
      const result = await generateNewsletterCopy();
      console.log(chalk.green(`  Newsletter drafted`));
      console.log(`  Subject: ${result.subject}`);
      console.log(`  Saved: ${chalk.cyan(result.outPath)}\n`);
    } catch (err) {
      console.error(chalk.red(`  Error: ${err.message}\n`));
      process.exit(1);
    }
  });

// ── voice-check ─────────────────────────────────────
program
  .command('voice-check <file>')
  .description('Run voice validation on a markdown file')
  .option('--skip-llm', 'Skip LLM-based scoring (faster, rule-based only)')
  .action(async (file, opts) => {
    console.log(chalk.bold('\n  Voice Guardian\n'));
    try {
      const { voiceCheck } = require('./agents/voice-guardian');
      const result = await voiceCheck(file, { skipLLM: opts.skipLlm });
      console.log(`  Voice Score: ${result.final_score}/100`);
      console.log(`  Verdict: ${result.final_verdict}`);
      if (result.rule_based?.issues?.length > 0) {
        console.log('\n  Issues:');
        for (const issue of result.rule_based.issues) {
          console.log(`    - [${issue.severity}] ${issue.type}: ${issue.word || issue.phrase || issue.pattern || ''}`);
        }
      }
      console.log(`\n  Report: ${chalk.cyan(result.outPath)}\n`);
    } catch (err) {
      console.error(chalk.red(`  Error: ${err.message}\n`));
      process.exit(1);
    }
  });

// ── plan ─────────────────────────────────────────────
program
  .command('plan')
  .description('Generate weekly content plan from opportunities')
  .action(async () => {
    console.log(chalk.bold('\n  EVAN OS — Weekly Plan\n'));
    try {
      const { generatePlan } = require('./agents/performance-agent');
      const result = await generatePlan();
      console.log(chalk.green(`  Plan generated`));
      console.log(`\n  Top actions:`);
      (result.topActions || []).forEach((a, i) => console.log(`  ${i+1}. ${a}`));
      console.log(`\n  Stats: ${result.stats.total} posts | ${result.stats.classified} classified | ${result.stats.needsRefresh} need refresh`);
      console.log(`  Saved: ${chalk.cyan(result.outPath)}\n`);
    } catch (err) {
      console.error(chalk.red(`  Error: ${err.message}\n`));
      process.exit(1);
    }
  });

// ── status ──────────────────────────────────────────
program
  .command('status')
  .description('Show the EVAN OS dashboard')
  .action(() => {
    try {
      const { getSystemStatus } = require('./agents/orchestrator');
      const status = getSystemStatus();

      console.log('');
      console.log(chalk.bold('  EVAN OS — System Status'));
      console.log(chalk.dim('  ' + '\u2500'.repeat(45)));
      console.log('');
      console.log(chalk.bold('  Content'));
      console.log(`  \u251C\u2500 Total posts:     ${status.total}`);
      console.log(`  \u251C\u2500 Classified:      ${status.classified}`);
      console.log(`  \u251C\u2500 Needs refresh:   ${status.needsRefresh}`);
      console.log(`  \u251C\u2500 Unmonetized:     ${status.unmonetized}`);
      console.log(`  \u251C\u2500 Undistributed:   ${status.undistributed}`);
      console.log(`  \u251C\u2500 Missing meta:    ${status.missingMeta}`);
      console.log(`  \u2514\u2500 Missing keyword: ${status.missingKeyword}`);
      console.log('');

      if (status.recommendations.length > 0) {
        console.log(chalk.bold('  Recommended Actions'));
        for (const rec of status.recommendations) {
          console.log(`  \u251C\u2500 [${rec.priority.toUpperCase()}] ${rec.action}`);
          console.log(`  \u2502  Command: ${chalk.cyan(rec.command)}`);
        }
        console.log('');
      }

      // Also show DB-based stats if available
      try {
        const db = require('./db');
        const planned = db.prepare("SELECT COUNT(*) as c FROM content_calendar WHERE status = 'planned'").get().c;
        const drafted = db.prepare("SELECT COUNT(*) as c FROM content_calendar WHERE status = 'drafted'").get().c;
        const totalPins = db.prepare("SELECT COUNT(*) as c FROM pins").get().c;
        const pendingTasks = db.prepare("SELECT COUNT(*) as c FROM agent_tasks WHERE status = 'pending'").get().c;
        const pendingSuggestions = db.prepare("SELECT COUNT(*) as c FROM suggestions WHERE status = 'pending'").get().c;

        console.log(chalk.bold('  Pipeline'));
        console.log(`  \u251C\u2500 Planned:           ${planned}`);
        console.log(`  \u251C\u2500 Drafted:           ${drafted}`);
        console.log(`  \u251C\u2500 Total pins:        ${totalPins}`);
        console.log(`  \u251C\u2500 Pending tasks:     ${pendingTasks}`);
        console.log(`  \u2514\u2500 Pending suggestions: ${pendingSuggestions}`);
        console.log('');
      } catch (e) {
        // DB not available, skip
      }
    } catch (err) {
      console.error(chalk.red(`  Error: ${err.message}\n`));
      process.exit(1);
    }
  });

// ── titles ──────────────────────────────────────────
program
  .command('titles <keyword>')
  .description('Generate SEO title options for a keyword')
  .action(async (keyword) => {
    const { generateTitleOptions } = require('./ai-service');
    console.log('  Generating title options...');
    const result = await generateTitleOptions(keyword, keyword);
    console.log('\n' + result);
  });

// ── meta ────────────────────────────────────────────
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

// ── outline ─────────────────────────────────────────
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

// ── faq ─────────────────────────────────────────────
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

// ── rewrite ─────────────────────────────────────────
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

// ── refresh ─────────────────────────────────────────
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

// ── deploy ──────────────────────────────────────────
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
      if (result.draft) console.log(chalk.yellow('  Status: draft'));
      console.log(chalk.dim('\n  Next step: Run "evan publish" to build and deploy.\n'));
    } catch (err) {
      console.error(chalk.red(`  Error: ${err.message}\n`));
      process.exit(1);
    }
  });

// ── publish ─────────────────────────────────────────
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

// ── import-astro ────────────────────────────────────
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

// ── seed-keywords ───────────────────────────────────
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

      console.log(chalk.green(`  ${count} keywords loaded`));
      console.log(chalk.dim('  Next step: Run "evan plan" to generate a content plan.\n'));
    } catch (err) {
      console.error(chalk.red(`  Error: ${err.message}\n`));
      process.exit(1);
    }
  });

// ── serve ───────────────────────────────────────────
program
  .command('serve')
  .description('Start the EVAN OS API server')
  .option('-p, --port <port>', 'Port to listen on', '3001')
  .action((opts) => {
    if (opts.port) process.env.AILEEN_API_PORT = opts.port;
    console.log(chalk.bold('\n  EVAN OS API Server\n'));
    const { startServer } = require('./server');
    startServer();
  });

program.parse();
