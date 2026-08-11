-- What we plan to write
CREATE TABLE IF NOT EXISTS content_calendar (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    slug TEXT,
    target_keyword TEXT NOT NULL,
    secondary_keywords TEXT,         -- JSON array of strings
    search_volume INTEGER,
    keyword_difficulty INTEGER,      -- 1-100 scale
    content_type TEXT NOT NULL,      -- new_post | seo_refresh | roundup | guide
    pillar TEXT NOT NULL,            -- travel | style | food | lifestyle | recipes | beauty
    status TEXT DEFAULT 'planned',   -- planned | brief_ready | drafted | reviewed | published
    scheduled_date TEXT,             -- ISO date string
    published_date TEXT,
    published_url TEXT,
    word_count INTEGER,
    brief TEXT,                      -- JSON object with content brief
    notes TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
);

-- Posts that already exist on the site
CREATE TABLE IF NOT EXISTS existing_posts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    slug TEXT NOT NULL,
    url TEXT NOT NULL,
    pillar TEXT,
    published_date TEXT,
    word_count INTEGER,
    meta_description TEXT,
    target_keyword TEXT,
    seo_score INTEGER,               -- 1-100
    needs_refresh INTEGER DEFAULT 0, -- boolean
    refresh_priority INTEGER,        -- 1=urgent 2=high 3=medium 4=low
    last_audited TEXT,
    created_at TEXT DEFAULT (datetime('now'))
);

-- Pinterest pins we generate
CREATE TABLE IF NOT EXISTS pins (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source_type TEXT NOT NULL,        -- calendar | existing
    source_id INTEGER NOT NULL,       -- FK to content_calendar or existing_posts
    pin_title TEXT NOT NULL,
    pin_description TEXT NOT NULL,
    text_overlay TEXT,                -- What to put on the pin image
    destination_url TEXT NOT NULL,
    board TEXT,                       -- Target Pinterest board name
    image_style TEXT,                 -- text_overlay | lifestyle | list | quote
    status TEXT DEFAULT 'draft',     -- draft | approved | scheduled | published
    created_at TEXT DEFAULT (datetime('now'))
);

-- Newsletters
CREATE TABLE IF NOT EXISTS newsletters (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    week_of TEXT NOT NULL,            -- ISO date of the Monday
    subject TEXT NOT NULL,
    preview_text TEXT,
    body_markdown TEXT,
    status TEXT DEFAULT 'draft',     -- draft | approved | sent
    created_at TEXT DEFAULT (datetime('now'))
);

-- Keyword bank
CREATE TABLE IF NOT EXISTS keywords (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    keyword TEXT NOT NULL UNIQUE,
    search_volume INTEGER,
    difficulty INTEGER,
    pillar TEXT,
    intent TEXT,                      -- informational | commercial | transactional
    opportunity_score REAL,           -- volume / difficulty * relevance
    assigned_post_id INTEGER,
    created_at TEXT DEFAULT (datetime('now'))
);

-- Weekly performance tracking
CREATE TABLE IF NOT EXISTS snapshots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    week_of TEXT NOT NULL,
    total_sessions INTEGER,
    pinterest_sessions INTEGER,
    organic_sessions INTEGER,
    posts_published INTEGER,
    pins_published INTEGER,
    newsletter_sent INTEGER DEFAULT 0,
    notes TEXT,
    created_at TEXT DEFAULT (datetime('now'))
);

-- Settings / integration configs
CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_calendar_status ON content_calendar(status);
CREATE INDEX IF NOT EXISTS idx_calendar_pillar ON content_calendar(pillar);
CREATE INDEX IF NOT EXISTS idx_posts_refresh ON existing_posts(needs_refresh);
CREATE INDEX IF NOT EXISTS idx_pins_status ON pins(status);
CREATE INDEX IF NOT EXISTS idx_kw_score ON keywords(opportunity_score DESC);
