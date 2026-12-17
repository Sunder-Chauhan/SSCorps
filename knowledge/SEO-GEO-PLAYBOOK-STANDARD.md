# SSCorps — SEO & GEO Knowledge Playbook Standard

**Document ID:** SSC-KNW-005  
**Version:** 1.1  
**Status:** Draft Standard *(Pending Independent Review & `M3` Approval)*  
**Owners:** `CMO` (SEO/GEO Department Lead) · `CQO` (Factual & Measurement Verification) · `CLO` (Compliance & Claims Review)  
**Parent Spec:** [KNOWLEDGE-ARCHITECTURE.md](../KNOWLEDGE-ARCHITECTURE.md) (`SSC-KNW-001` §14)  
**Primary External Authorities Verified (`2026-12-17`):** Google Search Central (`developers.google.com`), Schema.org, Aggarwal et al. (*arXiv:2311.09735*, KDD 2024), OpenAI Crawler Docs (`platform.openai.com`)  

---

## 1. Core Architectural Separation: Universal Principles vs. Platform Execution

SSCorps separates enduring **search & retrieval fundamentals** (information architecture, verifiable factual authority, clean HTML semantics, real user intent) from volatile **search-engine/AI-answer mechanics**:
- **Verified Search Engine Grounding Rule (`Google Search Central`):** Google's AI features (AI Overviews / AI Mode) synthesize from Google's standard web index via RAG. Google explicitly does **not** utilize `llms.txt` files or AI-only hidden markdown pages (`verified 2026-12-17`); technical crawlability, SSR/clean HTML rendering, internal links, People-First **E-E-A-T**, and `Schema.org` parity with visible text drive both traditional SEO and Google AI visibility.
- **Verified Generative Engine Principles (`Aggarwal et al., arXiv:2311.09735`):** Generative engines parse and retrieve passage chunks rather than whole-page keyword stuffing. Structured self-contained definitions, primary statistics, inline verifiable citations, clear tables/lists, and consistent entity naming improve AI answer-engine inclusion without relying on spam tricks.
- **Verified Crawler Access Separation (`robots.txt`):** Treat AI model-training crawlers (`GPTBot` for OpenAI, `Google-Extended` for Google Gemini/Vertex training/grounding opt-out) independently from live search/retrieval crawlers (`OAI-SearchBot`, `PerplexityBot`, `Googlebot`). Never accidentally block search-retrieval user agents when a client opts out of model training unless explicitly instructed (`CLO`/`CMO` sign-off).

---

## 2. Mandatory Guardrails & Ethical/Compliance Bans

1. **Zero Ranking or Citation Guarantees:** Platform algorithms are proprietary and dynamic; SSCorps deliverables MUST NEVER promise `#1` Google rankings, guaranteed AI citations, or traffic multipliers.
2. **Prohibited Manipulation Tactics:** Strictly ban **scaled unedited AI content abuse**, cloaking, doorway pages, fabricated statistics, fake citations crafted to game LLM RAG systems, hidden text, paid link schemes, fake reviews/endorsements (`Google Spam Policies`, `FTC`, India `CCPA Dark Patterns`).
3. **Humanizer + Fact Parity:** All SEO/GEO copy runs through the Humanizer (`SSC-KNW-001` §12) without fabricating customer metrics, case studies, author credentials, or product specs, and every generated `<title>`, meta description, and JSON-LD `Schema.org` block requires factual verification against rendered page text.

---

## 3. Baseline Audit Modules (Applied Across All 8 Playbooks)

Every SEO/GEO engagement populates structured modules following [PLAYBOOK-TEMPLATE.md](templates/PLAYBOOK-TEMPLATE.md) (`SSC-KNW-TPL-002`):
- **Intent & Entity Research:** Informational, commercial, transactional, navigational intent mapping + canonical brand/entity disambiguation (`sameAs` links, verified company profiles).
- **Site Architecture & Internal Linking:** Hub-and-spoke topic clusters, shallow crawl depth, descriptive anchor text, canonicalization rules, multilingual `hreflang` / regional URL hygiene.
- **Crawlability, Indexability & CWV:** Clean HTTP status codes, XML sitemaps, `robots.txt` bot matrix (`Googlebot`, `Google-Extended`, `OAI-SearchBot`, `PerplexityBot`, `GPTBot`), JS SSR/hydration verification, Core Web Vitals (`LCP`, `INP`, `CLS`).
- **Passage Citability & Attribution (`GEO`):** Question-scoped concise summaries, cited verifiable metrics, timestamped freshness/review badges, and authoritative third-party corroboration tracking.
- **Measurement Framework:** Grounded strictly in observable primary analytics (Google Search Console clicks/impressions including AI search appearance where available, Bing Webmaster Tools, log/crawler analytics, structured data rich-result validators, and sampled brand-claim accuracy audits across AI answer engines).

---

## 4. Eight Reusable Domain Playbook Profiles

| # | Playbook Profile | Domain Focus | Key Verifiable Deliverables |
|---|---|---|---|
| 1 | **Website SEO** | Brand hubs, core navigation, homepage/about/trust pages, `Organization` & `BreadcrumbList` schema | Verified entity graph, canonical baseline, crawl & E-E-A-T audit |
| 2 | **E-Commerce SEO** | Category taxonomy, faceted URL `noindex`/canonical control, `Product`/`Offer`/availability markup synced with stock/pricing | Facet crawl budget policy, zero schema-to-price mismatch (`Merchant`/compliance check) |
| 3 | **SaaS SEO** | Docs/changelog SEO, integration/use-case hubs, truthful product-comparison methodology | Verified feature parity matrix (`no false competitor claims` per `CLO`), non-thin programmatic guard |
| 4 | **Local SEO** | Multi-location pages, NAP consistency, `LocalBusiness` schema, verified regional business profiles | Location entity parity table, region/language localization hygiene |
| 5 | **Technical SEO** | Rendering/hydration diagnostics, CWV bottlenecks, redirect chains, `hreflang`, log analysis, AI bot `robots.txt` policy | Post-deploy HTTP/CWV trace report + schema validation pass |
| 6 | **Content SEO** | Topical authority roadmaps, search-intent briefs, freshness/pruning schedule, human SME editorial workflow | Fact-checked content brief (`zero scaled thin pages`), publication & update cadence log |
| 7 | **B2B SEO** | Long-cycle buyer-stage content, primary research benchmarks, verifiable customer case studies & G2/industry corroboration | Client-approved case study proof, decision-maker terminology alignment |
| 8 | **GEO & AI Answer-Engine Visibility** | Passage-ready definitions, inline primary citations, stats formatting, crawler access checks, AI answer accuracy monitoring | Tracked prompt-cohort citation log (`CONFIRMED` observed outputs vs brand hallucination alerts) |
