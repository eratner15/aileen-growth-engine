const Anthropic = require('@anthropic-ai/sdk').default;
const config = require('./config');

let client;
function getClient() {
  if (!client) {
    if (!config.anthropicApiKey) {
      throw new Error(
        'Missing ANTHROPIC_API_KEY. Add it to your .env file:\n\n' +
        '  echo "ANTHROPIC_API_KEY=sk-ant-your-key-here" > .env\n\n' +
        'Get your key at: https://console.anthropic.com/settings/keys'
      );
    }
    client = new Anthropic({ apiKey: config.anthropicApiKey });
  }
  return client;
}

async function generate(systemPrompt, userMessage, options = {}) {
  const api = getClient(); // fail fast if no API key
  const maxRetries = 3;
  let lastError;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const response = await api.messages.create({
        model: options.model || config.model,
        max_tokens: options.maxTokens || config.maxTokens,
        system: systemPrompt,
        messages: [{ role: 'user', content: userMessage }],
      });

      const text = response.content
        .filter(block => block.type === 'text')
        .map(block => block.text)
        .join('\n');

      return text;
    } catch (err) {
      lastError = err;
      if (attempt < maxRetries) {
        const wait = Math.pow(2, attempt) * 1000;
        console.log(`  API call failed (attempt ${attempt}/${maxRetries}), retrying in ${wait / 1000}s...`);
        await new Promise(r => setTimeout(r, wait));
      }
    }
  }

  throw new Error(`Claude API failed after ${maxRetries} attempts: ${lastError.message}`);
}

module.exports = { generate };
