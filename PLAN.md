# Open IELTS Runner — Architecture Plan (Listening & Reading Edition)

## 1. Product Goal
`open-ielts-runner` is a 100% local-first, offline-capable, open-source **Computer-Delivered IELTS (CD-IELTS)** exam simulator dedicated exclusively to **Listening** and **Reading**. Zero backend, zero user data upload, zero copyrighted exam content bundled.

## 2. Visual & Ergonomic Design System (Authentic CD-IELTS)
- **Calm Academic Daylight UI:** Soft cool-neutral desk (`#F3F5F8`), crisp paper surface (`#FCFCFD`), charcoal-slate ink (`#1C2733`), official exam cobalt (`#1A4E8A`), forest emerald (`#1C6B43`), and restrained crimson (`#B9382C`).
- **4 Eye-Comfort Exam Themes (persisted in `localStorage`):**
  1. **Light** (`#FCFCFD` paper / `#1C2733` ink — Inspera daylight standard)
  2. **Soft Sepia** (`#F8F4EA` warm paper / `#2A241B` ink — e-reader comfort for 60-minute reading sessions)
  3. **Dark** (`#161D26` low-glare slate / `#E6EDF5` off-white ink)
  4. **Yellow-on-Black** (`#000000` / `#FFE600` — official IDP/BC accessibility contrast)
- **Reading Typography:** `Source Sans 3` + `Inter` when installed locally, otherwise system fonts; no web-font requests (with optional `Source Serif 4` toggle for Reading passages), comfortable `68ch` max reading column, 3 text sizes (`16.5px` / `18.5px` / `21px`), generous `1.78–1.86` line height.
- **Un-boxed CD-IELTS Question Sheet:** Flowing hairline-separated questions with square numbered badges, inline gap-fill text boxes (`___`), segmented `TRUE / FALSE / NOT GIVEN` pills, and an authentic Inspera bottom Part + numbered tile navigator with `Prev` / `Next` controls.

## 3. Core Architecture
- `src/types/exam.ts` — Clean TypeScript types strictly scoped to `IeltsSkill = 'reading' | 'listening'`.
- `src/core/sanitizer.ts` — `DOMPurify` XSS sanitizer + relative `<img src>` Blob URL rewriter.
- `src/core/schemaAdapter.ts` — Universal Open IELTS JSON adapter normalizing `camelCase` & `snake_case` variants, deterministic content hashing, and graceful skipping of non-Reading/Listening items inside bulk archives.
- `src/core/db.ts` — `Dexie` IndexedDB storage (`tests`, `mediaBlobs`, `attempts`) + quota telemetry & cascade deletion.
- `src/core/zipImporter.ts` — `JSZip` archive extractor & folder importer supporting `.zip`, `.ielts`, `.json`, and `webkitdirectory` folder uploads, with automatic media resolution and smart duplicate detection (`skip` / `overwrite`).
- `src/core/grading.ts` — Official 40-question Reading & Listening Band Score conversion, proportional partial-test scaling, optional parenthetical & slash-alternative answer matching.
- `src/data/demoTests.ts` — Two 100% original built-in demos (Academic Reading Passage + 2-part Listening Demo with offline synthesized PCM WAV Blobs and full transcripts).
