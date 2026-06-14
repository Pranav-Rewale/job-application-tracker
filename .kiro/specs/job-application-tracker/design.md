# Design Document — Job Application Tracker

## Overview

The Job Application Tracker is a full-stack web application that gives a single user a
private, persistent Kanban board for managing job applications and generating AI-assisted
application materials. Every piece of state lives server-side and is scoped to the
authenticated user's account so the board remains consistent across devices and sessions.

### Key design goals

- **Privacy-first**: All routes except `/login` and `/register` require a valid session.
  No data is ever shared between users.
- **Thin client**: The browser renders state and handles interaction; all persistence,
  URL fetching, and AI requests are handled by Next.js API routes so no secret key ever
  reaches the client.
- **Linear-inspired aesthetics**: Near-pure-black canvas, four-step surface ladder,
  lavender-blue single accent, Inter typeface, no drop shadows, no pill CTAs.
- **Accessible drag-and-drop**: `@dnd-kit` provides pointer, touch, and keyboard support
  out of the box.

### Research summary

| Concern | Chosen approach | Rationale |
|---|---|---|
| Framework | Next.js 14 (App Router) | Co-locates frontend and API routes; Server Components reduce client bundle; strong TypeScript support |
| Database | SQLite via Prisma ORM | Zero-setup file database ideal for a single-user/self-hosted app; trivially swappable to Postgres via one Prisma config change |
| Auth | Custom JWT in httpOnly cookie (bcryptjs + jose) | No external dependency; 30-day rolling session implemented with `Max-Age`; httpOnly prevents JS access |
| Drag-and-drop | `@dnd-kit/core` + `@dnd-kit/sortable` | Actively maintained; supports pointer, touch, keyboard; composable sensor API; tree-shaken |
| AI | `@google/genai` server-side only | Official Google SDK; `generateContent` with structured prompt on `gemini-2.5-flash`; key read from `process.env` exclusively |
| URL fetching | `node-fetch` + `@mozilla/readability` + `jsdom` | Readability strips boilerplate from HTML; same pipeline as Firefox Reader View |
| Styling | Tailwind CSS with custom design tokens | Utility-first; design tokens mapped to CSS variables so the Linear design system is enforced at build time |

---

## Architecture

### System overview

```
┌────────────────────────────────────────────────────────────┐
│  Browser                                                   │
│  React (client components)                                 │
│  • KanbanBoard, JobCard, JobDetailDrawer                   │
│  • AuthForms, ProfileEditor                                │
│  • All state managed via SWR / React context               │
└──────────────────┬─────────────────────────────────────────┘
                   │  HTTPS  (cookie: session_token httpOnly)
┌──────────────────▼─────────────────────────────────────────┐
│  Next.js 14 (App Router)  — Node.js runtime                │
│                                                            │
│  app/                                                      │
│  ├── (auth)/login, register  — public pages                │
│  ├── (app)/board             — protected page              │
│  ├── (app)/profile           — protected page              │
│  └── api/                                                  │
│      ├── auth/register, login, logout, me                  │
│      ├── jobs/               CRUD + stage move             │
│      ├── jobs/[id]/kit       kit generation                │
│      ├── fetch-url           URL proxy                     │
│      └── gemini/generate     Gemini proxy                  │
│                                                            │
│  Middleware (middleware.ts)                                 │
│  • Validates session_token on every /api and /(app) route  │
│  • Redirects unauthenticated requests to /login            │
└──────────────────┬─────────────────────────────────────────┘
                   │
       ┌───────────┴──────────┐
       │                      │
┌──────▼──────┐    ┌──────────▼──────────┐
│  SQLite DB  │    │  External services  │
│  (Prisma)   │    │  • Gemini API       │
│  dev.db     │    │  • Job posting URLs │
└─────────────┘    └─────────────────────┘
```

### Request lifecycle — protected page load

1. Browser requests `/board`.
2. `middleware.ts` intercepts, reads `session_token` cookie, verifies JWT signature and
   expiry with `jose`.
3. Valid → Next.js renders the Server Component; invalid/absent → redirect to `/login`.
4. Server Component fetches jobs from Prisma (scoped to `userId`), passes as props to the
   client `KanbanBoard` component.
5. Client hydrates; SWR takes over incremental mutations.

### Request lifecycle — kit generation

1. User clicks "Generate Kit" on a job card.
2. Client `POST /api/jobs/:id/kit` (cookie attached automatically).
3. API route verifies session, loads job from DB (ownership check), loads user profile.
4. Constructs a structured prompt and calls `POST /api/gemini/generate` internally
   (same process, no extra network hop — direct function call in server context).
