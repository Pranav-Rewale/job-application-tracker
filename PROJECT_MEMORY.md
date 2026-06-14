# Job Application Tracker — Project Memory

This file is the living memory of the project. It is updated as development progresses.
Every major decision, completed milestone, known issue, and environment detail is recorded here.

---

## Project Identity

| Field | Value |
|---|---|
| App name | Job Application Tracker |
| Purpose | Kanban-style pipeline board for managing job applications with AI-generated application kits |
| Status | 🔨 In Development |
| Started | 2025 |

---

## Technology Stack

| Concern | Choice | Notes |
|---|---|---|
| Framework | Next.js 16.2.9 (App Router) | TypeScript, SSR Server Components, API routes; React 19.2 |
| Styling | Tailwind CSS + CSS custom properties | Linear-inspired dark design system |
| Database | SQLite via Prisma ORM | `dev.db` locally; swappable to Postgres via one config line |
| Auth | Custom JWT in `httpOnly` cookie | `bcryptjs` (cost 12) + `jose` (HS256); 30-day rolling session |
| Drag-and-drop | `@dnd-kit/core` + `@dnd-kit/sortable` | Pointer, touch, keyboard support; 8px drag threshold |
| AI | Google Gemini (`gemini-2.5-flash`) via `@google/genai` | Server-side only; key never reaches client |
| URL parsing | `node-fetch` + `@mozilla/readability` + `jsdom` | Same pipeline as Firefox Reader View |
| Validation | `zod` | All API route input validated before DB interaction |
| Testing | `vitest` + `fast-check` + `@testing-library/react` + `supertest` | PBT for correctness properties |

---

## Design System

The app uses a **Linear-inspired dark design system** (dark-only, no light mode).

### Color Tokens

| Token | Value | Usage |
|---|---|---|
| `--color-canvas` | `#010102` | Page background (near-pure black, faint blue tint) |
| `--color-surface-1` | `#0d0e11` | Stage columns, detail drawer |
| `--color-surface-2` | `#13151a` | Job cards, modals, text inputs |
| `--color-surface-3` | `#1a1d24` | Hovered cards, secondary buttons, count badges |
| `--color-surface-4` | `#21242d` | Deepest lifted surface |
| `--color-border` | `#23252a` | All hairline 1px borders |
| `--color-accent` | `#5e6ad2` | Primary CTA, brand mark, focus rings, link emphasis ONLY |
| `--color-accent-hover` | `#828fff` | Primary CTA hover state |
| `--color-accent-focus` | `#5e69d1` | Focus ring color |
| `--color-text-primary` | `#f0f0f2` | Headlines, labels |
| `--color-text-secondary` | `#8b8fa8` | Meta, secondary type |
| `--color-text-tertiary` | `#555870` | Disabled, captions |
| `--color-error` | `#e5534b` | Error states |
| `--color-success` | `#3fb950` | Success indicators |

### Key Rules
- No drop shadows on dark surfaces
- No atmospheric gradients
- No light mode
- Lavender-blue (`accent`) is **scarce** — only on primary CTA, brand mark, focus rings, links
- No pill-shaped CTAs (use 8px `button-radius`)
- Cards: 12px radius. Buttons/inputs: 8px radius.

### Typography
- **Font**: Inter (fallback: SF Pro Display, -apple-system, system-ui)
- Body: 14–16px, weight 400
- Headings: 20–28px+, weight 600, negative letter-spacing (≥ −0.6px at 28px+)

---

## Architecture

```
Browser (React client components)
  │  httpOnly cookie: session_token
  ▼
Next.js 14 App Router (Node.js)
  ├── app/(auth)/login, register          ← public
  ├── app/(app)/board, profile            ← protected (middleware)
  └── app/api/
      ├── auth/register, login, logout, me
      ├── jobs/            (CRUD + PATCH stage)
      ├── jobs/[id]/kit    (AI kit generation)
      ├── fetch-url        (URL proxy)
      ├── gemini/generate  (Gemini proxy)
      └── profile/         (GET + PUT)
  │
  ├── SQLite (Prisma) — dev.db
  └── External: Google Gemini API
```

