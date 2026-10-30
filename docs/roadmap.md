# Project roadmap: AI for online shops

Oct 21, 2026 · Dan

## Context and goals

I'm building a full-stack AI application for online shops in Romania, written with Claude Code, as a portfolio project for frontend, full-stack and AI Engineer roles.

- **Who I am:** frontend developer, 3 years of React/Next.js, 2 years of Angular, iGaming background; before 2021, agronomy technician.
- **Goal 1:** a real project with the Anthropic APIs integrated, solving a concrete problem, that can be shown in interviews or monetized.
- **Goal 2:** learn to work efficiently with Claude Code, with the code written through it, not by hand.
- **Goal 3:** cover in practice everything the Anthropic Academy courses teach about Claude Code, the API, MCP, Agent Skills and subagents.

The agriculture ideas and the animal/social-impact ideas are separate projects and are out of scope here.

## The product

An application that takes over the repetitive work of small online shops in Romania (Shopify, WooCommerce, Gomag, MerchantPro), starting with product descriptions.

**Main problem:** descriptions are copied from the supplier, often in English or poorly translated, with no SEO. Writing them by hand takes hours.

**Target users:** owners of small and medium shops, working alone or with a small team.

**Modules, in build order:**

| Module | What it does | Phase |
| --- | --- | --- |
| Description generator | Romanian, SEO-friendly descriptions from specs and photos | 1–2 |
| Product search chatbot | The shop's customers find products in natural language | 3 |
| Shopify integration | Product sync, writing back to the shop | 4 |
| MCP server | The shop connects directly to Claude | 4.5 |
| Review analysis | Recurring complaint themes, per product | 5 |
| Support assistant | Suggested replies, approved by a human | 6 |
| Cash-on-delivery risk score | Optional, only with real data from pilot shops | 7 |

**Validation:** conversations with 5–10 shop owners (Romanian e-commerce Facebook groups), asking what they do manually that annoys them. Development uses mock data; real data comes only with pilot users.

## Stack and architecture

Full-stack Next.js in a single repo: one language, one deploy, and the focus stays on the AI part.

| Component | Choice | Why |
| --- | --- | --- |
| Framework | Next.js + TypeScript | Existing experience; backend in route handlers and server actions |
| Database | PostgreSQL (Neon or Supabase) | Standard, free tier, pgvector for embeddings |
| ORM | Drizzle or Prisma | TypeScript types from the schema |
| Authentication | Better Auth or Auth.js | Ready-made login |
| AI | Anthropic TypeScript SDK | The official SDK |
| Long-running jobs | Inngest or Trigger.dev | Bulk generation doesn't fit in a single request |
| Validation | Zod | Input and structured output from Claude |
| Embeddings | Voyage AI | Anthropic has no embedding model of its own |

**Architecture: logic lives once in the services; UI, API and MCP are just doors** (arrows = who calls whom):

```
Shop owner        ──→  Interface (Next.js)   ──┐
n8n (after 4.5)   ──→  REST API + API keys   ──┼──→  Services (src/server/services)
Claude (desktop)  ──→  MCP server            ──┘      all business logic + calls to Claude
                                                          │
                                          ┌───────────────┴───────────────┐
                                          ↓                               ↓
                                 PostgreSQL + pgvector          Anthropic API (Claude)
```

**Architecture rule (goes into `CLAUDE.md`):** all business and AI logic lives in `src/server/services/`, never directly in route handlers. The UI, the REST API for n8n and the MCP server are thin layers over the same services, so each new door is added without rewrites.

**Alternatives set aside:** a separate NestJS backend (familiar from Angular, but double the setup) and Python with FastAPI (in demand for AI Engineer roles, to learn later on a small project).

## Splitting the work: Claude Desktop vs Claude Code

Desktop is for thinking and decisions; Claude Code is for execution in the repo. The bridge between them is the documents in the repo.

| Claude Desktop / claude.ai | Claude Code |
| --- | --- |
| Idea validation, market research | Scaffolding and configuration |
| PRD, user stories, specs | Feature-by-feature implementation |
| Architecture and stack decisions | Tests, debugging, refactoring |
| Learning concepts (RAG, tool use, MCP) | Commits, branches, Pull Requests |
| LinkedIn posts about progress | Code documentation |

**Bridge files in the repo:** `CLAUDE.md` (stack, conventions, commands, what NOT to do), `docs/PRD.md` (what we build and why), `docs/architecture.md` (technical decisions). Whatever gets decided in Desktop ends up in one of them, and Claude Code reads them in every session.

## The phases

Eight phases plus the n8n phase; each one ships something demonstrable and exercises a new part of Claude Code, so that by the end the concepts from the Anthropic Academy courses are covered.

### Phase 0: Foundation

