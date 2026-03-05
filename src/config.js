require('dotenv').config();

module.exports = {
  anthropicApiKey: process.env.ANTHROPIC_API_KEY,
  wpSiteUrl: process.env.WP_SITE_URL || '',
  wpUsername: process.env.WP_USERNAME || '',
  wpAppPassword: process.env.WP_APP_PASSWORD || '',
  dbPath: './db/aileen.db',
  outputDir: './output',
  model: 'claude-sonnet-4-5-20250929',
  maxTokens: 4096,
};
