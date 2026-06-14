# Implementation Plan: Job Application Tracker

## Overview

Build a full-stack Next.js 14 (App Router) web application for managing job applications
on a Kanban board, with AI-assisted kit generation via Gemini. The implementation follows
the architecture defined in the design document: SQLite + Prisma for persistence, custom
JWT auth in httpOnly cookies, `@dnd-kit` for drag-and-drop, and a Linear-inspired dark
design system enforced through Tailwind CSS design tokens.

Tasks are ordered to minimize hanging code: infrastructure first, then server-side modules,
then API routes, then UI components, wired together at each stage.

---

## Tasks

- [x] 1. Project scaffolding and environment setup
  - Initialize Next.js 14 project with `--app` router and TypeScript
  - Install all required dependencies: `prisma`, `@prisma/client`, `bcryptjs`, `jose`,
    `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`, `@google/genai`,
    `node-fetch`, `@mozilla/readability`, `jsdom`, `zod`, `fast-check`, `vitest`,
    `@testing-library/react`, `@testing-library/jest-dom`, `supertest`
  - Install dev type packages: `@types/bcryptjs`, `@types/jsdom`, `@types/supertest`,
    `@types/node`
  - Create `vitest.config.ts` with `globals: true` and `environment: 'node'`
  - Create `.env.example` documenting `DATABASE_URL`, `JWT_SECRET`, and `GEMINI_API_KEY`
  - Create `.env` with concrete local values (gitignored)
  - Create `PROJECT_MEMORY.md` at the project root documenting the stack, key decisions,
    directory structure, and environment variable requirements
  - _Requirements: 10.1 (API key server-side only), 6.7 (JWT_SECRET security)_

- [x] 2. Design token setup
  - [x] 2.1 Configure CSS custom properties and Tailwind tokens
    - Write all CSS custom properties (`--color-canvas`, `--color-surface-1` through `4`,
      `--color-border`, `--color-accent` variants, text palette, semantic colors, spacing
      scale, and radius tokens) into `app/globals.css` exactly as specified in the design
    - Configure `tailwind.config.ts` to extend colors with `canvas`, `surface.{1–4}`,
      `border`, `accent`, `text.{primary,secondary,tertiary}`, `error`, `success`;
      extend `borderRadius` with `card`, `button`, `input`; set `fontFamily.sans` to
      the Inter stack
    - Import Inter from `next/font/google` in `app/layout.tsx` and apply the CSS variable
    - Verify the canvas background renders on the root layout
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.6_

- [x] 3. Database schema and Prisma setup
  - [x] 3.1 Define Prisma schema and run initial migration
    - Create `prisma/schema.prisma` with `User`, `Job`, `Kit`, `Profile` models and the
      `Stage` enum exactly as specified in the design data models section
    - Add `@@index([userId])` on `Job`
    - Run `prisma migrate dev --name init` to create `dev.db` and generate the Prisma client
    - _Requirements: 3.1 (field constraints), 6.4 (round-trip), 9.1 (Kit cascade)_
  - [x] 3.2 Create Prisma singleton client
    - Write `lib/db.ts` exporting a singleton `PrismaClient` instance using the
      `globalThis` pattern to prevent connection exhaustion during hot-reload in dev
    - _Requirements: 6.1 (persistence reliability)_

- [x] 4. Domain types
  - [x] 4.1 Create shared TypeScript domain types
    - Write `types/domain.ts` with `Stage` union type, `STAGE_ORDER` array (exactly 5 values
      in Wishlist → Rejected order), `STAGE_LABELS` record, `Job`, `Kit`, and `UserProfile`
      interfaces as specified in the design
    - _Requirements: 1.1 (5 stages, fixed order), 3.1 (Job fields)_
  - [ ]* 4.2 Write property test for STAGE_ORDER invariants
    - **Property 3 (partial): STAGE_ORDER contains exactly 5 unique Stage values**
    - Verify `STAGE_ORDER.length === 5` and all values are unique
    - **Validates: Requirements 1.1**