### Key Server Modules
| File | Purpose |
|---|---|
| `lib/auth.ts` | `hashPassword`, `verifyPassword`, `signToken`, `verifyToken`, cookie helpers |
| `lib/db.ts` | Singleton Prisma client |
| `lib/url-fetcher.ts` | `fetchJobDescription(url)` — fetch + Readability extraction |
| `lib/gemini.ts` | `generateKit(jobDesc, profile)` — Gemini call + validation |
| `lib/validators.ts` | Zod schemas for all API route inputs |
| `proxy.ts` | Route protection, session verification, rolling cookie (Next.js 16: replaces `middleware.ts`) |

---

## Data Models

### User
- `id` (cuid), `email` (unique, ≤254), `passwordHash`, `createdAt`, `updatedAt`
- Relations: `jobs[]`, `profile?`

### Job
- `id`, `userId`, `title` (1–200), `company` (1–200), `location` (0–200), `salary` (0–100)
- `sourceUrl` (0–2048), `notes` (0–10000), `description` (0–20000)
- `stage` (enum: WISHLIST | APPLIED | INTERVIEWING | OFFER | REJECTED), default WISHLIST
- `addedAt`, `updatedAt`
- Relations: `user`, `kit?`

### Kit
- `id`, `jobId` (unique), `coverLetter`, `resumeBullets` (JSON), `interviewQuestions` (JSON, exactly 5)
- `companyBrief`, `generatedAt`, `updatedAt`
- Cascades on Job delete

### Profile
- `id`, `userId` (unique), `content` (1–20000), `updatedAt`

---

## Environment Variables

| Variable | Purpose | Example |
|---|---|---|
| `DATABASE_URL` | Prisma SQLite path | `file:./dev.db` |
| `JWT_SECRET` | HS256 signing secret (≥256 bits) | `openssl rand -hex 32` |
| `GEMINI_API_KEY` | Google AI Studio API key | `AIza...` |

⚠️ **Never commit `.env` to version control.** Use `.env.example` as the template.

---

## Key Decisions Log

| Date | Decision | Reason |
|---|---|---|
| Planning | SQLite over Postgres | Zero-setup for local/self-hosted; trivially swappable |
| Planning | Custom JWT over NextAuth | No external dependency; simpler for single-user app |
| Planning | `@dnd-kit` over `react-beautiful-dnd` | `rbd` is unmaintained; `@dnd-kit` has touch + keyboard |
| Planning | `httpOnly` cookie for JWT | JS-inaccessible; prevents XSS token theft |
| Planning | Rolling 30-day sessions | Session lives 30 days from last activity, not from login |
| Planning | Server-side Gemini proxy | API key must never reach the browser |
| Planning | Linear design system | User-provided design reference; dark-only, lavender accent |
| Planning | Auth added to requirements | User requested login so data is private + multi-device |
| Planning | `gemini-2.5-flash` model | Official `@google/genai` SDK; JSON response mode supported |

---

## Pipeline Stages (Kanban)

Stages are fixed and ordered:
1. **Wishlist** — jobs of interest, not yet applied
2. **Applied** — application submitted
3. **Interviewing** — active interview process
4. **Offer** — offer received
5. **Rejected** — application closed / rejected

---

## AI Kit Contents

When "Generate Kit" is clicked on a job card, Gemini produces:
1. **Cover Letter** — tailored, professional, ≤500 words
2. **Resume Bullets** — 3–8 action-verb bullets, quantified where possible
3. **Interview Questions** — exactly 5 likely interviewer questions
4. **Company Brief** — 1-page summary of mission, culture, products, news (≤750 words)

Inputs to Gemini: job description + user's saved profile/resume background.

---

## Component Map

| Component | Location | Purpose |
|---|---|---|
| `KanbanBoard` | `components/KanbanBoard.tsx` | DndContext host, 5 columns, optimistic state |
| `StageColumn` | `components/StageColumn.tsx` | Drop target, card list, empty state |
| `JobCard` | `components/JobCard.tsx` | Draggable card, title + company display |
| `JobDetailDrawer` | `components/JobDetailDrawer.tsx` | Edit fields + Kit tab (side drawer) |
| `JobIntakeModal` | `components/JobIntakeModal.tsx` | Add job by URL or text |
| `AuthForm` | `components/AuthForm.tsx` | Shared login + register form |
| `ProfileEditor` | `components/ProfileEditor.tsx` | Resume/background text area |
| `ToastProvider` | `components/ToastProvider.tsx` | Global notification system |

---

## Next.js 16 Breaking Changes (Critical)

