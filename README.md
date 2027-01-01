# ℏ The Molecular Standard — Household Currency

A cloud-synced household productivity, accountability, and reward-economy web app built with React, Vite, TypeScript, Tailwind CSS, and Firebase (Google Sign-In + Cloud Firestore).

Real household money stays in your own bank accounts after mandatory CAPEX and OPEX bills come out first. Earned tokens simply divide the leftover NZD reward pool fairly based on verified habits and milestones.

> **Disclaimer:** *The Molecular Standard* is a private household reward token. It is not legal tender, banking software, or an investment product.

---

## Features

- **Household Treasury & Floating Exchange Rate**
  - Tracks combined income, mandatory CAPEX/OPEX deductions, leftover NZD Reward Pool, and locked Savings Vault.
  - Uses integer **Planck (`PLK`)** accounting and integer NZD cents to prevent rounding drift.
  - Interactive exchange-rate simulator and live curve inside **How It Works**.
- **Earn, Redeem & Peer Transfers**
  - Members claim daily habits and milestones with notes, proof links, or compressed photo proof (capped at 80 KB for Firestore).
  - Supports **NZD cash-outs** (configurable fee stays in the pool), a **custom reward catalog** (zero-cash perks or pool-backed rewards), and **peer-to-peer transfers** with written terms and burn fees.
- **Role-Based Access Control (RBAC)**
  - Strict separation between **Admin** and **Member** roles across the UI, service layer (`src/lib/rbac.ts`), and deployed Firestore security rules (`firestore.rules`).
  - Household **Owner** protection prevents deleting or demoting the creator.
- **Personal & Shared Goals with Unanimous Approval**
  - Members can propose personal or shared household goals.
  - Every proposed goal requires approval from **all active household members** before activating; reviewers can also request changes so the creator can revise and re-propose.
- **Household & Profile Customisation**
  - Admins can rename the household and choose the default logo, one of 12 preset icons, or a custom uploaded photo (**Settings → Household**).
  - Every member can customise their display name, short bio/motto, accent colour, and avatar style (Google photo, monogram, or custom upload) under **Settings → Profile**.
- **Four Application Themes**
  - Switch instantly between *Obsidian Gold*, *Midnight Slate*, *Espresso Bronze*, and *Alabaster Ledger* (light mode) in **Settings → Theme** or from the sidebar footer. Preferences persist per device in `localStorage`.
- **Guided First-Time Tutorial**
  - Interactive walkthrough launched automatically for first-time users (and replayable anytime from the sidebar or **How It Works**), explaining every feature using **First Principles** and **Feynman Technique** examples.
- **Append-Only Shared Ledger**
  - Searchable, filterable audit trail covering every pending, approved, declined, and cancelled entry. Admins can export full JSON backups.
- **Installable Mobile App (PWA)**
  - Supports home-screen installation via Chrome on Android/Desktop and Safari on iPhone/iPad, with bundled PNG & maskable icons, offline shell caching, and an in-app **Install app** button.

### Installing on a Phone

- **Android (Chrome):** Open the app's HTTPS URL directly in Chrome, then tap **Install app** in the sidebar / header / Settings (or open **⋮ → Install app / Add to Home screen**).
- **iPhone / iPad (Safari or Chrome iOS 16.4+):** Tap **Share → Add to Home Screen → Add**.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| UI & Framework | React 19, TypeScript, Vite |
| Styling | Tailwind CSS v4 (CSS-variable themes) |
| Icons | `lucide-react` |
| Auth & Database | Firebase Authentication (Google Sign-In) & Cloud Firestore |
| Rules Auditing | `@firebase/eslint-plugin-security-rules` |

---

## Role Permissions (RBAC)

Access controls are enforced in three layers: UI gating, service guards (`src/lib/rbac.ts`), and server-side Firestore Security Rules (`firestore.rules`).

| Capability | Admin | Member |
| --- | :---: | :---: |
| Submit task claims, redeem rewards, request cash-outs & transfers | ✅ | ✅ |
| Cancel own pending requests | ✅ | ✅ |
| View shared household ledger | ✅ | ✅ |
| Propose personal & shared goals and vote on proposals | ✅ | ✅ |
| Delete own goals | ✅ | ✅ |
| Customise own profile, avatar & app theme | ✅ | ✅ |
| Approve or decline household requests | ✅ | — |
| Manage Treasury (pay days, cycle closes, vault withdrawals) | ✅ | — |
| Rename household & change custom icon | ✅ | — |
| View, copy & rotate household invite code | ✅ | — |
| Promote/demote member roles & remove members (except Owner) | ✅ | — |
| Edit cycle target, sweep %, cash-out fee & transfer burn fee | ✅ | — |
| Create, edit & delete tasks and catalog rewards | ✅ | — |
| Export ledger JSON backup & load sample cycle | ✅ | — |
| Delete any household goal (moderation) | ✅ | — |

