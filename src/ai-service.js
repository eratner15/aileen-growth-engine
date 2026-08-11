const fs = require('fs');
const path = require('path');
const { generate } = require('./claude');

// Load voice assets
const VOICE_PROFILE = fs.readFileSync(path.join(__dirname, '..', 'voice-profile.md'), 'utf8');

let VOICE_RULES;
try {
  VOICE_RULES = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'voice-rules.json'), 'utf8'));
} catch (e) {
  VOICE_RULES = { blocklist: { words: [], phrases: [] } };
}

function loadPromptTemplate(category, name) {
  const templatePath = path.join(__dirname, '..', 'prompts', category, `${name}.txt`);
  if (fs.existsSync(templatePath)) {
    return fs.readFileSync(templatePath, 'utf8');
  }
  return '';
}

function getBaseVoicePrompt() {
  const basePath = path.join(__dirname, '..', 'prompts', 'base-voice.txt');
  if (fs.existsSync(basePath)) {
    return fs.readFileSync(basePath, 'utf8');
  }
  return VOICE_PROFILE;
}

function getMonetizationDirective() {
  const monetizationPath = path.join(__dirname, '..', 'prompts', 'base-monetization.txt');
  if (fs.existsSync(monetizationPath)) {
    return fs.readFileSync(monetizationPath, 'utf8');
  }
  return '';
}

function buildSystemPrompt(contentType, extras = {}) {
  const baseVoice = getBaseVoicePrompt();
  const typeTemplate = loadPromptTemplate('blog', contentType) ||
                       loadPromptTemplate('editorial', contentType) || '';
  const monetization = getMonetizationDirective();

  let prompt = baseVoice + '\n\n';
  if (typeTemplate) prompt += typeTemplate + '\n\n';
  if (monetization) prompt += monetization + '\n\n';

  prompt += `\nNEVER USE THESE WORDS: ${VOICE_RULES.blocklist.words.join(', ')}\n`;
  prompt += `\nNEVER USE THESE PHRASES: ${VOICE_RULES.blocklist.phrases.join(', ')}\n`;

  if (extras.seo) prompt += `\nSEO REQUIREMENTS:\n${extras.seo}\n`;
  if (extras.internalLinks) prompt += `\nINTERNAL LINKING:\n${extras.internalLinks}\n`;

  return prompt;
}

async function generateBrief(keyword, pillar, contentType) {
  const system = buildSystemPrompt('brief-generator');
  const user = `Generate a publishing brief for:\nKeyword: ${keyword}\nPillar: ${pillar}\nContent type: ${contentType}\n\nReturn a JSON brief with: title, targetKeyword, secondaryKeywords, contentType, pillar, destinations, estimatedWordCount, outline, internalLinks, monetizationOpportunities, faqSuggestions, brief`;
  return await generate(system, user, { maxTokens: 2048 });
}

async function generateTitleOptions(keyword, topic) {
  const system = getBaseVoicePrompt() + '\n\nGenerate 5 SEO-optimized title options. Each must:\n- Include the target keyword naturally\n- Be under 60 characters\n- Sound like Aileen, not generic SEO\n- Mix direct and creative approaches';
  const user = `Generate 5 title options for:\nKeyword: ${keyword}\nTopic: ${topic}`;
  return await generate(system, user, { maxTokens: 1024 });
}

async function generateMetaDescriptions(title, keyword) {
  const template = loadPromptTemplate('seo', 'meta-description');
  const system = getBaseVoicePrompt() + '\n\n' + template;
  const user = `Generate 3 meta description options for:\nTitle: ${title}\nKeyword: ${keyword}`;
  return await generate(system, user, { maxTokens: 1024 });
}

async function generateOutline(title, keyword, contentType) {
  const system = buildSystemPrompt(contentType);
  const user = `Generate a detailed outline for:\nTitle: ${title}\nKeyword: ${keyword}\nContent type: ${contentType}\n\nInclude H2/H3 headings, estimated word count per section, notes on what each section should cover.`;
  return await generate(system, user, { maxTokens: 2048 });
}

async function generateFAQ(title, keyword, contentBody) {
  const system = getBaseVoicePrompt() + '\n\nGenerate 5 FAQ questions and answers. Target featured snippet opportunities. Answers: concise (2-3 sentences), authoritative, Aileen\'s voice.';
  const user = `Generate FAQ for:\nTitle: ${title}\nKeyword: ${keyword}\nContent preview: ${(contentBody || '').slice(0, 2000)}`;
  return await generate(system, user, { maxTokens: 2048 });
}

async function suggestInternalLinks(postTitle, postPillar, existingPosts) {
  const system = getBaseVoicePrompt() + '\n\nSuggest internal links from existing content. For each, explain why the link makes sense contextually.';
  const postList = existingPosts.map(p => `- ${p.title} (${p.pillar}) [${p.url}]`).join('\n');
  const user = `Suggest 3-5 internal links for:\nPost: ${postTitle}\nPillar: ${postPillar}\n\nAvailable posts:\n${postList}`;
  return await generate(system, user, { maxTokens: 1024 });
}