5. `gemini/generate` calls `@google/genai` with `process.env.GEMINI_API_KEY`.
6. Parsed four-part response written to `Kit` table; API returns 200 with kit payload.
7. Client updates UI, re-enables button.

---

## Components and Interfaces

### Page components (Next.js App Router)

| Route | Component | Notes |
|---|---|---|
| `/login` | `LoginPage` | Public; redirects to `/board` if session valid |
| `/register` | `RegisterPage` | Public; same redirect |
| `/board` | `BoardPage` | Protected Server Component; initial SSR of jobs |
| `/profile` | `ProfilePage` | Protected; edit user profile text |

### UI components

#### `KanbanBoard`
- Wraps the five `StageColumn` components.
- Hosts `DndContext` from `@dnd-kit/core` with `PointerSensor`, `TouchSensor`,
  `KeyboardSensor`.
- Manages optimistic state: on `DragEndEvent` it immediately moves the card in local
  state, fires `PATCH /api/jobs/:id/stage`, reverts on error.

```typescript
interface KanbanBoardProps {
  initialJobs: Job[];
}
```

#### `StageColumn`
- Receives `stage: Stage` and `jobs: Job[]`.
- Uses `useDroppable` with `id = stage`.
- Renders header with stage name + count badge.
- Renders empty-state slot when `jobs.length === 0`.

```typescript
interface StageColumnProps {
  stage: Stage;
  jobs: Job[];
  isOver: boolean; // drag-over highlight
}
```

#### `JobCard`
- Uses `useDraggable` with `id = job.id`.
- Displays job title and company name.
- On click: opens `JobDetailDrawer`.
- Visual states: default, dragging (opacity 0.4 + drag ghost), drag-over-target highlight.

```typescript
interface JobCardProps {
  job: Job;
  onOpen: (jobId: string) => void;
}
```

#### `JobDetailDrawer`
- Side-drawer (slide-in from right) showing all job fields.
- Tabs: Details | Kit.
- Details tab: editable fields, save/discard, delete button.
- Kit tab: "Generate Kit" button, progress indicator, four kit output panels with copy
  buttons.

```typescript
interface JobDetailDrawerProps {
  job: Job;
  kit: Kit | null;
  onClose: () => void;
  onJobUpdate: (updated: Job) => void;
  onJobDelete: (jobId: string) => void;
  onKitGenerated: (kit: Kit) => void;
}
```

#### `JobIntakeModal`
- Modal with URL input and textarea for pasted text (mutually exclusive with visual state).
- Validates on submit; shows progress while fetching URL.

```typescript
interface JobIntakeModalProps {
  onCreated: (job: Job) => void;
  onClose: () => void;
}
```

#### `AuthForm`
- Shared component for login and register forms.
- Controlled inputs; inline field-level error messages.
- Submit disables button while request is in flight.

```typescript
interface AuthFormProps {
  mode: 'login' | 'register';
  onSuccess: () => void;
}
```

#### `ProfileEditor`
- Single `<textarea>` with character counter.
- Save button calls `PUT /api/profile`.
- Optimistic feedback: "Saved" toast on success, error toast with retry on failure.

### Server-side modules

#### `lib/auth.ts`
- `hashPassword(plain: string): Promise<string>` — bcryptjs, cost 12.
- `verifyPassword(plain: string, hash: string): Promise<boolean>`.
- `signToken(userId: string): Promise<string>` — jose `SignJWT`, HS256, 30-day expiry.
- `verifyToken(token: string): Promise<{ userId: string } | null>`.
- `setSessionCookie(res, token)` / `clearSessionCookie(res)` — httpOnly, Secure, SameSite=Lax.

#### `lib/db.ts`
- Singleton Prisma Client export (avoids connection pool exhaustion in dev hot-reload).

#### `lib/url-fetcher.ts`
- `fetchJobDescription(url: string): Promise<string>` — `node-fetch` with 30 s timeout,
  `@mozilla/readability` + `jsdom` for text extraction, truncated to 50 000 chars.

#### `lib/gemini.ts`
- `generateKit(jobDescription: string, userProfile: string): Promise<KitOutput>`.
- Constructs the four-part prompt; calls `@google/genai`; parses response into
  `{ coverLetter, resumeBullets, interviewQuestions, companyBrief }`.
- Throws `GeminiError` with reason code on API errors or timeout.

---

## Data Models

### Prisma schema

