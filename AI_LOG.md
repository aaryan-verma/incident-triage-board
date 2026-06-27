# AI Tooling Log (`AI_LOG.md`)

This log documents how AI tools were driven to build the Incident Triage Board, key prompts used, and corrections made during development.

---

## AI Tools & Driving Setup
* **Primary Assistant:** Antigravity (powered by Gemini 3.5 Flash)
* **Workspace CWD:** `/Users/person1/Documents/personal_projects/incident-triage-board`

---

## Prompts That Did the Heavy Lifting

### 1. Verification of the `@google/genai` SDK
To ensure compatibility with the new SDK released in late 2024 / early 2025, we searched and inspected the `node_modules` structure:
```bash
grep "GoogleGenAI" node_modules/@google/genai/README.md
```
This confirmed that the SDK is imported as `{ GoogleGenAI } from '@google/genai'` and initialized with `new GoogleGenAI({ apiKey })`.

### 2. Scanning Available Models
To programmatically check which Gemini models were available and had active quota under the provided key:
* **Prompt to execute:** We wrote `list_models_clean.js` to iterate over `ai.models.list()` page properties.
* **Findings:** Discovering that the API key was restricted to a quota of 0 for newer 2.0 models, and 2.5 models were return 503 "High Demand", but `gemini-flash-latest` had quota and was operational.

---

## AI Mistakes & Corrections

Here are two key instances where the AI originally suggested a path that was incorrect, which we caught and corrected:

### Spot 1: Out-of-the-Box Model Selection (503/429 Failures)
* **What the AI initially proposed:** The AI agent assumed that calling `gemini-2.5-flash` or `gemini-2.0-flash` would work because they are the default modern models.
* **How we caught the issue:** We created a scratch testing script (`test_gemini.js`) and ran it against the API. It threw:
  - `503 Service Unavailable (High Demand)` on `gemini-2.5-flash`.
  - `429 Resource Exhausted (Quota: 0)` on `gemini-2.0-flash`.
* **The Correction:** We wrote an inspection script (`list_models.js`) to see the list of models allowed on the API key. We ran a multi-model test harness (`test_models2.js`) and found that `gemini-flash-latest` (Gemini 1.5 Flash) succeeded immediately with no errors. We corrected the backend code to target `gemini-flash-latest` and added a robust API error handler.

### Spot 2: NextAuth v5 Layout Boilerplate (`SessionProvider` overhead)
* **What the AI initially proposed:** The AI suggested importing `useSession` in `app/page.tsx` and wrapping the entire HTML tree in a `<SessionProvider>` client wrapper inside `app/layout.tsx`.
* **How we caught the issue:** We noticed that wrapping the root layout in a client component breaks metadata extraction and compromises App Router's server-first rendering model, and often causes hydrations errors in Next.js 14.
* **The Correction:** We opted for a simpler and cleaner approach. We fetch the session object directly using the built-in REST endpoint `/api/auth/session` on mount in `app/page.tsx`. This avoids client-side wrapper boilerplate, keeps the page extremely clean, fits into a single file, and avoids hydration mismatches.

### Spot 3: Code Review Math Check (`severity.py` span division)
* **What the AI initially proposed:** The AI review might have focused solely on code style.
* **How we caught the issue:** By reviewing the actual mathematical interpolation equation:
  `fraction = (value - threshold) / ceiling`
  We noticed that the local variable `span = ceiling - threshold` was created but never used, resulting in an incorrect fraction that never reaches 1.0 (Deep Red) at the ceiling limit. We also noticed the boundary logic discrepancy (`value < threshold` vs `value <= threshold` in relation to the docstring).
* **The Correction:** We added this to `review/REVIEW.md` and updated the Python code to divide by `span` (and added a guard for `span <= 0` to prevent division by zero). We also fixed the unit test boundary conditions.