These changes from the training data differ in this project's actual version (Next.js 16.2.9):

| Change | Old (v14/v15) | New (v16) |
|---|---|---|
| `middleware.ts` | `export function middleware(req)` | **Renamed to `proxy.ts`**, export `proxy`. Edge runtime NOT supported. |
| `cookies()` | Could be called synchronously | **Must `await cookies()`** — fully async, sync compat removed |
| `headers()` | Could be called synchronously | **Must `await headers()`** — fully async |
| `params` in routes | Plain object | **`params` is now a `Promise<{...}>`** — must `await params` |
| `searchParams` in pages | Plain object | **`searchParams` is now a `Promise<{...}>`** — must `await searchParams` |
| Tailwind | `tailwind.config.ts` + `@tailwind` directives | **Tailwind v4**: use `@import 'tailwindcss'` + `@theme { }` CSS directive, no config file |
| Turbopack | Optional (`--turbopack` flag) | **Default** for `next dev` and `next build` |
| `revalidateTag` | Single arg | **Two args required**: `revalidateTag(tag, cacheLifeProfile)` |

---



### ✅ Completed
- Requirements document (11 requirements, EARS format)
- Design document (architecture, data models, API endpoints, design tokens, DnD design, kit generation flow)
- Task list generated (23 top-level tasks, 45+ sub-tasks)
- `PROJECT_MEMORY.md` created and updated
- **Task 1 complete**: Next.js 16.2.9 scaffolded, all dependencies installed, vitest configured, .env files created

### 🔨 In Progress
- Implementation (task execution started)

### 📋 Upcoming
See `.kiro/specs/job-application-tracker/tasks.md` for the full task breakdown.

---

## File Structure (Target)

```
/
├── PROJECT_MEMORY.md              ← this file
├── .env                           ← gitignored
├── .env.example                   ← committed template
├── prisma/
│   └── schema.prisma
├── app/
│   ├── layout.tsx                 ← root layout, Inter font, ToastProvider
│   ├── globals.css                ← CSS design tokens
│   ├── (auth)/
│   │   ├── login/page.tsx
│   │   └── register/page.tsx
│   ├── (app)/
│   │   ├── board/page.tsx
│   │   └── profile/page.tsx
│   └── api/
│       ├── auth/
│       │   ├── register/route.ts
│       │   ├── login/route.ts
│       │   ├── logout/route.ts
│       │   └── me/route.ts
│       ├── jobs/
│       │   ├── route.ts           ← GET all, POST create
│       │   └── [id]/
│       │       ├── route.ts       ← GET, PATCH, DELETE
│       │       ├── stage/route.ts ← PATCH stage
│       │       └── kit/route.ts   ← POST generate kit
│       ├── profile/route.ts
│       ├── fetch-url/route.ts
│       └── gemini/generate/route.ts
├── components/
│   ├── KanbanBoard.tsx
│   ├── StageColumn.tsx
│   ├── JobCard.tsx
│   ├── JobDetailDrawer.tsx
│   ├── JobIntakeModal.tsx
│   ├── AuthForm.tsx
│   ├── ProfileEditor.tsx
│   └── ToastProvider.tsx
├── lib/
│   ├── auth.ts
│   ├── db.ts
│   ├── url-fetcher.ts
│   ├── gemini.ts
│   └── validators.ts
├── types/
│   └── domain.ts
├── proxy.ts                           ← route protection (Next.js 16: replaces middleware.ts)
└── .kiro/specs/job-application-tracker/
    ├── requirements.md
    ├── design.md
    └── tasks.md
```

---

## How to Run (Once Built)

```bash
# Install dependencies
npm install

# Set up environment
cp .env.example .env
# Fill in DATABASE_URL, JWT_SECRET, GEMINI_API_KEY

# Initialize database
npx prisma migrate dev --name init

# Start development server
npm run dev

# Run tests
npx vitest --run
```

---

## Known Issues / Risks

| Issue | Severity | Notes |
|---|---|---|
| Gemini response variability | Medium | JSON mode + validation + one retry mitigates this |
| URL fetching blocked by anti-scraping | Medium | Readability handles most job boards; some may block |
| SQLite concurrent writes | Low | Single-user app; concurrent write risk is negligible |
| Session cookie `Secure` flag in dev | Low | Set `NODE_ENV=development` to relax; production requires HTTPS |