---

## Economic Model Quick Reference

### Denominations

| Code | Name | Ratio |
| --- | --- | --- |
| `PLK` | Planck | Base indivisible integer unit |
| `QRK` | Quark | `100 PLK` (everyday task unit) |
| `NCL` | Nucleon | `100 QRK` (headline exchange-rate unit) |
| `ATM` | Atom | `100 NCL` (`10,000 QRK`) |
| `MOL` | Molecule | `100 ATM` (`1,000,000 QRK`) |

### Formula

```text
Rate (NZD per PLK) = Reward Pool (NZD) ÷ Supply Base
Supply Base        = max(tokens in wallets, cycle target − tokens cashed out, 25% of target)
```

Because `tokens in wallets` can never exceed `Supply Base`, total claims can never exceed real cash held in the reward pool.

### Default Rules (configurable by Admin)

- **Cycle target:** `3,500 QRK`
- **Cash-out fee:** `5%` (retained inside the pool)
- **Peer transfer burn fee:** `2%` (tokens burned; backing dollars stay in the pool)
- **Cycle-close sweep:** `100%` of unclaimed pool moved to the Savings Vault

---

## Getting Started Locally

### Prerequisites

- **Node.js** 20+ (or **Bun**)
- A **Firebase project** with **Google Sign-In** and **Cloud Firestore** enabled

### 1. Clone & Install

```bash
git clone <your-repo-url>
cd <your-repo-folder>
npm install
```

### 2. Configure Firebase Environment Variables

No secrets are committed to this repository. Configure Firebase using `.env` (recommended):

```bash
cp .env.example .env
```

Fill in the `VITE_FIREBASE_*` values from **Firebase Console → Project Settings → Your Apps (Web)**:

```env
VITE_FIREBASE_API_KEY="your-web-api-key"
VITE_FIREBASE_AUTH_DOMAIN="your-project.firebaseapp.com"
VITE_FIREBASE_PROJECT_ID="your-project-id"
VITE_FIREBASE_STORAGE_BUCKET="your-project.firebasestorage.app"
VITE_FIREBASE_MESSAGING_SENDER_ID="your-sender-id"
VITE_FIREBASE_APP_ID="your-app-id"
VITE_FIREBASE_DATABASE_ID="(default)"
VITE_FIREBASE_MEASUREMENT_ID=""
```

> **Alternative (local JSON file):** `src/lib/firebase.ts` prefers `VITE_FIREBASE_*` environment variables and falls back to a local `firebase-applet-config.json` (gitignored) if present. Copy `firebase-applet-config.example.json` to `firebase-applet-config.json` if you prefer that format.

### 3. Deploy & Lint Firestore Security Rules

Before running the app against a fresh Firebase project, lint and deploy `firestore.rules`:

```bash
# Audit security rules with ESLint
npx eslint firestore.rules

# Deploy rules with Firebase CLI (requires firebase login & project selection)
firebase deploy --only firestore:rules
```

Make sure **Authentication → Sign-in method → Google** is enabled and your local/production domains are added to **Authentication → Settings → Authorized domains**.

### 4. Run, Type-Check & Build

```bash
npm run dev      # Start Vite dev server on http://localhost:3000
npm run lint     # Run TypeScript check (tsc --noEmit)
npm run build    # Production build to dist/
npm run preview  # Preview production build locally
```

---

## Security & GitHub Secrets Hygiene

### What is ignored by `.gitignore`

- `.env`, `.env.local`, `.env.*.local` (only `.env.example` is tracked)
- `firebase-applet-config.json` and `firebase-applet-config.local.json` (only `firebase-applet-config.example.json` is tracked)
- `.firebase/`, `.firebaserc`
- Service account credentials (`serviceAccount*.json`, `*-adminsdk-*.json`, `*.pem`, `*.key`)
- Build output and platform artifacts (`dist/`, `build/`, `.aistudio/`)

