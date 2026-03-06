const fs = require('fs');
const path = require('path');
const { generate } = require('./claude');

// Load voice rules
const VOICE_RULES = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', 'voice-rules.json'), 'utf8')
);

/**
 * Layer 1: Rule-based voice check (fast, no API call)
 */
function ruleBasedCheck(content, contentType = 'article') {
  const lower = content.toLowerCase();
  const issues = [];
  let score = 100;

  // Blocklist word check
  for (const word of VOICE_RULES.blocklist.words) {
    const regex = new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi');
    const matches = lower.match(regex);
    if (matches) {
      issues.push({ type: 'blocklist_word', word, count: matches.length, severity: 'high' });
      score += VOICE_RULES.scoring.weights.blocklist_violation * matches.length;
    }
  }

  // Blocklist phrase check
  for (const phrase of VOICE_RULES.blocklist.phrases) {
    if (lower.includes(phrase.toLowerCase())) {
      issues.push({ type: 'blocklist_phrase', phrase, severity: 'high' });
      score += VOICE_RULES.scoring.weights.blocklist_violation;
    }
  }

  // Pattern check
  for (const pattern of VOICE_RULES.blocklist.patterns) {
    try {
      const regex = new RegExp(pattern, 'gim');
      const matches = content.match(regex);
      if (matches) {
        issues.push({ type: 'pattern_violation', pattern, matches: matches.slice(0, 3), severity: 'medium' });
        score += VOICE_RULES.scoring.weights.pattern_violation * matches.length;
      }
    } catch (e) {
      // Skip invalid regex
    }
  }

  // Exclamation mark check
  const channelConfig = VOICE_RULES.channel_variants['blog'] || {};
  const maxExcl = channelConfig.max_exclamation_marks ?? 0;
  const exclCount = (content.match(/!/g) || []).length;
  if (exclCount > maxExcl) {
    issues.push({ type: 'exclamation_excess', count: exclCount, max: maxExcl, severity: 'low' });
    score -= 5 * (exclCount - maxExcl);
  }

  // Hedging language check
  const hedges = ['i think', 'maybe', 'possibly', 'sort of', 'kind of like', 'you might want to', 'perhaps', 'arguably'];
  for (const hedge of hedges) {
    if (lower.includes(hedge)) {
      issues.push({ type: 'hedging', phrase: hedge, severity: 'medium' });
      score -= 5;
    }
  }

  // Sentence rhythm check
  const sentences = content.replace(/\n/g, ' ').split(/[.!?]+/).filter(s => s.trim().length > 0);
  if (sentences.length > 5) {
    const lengths = sentences.map(s => s.trim().split(/\s+/).length);
    const avg = lengths.reduce((a, b) => a + b, 0) / lengths.length;
    const variance = lengths.reduce((a, b) => a + Math.pow(b - avg, 2), 0) / lengths.length;
    const stdDev = Math.sqrt(variance);
    if (stdDev > 3) {
      score += VOICE_RULES.scoring.weights.sentence_rhythm_balanced;
    } else {
      issues.push({ type: 'rhythm_flat', stdDev: stdDev.toFixed(1), severity: 'low' });
    }
  }

  // Paragraph length check
  const paragraphs = content.split(/\n\n+/).filter(p => p.trim().length > 0 && !p.trim().startsWith('#') && !p.trim().startsWith('---'));
  const longParagraphs = paragraphs.filter(p => p.split(/[.!?]+/).filter(s => s.trim()).length > 5);
  if (longParagraphs.length > 0) {
    issues.push({ type: 'long_paragraphs', count: longParagraphs.length, severity: 'low' });
    score -= 3 * longParagraphs.length;
  }

  // Preferred vocabulary bonus
  let preferredCount = 0;
  for (const word of VOICE_RULES.preferred.vocabulary) {
    if (lower.includes(word)) preferredCount++;
  }
  score += Math.min(preferredCount * VOICE_RULES.scoring.weights.preferred_vocabulary_used, 20);

  // Preferred construction bonus
  const constructionPatterns = [
    /the kind of \w+ that/gi,
    /worth (?:the |)\w+ing/gi,
    /the ones (?:I |we )(?:go|come|keep) back to/gi,
    /earns? (?:its|their) place/gi,
    /no fluff,? no filler/gi
  ];
  for (const p of constructionPatterns) {
    if (p.test(content)) {
      score += VOICE_RULES.scoring.weights.preferred_construction_used;
    }
  }

  // Clamp score
  score = Math.max(0, Math.min(100, score));

  const verdict = score >= VOICE_RULES.scoring.thresholds.publish_ready ? 'publish_ready' :
                  score >= VOICE_RULES.scoring.thresholds.needs_editing ? 'needs_editing' :
                  'rewrite_required';

  return { score, verdict, issues, layer: 'rule_based' };
}

