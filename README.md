# Job Application Tracker

A full-stack Kanban-style job application tracker with AI-powered application kit generation. Add jobs from a URL or pasted text, drag them through pipeline stages, and let Gemini generate a tailored cover letter, resume bullets, interview questions, and company brief — all in one place.

---

## Features

- **Kanban board** — Track applications across five stages: Wishlist, Applied, Interviewing, Offer, and Rejected
- **Drag-and-drop** — Move job cards between columns with mouse, touch, or keyboard (dnd-kit)
- **Smart job intake** — Add a job by pasting a URL (auto-fetched) or pasting the raw job description text
- **AI application kit** — One-click generation via Google Gemini 2.5 Flash: cover letter, tailored resume bullets, predicted interview questions, and a company brief
- **Profile editor** — Upload a PDF or DOCX resume (text extracted server-side) or type/paste your background; used as context for AI kit generation
- **Job detail drawer** — Edit title, company, location, salary, source URL, and notes inline; delete with confirmation
- **Authentication** — JWT-based register/login with bcrypt password hashing; protected routes via middleware
- **Neon + Prisma** — Serverless PostgreSQL via `@neondatabase/serverless` with a Prisma ORM schema
- **Toast notifications** — Lightweight in-app feedback for all async actions

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16 (App Router) |
| Language | TypeScript |
| Styling | Tailwind CSS v4 |
| Database | PostgreSQL (Neon serverless) |
| ORM | Prisma 7 |
| AI | Google Gemini 2.5 Flash (`@google/genai`) |
| Auth | JWT (`jose`) + bcrypt (`bcryptjs`) |
| Drag & Drop | dnd-kit |
| Resume parsing | `pdf-parse`, `mammoth` |
| Testing | Vitest + React Testing Library |

---

## Installation

### Prerequisites

- Node.js 20+
- A [Neon](https://neon.tech) PostgreSQL database (free tier works)
- A [Google AI Studio](https://aistudio.google.com) API key for Gemini

### Steps

1. **Clone the repository**

   ```bash
   git clone <your-repo-url>
   cd "Job Tracker Project"
   ```

2. **Install dependencies**

   ```bash
   npm install
   ```

3. **Configure environment variables**

   Copy the example file and fill in your values:

   ```bash
   cp .env.example .env
   ```

   See the [Configuration](#configuration) section below for details on each variable.

4. **Run database migrations**

   ```bash
   npx prisma migrate deploy
   ```

5. **Generate the Prisma client**

   ```bash
   npx prisma generate
   ```

6. **Start the development server**

   ```bash
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000) in your browser. You'll be redirected to the login page if not authenticated.

---

## Usage

### Adding a job

Click the **Add Job** button (bottom-right corner of the board). You can either:

- Paste the job posting URL — the app fetches and extracts the text automatically
- Paste the raw job description text directly

The job is parsed by Gemini to extract the title, company, location, and description, then placed in the **Wishlist** column.

### Moving jobs through the pipeline

Drag a job card to any column header or use the keyboard (Tab to select, Space to pick up, arrow keys to move, Space to drop). The stage is persisted immediately.

### Generating an application kit

1. Go to **Profile** (top navigation) and paste your resume or upload a PDF/DOCX file, then save.
2. Open any job card and click the **Kit** tab.
3. Click **Generate Kit** — Gemini produces:
   - A tailored cover letter
   - 3–8 resume bullets starting with action verbs
   - 5 predicted interview questions
   - A company brief (mission, culture, products)
4. Use the **Copy** button on each section to copy the content to your clipboard.

### Editing a job

Open a job card and use the **Details** tab to update any field. Changes are saved on clicking **Save**. To delete a job, click the trash icon — a confirmation dialog prevents accidental deletion.

---

## Configuration

All configuration is handled through environment variables. Create a `.env` file at the project root (copy from `.env.example`):

```env
DATABASE_URL="your-postgresql-neon-connection-string"
JWT_SECRET="replace-with-32-byte-hex-secret"
GEMINI_API_KEY="GOOGLE_AI_STUDIO_API_KEY"
```

| Variable | Description |
|---|---|
| `DATABASE_URL` | Neon PostgreSQL connection string. Found in your Neon project dashboard under **Connection Details**. Use the pooled connection URL for serverless. |
| `JWT_SECRET` | A random 32-byte hex string used to sign authentication tokens. Generate one with: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `GEMINI_API_KEY` | Your Google AI Studio API key. Create one at [https://aistudio.google.com/app/apikey](https://aistudio.google.com/app/apikey). The app uses the `gemini-2.5-flash` model. |

> **Never commit your `.env` file.** It is already listed in `.gitignore`.

---

## Scripts

```bash
npm run dev       # Start development server (http://localhost:3000)
npm run build     # Create a production build
npm run start     # Start the production server
npm run lint      # Run ESLint
npx vitest --run  # Run the test suite once (no watch mode)
```

---

## Project Structure

```
.
├── app/
│   ├── (app)/          # Authenticated routes (board, profile)
│   ├── (auth)/         # Auth routes (login, register)
│   └── api/            # API route handlers
│       ├── auth/       # login, logout, register, me
│       ├── jobs/       # CRUD + stage patch + kit generation
│       ├── profile/    # Profile get/put + resume parsing
│       ├── fetch-url/  # Server-side URL fetcher
│       └── gemini/     # Gemini generation endpoint
├── components/         # React UI components
├── lib/                # Shared utilities (auth, db, gemini, validators)
├── prisma/
│   ├── schema.prisma   # Data model (User, Job, Kit, Profile)
│   └── migrations/     # Migration history
└── .env.example        # Environment variable template
```

---

## Contributing

Contributions are welcome. Please follow these steps:

1. **Fork** the repository and create a feature branch from `main`:

   ```bash
   git checkout -b feat/your-feature-name
   ```

2. **Make your changes.** Keep commits focused and descriptive.

3. **Run linting and tests** before pushing:

   ```bash
   npm run lint
   npx vitest --run
   ```

4. **Open a pull request** against `main`. Include a clear description of what changed and why.

### Code style

- TypeScript strict mode is enabled — no `any` without justification
- Components live in `components/`, shared logic in `lib/`
- API routes follow Next.js App Router conventions (`route.ts` files)
- Tailwind CSS utility classes only — no custom CSS except `globals.css`

### Reporting issues

Open a GitHub issue with a clear title, steps to reproduce, expected behaviour, and actual behaviour. Screenshots or screen recordings are helpful for UI bugs.
