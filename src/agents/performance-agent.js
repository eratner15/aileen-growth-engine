// performanceAgentService
// CLI: evan plan (enhanced)
const fs = require('fs');
const path = require('path');
const { generate } = require('../claude');
const { getAllPosts } = require('./archive');

async function generatePlan() {
  const posts = getAllPosts();

  // Gather intelligence
  const classified = posts.filter(p => p.frontmatter.status === 'classified' || p.frontmatter.evergreenScore > 0);
  const unclassified = posts.filter(p => !p.frontmatter.evergreenScore);
  const highEvergreen = posts.filter(p => (p.frontmatter.evergreenScore || 0) >= 70)
    .sort((a, b) => (b.frontmatter.evergreenScore || 0) - (a.frontmatter.evergreenScore || 0));
  const needsRefresh = posts.filter(p => p.frontmatter.refreshPriority === 'high' || p.frontmatter.refreshPriority === 'medium');
  const unmonetized = posts.filter(p => p.frontmatter.monetizationPotential === 'high' && !(p.frontmatter.products || []).length);
  const undistributed = posts.filter(p => !p.frontmatter.pinsGenerated && (p.frontmatter.evergreenScore || 0) > 50);
  const derivativeCandidates = posts.filter(p => (p.frontmatter.derivativeScore || 0) >= 70);

  const pillarCounts = {};
  posts.forEach(p => { pillarCounts[p.pillar] = (pillarCounts[p.pillar] || 0) + 1; });

  const system = `You are the EVAN OS orchestrator. Generate a prioritized weekly action plan. Focus on marketing-first: refresh and redistribute existing content before creating new. Return ONLY valid JSON:
{
  "weeklyPriorities": [
    {"action": "action description", "type": "refresh|distribute|monetize|derivative|create|classify", "target": "post slug or topic", "reason": "why this is priority", "estimatedImpact": "high|medium|low"}
  ],
  "topActions": ["action 1", "action 2", "action 3"],
  "refreshQueue": [{"slug": "slug", "reason": "why"}],
  "distributionQueue": [{"slug": "slug", "channels": ["pinterest", "newsletter"]}],
  "monetizationGaps": [{"slug": "slug", "opportunity": "what"}],
  "derivativeOpportunities": [{"sourceSlug": "slug", "idea": "what"}],
  "weekSummary": "one paragraph summary of recommended focus"
}`;

  const user = `Current state:
- Total posts: ${posts.length}
- Classified: ${classified.length}
- Unclassified: ${unclassified.length}
- High evergreen (70+): ${highEvergreen.length}
- Needs refresh: ${needsRefresh.length}
- High monetization potential but unmonetized: ${unmonetized.length}
- Undistributed (no pins, evergreen 50+): ${undistributed.length}
- Derivative candidates (70+): ${derivativeCandidates.length}
- Pillar distribution: ${JSON.stringify(pillarCounts)}

Top evergreen posts:
${highEvergreen.slice(0, 10).map(p => `- "${p.frontmatter.title}" (${p.pillar}) evergreen=${p.frontmatter.evergreenScore} monetization=${p.frontmatter.monetizationScore}`).join('\n')}

Needs refresh:
${needsRefresh.slice(0, 5).map(p => `- "${p.frontmatter.title}" priority=${p.frontmatter.refreshPriority}`).join('\n')}

Unmonetized high-potential:
${unmonetized.slice(0, 5).map(p => `- "${p.frontmatter.title}" potential=${p.frontmatter.monetizationPotential}`).join('\n')}`;

  const response = await generate(system, user, { maxTokens: 4096 });
  const jsonMatch = response.match(/\{[\s\S]*\}/);
  if (!jsonMatch) throw new Error('No JSON');
  const result = JSON.parse(jsonMatch[0]);

  // Save plan
  const outputDir = path.join(__dirname, '..', '..', 'output', 'plans');
  fs.mkdirSync(outputDir, { recursive: true });

  let md = `# EVAN OS Weekly Plan — ${new Date().toISOString().split('T')[0]}\n\n`;
  md += `## Summary\n${result.weekSummary}\n\n`;
  md += `## Top 3 Actions This Week\n`;
  (result.topActions || []).forEach((a, i) => { md += `${i + 1}. ${a}\n`; });
  md += `\n## Full Priority Queue\n`;
  (result.weeklyPriorities || []).forEach((p, i) => {
    md += `${i + 1}. **[${p.type.toUpperCase()}]** ${p.action} — *${p.reason}* (impact: ${p.estimatedImpact})\n`;
  });
  md += `\n## Stats\n- Total: ${posts.length} | Classified: ${classified.length} | Refresh: ${needsRefresh.length} | Unmonetized: ${unmonetized.length}\n`;

  const outPath = path.join(outputDir, `plan-${new Date().toISOString().split('T')[0]}.md`);
  fs.writeFileSync(outPath, md);

  return { ...result, outPath, stats: { total: posts.length, classified: classified.length, needsRefresh: needsRefresh.length, unmonetized: unmonetized.length } };
}

module.exports = { generatePlan };
