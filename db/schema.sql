-- What we plan to write
CREATE TABLE IF NOT EXISTS content_calendar (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    slug TEXT,
    target_keyword TEXT NOT NULL,
    secondary_keywords TEXT,         -- JSON array of strings
    search_volume INTEGER,
    keyword_difficulty INTEGER,      -- 1-100 scale
    content_type TEXT NOT NULL,      -- new_post | seo_refresh | roundup | guide | derivative | stack-page
    pillar TEXT NOT NULL,            -- business | culture | finance | tech | lifestyle | food | entertainment | travel
    status TEXT DEFAULT 'planned',   -- planned | brief_ready | drafted | reviewed | published
    scheduled_date TEXT,             -- ISO date string
    published_date TEXT,
    published_url TEXT,
    word_count INTEGER,
    brief TEXT,                      -- JSON object with content brief
    notes TEXT,
    source_slug TEXT,                -- slug of source post (for derivatives)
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
    content_type TEXT DEFAULT 'article',
    published_date TEXT,
    word_count INTEGER,
    meta_description TEXT,
    target_keyword TEXT,
    seo_score INTEGER,               -- 1-100
    needs_refresh INTEGER DEFAULT 0, -- boolean
    refresh_priority INTEGER,        -- 1=urgent 2=high 3=medium 4=low
    last_audited TEXT,
    -- Classification scores
    evergreen_score INTEGER DEFAULT 0,
    distribution_score INTEGER DEFAULT 0,
    monetization_score INTEGER DEFAULT 0,
    derivative_score INTEGER DEFAULT 0,
    urgency_score INTEGER DEFAULT 0,
    opportunity_summary TEXT,
    evergreen_class TEXT DEFAULT 'archive-only',
    monetization_potential TEXT DEFAULT 'none',
    derivative_potential TEXT DEFAULT 'none',
    status TEXT DEFAULT 'imported',
    source TEXT DEFAULT 'original',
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

-- Agent task queue
CREATE TABLE IF NOT EXISTS agent_tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    agent TEXT NOT NULL,              -- archive | seo | distribution | monetization | content-multiplication | performance | orchestrator | voice-guardian
    task_type TEXT NOT NULL,          -- classify | enrich | refresh | social | pins | newsletter | affiliate | derivative | plan | voice-check
    target_slug TEXT,                -- post slug this task targets
    status TEXT DEFAULT 'pending',   -- pending | running | completed | failed
    priority INTEGER DEFAULT 3,      -- 1=urgent 2=high 3=medium 4=low
    input_data TEXT,                 -- JSON input
    created_at TEXT DEFAULT (datetime('now')),
    started_at TEXT,
    completed_at TEXT
);

-- Agent execution history
CREATE TABLE IF NOT EXISTS task_runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    task_id INTEGER,
    agent TEXT NOT NULL,
    task_type TEXT NOT NULL,
    target_slug TEXT,
    status TEXT NOT NULL,            -- completed | failed
    duration_ms INTEGER,
    output_path TEXT,
    error TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (task_id) REFERENCES agent_tasks(id)
);

-- Agent-generated suggestions awaiting approval
CREATE TABLE IF NOT EXISTS suggestions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    agent TEXT NOT NULL,
    suggestion_type TEXT NOT NULL,    -- refresh | derivative | affiliate | seo-fix | distribution
    target_slug TEXT,
    title TEXT,
    description TEXT,
    data TEXT,                       -- JSON with full suggestion details
    status TEXT DEFAULT 'pending',   -- pending | approved | rejected | implemented
    created_at TEXT DEFAULT (datetime('now')),
    reviewed_at TEXT
);

-- Human approval/rejection log
CREATE TABLE IF NOT EXISTS approvals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    suggestion_id INTEGER,
    action TEXT NOT NULL,             -- approved | rejected
    notes TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (suggestion_id) REFERENCES suggestions(id)
);

-- Connected services health
CREATE TABLE IF NOT EXISTS integrations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    service TEXT NOT NULL UNIQUE,     -- ga4 | pinterest | newsletter | anthropic | cloudflare
    status TEXT DEFAULT 'disconnected', -- connected | disconnected | error
    last_checked TEXT,
    config TEXT,                     -- JSON config (non-sensitive)
    error_message TEXT,
    created_at TEXT DEFAULT (datetime('now'))
);

-- Per-post distribution completeness
CREATE TABLE IF NOT EXISTS distribution_status (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT NOT NULL UNIQUE,
    pins_generated INTEGER DEFAULT 0,
    pins_published INTEGER DEFAULT 0,
    newsletter_included INTEGER DEFAULT 0,
    social_twitter INTEGER DEFAULT 0,
    social_instagram INTEGER DEFAULT 0,
    social_linkedin INTEGER DEFAULT 0,
    social_pinterest INTEGER DEFAULT 0,
    last_distributed TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
);

-- Per-post monetization presence
CREATE TABLE IF NOT EXISTS monetization_status (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT NOT NULL UNIQUE,
    has_affiliates INTEGER DEFAULT 0,
    has_products INTEGER DEFAULT 0,
    has_booking_links INTEGER DEFAULT 0,
    has_disclosure INTEGER DEFAULT 0,
    affiliate_programs TEXT,         -- JSON array
    estimated_revenue_potential TEXT, -- high | medium | low
    last_reviewed TEXT,
    created_at TEXT DEFAULT (datetime('now'))
);

-- Per-post refresh history
CREATE TABLE IF NOT EXISTS refresh_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT NOT NULL,
    refresh_type TEXT NOT NULL,       -- content | seo | monetization | links | full
    changes_made TEXT,               -- description of changes
    refreshed_by TEXT DEFAULT 'manual',
    created_at TEXT DEFAULT (datetime('now'))
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_calendar_status ON content_calendar(status);
CREATE INDEX IF NOT EXISTS idx_calendar_pillar ON content_calendar(pillar);
CREATE INDEX IF NOT EXISTS idx_posts_refresh ON existing_posts(needs_refresh);
CREATE INDEX IF NOT EXISTS idx_pins_status ON pins(status);
CREATE INDEX IF NOT EXISTS idx_kw_score ON keywords(opportunity_score DESC);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON agent_tasks(status);
CREATE INDEX IF NOT EXISTS idx_tasks_agent ON agent_tasks(agent);
CREATE INDEX IF NOT EXISTS idx_suggestions_status ON suggestions(status);
CREATE INDEX IF NOT EXISTS idx_dist_slug ON distribution_status(slug);
CREATE INDEX IF NOT EXISTS idx_monet_slug ON monetization_status(slug);
CREATE INDEX IF NOT EXISTS idx_refresh_slug ON refresh_history(slug);
CREATE INDEX IF NOT EXISTS idx_posts_evergreen ON existing_posts(evergreen_score DESC);
CREATE INDEX IF NOT EXISTS idx_posts_monetization ON existing_posts(monetization_score DESC);