```prisma
// prisma/schema.prisma

generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "sqlite"
  url      = env("DATABASE_URL") // e.g. "file:./dev.db"
}

model User {
  id           String   @id @default(cuid())
  email        String   @unique
  passwordHash String
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt
  jobs         Job[]
  profile      Profile?
}

model Job {
  id          String   @id @default(cuid())
  userId      String
  user        User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  title       String   // 1–200 chars
  company     String   // 1–200 chars
  location    String   @default("")  // 0–200 chars
  salary      String   @default("")  // 0–100 chars
  sourceUrl   String   @default("")  // 0–2048 chars
  notes       String   @default("")  // 0–10,000 chars
  description String   @default("")  // 0–20,000 chars (extracted or pasted)
  stage       Stage    @default(WISHLIST)
  addedAt     DateTime @default(now())
  updatedAt   DateTime @updatedAt
  kit         Kit?

  @@index([userId])
}

model Kit {
  id                 String   @id @default(cuid())
  jobId              String   @unique
  job                Job      @relation(fields: [jobId], references: [id], onDelete: Cascade)
  coverLetter        String   // up to ~4000 chars (500 words)
  resumeBullets      String   // JSON array of 3–8 strings
  interviewQuestions String   // JSON array of exactly 5 strings
  companyBrief       String   // up to ~6000 chars (750 words)
  generatedAt        DateTime @default(now())
  updatedAt          DateTime @updatedAt
}

model Profile {
  id        String   @id @default(cuid())
  userId    String   @unique
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  content   String   // 1–20,000 chars
  updatedAt DateTime @updatedAt
}

enum Stage {
  WISHLIST
  APPLIED
  INTERVIEWING
  OFFER
  REJECTED
}
```

### TypeScript domain types (client + server shared)

```typescript
// types/domain.ts

export type Stage =
  | 'WISHLIST'
  | 'APPLIED'
  | 'INTERVIEWING'
  | 'OFFER'
  | 'REJECTED';

export const STAGE_ORDER: Stage[] = [
  'WISHLIST',
  'APPLIED',
  'INTERVIEWING',
  'OFFER',
  'REJECTED',
];

export const STAGE_LABELS: Record<Stage, string> = {
  WISHLIST:     'Wishlist',
  APPLIED:      'Applied',
  INTERVIEWING: 'Interviewing',
  OFFER:        'Offer',
  REJECTED:     'Rejected',
};

export interface Job {
  id:          string;
  title:       string;
  company:     string;
  location:    string;
  salary:      string;
  sourceUrl:   string;
  notes:       string;
  description: string;
  stage:       Stage;
  addedAt:     string; // ISO 8601
  updatedAt:   string;
}

export interface Kit {
  id:                 string;
  jobId:              string;
  coverLetter:        string;
  resumeBullets:      string[];
  interviewQuestions: string[];
  companyBrief:       string;
  generatedAt:        string;
}

export interface UserProfile {
  content:   string;
  updatedAt: string;
}
```

### Field constraints summary

| Model | Field | Constraint |
|---|---|---|
| User | email | RFC 5321, ≤254 chars, unique |
| User | passwordHash | bcrypt of 8–128 char plain password |
| Job | title | 1–200 chars, required |
| Job | company | 1–200 chars, required |
| Job | location | 0–200 chars |
| Job | salary | 0–100 chars |
| Job | sourceUrl | 0–2048 chars, must be valid URL if non-empty |
| Job | notes | 0–10,000 chars |
| Job | description | 0–20,000 chars (stored) / up to 50,000 chars raw input before trimming |
| Profile | content | 1–20,000 chars |

---

## API Endpoints

All routes under `/api` return JSON. Protected routes require `session_token` cookie.
Field validation is performed with `zod` schemas before any DB interaction.

### Authentication

#### `POST /api/auth/register`
- Body: `{ email: string, password: string }`
- Validates email format (RFC 5321, ≤254 chars) and password length (8–128 chars).
- Checks email uniqueness; 409 if duplicate.
- Creates `User`, hashes password with bcrypt (cost 12), signs JWT, sets cookie.
- Returns `201 { user: { id, email } }`.

#### `POST /api/auth/login`
- Body: `{ email: string, password: string }`
- Looks up user by email; `bcrypt.compare` password hash.
- Signs JWT, sets `session_token` httpOnly cookie with `Max-Age = 30 * 24 * 3600`.
- Returns `200 { user: { id, email } }`.
- Returns `401 { error: "Invalid credentials" }` for any mismatch (email not found or wrong password — same message to avoid enumeration).

#### `POST /api/auth/logout`
- Clears `session_token` cookie (Set-Cookie with `Max-Age=0`).
- Returns `200 {}`.

#### `GET /api/auth/me`
- Returns `200 { user: { id, email } }` if session valid, `401` otherwise.
- Used by the client on hydration to confirm session state.

### Jobs

