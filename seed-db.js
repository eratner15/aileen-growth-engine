const db = require('./src/db');
const data = require('./seeds/blueprint-posts.json');

// Clear and re-seed
db.prepare('DELETE FROM content_calendar').run();

const insert = db.prepare('INSERT INTO content_calendar (title, target_keyword, content_type, pillar, word_count, notes, status) VALUES (?, ?, ?, ?, ?, ?, ?)');

let count = 0;
for (const [phase, posts] of Object.entries(data)) {
  if (!Array.isArray(posts)) continue;
  for (const p of posts) {
    insert.run(
      p.title,
      p.target_keyword,
      p.content_type || 'article',
      p.pillar || 'lifestyle',
      p.word_count || 2000,
      p.notes || '',
      'planned'
    );
    count++;
  }
}
console.log('Seeded', count, 'posts into content_calendar');
console.log('Total planned:', db.prepare("SELECT COUNT(*) as c FROM content_calendar").get().c);
console.log('Total existing:', db.prepare("SELECT COUNT(*) as c FROM existing_posts").get().c);
console.log('Total keywords:', db.prepare("SELECT COUNT(*) as c FROM keywords").get().c);