async function suggestDestinations(postTitle, postBody) {
  const system = 'Analyze this content and suggest destination tags and category assignments. Return JSON: { destinations: [...], pillar: "...", contentType: "..." }';
  const user = `Title: ${postTitle}\nContent: ${(postBody || '').slice(0, 2000)}`;
  return await generate(system, user, { maxTokens: 512 });
}

async function generateNewsletterCTAs(postTitle, postExcerpt) {
  const template = loadPromptTemplate('newsletter', 'weekly-edit');
  const system = getBaseVoicePrompt() + '\n\n' + template + '\n\nGenerate 3 newsletter CTA variants for this post. Each: subject line, preview text, 2-3 sentence summary.';
  const user = `Generate newsletter CTAs for:\nPost: ${postTitle}\nExcerpt: ${postExcerpt}`;
  return await generate(system, user, { maxTokens: 1024 });
}

async function generateSocialCaptions(postTitle, postExcerpt, platform) {
  const template = loadPromptTemplate('social', platform === 'tiktok' ? 'tiktok-caption' : 'instagram-caption');
  const system = getBaseVoicePrompt() + '\n\n' + (template || `Generate a ${platform} caption.`);
  const user = `Generate 3 ${platform} caption options for:\nPost: ${postTitle}\nExcerpt: ${postExcerpt}`;
  return await generate(system, user, { maxTokens: 1024 });
}

async function generatePinCopy(postTitle, postKeyword, postExcerpt) {
  const template = loadPromptTemplate('social', 'pinterest-pin');
  const system = getBaseVoicePrompt() + '\n\n' + (template || 'Generate Pinterest pin copy.');
  const user = `Generate 8 Pinterest pin variations for:\nTitle: ${postTitle}\nKeyword: ${postKeyword}\nExcerpt: ${postExcerpt}\n\nFor each: title (max 100 chars), description (200-400 chars), text overlay (2-4 words), board.`;
  return await generate(system, user, { maxTokens: 2048 });
}

async function suggestFollowUps(postTitle, postPillar, postDestinations, existingPosts) {
  const system = getBaseVoicePrompt() + '\n\nSuggest 3-5 follow-up articles that strengthen the cluster. Consider missing destination/topic coverage.';
  const titles = existingPosts.map(p => `- ${p.title} (${p.pillar})`).join('\n');
  const user = `Suggest follow-up content for:\nPost: ${postTitle}\nPillar: ${postPillar}\nDestinations: ${(postDestinations || []).join(', ')}\n\nExisting:\n${titles}`;
  return await generate(system, user, { maxTokens: 1024 });
}

async function rewriteForVoice(textBlock, contentType) {
  const system = buildSystemPrompt(contentType || 'article') + '\n\nRewrite the following text to better match Aileen\'s voice. Keep the same information, improve tone, rhythm, specificity. Return only the rewritten text.';
  return await generate(system, textBlock, { maxTokens: 2048 });
}

async function generateCommerceBlurb(productName, productType, context) {
  const system = getBaseVoicePrompt() + '\n\nWrite a short editorial commerce blurb (2-3 sentences). Magazine recommendation, not sales pitch.';
  const user = `Write a commerce blurb for:\nName: ${productName}\nType: ${productType}\nContext: ${context}`;
  return await generate(system, user, { maxTokens: 512 });
}

async function generateTopPicks(items, category) {
  const system = getBaseVoicePrompt() + '\n\nGenerate a "Top Picks" summary box. Brief, editorial, each pick gets one confident sentence. Numbered list with bolded names.';
  const user = `Generate Top Picks for ${category}:\n${items.map(i => `- ${i}`).join('\n')}`;
  return await generate(system, user, { maxTokens: 1024 });
}

async function generateRefreshSuggestions(postTitle, postBody, postDate) {
  const template = loadPromptTemplate('editorial', 'refresh-suggestions');
  const system = getBaseVoicePrompt() + '\n\n' + (template || 'Generate content refresh suggestions.');
  const user = `Generate refresh suggestions for:\nTitle: ${postTitle}\nPublished: ${postDate}\nContent preview: ${(postBody || '').slice(0, 3000)}`;
  return await generate(system, user, { maxTokens: 2048 });
}

module.exports = {
  buildSystemPrompt,
  generateBrief,
  generateTitleOptions,
  generateMetaDescriptions,
  generateOutline,
  generateFAQ,
  suggestInternalLinks,
  suggestDestinations,
  generateNewsletterCTAs,
  generateSocialCaptions,
  generatePinCopy,
  suggestFollowUps,
  rewriteForVoice,
  generateCommerceBlurb,
  generateTopPicks,
  generateRefreshSuggestions,
  VOICE_RULES,
};
