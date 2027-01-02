export type ChangeCategory = 'Added' | 'Changed' | 'Fixed' | 'Security';

export interface ReleaseEntry {
  version: string;
  date: string;
  title: string;
  summary: string;
  changes: Array<{
    category: ChangeCategory;
    text: string;
  }>;
}

/**
 * Single source of truth for the application's Semantic Version.
 * Keep in sync with package.json and CHANGELOG.md on every release.
 */
export const APP_VERSION = '1.1.0';
export const APP_VERSION_TAG = `v${APP_VERSION}`;

export const SEMVER_GUIDE: ReadonlyArray<{ label: string; rule: string }> = [
  { label: 'MAJOR', rule: 'Incompatible schema, ledger, or workflow changes' },
  { label: 'MINOR', rule: 'Backward-compatible new features and capabilities' },
  { label: 'PATCH', rule: 'Backward-compatible bug fixes and polish' },
];

export const RELEASES: ReadonlyArray<ReleaseEntry> = [
  {
    version: '1.1.0',
    date: '2027-01-01',
    title: 'Rate-Based Task Rewards & Release Notes',
    summary:
      'Define tasks priced per unit in NZD or QRK with decimal quantities and optional caps, plus Semantic Versioning and in-app release notes.',
    changes: [
      {
        category: 'Added',
        text: 'Rate-based task mode in Settings → Tasks supporting both NZD (e.g., $3.00 / km) and QRK (e.g., 10 QRK / gym session) per-unit rates.',
      },
      {
        category: 'Added',
        text: 'Decimal quantity entry with optional per-claim maximum cap and live payout formula preview inside the Earn claim modal.',
      },
      {
        category: 'Added',
        text: 'Inline quantity and rate formula breakdowns on Overview pending approvals and Shared Ledger rows.',
      },
      {
        category: 'Added',
        text: 'Semantic Versioning (v1.1.0), root CHANGELOG.md, clickable sidebar version badge, and this in-app Release Notes viewer.',
      },
      {
        category: 'Changed',
        text: 'Task and ledger schemas extended with optional backward-compatible rate fields; all existing fixed-amount tasks remain unchanged.',
      },
      {
        category: 'Security',
        text: 'Updated Firestore rules to validate rate definitions, enforce optional max quantity caps, verify QRK rate math, and lock NZD rate snapshots on claims.',
      },
    ],
  },
  {
    version: '1.0.0',
    date: '2026-12-15',
    title: 'Initial Household Currency Baseline',
    summary:
      'Core cloud-synced household currency dashboard with Plancks, Quarks, NZD reward pool management, peer approvals, goals, and custom themes.',
    changes: [
      {
        category: 'Added',
        text: 'Exact integer Planck/Quark/Nucleon economy backed by a shared NZD reward pool, savings vault, payday schedule, and cycle close sweeps.',
      },
      {
        category: 'Added',
        text: 'Multi-household Google sign-in, private invite codes, Admin/Member RBAC, and peer-reviewed approvals blocking self-approval.',
      },
      {
        category: 'Added',
        text: 'Fixed-amount habit claims with proof notes, links, and compressed photo attachments, plus custom reward redemptions, cash-outs, and peer transfers.',
      },
      {
        category: 'Added',
        text: 'Personal and shared goals with unanimous approval voting, real-time notifications, and encrypted AES-256-GCM ledger backups.',
      },
      {
        category: 'Added',
        text: 'Six light/dark themes, Theme Studio, Font Studio, optional app lock, guided tutorial, and installable PWA support.',
      },
    ],
  },
];
