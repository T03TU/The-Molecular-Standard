# Changelog

All notable changes to **The Molecular Standard** are documented in this file.

This project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html) (`MAJOR.MINOR.PATCH`):
- **MAJOR** (`X.0.0`): Incompatible schema, ledger, or workflow changes.
- **MINOR** (`x.Y.0`): Backward-compatible new features and capabilities.
- **PATCH** (`x.y.Z`): Backward-compatible bug fixes, visual polish, and small improvements.

## [1.1.0] - 2027-01-01

### Added
- **Rate-Based Task Rewards**: Admins can now configure tasks as either **Fixed amount** or **Rate-based** (`amount per unit`) in **Settings → Tasks**.
- **Per-Task Rate Currency**: Choose **NZD** (e.g., `$3.00 / km`) or **QRK** (e.g., `10 QRK / gym session`) for each rate-based task.
- **Decimal Quantities & Optional Caps**: Members can submit decimal quantities (e.g., `4.5 km`) with an optional per-claim maximum cap configured by Admins.
- **Live Claim Calculator**: The **Earn** claim modal calculates and previews the exact reward formula and token payout in real time before submission.
- **Rate Formula Breakdowns**: Pending approvals on **Overview** and entries in the **Shared Ledger** now display quantity, unit, and rate details for rate-based claims.
- **Semantic Versioning & Release Notes**: Added version control via Semantic Versioning, this `CHANGELOG.md`, a clickable `v1.1.0` badge in the sidebar, and an in-app **Release Notes** viewer.

### Changed
- Extended task and ledger transaction models with backward-compatible optional rate fields (`rewardMode`, `rateCurrency`, `rateValue`, `rateUnit`, `maxQty`, `quantity`, `rateNzdCents`). Existing fixed-amount tasks continue to behave identically.

### Security
- Updated `firebase-blueprint.json` and `firestore.rules` to validate rate-based task definitions, enforce `maxQty` limits, and verify exact QRK rate math (`±1` Planck tolerance) plus locked NZD rate metadata on member claims.

## [1.0.0] - 2026-12-15

### Added
- **Household Currency Dashboard**: Core treasury tracking using exact integer Plancks (`PLK`), Quarks (`QRK`), and Nucleons (`NCL`) backed by a shared NZD reward pool and savings vault.
- **Multi-Household & Role Management**: Google authentication, invite-code onboarding, Admin/Member role-based access control, and peer-reviewed transaction approvals (self-approval blocked).
- **Habits, Rewards & Ledger**: Task claiming with photo/link proof, custom reward catalog redemptions, NZD cash-outs with configurable fees, member transfers, encrypted AES-256-GCM ledger backups, and cycle close sweeps.
- **Goals & Notifications**: Personal and shared household goals requiring unanimous member approval, plus a real-time notification center with configurable priorities and reminders.
- **Customization & PWA Support**: Six light/dark themes with Theme Studio, Font Studio, optional biometric/PIN app lock, guided tutorial, and installable offline-aware PWA experience.
