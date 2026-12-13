# VCab — Smart English Vocabulary Learning Studio

VCab is a full-stack English vocabulary learning web application designed for Vietnamese learners. It combines instant 48k-word PostgreSQL trigram autocomplete, parallel **Wiktionary + Groq LLM (`openai/gpt-oss-20b`)** word enrichment, **Active Recall** column masking, **Spaced Repetition (SRS)** and **Cram** practice modes with AI-assisted grading, and a glassmorphism UI powered by React 19, Tailwind CSS v4, and GSAP.

---

## Key Features

- **Three-Tier Autocomplete (`pg_trgm`)**: Instant suggestions from a seeded **48,032-word** `wordfreq` dataset using `Exact` -> `Prefix` -> `Fuzzy` (`pg_trgm` GIN trigram similarity) lookup.
- **Parallel AI + Dictionary Word Enrichment**:
  - **Wiktionary & Wikimedia Commons**: Fetches standard IPA phonetic transcriptions, part-of-speech metadata, and native pronunciation audio URLs (with browser Web Speech API fallback).
  - **Groq LLM (`openai/gpt-oss-20b`)**: Performs typo detection/correction, generates modern Vietnamese meanings, multi-sense definitions (`meanings`), natural synonyms/antonyms linked to your personal vocabulary, and auto-recommends a matching topic & sub-tags.
  - **Lara Translation SDK (`@translated/lara`)**: Optional `en-US` -> `vi-VN` translation integration with graceful fallback when credentials are omitted.
- **Contextual Example Generator**: Two-step wizard inside word details to generate sense-specific English + Vietnamese example sentences tailored to any tag or custom context (e.g., *Job Interview*, *IELTS Writing*).
- **Topic Hub & Smart Search**:
  - Create, edit, and organize vocabulary topics with AI-generated Vietnamese topic descriptions.
  - Search by English term, Vietnamese meaning, English definition, or tag — enhanced with **synonym cluster matching** and **AI semantic query expansion** for Vietnamese searches.
- **Active Recall Vocabulary Table**:
  - Click any table column header (*Word & Audio*, *Vietnamese Meaning*, *Synonyms*, *Antonyms*, *Topics*, *Examples*) to blur/hide its contents for scratch-card recall practice (persisted in `localStorage`).
  - Hover popups for synonyms, antonyms (with one-click add-to-vocabulary), topics, and example translations, plus paginated loading with an in-memory client page cache.
- **Spaced Repetition (SRS) & Cram Modes**:
  - **7-Stage Scheduling**: `0, 1, 3, 7, 14, 30, 60` day intervals with a live progress dashboard, due-word counter, and one-click progress reset.
  - **6 Interactive Exercise Types**: `English -> Vietnamese`, `Vietnamese -> English`, `Context -> Word` (cloze), `Audio -> Word` (1.0x / 0.7x speed), `Synonyms & Antonyms`, and `Word -> Usage` (sentence writing).
  - **Adaptive or Custom Sessions**: Automatic question selection based on SRS stage, or custom topic/limit/question-type configuration, plus **Cram mode** to review any topic regardless of due date.
  - **AI Grading & Manual Override**: Evaluates free-form Vietnamese meanings, synonyms/antonyms, and custom sentences with Groq LLM, while allowing learners to override/undo grading.
  - **Session History & Audio Feedback**: Persists completed review sessions in PostgreSQL (`srs_sessions`), plays Web Audio API feedback chimes and completion fanfare, and uses GSAP transitions across steps.
- **Dark & Light Themes + Keyboard Shortcuts**: Collapsible sidebar, theme toggle persisted in `localStorage`, `Ctrl/Cmd + K` to focus search, and `Ctrl/Cmd + N` to add a new word.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 6, Tailwind CSS v4, GSAP (`@gsap/react`), Lucide React, Axios, Canvas Confetti, Web Audio API, Web Speech API.
- **Backend**: NestJS 10, TypeScript, Prisma ORM 6, `class-validator`, `class-transformer`, Groq SDK (`groq-sdk`), Lara SDK (`@translated/lara`), SheetJS (`xlsx`).
- **Database**: PostgreSQL 16 (`postgres:16-alpine` via Docker Compose) with persistent volume and `pg_trgm` extension.

---

## Monorepo Structure

```text
vcab/
├── docker-compose.yml                  # Local PostgreSQL 16 container config
├── package.json                        # Root workspace scripts
├── pnpm-workspace.yaml                 # pnpm monorepo workspace definition
├── .env.example                        # Environment variable template
├── Vocabulary.xlsx                     # Initial topic & vocabulary workbook for seeding
├── start-dev.bat                       # Windows one-click dev launcher (DB + Server + Client)
├── stop-dev.bat                        # Windows dev stopper & port cleanup
├── client/                             # React 19 + Vite + Tailwind CSS v4 frontend
│   ├── public/sounds/                  # Session completion & victory fanfare audio assets
│   └── src/
│       ├── components/
│       │   ├── common/                 # AudioButton, ConfirmDialog, HighlightedWordText, Toast
│       │   ├── srs/                    # SpacedRepetitionView (dashboard, wizard, review, summary)
│       │   ├── topics/                 # TopicHubView, TopicManagerModal, DeleteTopicConfirmModal
│       │   └── words/                  # VocabularyTable, AddWordModal, WordDetailModal, DeleteWordConfirmModal
│       ├── context/                    # AuthContext (local profile), ThemeContext, ToastContext
│       ├── services/                   # api.ts (Axios client & typed endpoints)
│       ├── types/                      # Shared frontend TypeScript interfaces
│       ├── utils/                      # soundEffects.ts (Web Audio chimes & fanfare)
│       ├── App.tsx                     # Main shell, sidebar navigation, search & page cache
│       └── index.css                   # Tailwind v4 theme, glassmorphism & blur-veil styles
└── server/                             # NestJS 10 + Prisma backend
    ├── prisma/
    │   ├── schema.prisma               # Models: Profile, Topic, Word, WordExample, DictionaryWord, SrsSession
    │   ├── seed.ts                     # Seeds default local profile, topics & words from Vocabulary.xlsx
    │   ├── seed_dictionary.ts          # Enables pg_trgm, creates GIN index, seeds 48,032 dictionary words
    │   └── words_dataset.json          # 48,032-word English frequency dataset
    └── src/
        ├── auth/                       # SupabaseAuthGuard (local workspace guard) & CurrentUser decorator
        ├── dictionary/                 # DictionaryService (pg_trgm) & WiktionaryService (IPA/audio)
        ├── llm/                        # LlmService (Groq openai/gpt-oss-20b + heuristic fallback)
        ├── prisma/                     # Global PrismaModule & PrismaService
        ├── topics/                     # TopicsController, TopicsService & DTOs
        ├── translation/                # LaraTranslationService & TranslationModule
        ├── words/                      # WordsController, WordsService (CRUD, lookup, SRS) & DTOs
        ├── app.module.ts
        └── main.ts
```