- [x] 5. Server-side auth library
  - [x] 5.1 Implement `lib/auth.ts`
    - Implement `hashPassword(plain)` using `bcryptjs` with cost 12
    - Implement `verifyPassword(plain, hash)` using `bcrypt.compare`
    - Implement `signToken(userId)` using `jose` SignJWT with HS256, 30-day expiry, reading
      secret from `process.env.JWT_SECRET`
    - Implement `verifyToken(token)` returning `{ userId }` or `null` on any failure
    - Implement `setSessionCookie(res, token)` setting httpOnly, Secure, SameSite=Lax,
      Path=/, Max-Age=2592000
    - Implement `clearSessionCookie(res)` setting Max-Age=0
    - _Requirements: 0.1, 0.10, 10.1 (key server-side only)_
  - [ ]* 5.2 Write property test for auth token round-trip
    - **Property 1 (token part): signToken then verifyToken returns the original userId**
    - Use fast-check `fc.string()` arbitraries for userId values
    - Verify expired tokens (mock time) return null
    - **Validates: Requirements 0.2, 0.6**
  - [ ]* 5.3 Write property test for invalid credential rejection
    - **Property 2: Invalid passwords are always rejected**
    - Generate arbitrary password strings shorter than 8 or longer than 128 characters
    - Verify these are caught at the zod validation layer (use the zod schema)
    - **Validates: Requirements 0.4**

- [x] 6. Zod validation schemas
  - [x] 6.1 Create `lib/validators.ts` with all zod schemas
    - `registerSchema`: email (max 254, valid format), password (min 8, max 128)
    - `loginSchema`: email, password (non-empty)
    - `createJobSchema`: `url` (optional URL string), `text` (optional, max 50,000),
      `title` (optional, max 200), `company` (optional, max 200)
    - `patchJobSchema`: all editable fields as optional with their max-length constraints;
      `sourceUrl` must be a valid URL or empty string
    - `stageSchema`: `stage` enum matching `Stage` values
    - `profileSchema`: `content` (min 1, max 20,000)
    - Export a `withErrorHandler` HOC (or utility) that wraps API route handlers and
      catches unhandled errors, returning `500 { error, code: "INTERNAL_ERROR" }`
    - _Requirements: 0.4, 2.2, 2.8, 3.1, 3.8, 3.9, 3.10, 7.3_

- [x] 7. Next.js middleware for route protection
  - [x] 7.1 Implement `middleware.ts`
    - Match all `/(app)/:path*` and `/api/:path*` paths, excluding `/api/auth/login`
      and `/api/auth/register`
    - Verify `session_token` cookie with `verifyToken`; if invalid/absent and path is
      `/api`, return `401 { error: "Unauthorized" }`; if path is `/(app)`, redirect to
      `/login` (append `?expired=1` if token present but expired)
    - If valid: forward request with `x-user-id` header set to `payload.userId`; re-issue
      rolling session cookie via `setSessionCookie` with a freshly signed token
    - _Requirements: 0.8, 0.10, 0.11_

- [x] 8. Auth API routes
  - [x] 8.1 Implement `POST /api/auth/register`
    - Parse and validate body with `registerSchema`; return `400` on failure
    - Check email uniqueness via `prisma.user.findUnique`; return `409` if duplicate
    - Hash password, create user, sign token, set session cookie
    - Return `201 { user: { id, email } }`
    - _Requirements: 0.1, 0.2, 0.3, 0.4_
  - [x] 8.2 Implement `POST /api/auth/login`
    - Parse body; find user by email (return `401` for any mismatch — email not found or
      wrong password — with identical message to prevent enumeration)
    - On match: sign token, set cookie, return `200 { user: { id, email } }`
    - _Requirements: 0.5, 0.6, 0.7_
  - [x] 8.3 Implement `POST /api/auth/logout` and `GET /api/auth/me`
    - Logout: clear session cookie, return `200 {}`
    - Me: return `200 { user: { id, email } }` using `x-user-id` from middleware header;
      `401` if header absent
    - _Requirements: 0.9_

- [x] 9. Job API routes
  - [x] 9.1 Implement `GET /api/jobs` and `GET /api/jobs/[id]`
    - `GET /api/jobs`: read `userId` from `x-user-id` header; return all jobs ordered by
      `addedAt` descending as `200 { jobs: Job[] }`
    - `GET /api/jobs/[id]`: return `200 { job, kit }` or `404` if not found / belongs to
      another user
    - _Requirements: 1.5, 3.3, 9.2_
  - [x] 9.2 Implement `POST /api/jobs`
    - Validate with `createJobSchema`; if both URL and text provided, use URL and note
      precedence in response
    - If URL provided: call `lib/url-fetcher.ts`; on failure return `422`
    - Create job with `stage = WISHLIST`, return `201 { job }`
    - _Requirements: 2.1, 2.2, 2.3, 2.5, 2.6, 2.7, 2.8_
  - [x] 9.3 Implement `PATCH /api/jobs/[id]` and `PATCH /api/jobs/[id]/stage`
    - `PATCH /api/jobs/[id]`: validate editable fields with `patchJobSchema`; ownership
      check; return `200 { job }` or `404`
    - `PATCH /api/jobs/[id]/stage`: validate body with `stageSchema`; update `stage` field
      only; return `200 { job }`
    - _Requirements: 3.4, 3.5, 3.8, 3.9, 3.10, 4.1, 4.2_
  - [x] 9.4 Implement `DELETE /api/jobs/[id]`
    - Ownership check; delete job (Kit cascades via Prisma onDelete: Cascade); return `204`
    - _Requirements: 5.2, 5.3_

