# Your AILEEN Magazine System — The Final Blueprint Edition

---

## The Big Picture

You have three things working together:

1. **Your website** — cafecito-ai.com/magazine. 16 published articles, destination pages, category pages, editorial homepage.
2. **Your growth engine** — AI-powered backend that writes content, generates pins, audits SEO, drafts newsletters, writes hotel pitches and brand DMs.
3. **Your growth deck** — cafecito-ai.com/magazine/aileen-growth-deck.html. Visual presentation of the entire plan.

---

## Phase 1: Money Foundation (Days 1-7)

Nothing else happens until revenue infrastructure is built.

### Days 1-2: Audit Every Post for Affiliate Links
Run `aileen serve` in terminal, then use the admin SEO Console. For each post:
- Every product mentioned gets a link (ShopMy for fashion/beauty/home, Amazon for kitchen/books/travel)
- Minimum 5 affiliate links per post
- Zero free mentions — every brand name earns

### Days 3-4: Write 5 "Shop the Edit" Posts
These are pre-loaded in your content calendar. Run:
```
aileen seed-blueprint    # loads 60 posts into your calendar
aileen write             # drafts the first one
```
The 5 money posts:
1. Spring Capsule Wardrobe (15 ShopMy links)
2. Kitchen Essentials (12-15 Amazon links)
3. Beauty Shelf (14 ShopMy links)
4. Dinner Party Guide (15+ mixed links)
5. Travel Packing List (15+ mixed links)

### Days 5-6: ShopMy + Brand Outreach
- Overhaul your ShopMy storefront: 5 collections (Style, Beauty, Kitchen, Home, Travel)
- Send 10 brand DMs per day. Templates ready:
```
curl -X POST http://localhost:3001/api/brand-dm \
  -H "Content-Type: application/json" \
  -d '{"brand": "Jenni Kayne", "product": "cashmere sweater"}'
```

### Day 7: Ad Setup + Site Fixes
- Apply to Mediavine Journey (mediavine.com/journey) or Google AdSense as backup
- Fix any broken links, missing meta descriptions, missing email opt-ins

---

## Phase 2: The Content Engine (Days 8-30)

### Daily Schedule (8 hours)

| Time | Task |
|------|------|
| 7-8 AM | Finalize + publish morning post |
| 8-8:15 | Share to Instagram Stories + upload 3 Pinterest pins |
| 8:30-10:30 | Write tomorrow's morning post (Claude drafts, you edit) |
| 10:30-11:30 | Affiliate audit: 3 existing posts |
| 11:30-12 | Photo shooting / image prep |
| 12-1 PM | Finalize + publish afternoon post + Stories + pins |
| 1:15-2 | Lunch |
| 2-3 | Brand outreach: 5-10 ShopMy DMs |
| 3-4 | SEO update: improve 1 older post |

### The Numbers
- 2 posts per day = 14 per week
- 3 pins per post = 42 pins per week
- 5-10 brand DMs per day = 35-50 per week
- 3 existing posts audited per day = 15-21 per week

---

## Your Admin Dashboard

cafecito-ai.com/magazine/admin/ — your command center.

To make action buttons work, run `aileen serve` in terminal first.

| Page | What To Do There |
|------|-----------------|
| **Today's Priorities** | Check this first every morning. Shows stale posts, missing SEO, undistributed content. |
| **Editorial** | Content pipeline. Create new posts from templates. Track drafts → published. |
| **SEO** | Fix red dots: missing meta, FAQ, internal links. 10-point audit per post. |
| **Distribution** | Generate pins, social captions, newsletter content per post. |
| **Monetization** | Track affiliate link coverage. Flag unmonetized high-traffic posts. |
| **Opportunities** | Content gaps by destination. Keywords with high volume, low competition. |
| **Performance** | 50K session goal tracker. Pillar balance. Weekly snapshots. |
| **Settings** | Connect GA4, email platform, Pinterest API. |

---

## CLI Quick Reference

```
aileen serve              # Start API server (needed for admin)
aileen seed-blueprint     # Load 60-post content plan from blueprint
aileen plan               # Generate this week's plan
aileen write              # Write next planned post
aileen pins               # Generate Pinterest pins
aileen audit              # SEO audit
aileen newsletter         # Draft weekly newsletter
aileen run-week           # Do plan → write → pins → audit → newsletter
aileen deploy --slug xxx  # Move draft to website
aileen publish            # Build + deploy live
aileen voice-check file   # Check if draft sounds like you
aileen titles keyword     # Generate 5 title options
aileen meta title         # Generate meta descriptions
aileen social title       # Generate social captions
aileen rewrite file       # Rewrite for stronger voice
```

---

## Revenue Targets

| Month | Sessions | Revenue (Ads + Affiliate) |
|-------|----------|--------------------------|
| March (now) | 2,250 | $0 |
| April | 4,400 | $250-600 |
| May | 8,500 | $600-1,150 |
| June | 16,500 | $1,200-2,300 |
| July | 32,000 | $2,400-4,100 |
| August | 62,000 | $4,700-7,000 |
| September | 80,000+ | $7,000-9,800 |

---

## The 10 Rules (from the Blueprint)

1. Two posts published every single day
2. Every post has minimum 5 affiliate links — zero free mentions
3. Every post gets 3 Pinterest pins the same day it publishes
4. Every post is shared to Instagram Stories with a link sticker
5. 5-10 brand DMs sent per day through ShopMy
6. 3-7 existing posts updated per week with new affiliate links + SEO
7. Google Search Console checked every morning
8. Revenue dashboards checked every Sunday
9. Weekly newsletter sent starting month 2
10. No hour of work that cannot be connected to sessions or dollars

---

## Hotel Partnerships

Generate pitch emails:
```
curl -X POST http://localhost:3001/api/hotel-pitch \
  -H "Content-Type: application/json" \
  -d '{"hotel": "White Elephant Nantucket", "location": "Nantucket", "season": "summer"}'
```

Target list: White Elephant Nantucket, Chatham Bars Inn, Troutbeck, The DeBruce, Blackberry Farm, Montage Palmetto Bluff, Camden Harbour Inn, Hidden Pond Kennebunkport.

Your portfolio: Salt Cottages (324K TikTok views), The Benson Hotel, The Newbury Hotel, Asticou Inn.

---

## Weekly Scorecard (Fill Every Sunday)

- [ ] Posts published this week: ___/14
- [ ] Affiliate links added (new + existing): ___/50+
- [ ] Pinterest pins scheduled: ___/42+
- [ ] Instagram Stories posted: ___/35+
- [ ] Existing posts updated (SEO + links): ___/5-7
- [ ] Brand DMs sent: ___/35-50
- [ ] Google Search Console checked daily: Y/N
- [ ] Newsletter sent: Y/N
- [ ] Weekly sessions: ___
- [ ] Affiliate revenue: $___
- [ ] Ad revenue: $___