/**
 * Layer 2: LLM-based voice scoring (deeper, costs one API call)
 */
async function llmVoiceScore(content, contentType = 'article') {
  const voiceProfile = fs.readFileSync(path.join(__dirname, '..', 'voice-profile.md'), 'utf8');

  const systemPrompt = `You are a voice consistency evaluator for AILEEN Magazine.

Given the VOICE PROFILE below and the DRAFT CONTENT, score the draft on these dimensions (each 0-20, total 0-100):

1. TONE (0-20): Does it sound like Aileen? Confident but not loud, warm but not gushing, authoritative but not preachy?
2. SPECIFICITY (0-20): Does it name specific dishes, rooms, pieces, places? Or is it vague and generic?
3. RHYTHM (0-20): Is there a mix of short declarative sentences and longer flowing ones? Or is every sentence the same length?
4. EDITORIAL_CONFIDENCE (0-20): Does it state opinions as facts? Or does it hedge with "I think" / "you might like"?
5. ANTI_PATTERN_AVOIDANCE (0-20): Does it avoid sounding like a generic SEO blog, an influencer, or a content farm?

VOICE PROFILE:
${voiceProfile}

Return ONLY a valid JSON object (no markdown, no explanation):
{
  "tone": { "score": N, "notes": "..." },
  "specificity": { "score": N, "notes": "..." },
  "rhythm": { "score": N, "notes": "..." },
  "editorial_confidence": { "score": N, "notes": "..." },
  "anti_pattern_avoidance": { "score": N, "notes": "..." },
  "total": N,
  "verdict": "publish_ready | needs_editing | rewrite_required",
  "top_issues": ["...", "..."],
  "suggested_rewrites": [
    { "original": "...", "suggested": "...", "reason": "..." }
  ]
}`;

  const userPrompt = `Score this ${contentType} draft for voice alignment:\n\n${content.slice(0, 6000)}`;

  try {
    const result = await generate(systemPrompt, userPrompt, { maxTokens: 2048 });
    // Parse JSON from response
    const jsonMatch = result.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      parsed.layer = 'llm_based';
      return parsed;
    }
  } catch (e) {
    // If LLM scoring fails, return null — caller can fall back to rule-based only
  }
  return null;
}

/**
 * Full voice validation: Layer 1 + optional Layer 2
 */
async function validateVoice(content, { contentType = 'article', skipLLM = false } = {}) {
  const ruleCheck = ruleBasedCheck(content, contentType);

  if (skipLLM || ruleCheck.score < 50) {
    // If rule-based score is very low, don't waste an API call
    return {
      rule_based: ruleCheck,
      llm_based: null,
      final_score: ruleCheck.score,
      final_verdict: ruleCheck.verdict
    };
  }

  const llmCheck = await llmVoiceScore(content, contentType);

  if (llmCheck) {
    // Average the two scores, weighted toward LLM
    const finalScore = Math.round(ruleCheck.score * 0.3 + llmCheck.total * 0.7);
    const verdict = finalScore >= 75 ? 'publish_ready' :
                    finalScore >= 50 ? 'needs_editing' :
                    'rewrite_required';
    return {
      rule_based: ruleCheck,
      llm_based: llmCheck,
      final_score: finalScore,
      final_verdict: verdict
    };
  }

  return {
    rule_based: ruleCheck,
    llm_based: null,
    final_score: ruleCheck.score,
    final_verdict: ruleCheck.verdict
  };
}

module.exports = { ruleBasedCheck, llmVoiceScore, validateVoice, VOICE_RULES };