---

## Environment Variables

Copy `.env.example` to `server/.env` (or `.env` at the repo root):

```bash
cp .env.example server/.env
```

| Variable | Required | Default / Example | Description |
| :--- | :---: | :--- | :--- |
| `DATABASE_URL` | Yes | `postgresql://postgres:postgres@localhost:5432/vcab?schema=public` | PostgreSQL connection string used by Prisma |
| `GROQ_API_KEY` | Recommended | `gsk_...` | Groq Cloud API key from [console.groq.com](https://console.groq.com/keys); runs in fallback mode if omitted |
| `LARA_ACCESS_KEY_ID` | Optional | — | Lara Translate API access key ID |
| `LARA_ACCESS_KEY_SECRET` | Optional | — | Lara Translate API access key secret |
| `PORT` | Optional | `4000` | Port for the NestJS API server |

---

## Local Setup & Quickstart

### Prerequisites
- Node.js 20+ & `pnpm`
- Docker & Docker Compose (for local PostgreSQL 16)

### 1. Install Dependencies
```bash
pnpm install
```

### 2. Start PostgreSQL & Initialize the Database
```bash
# Start local PostgreSQL 16 container in the background
pnpm db:up

# Push Prisma schema to PostgreSQL
pnpm prisma:push

# Seed initial topics and vocabulary from Vocabulary.xlsx
pnpm prisma:seed

# (Recommended) Seed 48,032 dictionary words and enable pg_trgm trigram index
pnpm prisma:seed-dict
```

Useful Docker & Prisma commands:
- `pnpm db:logs` — Tail PostgreSQL container logs
- `pnpm db:down` — Stop PostgreSQL container
- `pnpm prisma:generate` — Regenerate Prisma Client

### 3. Run the Application

#### Option A — Cross-Platform (2 Terminals)
- **Terminal 1 (NestJS API on `http://localhost:4000`)**:
  ```bash
  pnpm dev:server
  ```
- **Terminal 2 (React Vite Client on `http://localhost:5173`)**:
  ```bash
  pnpm dev:client
  ```

#### Option B — Windows One-Click Scripts
- Double-click or run `start-dev.bat` to start Docker PostgreSQL, NestJS API, Vite Client, and open `http://localhost:5173`.
- Run `stop-dev.bat` to stop Docker and clean up processes on ports `4000` and `5173`.

### 4. Production Build Check
```bash
pnpm build:server
pnpm build:client
```

---

## API Endpoints Overview

All routes are served under `/api` on the NestJS backend:

### Topics (`/api/topics`)
- `GET /api/topics` — List all user topics with word counts
- `GET /api/topics/:id` — Get a topic with its words
- `POST /api/topics` — Create a new topic
- `PUT /api/topics/:id` — Update a topic
- `DELETE /api/topics/:id` — Delete a topic
- `POST /api/topics/suggest-description` — Generate an AI description for a topic name

### Vocabulary & Lookup (`/api/words`)
- `GET /api/words/hints?q=...` — Get autocomplete hints (`exact`, `prefix`, `fuzzy`)
- `POST /api/words/lookup` — Enrich a word via Wiktionary + Groq LLM + local synonym/antonym links
- `GET /api/words` — List paginated words (`topicId`, `search`, `page`, `limit`)
- `GET /api/words/:id` — Get full word details including meanings and contextual examples
- `POST /api/words` — Save a new word
- `PATCH /api/words/:id` — Update an existing word
- `DELETE /api/words/:id` — Delete a word
- `POST /api/words/:id/generate-example` — Generate & save a contextual example for a tag or custom context
- `DELETE /api/words/:id/examples/:exampleId` — Delete a contextual example

### Spaced Repetition (`/api/words/srs`)
- `GET /api/words/srs/overview` — Get 7-stage SRS stats, per-topic counts, session words (`mode=srs|cram`, `topicIds`, `limit`), and past sessions
- `POST /api/words/srs/evaluate` — Grade free-form SRS answers (`en_to_vi`, `syn_ant`, `word_to_usage`)
- `POST /api/words/:id/srs-review` — Submit review outcome and update SRS stage & `nextReviewAt`
- `POST /api/words/srs/sessions` — Save a completed SRS session record
- `POST /api/words/srs/reset` — Reset all user words back to stage 0
