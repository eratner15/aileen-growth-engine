// voiceGuardianService — wraps existing voice-validator with EVAN branding
const fs = require('fs');
const path = require('path');
const { validateVoice } = require('../voice-validator');

async function voiceCheck(filePath, options = {}) {
  const content = fs.readFileSync(filePath, 'utf8');
  const result = await validateVoice(content, { skipLLM: options.skipLLM });

  // Save report
  const slug = path.basename(filePath, '.md');
  const outputDir = path.join(__dirname, '..', '..', 'output', 'voice');
  fs.mkdirSync(outputDir, { recursive: true });

  let md = `# Voice Check: ${slug}\n\n`;
  md += `**Score:** ${result.final_score}/100\n`;
  md += `**Verdict:** ${result.final_verdict}\n\n`;

  if (result.rule_based.issues.length > 0) {
    md += `## Issues Found\n`;
    for (const issue of result.rule_based.issues) {
      md += `- [${issue.severity}] ${issue.type}: ${issue.word || issue.phrase || issue.pattern || ''}\n`;
    }
    md += '\n';
  }

  if (result.llm_based) {
    md += `## LLM Analysis\n`;
    md += `| Dimension | Score |\n|---|---|\n`;
    md += `| Tone | ${result.llm_based.tone.score}/20 |\n`;
    md += `| Specificity | ${result.llm_based.specificity.score}/20 |\n`;
    md += `| Rhythm | ${result.llm_based.rhythm.score}/20 |\n`;
    md += `| Confidence | ${result.llm_based.editorial_confidence.score}/20 |\n`;
    md += `| Anti-patterns | ${result.llm_based.anti_pattern_avoidance.score}/20 |\n\n`;

    if (result.llm_based.suggested_rewrites?.length > 0) {
      md += `## Suggested Rewrites\n`;
      for (const r of result.llm_based.suggested_rewrites) {
        md += `**Original:** ${r.original}\n**Suggested:** ${r.suggested}\n**Reason:** ${r.reason}\n\n`;
      }
    }
  }

  const outPath = path.join(outputDir, `${slug}-voice.md`);
  fs.writeFileSync(outPath, md);

  return { ...result, outPath };
}

module.exports = { voiceCheck };