- [x] 10. Profile and URL-fetcher API routes
  - [x] 10.1 Implement `GET /api/profile` and `PUT /api/profile`
    - `GET`: return `200 { profile: UserProfile | null }` for the authenticated user
    - `PUT`: validate with `profileSchema`; upsert profile; return `200 { profile }`
    - _Requirements: 7.1, 7.2, 7.3, 7.5, 7.6_
  - [x] 10.2 Implement `lib/url-fetcher.ts` and `POST /api/fetch-url`
    - `fetchJobDescription(url)`: use `node-fetch` with a 30 s `AbortController` timeout;
      parse HTML with `jsdom` + `@mozilla/readability`; truncate to 50,000 characters;
      throw typed error on timeout or parse failure
    - `POST /api/fetch-url`: call `fetchJobDescription`; return `200 { text }` or
      `422 { error, code: "URL_FETCH_ERROR" }` / `504 { error, code: "TIMEOUT" }`
    - _Requirements: 2.1, 2.5_

- [x] 11. Gemini library and API route
  - [x] 11.1 Implement `lib/gemini.ts`
    - Implement `buildKitPrompt(jobDescription, userProfile)` as specified in the design
    - Implement `generateKit(jobDescription, userProfile)` using `@google/genai` with
      `gemini-2.5-flash`, `responseMimeType: 'application/json'`, `temperature: 0.7`
    - Wrap call in `Promise.race` against a 60 s `AbortController` timeout
    - Validate response: parse JSON, verify `interviewQuestions.length === 5`, verify
      `resumeBullets` length 3–8, verify all four fields non-empty
    - On validation failure, retry once with `temperature: 0.4` before throwing
      `GeminiError`
    - _Requirements: 8.2, 8.3, 8.4, 8.5, 10.1, 10.3, 10.4, 10.7_
  - [x] 11.2 Implement `POST /api/gemini/generate`
    - Protected route; delegates to `lib/gemini.ts`; maps `GeminiError` to
      `503 { error, code: "GEMINI_ERROR" | "TIMEOUT" }`
    - _Requirements: 10.2, 10.3, 10.4_
  - [x] 11.3 Implement `POST /api/jobs/[id]/kit`
    - Ownership check; load job description and user profile (proceed if either absent per
      Requirement 8.4)
    - If no profile exists, return `428 { error: "No profile saved", code: "NO_PROFILE" }`
      so the client can prompt the user (per Requirement 8.8)
    - Call `lib/gemini.ts`; on success, upsert `Kit` record; return `200 { kit }`
    - On error: return `503` without saving partial kit; preserve existing kit
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.6, 8.8, 8.9, 8.10, 9.1, 9.5, 9.6_
  - [x] 11.4 Write property test for kit structural constraints
    - **Property 9: Generated kit always satisfies structural constraints**
    - Use fast-check to generate arbitrary non-empty job description and profile strings
    - Mock `@google/genai` to return a valid JSON response; verify parsed kit has exactly
      5 interview questions and 3–8 resume bullets
    - Also test the validation path with out-of-range counts (e.g., 4 questions) → verify
      `GeminiValidationError` is thrown
    - **Validates: Requirements 8.2, 8.5**

- [x] 12. Checkpoint — API layer complete
  - Run `vitest --run` to confirm all existing tests pass
  - Verify `prisma migrate status` shows no pending migrations
  - Ask the user if any API route behavior needs adjustment before building UI