**Status:** done (2026-10-30). Live on Vercel with Neon Postgres; email/password auth via Better Auth.

- **Product:** Next.js + TypeScript, Postgres, ORM, authentication, a seed script with ~200 mock products, deploy from day one.
- **Claude Code:** `/init` and `CLAUDE.md`, the Explore → Plan → Code → Commit loop, permissions, git and GitHub from the first commit.
- **Course:** Claude Code 101, Claude Code in Action.

### Phase 1: Description generator

- **Product:** CSV upload, single-product generation with streaming, description generated from the product photo, review screen (edit, approve, regenerate), CSV export.
- **Claude Code:** plan mode for every feature, `/clear` and `/compact`, UI screenshots given to Claude, the first MCP server in Claude Code: Playwright, for testing the interface.
- **Course:** Building with the Claude API (streaming, structured output, vision).
- **Milestone:** first LinkedIn post, with a demo.

### Phase 2: Brand voice and quality

- **Product:** per-shop settings (tone, length, banned words, SEO keywords), bulk generation through the Batch API, prompt caching for the brand instructions, evals that check the rules automatically.
- **Claude Code:** hooks (typecheck, lint and tests run automatically after edits), custom commands (for example `/eval`), tests written before the code.
- **Course:** Building with the Claude API (prompt caching, batch, prompt evaluation).

### Phase 3: Product search chatbot

- **Product:** embeddings + pgvector, semantic search, tool use (`cauta_produse` with price, stock and category filters), a widget that can be embedded on any site.
- **Claude Code:** MCP for Postgres (Claude sees the schema and data), subagents, for example a "reviewer" subagent for every feature.
- **Course:** Building with the Claude API (tool use, RAG); the subagents course.
- **Milestone:** second LinkedIn post.

### Phase 4: Shopify integration

- **Product:** Shopify development store, OAuth, product sync, webhooks, writing approved descriptions back to the shop.
- **Claude Code:** the Shopify developer MCP, working through Pull Requests, automated review with Claude in GitHub Actions.
- **Milestone:** third LinkedIn post.

### Phase 4.5: The app's MCP server

- **Product:** `cauta_produse`, `genereaza_descriere`, `analiza_recenzii` exposed as an MCP server, with OAuth, connected in Claude desktop; tested with MCP Inspector.
- **Course:** Introduction to Model Context Protocol, then MCP Advanced Topics.

### Phase 5: Review analysis

- **Product:** grouping reviews by theme, a dashboard of recurring problems per product.
- **Claude Code:** Agent Skills (a skill for the "new AI feature = service + route + test + eval" flow), parallel sessions with worktrees.
- **Course:** Introduction to Agent Skills.

### Phase 6: Support assistant

- **Product:** suggested replies to emails, with order status as a tool; a human always approves before sending.
- **Claude Code:** headless mode / Agent SDK, meaning Claude run from scripts or CI.

### Phase 7 (optional): Cash-on-delivery risk score

- Only once there is real historical data from pilot shops; it makes no sense on mock data.

**Throughout:** track API cost per shop and set usage limits. While going through Claude Code in Action, check off each lesson against this list; anything missing goes into a phase.

## The n8n phase (after Phase 4.5)

n8n is added at the end, as an extension: it sits outside the application and uses it through the API, so it needs no changes to what already exists. The prerequisite is the services-layer rule.

1. **Public API:** per-shop API keys and documented REST endpoints (for example `POST /api/v1/descriptions`), over the same services.
2. **Daily generation:** a scheduled flow that finds products without descriptions, calls the API and emails a summary.
3. **Weekly report:** every Monday, the review analysis is emailed to the owner.
4. **Gmail support:** new email → the API generates the reply → a draft in Gmail, checked and sent by a human.
5. **Public template:** a ready-to-import workflow or an n8n community node (a TypeScript package).

**Good to know:** n8n runs locally with Docker. Workflows are JSON files kept in the repo under `/automations`, so Claude Code can read and modify them. The n8n license allows internal use but restricts offering it as a hosted service to customers.

## Working rules and next steps

**Rules in Claude Code:**

- Plan mode before every feature: read the plan, correct it, and only then let it write.
- Small, clear tasks: "generation endpoint + test", not "build the app".
- `/clear` between tasks, so old context doesn't pile up.
- Read every diff and ask "why?" when something isn't clear; the goal is to learn, not just to have code.
- One branch per feature, frequent commits.
- Let it run the tests and fix its own errors.

**Next steps:**

- [ ] Conversations with 5–10 online shop owners
- [x] PRD for Phases 0–1 (`docs/PRD.md`), done in Claude Desktop
- [x] Initial `CLAUDE.md`, with the stack and the services-layer rule
- [x] New GitHub repo and Phase 0 started in Claude Code
- [ ] Go through Claude Code in Action and check lesson coverage against the phases
