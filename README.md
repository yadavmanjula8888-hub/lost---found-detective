# The Lost & Found Detective

AI-powered global Lost & Found web application built with React, TypeScript, Tailwind CSS, Express.js, and the Google Gemini API (`@google/genai`).

## Folder Structure

- `server.ts` — Express server entry point mounting `/api`, `/uploads`, and Vite dev/production serving.
- `server/db.ts` — Persistent file-backed JSON collection store (`data/database.json`) with atomic write queue and initial sample listings.
- `server/auth.ts` — Salted `scrypt` password hashing, HMAC-SHA256 bearer session tokens, and role-based middleware (`requireAuth`, `requireAdmin`).
- `server/uploads.ts` — Image upload validation (MIME type, magic bytes, 5 MB limit, path confinement).
- `server/routes.ts` — Full REST API for auth, lost/found reporting, duplicate detection, matching, ownership verification, recovery, notifications, safe contact requests, complaints, feedback, and admin analytics.
- `server/agents/` — Specialized backend agents:
  - `geminiClient.ts` — Server-side `@google/genai` client (`gemini-4-hydrogen`).
  - `imageMatchingAgent.ts` — Multimodal image feature extraction and visual similarity comparison.
  - `descriptionMatchingAgent.ts` — Semantic description matching, duplicate report detection, and AI translation.
  - `locationDateAgent.ts` — Country/state/city, Haversine distance, and timeline scoring.
  - `matchingCoordinator.ts` — Weighted `40% Image + 30% Description + 20% Location + 10% Date` scoring and deduplicated alerts.
  - `verificationAgent.ts` — Tailored verification question generation and consistency assessment for human review.
  - `notificationAgent.ts` — Deduplicated in-app notifications and report expiry sweep.
- `shared/types.ts` — Shared TypeScript types across frontend and backend.
- `src/` — Responsive React frontend (`HomeView`, `SearchView`, `ReportFormView`, `DashboardView`, `AdminDashboardView`, and modals).

## Environment Setup

1. Set `GEMINI_API_KEY` in `.env` or **Settings > Secrets** (obtain a key from Google AI Studio).
2. Optionally set `ADMIN_PASSCODE` to require a passcode when claiming administrator access.
3. Because Firebase setup was declined during project provisioning, persistence uses the local server-side database (`data/database.json`) and local image storage (`data/uploads/`).

## Running & Testing

- Install dependencies: `npm install`
- Start development server: `npm run dev` (runs Express + Vite on port `3000`)
- Type check: `npm run lint`
- Production build: `npm run build`