- [x] 13. Toast notification system
  - [x] 13.1 Implement `components/ToastProvider.tsx`
    - Create a React context-based toast system with `useToast()` hook exposing
      `showSuccess(message)`, `showError(message)`, and `dismiss(id)` functions
    - Auto-dismiss after 5 s; stack max 3 toasts; position bottom-right
    - Style toasts with `surface-3` background, `border` hairline, 12px `card` radius,
      no drop shadow; success uses `text-success`, error uses `text-error`
    - Wrap `app/layout.tsx` with `ToastProvider`
    - _Requirements: 11.8, 11.9_

- [x] 14. Auth UI pages
  - [x] 14.1 Implement `AuthForm` component and auth pages
    - Create `components/AuthForm.tsx` with controlled email/password inputs, inline
      field-level validation messages, and a submit button that disables while in-flight
    - Style inputs with `surface-2` background, 1px `border`, `input` (8px) radius,
      2px `accent-focus` focus ring; primary button with `accent` background, `button`
      (8px) radius — no pill shape
    - Create `app/(auth)/login/page.tsx` and `app/(auth)/register/page.tsx` using
      `AuthForm`; both redirect to `/board` if a valid session already exists
    - On success, call `router.push('/board')`; on error display the response message
      inline below the relevant field (or below the form for login)
    - _Requirements: 0.1, 0.3, 0.4, 0.5, 0.7, 11.4, 11.6_

- [x] 15. Board page — SSR + client hydration
  - [x] 15.1 Create `app/(app)/board/page.tsx` as a Server Component
    - Fetch all jobs for the authenticated user via direct Prisma call (using `x-user-id`
      from the request context or by verifying the cookie directly in the Server Component)
    - Pass `initialJobs: Job[]` as props to the client-side `KanbanBoard` component
    - Handle `GET /api/jobs` failure by rendering empty columns with an error banner
    - _Requirements: 1.5, 1.6, 1.7, 6.2, 6.3_

- [x] 16. KanbanBoard and StageColumn components
  - [x] 16.1 Implement `components/KanbanBoard.tsx`
    - Accept `initialJobs: Job[]`; maintain local `jobs` state derived from props
    - Set up `DndContext` with `PointerSensor` (8px distance), `TouchSensor` (150 ms delay,
      5px tolerance), and `KeyboardSensor` with `sortableKeyboardCoordinates`
    - Use `rectIntersection` collision detection
    - Implement `onDragStart`, `onDragOver`, `onDragEnd` lifecycle handlers per the design:
      optimistic dispatch on `DragEnd`, `PATCH /api/jobs/:id/stage`, revert + toast on error
    - Render `DragOverlay` portal with `JobCard` ghost (rotate 2deg, `surface-3` fill,
      1px `accent` border)
    - Render one `StageColumn` per stage in `STAGE_ORDER`
    - Add a floating "Add Job" button that opens `JobIntakeModal`
    - _Requirements: 1.1, 1.2, 4.1, 4.2, 4.3, 4.4, 4.5, 4.6_
  - [x] 16.2 Implement `components/StageColumn.tsx`
    - Accept `stage: Stage`, `jobs: Job[]`, `isOver: boolean`
    - Use `useDroppable` with `id = stage`
    - Render stage label, count badge (`surface-3`, 1px `border`, `button` 8px radius)
    - Render `JobCard` for each job; render empty-state slot (transparent, 1px dashed
      `border`, `card` 12px radius) when `jobs.length === 0`
    - Apply 1px `accent` border + `surface-2` overlay tint when `isOver` and column is
      not the source column; apply no tint when it is the source column
    - Responsive: `min-height: 200px`; below 768px columns stack vertically (single column
      flex layout via Tailwind responsive classes)
    - Add `aria-live="polite"` region for keyboard DnD announcements
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 4.3, 11.5, 11.7_

- [x] 17. JobCard component
  - [x] 17.1 Implement `components/JobCard.tsx`
    - Accept `job: Job`, `onOpen: (jobId: string) => void`, optional `isOverlay?: boolean`
    - Use `useDraggable` with `id = job.id`; attach `data = { job }` for `onDragStart`
    - Display job title (14px, weight 600, −0.2px letter-spacing) and company name (14px,
      weight 400)
    - Visual states: default (`surface-2` fill, 1px `border`, `card` 12px radius); hover
      (`surface-3` fill); dragging source (opacity 0.4); overlay (no opacity reduction)
    - On click (when not dragging): call `onOpen(job.id)` — the 8px drag distance threshold
      prevents accidental opens during drags
    - Focus ring: 2px `accent-focus`; minimum tap target 44px height
    - _Requirements: 3.2, 4.3, 11.5, 11.6, 11.7_

