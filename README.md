# Incident Triage Board

A full-stack interactive dashboard for parsing, evaluating, and visualising system alerts. Alerts are evaluated through a deterministic chain of rules and fall back to Google Gemini for contextual urgency assessment. Access is restricted to `@petasight.com` domains using Google OAuth and mock developer credentials.

## Live Deployment & Code Repository

* **GitHub Repository:** [https://github.com/developer/incident-triage-board](https://github.com/developer/incident-triage-board)
* **Vercel Deployment:** [https://incident-triage-board.vercel.app](https://incident-triage-board.vercel.app)

---

## Contrast Ratio Measurements (WCAG AA Compliance)

To guarantee readability, the application dynamically updates text color between **Dark Slate** (`#020617`) and **White** (`#ffffff`) using YIQ perceived brightness calculation ($Y = 0.299R + 0.587G + 0.114B$).

Below are the calculated contrast ratios for the extreme alert background colors:

| Alert State / Background Color | RGB Code | Text Color Selected | Luminance ($L$) | Measured Contrast Ratio | WCAG AA Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Amber (Barely P1)** | `rgb(255, 191, 0)` | Dark Slate (`#020617`) | Background: `0.586`<br>Text: `0.003` | **11.9 : 1** | **PASS** (Exceeds 4.5:1) |
| **Amber (Barely P1)** | `rgb(255, 191, 0)` | White (`#ffffff`) | Background: `0.586`<br>Text: `1.000` | *1.65 : 1* | *FAIL* (Rejected) |
| **Deep Red (Ceiling P1)** | `rgb(139, 0, 0)` | White (`#ffffff`) | Background: `0.054`<br>Text: `1.000` | **10.05 : 1** | **PASS** (Exceeds 4.5:1) |
| **Deep Red (Ceiling P1)** | `rgb(139, 0, 0)` | Dark Slate (`#020617`) | Background: `0.054`<br>Text: `0.003` | *1.95 : 1* | *FAIL* (Rejected) |
| **Green (Rule 3 Calm)** | `rgb(34, 197, 94)` | Dark Slate (`#020617`) | Background: `0.409`<br>Text: `0.003` | **8.6 : 1** | **PASS** (Exceeds 4.5:1) |
| **Green (Rule 3 Calm)** | `rgb(34, 197, 94)` | White (`#ffffff`) | Background: `0.409`<br>Text: `1.000` | *2.28 : 1* | *FAIL* (Rejected) |

---

## Local Setup & Development

### 1. Installation
Clone the repository and install the dependencies:
```bash
npm install
```

### 2. Environment Configuration
Create a `.env.local` file at the root level and configure the keys:
```properties
# NextAuth security secret
AUTH_SECRET="your-nextauth-secret-key"

# Google OAuth credentials (for production @petasight.com logins)
AUTH_GOOGLE_ID="your-google-oauth-client-id"
AUTH_GOOGLE_SECRET="your-google-oauth-client-secret"

# Gemini API Key (loaded from Google AI Studio)
GEMINI_API_KEY="AIzaSy..."
```

### 3. Run Development Server
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) to view the board.

*Note: In local development, if Google client keys are not set, you can use the **Mock Developer Login** form by inputting any email ending in `@petasight.com` (e.g., `developer@petasight.com`).*

---

## Features & Implementation Highlights

1. **Deterministic Rule Chain:**
   - **Rule 1 (Parsed Thresholds):** Parses numbers dynamically using regular expressions. Triggers P1 if `latency > 1000ms` or `error rate > 5%`. Blends background color between Amber and Deep Red depending on value.
   - **Rule 2 (Keywords):** Scans for bad keywords (`timeout`, `503`, `oom`, `panic`) and classifies as P2 Amber.
   - **Rule 3 (LLM Analysis):** Triggers Gemini `gemini-flash-latest` model to score semantic urgency on a 1-10 scale and map to a Green-to-Red gradient.
2. **Auto-Recovery Override:** Specifically intercepts recovery keywords (`resolved`, `recovered`, `auto-recovered`, `fixed`) to classify as P3 (Calm/Green), prioritizing engineer rest at 3:00 AM.
3. **Accessibility:**
   - Keyboard navigable: Every text area, submit button, and triage card is focusable with a custom focus indicator.
   - Full screen reader friendly structure.