### About Firebase Web API Keys

Firebase web client configuration (`apiKey`, `projectId`, `appId`, `authDomain`) is designed to be shipped to browsers—it identifies your Firebase project rather than granting privileged server access. Actual data protection is enforced by:

1. **Firebase Authentication** (verified Google Sign-In)
2. **Firestore Security Rules** (`firestore.rules`) — default-deny, verified email requirement, strict schema validation, server timestamps, append-only ledger, and Admin/Member RBAC checks

Still, keeping `firebase-applet-config.json` out of Git prevents GitHub secret-scanning alerts and avoids exposing project identifiers unnecessarily.

### If `firebase-applet-config.json` Was Already Pushed to GitHub

1. **Stop tracking the file in Git** (keeps your local copy on disk):
   ```bash
   git rm --cached firebase-applet-config.json
   git commit -m "chore: stop tracking firebase-applet-config.json"
   git push
   ```
2. **Restrict the browser API key** in **Google Cloud Console → APIs & Services → Credentials**:
   - Under *Application restrictions*, select **Websites (HTTP referrers)** and allow only your own domains (e.g., `http://localhost:3000/*`, your deployed app URL).
   - Under *API restrictions*, limit the key to the Firebase APIs your app uses (Identity Toolkit, Token Service, Cloud Firestore).
3. **Optional — rotate the key** if you want the previously pushed value invalidated, then update your `.env` (or local `firebase-applet-config.json`) and hosting environment variables.
4. **Optional — scrub Git history** (for public repos) using `git filter-repo` or BFG Repo-Cleaner, then force-push carefully.

> **Note:** No Gemini API calls or server-side private secrets are currently used by this application. `GEMINI_API_KEY` in `.env.example` is only a placeholder retained from the starter environment template.

---

## Project Structure

```text
├── .env.example                       # Safe environment variable template
├── .gitignore                         # Excludes secrets, Firebase config & build artifacts
├── firebase-applet-config.example.json# Safe template for local JSON Firebase config
├── firebase-blueprint.json            # Data model & Firestore path blueprint
├── firestore.rules                    # Hardened RBAC & schema-validated security rules
├── eslint.config.js                   # ESLint config for auditing firestore.rules
├── index.html                         # Entry HTML & metadata
├── public/assets/aistudio/            # Bundled logo & visual assets
└── src/
    ├── App.tsx                        # Auth lifecycle, Firestore listeners & view routing
    ├── main.tsx                       # App bootstrap & pre-render theme setup
    ├── index.css                      # Tailwind v4 & CSS-variable theme palettes
    ├── types.ts                       # Shared TypeScript types & schema limits
    ├── lib/
    │   ├── economy.ts                 # Integer PLK/NZD rate math & helpers
    │   ├── firebase.ts                # Env-first Firebase init & error helpers
    │   ├── householdService.ts        # Firestore CRUD & RBAC-guarded mutations
    │   ├── rbac.ts                    # Centralized roles, permissions & matrix
    │   ├── theme.ts                   # Theme definitions & persistence
    │   └── tutorialSteps.ts           # First-Principles & Feynman tutorial steps
    └── components/
        ├── AppShell.tsx               # Sidebar navigation (Workspace vs Admin Controls)
        ├── AuthGate.tsx               # Google Sign-In & create/join household flows
        ├── DashboardView.tsx          # KPIs, pool claims bar, queues & goals snapshot
        ├── EarnView.tsx               # Task list & proof submission modal
        ├── RedeemView.tsx             # Reward catalog, NZD cash-out & peer transfers
        ├── GoalsView.tsx              # Personal & shared goals with unanimous approval
        ├── LedgerView.tsx             # Searchable audit trail & Admin JSON export
        ├── TreasuryView.tsx           # Admin pay day, cycle close & vault controls
        ├── SettingsView.tsx           # Household, Profile, Theme, Members/RBAC & Admin tabs
        ├── GuideView.tsx              # Interactive exchange-rate curve & handbook
        ├── HouseholdIcon.tsx          # Default logo, 12 presets & custom photo renderer
        ├── MemberAvatar.tsx           # Google photo, monogram & custom avatar renderer
        ├── TutorialOverlay.tsx        # Step-by-step interactive tutorial modal
        └── ErrorBoundary.tsx          # Runtime error fallback boundary
```

---

## License

Apache-2.0