All job endpoints are protected and filter by `userId` from the verified session.

#### `GET /api/jobs`
- Returns `200 { jobs: Job[] }` — all jobs for the authenticated user, ordered by `addedAt` descending.

#### `POST /api/jobs`
- Body: `{ url?: string, text?: string, title?: string, company?: string }`
- Validates input per Requirement 2; calls `url-fetcher` if URL provided.
- Creates `Job` with `stage = WISHLIST`.
- Returns `201 { job: Job }`.

#### `GET /api/jobs/:id`
- Returns `200 { job: Job, kit: Kit | null }`.
- Returns `404` if job not found or belongs to different user.

#### `PATCH /api/jobs/:id`
- Body: Partial job fields (title, company, location, salary, sourceUrl, notes).
- Validates per field constraints.
- Returns `200 { job: Job }`.

#### `PATCH /api/jobs/:id/stage`
- Body: `{ stage: Stage }`
- Returns `200 { job: Job }`.

#### `DELETE /api/jobs/:id`
- Deletes job and cascades to associated Kit.
- Returns `204`.

### Kits

#### `POST /api/jobs/:id/kit`
- Verifies job ownership; loads job description and user profile.
- Handles partial input per Requirement 8.4 (proceeds with whatever is available).
- Calls `lib/gemini.ts`; validates response (exactly 5 interview questions, 3–8 bullets).
- Upserts `Kit` record (replace if exists).
- Returns `200 { kit: Kit }`.
- Returns `503 { error: string, code: "GEMINI_ERROR" | "TIMEOUT" }` on Gemini failure.

### Profile

#### `GET /api/profile`
- Returns `200 { profile: UserProfile | null }`.

#### `PUT /api/profile`
- Body: `{ content: string }`
- Validates 1–20,000 chars.
- Upserts profile; returns `200 { profile: UserProfile }`.

### URL Fetcher

#### `POST /api/fetch-url`
- Body: `{ url: string }`
- Server-side fetches URL (30 s timeout), extracts text via Readability.
- Returns `200 { text: string }` (up to 50,000 chars).
- Returns `422 { error: string }` on fetch/parse failure.

---

## Authentication Flow

### Session token design

- Algorithm: HS256 (HMAC-SHA256) via `jose`.
- Payload: `{ sub: userId, iat, exp }`. Expiry = `iat + 30 days`.
- Secret: `process.env.JWT_SECRET` (≥256-bit random string).
- Transport: `Set-Cookie: session_token=<jwt>; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=2592000`.

### Rolling sessions

On every successful authenticated request, the API route re-issues the cookie with a
refreshed `Max-Age = 2592000` (30 days). This implements "30 days of inactivity" expiry:
the session lives for 30 days from the last request, not from login.

### Middleware

`middleware.ts` runs on the Edge runtime and intercepts all paths matching
`/(app)/:path*` and `/api/:path*` (except `/api/auth/login`, `/api/auth/register`):

```typescript
// Pseudocode
export async function middleware(req: NextRequest) {
  const token = req.cookies.get('session_token')?.value;
  const payload = token ? await verifyToken(token) : null;

  if (!payload) {
    if (req.nextUrl.pathname.startsWith('/api')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const loginUrl = new URL('/login', req.url);
    if (sessionExpired) loginUrl.searchParams.set('expired', '1');
    return NextResponse.redirect(loginUrl);
  }

  // Attach userId to request headers for API routes
  const res = NextResponse.next();
  res.headers.set('x-user-id', payload.userId);
  // Roll session cookie
  res.cookies.set('session_token', await signToken(payload.userId), cookieOptions);
  return res;
}
```

### Registration flow

```
Client                    API /auth/register              DB
  │                              │                         │
  │── POST {email, password} ───>│                         │
  │                              │── validate zod schema   │
  │                              │── check email unique ──>│
  │                              │<── exists? ─────────────│
  │                              │── bcrypt.hash(pw, 12)   │
  │                              │── prisma.user.create ──>│
  │                              │── signToken(userId)      │
  │                              │── Set-Cookie(httpOnly)   │
  │<── 201 {user} ──────────────│                         │
  │── redirect /board            │                         │
```

### Login flow

```
Client                    API /auth/login                 DB
  │                              │                         │
  │── POST {email, password} ───>│                         │
  │                              │── prisma.user.findUnique>│
  │                              │<── user | null ──────────│
  │                              │── bcrypt.compare         │
  │                              │   (timing-safe)          │
  │                              │── signToken(userId)      │
  │                              │── Set-Cookie(httpOnly)   │
  │<── 200 {user} ──────────────│                         │
  │── redirect /board            │                         │
```

---