- [x] 18. JobIntakeModal component
  - [x] 18.1 Implement `components/JobIntakeModal.tsx`
    - Modal with URL input and textarea for pasted text; toggling one clears the other
    - On submit: if URL provided, `POST /api/fetch-url` first then `POST /api/jobs` with
      extracted text; if text only, `POST /api/jobs` directly
    - Show progress spinner while fetching URL
    - Handle both fields empty: show validation message, no request
    - Handle URL fetch failure: show error, offer "Paste text instead" option
    - On success: call `onCreated(job)`, close modal
    - Style: `surface-2` panel, 1px `border`, `card` 12px radius, `rgba(1,1,2,0.72)`
      backdrop; inputs with `input` (8px) radius
    - _Requirements: 2.1, 2.2, 2.5, 2.6, 2.7, 2.8_

- [x] 19. JobDetailDrawer component
  - [x] 19.1 Implement `components/JobDetailDrawer.tsx` — Details tab
    - Side-drawer slide-in from right: `surface-1` background, 1px left `border`
    - Details tab: controlled inputs for title, company, location, salary, sourceUrl, notes
    - Character counter on notes and description (read-only)
    - Save button: validate with `patchJobSchema` client-side first; `PATCH /api/jobs/:id`;
      on success call `onJobUpdate(updated)`; on failure show inline error and preserve
      unsaved changes
    - Delete button: show inline confirmation dialog identifying job by title + company;
      on confirm `DELETE /api/jobs/:id`; on success call `onJobDelete(jobId)`; on failure
      show error toast
    - Display `—` placeholder for empty optional fields
    - _Requirements: 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 3.10, 5.1, 5.2, 5.3, 5.4, 5.5_
  - [x] 19.2 Implement Kit tab within `JobDetailDrawer`
    - Kit tab: "Generate Kit" button; if no profile saved, show prompt to add profile first
    - `POST /api/jobs/:id/kit` on click; set `isGenerating = true`; show spinner +
      "Generating your kit…" for at least 400 ms
    - Re-enable button on completion (success or error)
    - On success: render four kit output panels (cover letter, resume bullets, interview
      questions, company brief) with copy-to-clipboard button for each; show success toast
    - Copy button: `navigator.clipboard.writeText(text)`; show "Copied!" confirmation
      within 2 s
    - On error: show error message + retry button; client tracks `retryCount`; disable
      retry after 3 attempts
    - Monospace font (13px) for kit output panels
    - _Requirements: 8.1, 8.6, 8.7, 8.8, 8.9, 8.10, 9.2, 9.3, 9.4, 9.5, 10.5, 10.6_

- [x] 20. ProfileEditor component and profile page
  - [x] 20.1 Implement `components/ProfileEditor.tsx`
    - Single `<textarea>` with character counter (current / 20,000)
    - Save button: validate 1–20,000 chars client-side; `PUT /api/profile`; on success
      show "Saved" success toast; on failure show error toast with a "Retry" button
    - Load profile on mount via `GET /api/profile`; display loading state; handle error
      with notification and retry option
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7_
  - [x] 20.2 Create `app/(app)/profile/page.tsx`
    - Protected Server Component; render `ProfileEditor` with a page heading
    - Include navigation back to `/board`
    - _Requirements: 7.5, 7.6_

- [x] 21. Navigation and root layout wiring
  - [x] 21.1 Wire app layout, navigation, and page routing
    - Create `app/layout.tsx` wrapping all pages with `ToastProvider`, Inter font, and
      canvas background
    - Create a `Navbar` or top-bar component with brand mark (lavender-blue `accent`),
      link to `/board`, link to `/profile`, and a logout button that calls
      `POST /api/auth/logout` then `router.push('/login')`
    - Apply the navbar to the `(app)` layout and ensure public `(auth)` pages do not
      show it
    - Ensure redirect logic: auth pages redirect to `/board` if session valid; `(app)`
      pages redirect to `/login` if session invalid (middleware handles server-side,
      client-side guard for edge cases)
    - _Requirements: 0.8, 0.9, 0.11_

