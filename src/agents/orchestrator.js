// orchestratorService — coordinates workflow, routes tasks
const fs = require('fs');
const path = require('path');
const { getAllPosts } = require('./archive');

function getSystemStatus() {
  const posts = getAllPosts();

  const classified = posts.filter(p => p.frontmatter.evergreenScore > 0).length;
  const needsRefresh = posts.filter(p => p.frontmatter.refreshPriority === 'high' || p.frontmatter.refreshPriority === 'medium').length;
  const unmonetized = posts.filter(p => p.frontmatter.monetizationPotential === 'high' && !(p.frontmatter.products || []).length).length;
  const undistributed = posts.filter(p => !p.frontmatter.pinsGenerated && (p.frontmatter.evergreenScore || 0) > 50).length;
  const missingMeta = posts.filter(p => !p.frontmatter.metaDescription).length;
  const missingKeyword = posts.filter(p => !p.frontmatter.targetKeyword).length;

  // Determine top recommendations
  const recommendations = [];

  if (classified < posts.length) {
    recommendations.push({
      action: `Classify ${posts.length - classified} unclassified posts`,
      command: 'evan classify',
      priority: 'high',
      reason: 'Classification is the foundation for all other engines',
    });
  }

  if (missingMeta > 10) {
    recommendations.push({
      action: `Enrich ${missingMeta} posts missing meta descriptions`,
      command: 'evan enrich',
      priority: 'high',
      reason: 'Meta descriptions directly impact CTR from search',
    });
  }

  if (needsRefresh > 0) {
    recommendations.push({
      action: `Refresh ${needsRefresh} high-priority posts`,
      command: 'evan refresh-brief <slug>',
      priority: 'medium',
      reason: 'Refreshed content ranks better and stays relevant',
    });
  }

  if (undistributed > 0) {
    recommendations.push({
      action: `Generate distribution assets for ${undistributed} undistributed posts`,
      command: 'evan social <slug>',
      priority: 'medium',
      reason: 'Every post should have Pinterest pins and social copy',
    });
  }

  if (unmonetized > 0) {
    recommendations.push({
      action: `Add monetization to ${unmonetized} high-potential posts`,
      command: 'evan affiliate-suggest <slug>',
      priority: 'medium',
      reason: 'Revenue opportunities are being missed',
    });
  }

  return {
    total: posts.length,
    classified,
    needsRefresh,
    unmonetized,
    undistributed,
    missingMeta,
    missingKeyword,
    recommendations: recommendations.slice(0, 5),
  };
}

module.exports = { getSystemStatus };