## Design Token Mapping

### CSS custom properties

The following custom properties are defined in `app/globals.css` and consumed by Tailwind
via `tailwind.config.ts`. All tokens are design-system enforced; no hardcoded color values
appear in component files.

```css
/* app/globals.css */
:root {
  /* Canvas & surfaces */
  --color-canvas:    #010102;
  --color-surface-1: #0d0e11;
  --color-surface-2: #13151a;
  --color-surface-3: #1a1d24;
  --color-surface-4: #21242d;

  /* Borders */
  --color-border:    #23252a;

  /* Accent (lavender-blue) */
  --color-accent:        #5e6ad2;
  --color-accent-hover:  #828fff;
  --color-accent-focus:  #5e69d1;

  /* Typography */
  --color-text-primary:   #f0f0f2;
  --color-text-secondary: #8b8fa8;
  --color-text-tertiary:  #555870;

  /* Semantic */
  --color-error:   #e5534b;
  --color-success: #3fb950;
  --color-warning: #d29922;

  /* Spacing base: 4px */
  --space-1:  4px;
  --space-2:  8px;
  --space-3:  12px;
  --space-4:  16px;
  --space-6:  24px;
  --space-8:  32px;
  --space-12: 48px;
  --space-24: 96px;

  /* Radius */
  --radius-card:   12px;
  --radius-button: 8px;
  --radius-input:  8px;

  /* Typography */
  --font-sans: 'Inter', 'SF Pro Display', -apple-system, system-ui, sans-serif;
}
```

### Tailwind configuration

```javascript
// tailwind.config.ts (excerpt)
module.exports = {
  theme: {
    extend: {
      colors: {
        canvas:    'var(--color-canvas)',
        surface: {
          1: 'var(--color-surface-1)',
          2: 'var(--color-surface-2)',
          3: 'var(--color-surface-3)',
          4: 'var(--color-surface-4)',
        },
        border:  'var(--color-border)',
        accent:  {
          DEFAULT: 'var(--color-accent)',
          hover:   'var(--color-accent-hover)',
          focus:   'var(--color-accent-focus)',
        },
        text: {
          primary:   'var(--color-text-primary)',
          secondary: 'var(--color-text-secondary)',
          tertiary:  'var(--color-text-tertiary)',
        },
        error:   'var(--color-error)',
        success: 'var(--color-success)',
      },
      borderRadius: {
        card:   'var(--radius-card)',
        button: 'var(--radius-button)',
        input:  'var(--radius-input)',
      },
      fontFamily: {
        sans: 'var(--font-sans)',
      },
    },
  },
};
```

### Component visual specification