- [x] 22. Property-based and integration tests
  - [x] 22.1 Write property tests for Job and Profile round-trips
    - **Property 5: Job round-trip preserves all fields exactly**
    - Generate arbitrary `Job` objects with fast-check satisfying all field constraints;
      write via `prisma.job.create`; read back; assert deep equality
    - **Property 8: User Profile round-trip preserves text exactly**
    - Generate strings of length 1–20,000; write via `PUT /api/profile`; read via
      `GET /api/profile`; assert character-for-character equality
    - Use a separate `test.db` (set `DATABASE_URL=file:./test.db` in test env); run
      `prisma migrate deploy` before test suite
    - **Validates: Requirements 6.4, 7.8**
  - [x] 22.2 Write property tests for stage assignment and data isolation
    - **Property 4: Job creation always assigns Wishlist stage**
    - Generate arbitrary valid job inputs; call `POST /api/jobs`; assert
      `response.job.stage === 'WISHLIST'`
    - **Property 6: Stage transitions are persisted and readable**
    - For any job in stage S₁ and any S₂ ≠ S₁, call `PATCH /api/jobs/:id/stage`;
      read back; assert `stage === S₂`
    - **Property 7: User data isolation**
    - Create two users; create jobs under U₁; attempt access with U₂'s token; assert
      `403` or `404` for all requests
    - **Validates: Requirements 2.3, 4.1, 4.2, 6.7**
  - [x] 22.3 Write property test for board rendering invariants
    - **Property 3: Each job appears in exactly one column matching its stage, counts are exact**
    - Generate an arbitrary list of `Job` objects (up to 50 for unit speed); render
      `KanbanBoard` with `@testing-library/react`; assert each job appears in exactly
      one column; assert each column header count equals the number of cards rendered
    - **Validates: Requirements 1.2, 1.3**
  - [ ]* 22.4 Write integration tests for auth API routes
    - Test `POST /api/auth/register` with duplicate email → `409`
    - Test `POST /api/auth/login` with wrong password → `401`, no Set-Cookie header
    - Test `GET /api/jobs` without cookie → `401`
    - Test registration + login flow end-to-end with `supertest`
    - _Requirements: 0.3, 0.7, 0.8_
  - [ ]* 22.5 Write integration tests for jobs and kit API routes
    - Test `DELETE /api/jobs/:id` → `204`; verify Kit row is cascaded
    - Test `PATCH /api/jobs/:id/stage` with valid stage → `200`; DB row updated
    - Test `POST /api/jobs/:id/kit` with mocked `lib/gemini.ts` → `200`; Kit upserted
    - Test that a second kit generation replaces the previous kit
    - _Requirements: 5.2, 4.2, 8.9, 9.5_

- [x] 23. Final checkpoint — Ensure all tests pass
  - Run `vitest --run` and confirm all tests pass (property, unit, and integration)
  - Verify the board page loads and renders correctly with `prisma studio` or a quick
    manual smoke test
  - Verify the Gemini API key is not present in any client-delivered HTML or script by
    inspecting the Next.js build output (`next build`)
  - Ask the user if any final adjustments are needed before declaring the implementation complete

---

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP
- Each task references specific requirements for traceability
- Checkpoints (tasks 12 and 23) ensure incremental validation before proceeding
- Property tests validate universal correctness properties derived from the design's
  Correctness Properties section; unit/integration tests validate specific examples
- The `test.db` SQLite file should be added to `.gitignore`; `dev.db` should also be
  gitignored
- Rolling session re-issuance in middleware means every authenticated request extends
  the 30-day window — this is intentional per the design
- The client maintains retry count for kit generation (max 3); the server is stateless
  with respect to retries

---

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["2.1", "3.1"] },
    { "id": 1, "tasks": ["3.2", "4.1"] },
    { "id": 2, "tasks": ["4.2", "5.1", "6.1"] },
    { "id": 3, "tasks": ["5.2", "5.3", "7.1"] },
    { "id": 4, "tasks": ["8.1", "8.2", "8.3", "10.1", "10.2"] },
    { "id": 5, "tasks": ["9.1", "9.2", "9.3", "9.4", "11.1"] },
    { "id": 6, "tasks": ["11.2", "11.3"] },
    { "id": 7, "tasks": ["11.4", "13.1"] },
    { "id": 8, "tasks": ["14.1", "15.1"] },
    { "id": 9, "tasks": ["16.1", "16.2"] },
    { "id": 10, "tasks": ["17.1", "18.1"] },
    { "id": 11, "tasks": ["19.1", "20.1"] },
    { "id": 12, "tasks": ["19.2", "20.2", "21.1"] },
    { "id": 13, "tasks": ["22.1", "22.2", "22.3"] },
    { "id": 14, "tasks": ["22.4", "22.5"] }
  ]
}
```
