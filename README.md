# StudyPulse — Intelligent Academic Planning & Examination Preparation

A full-stack **React + TypeScript + Firebase** adaptive revision planner that prioritizes syllabus topics by exam proximity, difficulty, and confidence, enforces study availability constraints, flags infeasible workloads with concrete remedies, dynamically recalculates when progress changes, and integrates with external calendars (`.ics` export + one-click Google Calendar links).

## Implemented Features

- **Syllabus, Exam Dates & Study Availability Input**
  - Add/edit/remove subjects with exam dates and color tags.
  - Add topics with estimated hours, difficulty (`1–5`), confidence (`1–5`), and progress state (`Pending`, `In Progress`, `Completed`).
  - Bulk/AI syllabus import using **Google Gemini 2.5 Flash** (when `VITE_GEMINI_API_KEY` or an in-app API key is configured) with an offline deterministic parser fallback.
  - Configure weekly study hours (Mon–Sun), preferred daily start time, max study block length, exam-day rules, and date-specific overrides / blackout days (`0h`).
- **Constraint-Respecting Adaptive Scheduling & Infeasibility Detection**
  - Earliest-Deadline-First (EDF) + weighted priority scoring (`difficulty`, `confidence`, exam proximity, in-progress momentum).
  - Per-subject and cumulative multi-exam feasibility checks that flag exact hour deficits and propose actionable fixes (e.g., `+Xh/day` auto-fix or deferring low-priority topics).
- **Progress Tracking & Dynamic Recalculation**
  - Log `+0.5h`, `+1h`, mark topics done, or click **Complete Block** directly on scheduled study sessions to recalculate remaining blocks from current progress.
- **Calendar Integration**
  - RFC-5545 **`.ics` export** with study blocks, exam all-day milestones, and 15-minute / 24-hour reminders.
  - One-click **Add to Google Calendar** links on every study block and exam card.
- **Firebase Auth & Cloud Firestore Sync + Local Mode**
  - Works immediately in Local Persistence Mode with zero keys, and syncs in real time to Cloud Firestore (`users/{uid}/planner/state`) once Firebase credentials are added to `.env` or the in-app Cloud Settings modal.
- **Pre-Event Sample Syllabi & Exam Schedules**
  - Built-in presets: *CS Mid-Semester Exams (Balanced)*, *Engineering Finals Crunch (Infeasible Demo)*, and *Life Sciences & Quantitative Sprint*.

## Quick Start

```bash
npm install
npm run test
npm run dev
```

To enable Firebase Auth + Cloud Firestore and Gemini AI syllabus parsing:
1. Copy `.env.example` to `.env` and fill in your Firebase Web App credentials (and optional `VITE_GEMINI_API_KEY`).
2. Or click **Local / Cloud Setup** in the app header to enter keys directly in the browser.