| Element | Background | Border | Radius | Shadow |
|---|---|---|---|---|
| Page canvas | `canvas` (#010102) | — | — | none |
| Stage column | `surface-1` | 1px `border` | `card` (12px) | none |
| Job card | `surface-2` | 1px `border` | `card` (12px) | none |
| Job card (hover) | `surface-3` | 1px `border` | `card` (12px) | none |
| Detail drawer | `surface-1` | 1px left `border` | — | none |
| Modal backdrop | rgba(1,1,2,0.72) | — | — | none |
| Modal panel | `surface-2` | 1px `border` | `card` (12px) | none |
| Primary button | `accent` | none | `button` (8px) | none |
| Primary button (hover) | `accent-hover` | none | `button` (8px) | none |
| Secondary button | `surface-3` | 1px `border` | `button` (8px) | none |
| Text input | `surface-2` | 1px `border` | `input` (8px) | none |
| Text input (focus) | `surface-2` | 2px `accent-focus` | `input` (8px) | none |
| Stage count badge | `surface-3` | 1px `border` | `button` (8px) | none |
| Empty-state slot | transparent | 1px dashed `border` | `card` (12px) | none |

### Typography specification

| Usage | Size | Weight | Letter-spacing |
|---|---|---|---|
| Display / page title | 28px+ | 600 | ≤ −0.6px |
| Section heading (h2) | 20px | 600 | −0.4px |
| Card heading | 14px | 600 | −0.2px |
| Body / labels | 14px | 400 | 0 |
| Secondary/caption | 12px | 400 | 0 |
| Monospace (kit output) | 13px | 400 | 0 |

### Drag-and-drop visual states

| State | Job card | Target column |
|---|---|---|
| Idle | `surface-2` fill, 1px `border` | `surface-1` fill |
| Drag active (source) | opacity 0.4, `surface-2` fill | — |
| Drag ghost (overlay) | `surface-3` fill, 1px `accent` border, rotate(2deg) | — |
| Valid drop target | — | 1px `accent` border + `surface-2` overlay tint |
| Current stage (invalid DnD target by spec) | — | no tint |

---

## Drag-and-Drop Interaction Design

### Library choice: `@dnd-kit`

`@dnd-kit` is chosen over `react-beautiful-dnd` (unmaintained) and HTML5 native DnD
(no touch support). It provides modular sensors, customizable collision detection, and
accessible keyboard DnD.

### Sensor configuration

```typescript
const sensors = useSensors(
  useSensor(PointerSensor, {
    activationConstraint: { distance: 8 }, // 8px move before drag starts
  }),
  useSensor(TouchSensor, {
    activationConstraint: { delay: 150, tolerance: 5 },
  }),
  useSensor(KeyboardSensor, {
    coordinateGetter: sortableKeyboardCoordinates,
  }),
);
```

The 8px pointer distance threshold prevents accidental drags when clicking a card to open
the detail drawer.

### Collision detection

`rectIntersection` is used. This fires when the centre of the dragged card's bounding rect
enters any column rect — preferable to `closestCenter` which fires based on distance to
column midpoints and can feel laggy when columns are wide.

### Drag lifecycle

```
onDragStart(event)
  → set activeJob = event.active.data.current.job
  → card source becomes semi-transparent (via isDragging CSS class)

onDragOver(event)
  → set overId = event.over?.id  (column stage value or null)
  → columns highlight/unhighlight reactively

onDragEnd(event)
  const { active, over } = event;
  
  if (!over || over.id === active.data.current.job.stage) {
    // dropped on current column or outside all columns → no-op
    reset activeJob, overId;
    return;
  }
  
  // Optimistic update
  dispatch({ type: 'MOVE_JOB', jobId: active.id, stage: over.id });
  
  // Persist
  patchJobStage(active.id, over.id)
    .catch(() => {
      dispatch({ type: 'REVERT_JOB', jobId: active.id });
      showErrorToast('Stage update failed — changes reverted.');
    });
  
  reset activeJob, overId;
```

### DragOverlay

A `DragOverlay` portal renders the ghost card at the pointer. This avoids the default
behaviour of the card jumping to follow the pointer within the DOM and ensures the ghost
can render above drawers and modals.

```typescript
<DragOverlay>
  {activeJob ? <JobCard job={activeJob} isOverlay /> : null}
</DragOverlay>
```

### Keyboard DnD flow

1. Tab to a `JobCard`; it receives focus (2px `accent-focus` ring).
2. Press `Space` or `Enter` to "pick up".
3. Arrow keys move the ghost between columns; columns announce via `aria-live`.
4. `Space`/`Enter` drops; `Escape` cancels.

### Touch support

`TouchSensor` with a 150 ms hold + 5px tolerance activates drag on mobile. The drag ghost
follows the finger. Column targets have `min-height: 200px` so they remain hittable even
when empty.

### Responsive DnD behaviour

Below 768 px, columns stack vertically. Drag-and-drop still works using pointer/touch
sensors; the user scrolls to the target column and drops. Column order is top-to-bottom
in the same left-to-right STAGE_ORDER.

---

## Kit Generation Flow

### Prompt construction

```typescript
function buildKitPrompt(jobDescription: string, userProfile: string): string {
  return `
You are an expert job application coach. Generate a complete application kit for the following job.

## Job Description
${jobDescription || '(not provided)'}

## Candidate Background
${userProfile || '(not provided)'}

Respond with a JSON object matching this exact schema:
{
  "coverLetter": "<string, max 500 words>",
  "resumeBullets": ["<bullet 1>", ..., "<bullet N>"],  // 3–8 items
  "interviewQuestions": ["<q1>", "<q2>", "<q3>", "<q4>", "<q5>"],  // exactly 5
  "companyBrief": "<string, max 750 words>"
}

Rules:
- coverLetter: professional tone, tailored to the job and candidate
- resumeBullets: start each with an action verb, quantify achievements
- interviewQuestions: predict what the interviewer will ask, not what to ask them
- companyBrief: summarise company mission, culture, products, and relevant news
- Return ONLY the JSON object, no markdown fences, no extra keys
`.trim();
}
```

### Structured JSON mode

`@google/genai` supports a `responseMimeType: 'application/json'` generation config.
This is enabled to reduce hallucinated non-JSON output:

```typescript
const response = await ai.models.generateContent({
  model: 'gemini-2.5-flash',
  contents: buildKitPrompt(jobDescription, userProfile),
  config: {
    responseMimeType: 'application/json',
    temperature: 0.7,
  },
});
```

### Response validation

After receiving the JSON response the server validates:

1. Parse JSON — if invalid, throw `GeminiParseError`.
2. Verify `interviewQuestions.length === 5` — if not, throw `GeminiValidationError`.
3. Verify `resumeBullets.length >= 3 && <= 8`.
4. Verify all four keys are non-empty strings (or arrays).

On validation failure the server retries once with temperature = 0.4 before returning 503.

### Retry logic (Requirement 10.6)

The client is responsible for the user-facing "up to 3 retries". Each click of "Retry" on
the error state triggers a new `POST /api/jobs/:id/kit`. The server does not track retry
count; the client maintains `retryCount` state and disables the retry button after 3.

### Progress indicator

The client sets `isGenerating = true` immediately on button click. The API call can take
up to 60 s. A spinner + "Generating your kit…" label is shown. If the API call resolves in
under 1 s (edge case) the spinner is shown for at least 400 ms to prevent flash.

---

## Error Handling

### Error taxonomy

| Code | HTTP | Meaning |
|---|---|---|
| `VALIDATION_ERROR` | 400 | Input failed zod schema validation |
| `UNAUTHORIZED` | 401 | Missing or invalid session |
| `FORBIDDEN` | 403 | Resource belongs to another user |
| `NOT_FOUND` | 404 | Resource not found |
| `CONFLICT` | 409 | Duplicate (e.g., email already registered) |
| `URL_FETCH_ERROR` | 422 | URL could not be fetched or parsed |
| `GEMINI_ERROR` | 503 | Gemini API returned error |
| `TIMEOUT` | 504 | URL fetch or Gemini request exceeded timeout |
| `INTERNAL_ERROR` | 500 | Unexpected server error |

All error responses follow:
```json
{ "error": "Human-readable message", "code": "ERROR_CODE" }
```

### Client-side error handling

- **Toast notifications**: Non-blocking, dismissible, positioned bottom-right.
  Auto-dismiss after 5 s. Max 3 toasts stacked.
- **Inline field errors**: Form fields show red border + message below for validation errors.
- **Optimistic revert**: Stage moves revert with toast on persist failure.
- **Retry surfaces**: Kit generation failure and profile save failure both show a retry
  option inline (not just in a toast).
- **Session expiry**: Middleware sets `?expired=1` on redirect; login page reads this and
  shows a dismissible banner: "Your session has expired. Please sign in again."
- **Load failure**: If `GET /api/jobs` fails, the board renders all five empty columns
  with a dismissible error banner at the top.

### Server-side error handling

- All API routes are wrapped in a `withErrorHandler` HOC that catches unhandled errors,
  logs them to `console.error` (structured JSON), and returns `500 { error: "Internal server error", code: "INTERNAL_ERROR" }`.
- The Gemini call is wrapped in a `Promise.race` against a `AbortController` timeout of
  60 000 ms; timeout resolves to `{ code: "TIMEOUT" }`.
- URL fetcher aborts via `AbortController` at 30 000 ms.
- Database errors from Prisma (`PrismaClientKnownRequestError`) are caught and mapped to
  semantic HTTP responses (e.g., `P2002 = 409 CONFLICT`).

### Validation layer

All incoming bodies are parsed with `zod` schemas before any DB call. Zod `safeParse` is
used; invalid results short-circuit with `400 VALIDATION_ERROR` and include a `fields`
key listing which fields failed and why.

---

## Testing Strategy

### Overview

This application combines UI interaction, data persistence, and AI integration. A dual
approach is used:

- **Unit / property-based tests**: Test pure functions (validation, prompt construction,
  kit response parsing, token building). Run with `vitest`.
- **Integration tests**: Test API route behaviour with a real SQLite test database.
  Run with `vitest` + `supertest`.
- **Component tests**: Render tests with `@testing-library/react`. Focus on auth forms,
  job card states, and detail drawer tabs.

### PBT library

`fast-check` is chosen for property-based testing. It has excellent TypeScript support,
composable arbitraries, and shrinking.

### Unit test targets (example-based)

- Auth: `hashPassword` / `verifyPassword` round-trip.
- Token: `signToken` / `verifyToken` round-trip; expired token returns null.
- URL validation: RFC-5321 email regex.
- Stage order: `STAGE_ORDER` has exactly 5 unique values.

### Property-based test targets

Properties derived from acceptance criteria are listed in the Correctness Properties section.
Each property test runs a minimum of **100 iterations** (fast-check default).

Tag format used in test files:
`// Feature: job-application-tracker, Property N: <property text>`

### Integration test targets

- `POST /api/auth/register` with duplicate email → 409.
- `POST /api/auth/login` with wrong password → 401 (no session set).
- `GET /api/jobs` without cookie → 401.
- `PATCH /api/jobs/:id/stage` with valid stage → 200; DB row updated.
- `DELETE /api/jobs/:id` → 204; cascades Kit deletion.
- `POST /api/jobs/:id/kit` with mocked Gemini → 200; Kit upserted.

### Property test configuration

```typescript
// vitest.config.ts
export default {
  test: {
    globals: true,
    environment: 'node',
  },
};

// Example property test structure
import fc from 'fast-check';

// Feature: job-application-tracker, Property 1: Job round-trip
test('Job round-trip preserves all fields', async () => {
  await fc.assert(
    fc.asyncProperty(jobArbitrary(), async (job) => {
      await db.job.create({ data: job });
      const retrieved = await db.job.findUnique({ where: { id: job.id } });
      expect(retrieved).toMatchObject(job);
    }),
    { numRuns: 100 }
  );
});
```

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions
of a system — essentially, a formal statement about what the system should do. Properties
serve as the bridge between human-readable specifications and machine-verifiable correctness
guarantees.*


### Property 1: Valid registration always creates an account and establishes a session

*For any* RFC 5321-conformant email (≤254 characters) and password of length 8–128 characters
that is not already associated with an existing account, submitting a registration request
SHALL result in a new User record in the database and a valid `session_token` cookie in the
response.

**Validates: Requirements 0.2**

---

### Property 2: Invalid credentials are always rejected at registration and login

*For any* email string that violates RFC 5321 format or exceeds 254 characters, or *for any*
password string with length < 8 or > 128, a registration submission SHALL be rejected (HTTP
4xx) and no User record SHALL be created. Likewise, *for any* credential pair where the email
is not in the user table or the password does not match the stored hash, a login submission
SHALL be rejected and no session cookie SHALL be set.

**Validates: Requirements 0.4, 0.7**

---

### Property 3: Each job appears in exactly one column matching its stage, and column counts are exact

*For any* collection of Job records (up to 1,000), when the Pipeline Board renders:
(a) every Job appears in exactly one Stage column — the column whose stage matches the Job's
`stage` field — and
(b) the count badge in each Stage column header equals the number of Job cards rendered in
that column.

**Validates: Requirements 1.2, 1.3**

---

### Property 4: Job creation always assigns Wishlist stage

*For any* valid job-creation input (URL or text within allowed bounds, non-empty title and
company), the newly created Job SHALL have `stage = WISHLIST` regardless of any other field
values.

**Validates: Requirements 2.3**

---

### Property 5: Job round-trip — writing then reading preserves all fields exactly

*For any* Job object with field values that satisfy the defined constraints (title 1–200,
company 1–200, location 0–200, salary 0–100, sourceUrl 0–2048 valid URL or empty, notes
0–10,000, description 0–20,000, any Stage value), writing the Job to the Job_Store and
subsequently reading it back by ID SHALL produce a Job record with identical field values
and Stage.

**Validates: Requirements 6.4**

---

### Property 6: Stage transitions are always persisted and readable

*For any* Job currently in stage S₁ and *for any* destination stage S₂ ≠ S₁, after the
system processes a stage-move operation, reading the Job from the Job_Store SHALL return the
Job with `stage = S₂`.

**Validates: Requirements 4.1, 4.2**

---

### Property 7: User data is isolated — a user's jobs and profile are never accessible to another user

*For any* two distinct authenticated users U₁ and U₂, *for any* Job or Profile owned by U₁,
all API requests made with U₂'s session cookie to access or modify that resource SHALL return
a 403 or 404 response and SHALL NOT return any data belonging to U₁.

**Validates: Requirements 6.7**

---

### Property 8: User Profile round-trip — writing then reading preserves text exactly

*For any* profile content string of length 1–20,000 characters, writing the content to the
Profile_Store and subsequently reading it back SHALL produce a string that is character-for-character
identical to the original.

**Validates: Requirements 7.8**

---

### Property 9: Generated kit always satisfies structural constraints

*For any* kit generation request (with any combination of non-empty job description and/or
non-empty user profile), the Kit produced by the Kit_Generator SHALL contain exactly five
interview questions (no more, no fewer), between 3 and 8 resume bullets (inclusive), a
non-empty cover letter, and a non-empty company brief.

**Validates: Requirements 8.2, 8.5**

---

### Property 10: Kit round-trip — persisted kit is retrievable with identical outputs

*For any* successfully generated Kit, after the Kit is persisted to the Job_Store, reading
the Kit back by its associated Job ID SHALL return a Kit whose `coverLetter`, `resumeBullets`,
`interviewQuestions`, and `companyBrief` fields are identical to the originally generated
values.

**Validates: Requirements 9.1**
