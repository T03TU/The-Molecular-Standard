import type { AppView } from '../types';
import { hashLocalKey } from './crypto';

export interface TutorialStep {
  id: string;
  view: AppView;
  shortLabel?: string;
  adminOnlyView?: boolean;
  title: string;
  whatYouCanDo: string[];
  whyItMatters: string;
  firstPrinciples: {
    coreTruth: string;
    example: string;
  };
  feynman: {
    plainExplanation: string;
    analogy: string;
    quickCheck: string;
  };
}

export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 'welcome',
    view: 'dashboard',
    shortLabel: 'Overview',
    title: 'Overview & Live Treasury',
    whatYouCanDo: [
      'Check your token balance (QRK), pending reserved tokens, and live NZD value at a glance.',
      'Track the total Reward Pool, Savings Vault, live exchange rate (1 NCL), and your household’s admitted payday cycle.',
      'Review, approve, decline, or cancel pending requests directly from the Approval Queue with optional decision notes.',
      'Monitor active goals, goals awaiting your sign-off, recent ledger activity, and (for Admins on an empty ledger) load a one-click sample cycle.',
    ],
    whyItMatters:
      'One shared scoreboard gives everyone instant clarity on what has been earned, what is waiting on a decision, and how much real money backs the tokens.',
    firstPrinciples: {
      coreTruth:
        'Motivation collapses when effort feels disconnected from real outcomes. A household only has a finite surplus after mandatory bills are paid.',
      example:
        'If your home earns $5,000, pays $4,400 in bills and obligations, the real surplus is $600. The Overview shows that exact $600 so no promise can ever exceed reality.',
    },
    feynman: {
      plainExplanation:
        'Think of this screen as the window of your household piggy bank. It shows how much real cash is inside and how big everyone’s slice of that cash is today.',
      analogy:
        'Just like a weather dashboard tells you whether to pack a jacket in 3 seconds, the Overview tells you where the whole household stands without digging through spreadsheets.',
      quickCheck:
        'If nobody else did chores this week and the pool stayed $600, would your real-dollar claim stay safe? Yes—nothing can leave the jar without being approved here.',
    },
  },
  {
    id: 'currencies',
    view: 'dashboard',
    shortLabel: 'QRK / NZD',
    title: 'Dual-Currency Display & Inputs',
    whatYouCanDo: [
      'Flip the global QRK / NZD toggle in the header anytime to switch the whole app between effort units and real dollars.',
      'Hover or tap any dotted-underlined amount to open a live tooltip showing its exact converted equivalent (or locked historical payout).',
      'Use the inline QRK / NZD switch inside every form input to enter amounts in whichever unit feels most natural.',
    ],
    whyItMatters:
      'People think in dollars for bills and in tokens for habits. Seamless two-way conversion removes mental math without changing the underlying ledger truth.',
    firstPrinciples: {
      coreTruth:
        'Every entry stores one canonical integer value (Plancks for tokens, cents for NZD). Conversions are calculated live from the current rate so rounding errors never compound.',
      example:
        'When 100 QRK ≈ $17.14 NZD, toggling the header to NZD displays a 60 QRK gym reward as ~$10.29—and tapping it always confirms the exact canonical 60 QRK behind it.',
    },
    feynman: {
      plainExplanation:
        'It works like a bilingual translator for money. Flip one switch to read the whole app in tokens or in everyday dollars.',
      analogy:
        'Just like changing a weather app from °C to °F doesn’t change the temperature outside, switching QRK and NZD changes the label without altering anyone’s real balance.',
      quickCheck:
        'Can you see the exact NZD amount that was actually paid out on an older approved cash-out? Yes—tap the value to view the locked payout note inside its tooltip.',
    },
  },
  {
    id: 'exchange-rate',
    view: 'dashboard',
    shortLabel: 'Exchange Rate',
    title: 'How the Exchange Rate Protects Everyone',
    whatYouCanDo: [
      'Read the Claims-on-the-Pool bar to see each member’s coloured share and the unclaimed pool percentage.',
      'Compare total issued tokens (QRK) against the cycle target floor.',
      'Watch the live rate adjust automatically whenever pay days, ad-hoc income, redemptions, or fees hit the ledger.',
    ],
    whyItMatters:
      'Fixed dollar prices per chore can accidentally bankrupt a household on a tight month. A floating rate backed by a real pool guarantees solvency automatically.',
    firstPrinciples: {
      coreTruth:
        'Rate = Pool ÷ Supply Base, where Supply Base = max(tokens in wallets, cycle target − tokens already cashed, 25% of target). Dividing fixed real dollars by at least the target means total claims can never exceed 100% of the pool.',
      example:
        'Pool = $600, Target = 3,500 QRK. With 500 QRK in wallets, Supply Base stays 3,500 QRK → 100 QRK (1 NCL) ≈ $17.14. If extra ad-hoc income lifts the pool to $750, 1 NCL rises to ~$21.43. If wallets jump to 7,000 QRK on $600, 1 NCL halves to $8.57.',
    },
    feynman: {
      plainExplanation:
        'Suppose you bake one cake for a party and hand out raffle tickets for slices. Early on you save space for the expected crowd, and if bonus cash adds a second layer to the cake, every ticket becomes worth more.',
      analogy:
        'The cycle target stops the very first chore from grabbing the whole pizza, and if way too many tickets are printed, each ticket simply buys a slightly thinner slice.',
      quickCheck:
        'Why doesn’t the first person to hit the gym on day 1 win the entire $600 pool? Because the cycle target acts as a minimum floor in the denominator.',
    },
  },
  {
    id: 'goals',
    view: 'goals',
    shortLabel: 'Goals',
    title: 'Personal & Shared Goals',
    whatYouCanDo: [
      'Propose Personal goals (tracked by you) or Shared goals (tracked by the entire household) with units, target dates, and optional reward notes.',
      'Require unanimous approval from every active household member before any proposed goal becomes active.',
      'Request changes with feedback, revise and re-propose declined goals, delete your own proposals, and log progress right to 100%.',
    ],
    whyItMatters:
      'Unanimous sign-off turns wishful thinking into mutual agreements. Everyone knows what counts as success before the goal begins.',
    firstPrinciples: {
      coreTruth:
        'Accountability only works when all affected parties agree on the rules, the metric, and the reward upfront—before effort is spent.',
      example:
        'Jamie proposes a Shared goal: "Save $1,200 for a family trip" (unit: NZD). In a 3-person home, Jamie’s vote counts as 1/3. Only after both other members click Approve does status switch from Proposed to Active.',
    },
    feynman: {
      plainExplanation:
        'It’s like agreeing on the rules of a board game before rolling the dice. Nobody can complain halfway through if everyone shook hands on it at the start.',
      analogy:
        'If a member spots an unrealistic target (say "Run 500 km in a week"), they click Request changes with a quick note, the proposer adjusts it, and everyone signs off fresh.',
      quickCheck:
        'What happens if 2 out of 3 members approve a proposed goal? It stays in "Awaiting unanimous approval" until the 3rd person also signs off.',
    },
  },
  {
    id: 'earn',
    view: 'earn',
    shortLabel: 'Earn',
    title: 'Earning Tokens with Proof',
    whatYouCanDo: [
      'Search and filter active tasks by Daily habits or Milestones.',
      'Submit a task claim with the date, a short note, an optional https:// proof link, or a compressed proof photo upload.',
      'Avoid accidental double-claims on daily habits—the app flags duplicates automatically.',
    ],
    whyItMatters:
      'Attaching lightweight proof keeps household trust high and protects everyone’s token value from unverified claims.',
    firstPrinciples: {
      coreTruth:
        'Tokens represent real economic claim on a shared pool. Issuing tokens without verified work dilutes honest contributors’ purchasing power.',
      example:
        'You finish a 60 QRK gym session and upload a quick photo. Until an Admin approves it, zero tokens enter circulation. Once approved, 60 QRK are credited cleanly to your wallet.',
    },
    feynman: {
      plainExplanation:
        'Earning tokens is like getting a stamp on a coffee card—except you snap a quick picture so whoever checks the card can say "Yep, awesome job!" in two seconds.',
      analogy:
        'Think of proof as a receipt for effort. It removes awkward guessing and makes celebrating real progress easy.',
      quickCheck:
        'Does submitting a task instantly add spendable tokens to your wallet? No—an Admin approves it first so the household ledger stays trustworthy.',
    },
  },
  {
    id: 'redeem',
    view: 'redeem',
    shortLabel: 'Redeem',
    title: 'Catalog Perks, Cash-Outs & Transfers',
    whatYouCanDo: [
      'Redeem tokens from the Reward Catalog for household perks, treats, or cash-backed rewards.',
      'Request an NZD cash-out at the live exchange rate with an instant net payout quote (default 5% fee stays in the pool).',
      'Send tokens directly to another household member with written terms (default 2% fee burned), while pending requests safely reserve your balance.',
    ],
    whyItMatters:
      'Tokens must buy things you genuinely want—otherwise nobody bothers earning them. Fees staying in the pool gently reward patience and long-term holding.',
    firstPrinciples: {
      coreTruth:
        'A token economy needs real exit ramps (redemption), pending reservations (no double-spending), and anti-churn friction (small pool-retained fees) so value circulates back to committed holders.',
      example:
        'You cash out $100 worth of tokens at a 5% fee: you receive $95 NZD from the bank pool, and $5 stays inside the pool—slightly raising the exchange rate for everyone still holding tokens.',
    },
    feynman: {
      plainExplanation:
        'This is the prize counter! You can trade tokens for fun home perks (like picking tonight’s dinner), turn them into real dollars, or pay a housemate for a favour.',
      analogy:
        'The small 5% cash-out fee works like a tip left in the household jar: taking cash out shrinks the jar slightly less, which helps everyone else who keeps saving.',
      quickCheck:
        'Where does the 2% fee go when you transfer tokens to another member? Those tokens disappear, while the real dollars stay inside the pool backing everyone’s remaining tokens.',
    },
  },
  {
    id: 'ledger',
    view: 'ledger',
    shortLabel: 'Ledger & Backup',
    title: 'Shared Ledger & Encrypted Backups',
    whatYouCanDo: [
      'Search and filter every transaction by status and type—including Earn, Cash-out, Reward, Transfer, Pay day, Ad-hoc income, Cycle close, Vault, and Settings.',
      'Expand any row to inspect proof photos, external links, pay day and ad-hoc cost breakdowns, and Admin decision notes.',
      'Export an AES-256-GCM encrypted backup (.enc.json) with your own passphrase and verify/decrypt backups locally in memory (Admin only).',
    ],
    whyItMatters:
      'Permanent history eliminates memory disputes across pay cycles, while client-side encrypted backups let you archive your financial record privately.',
    firstPrinciples: {
      coreTruth:
        'Balances should always be derivable from an immutable event log, never overwritten blindly. Encryption keys derived locally via PBKDF2-SHA256 ensure your passphrase never leaves your device.',
      example:
        'If someone asks "Why is my balance 140 QRK instead of 200 QRK?", filter the Ledger by their name to see +200 QRK earned and −60 QRK redeemed, complete with dates and review notes.',
    },
    feynman: {
      plainExplanation:
        'Think of the Ledger as a family notebook written in pen, never pencil. Whenever an Admin exports a copy, the app locks it in a digital safe using a password only they know.',
      analogy:
        'It works like a bank statement you can also seal in an envelope—nothing gets erased, and verifying the backup unlocks it only inside your browser without uploading your password.',
      quickCheck:
        'Can old approved entries be deleted? No—every entry stays in history so the math can always be double-checked.',
    },
  },
  {
    id: 'treasury',
    view: 'treasury',
    shortLabel: 'Treasury',
    adminOnlyView: true,
    title: 'Treasury: Payday Frequency, Ad-Hoc Income & Vault',
    whatYouCanDo: [
      'Admit your household payday frequency first—Weekly, Fortnightly, or Monthly—to unlock recording, log a rule audit entry, and compute the next expected pay day.',
      'Record scheduled pay days as Income − CAPEX − OPEX = Leftover NZD added to the reward pool, dated inside the current cycle.',
      'Add ad-hoc income within the current pay cycle (bonuses, side gigs, tax refunds, sales) with an optional deduction for associated costs or set-asides.',
      'Review Current Cycle Inflows, close the cycle to sweep the configured % of the unclaimed pool (including ad-hoc income) into the Savings Vault, and log Vault withdrawals with a stated purpose.',
    ],
    whyItMatters:
      'Setting a clear pay rhythm aligns household expectations, while separating regular pay days from ad-hoc windfalls keeps budgets honest and auditable.',
    firstPrinciples: {
      coreTruth:
        'Cash flows follow strict priority: mandatory commitments (OPEX/CAPEX) first, active reward pool (scheduled + net ad-hoc income) second, and long-term reserves (Savings Vault) from unclaimed leftovers on cycle close.',
      example:
        'On a fortnightly pay day: $5,000 − $800 CAPEX − $3,600 OPEX = $600 to the pool. Mid-cycle you sell an unused bike for $150 (with $20 costs) → +$130 ad-hoc income boosts the pool to $730 and lifts the exchange rate automatically.',
    },
    feynman: {
      plainExplanation:
        'First pick how often payday happens (every week, every two weeks, or every month). Then use the Bills-First box for regular paydays, and the Bonus box for any surprise extra cash during that same cycle.',
      analogy:
        'At the end of the cycle, the app gathers any unclaimed money from both regular paydays and bonus cash and sweeps your chosen share straight into the Dream Vault.',
      quickCheck:
        'Can you add ad-hoc income before setting the payday frequency? No—Treasury requires you to confirm Weekly, Fortnightly, or Monthly first so every cycle has clear boundaries.',
    },
  },
  {
    id: 'households-roles',
    view: 'settings',
    shortLabel: 'Households & Roles',
    title: 'Multi-Household Workspaces, Profiles & Admin Rules',
    whatYouCanDo: [
      'Create new households using the Target Planner, switch between them anytime from the sidebar or landing picker, or leave a household when needed.',
      'Rename the household and pick a default, preset, or custom uploaded household icon (Admin), and personalise your own display name, motto/bio, colour, and avatar.',
      'Copy or rotate the private Admin-only invite code, manage member roles (Owner is protected), and (for Admins) edit Rules (target, sweep %, cash-out & transfer fees), Tasks, and the Reward Catalog.',
    ],
    whyItMatters:
      'Separate households keep finances strictly isolated—for example, one home workspace and one personal or flatmate group—while explicit roles prevent accidental rule changes.',
    firstPrinciples: {
      coreTruth:
        'Adoption rises when tools feel personal and legible (identity & multi-workspace separation) while authority remains strictly scoped (Admin vs Member permissions and Owner protection).',
      example:
        'Create a second household for flatmates with its own invite code and reward catalog. Rotating the invite code immediately deactivates the old code so only invited members can join.',
    },
    feynman: {
      plainExplanation:
        'You can belong to more than one household—like having separate group chats for family and flatmates—each with its own name tag, icon, invite key, and rulebook.',
      analogy:
        'Changing your own profile motto or avatar is like decorating your desk, while rotating the invite code is like changing the front-door lock.',
      quickCheck:
        'Can a Member view the private invite code or promote themselves to Admin? No—invite codes and role changes are restricted to household Admins, and the Owner cannot be demoted or removed.',
    },
  },
  {
    id: 'themes-security',
    view: 'settings',
    shortLabel: 'Themes & Security',
    title: 'Themes, Theme Studio, Quick Unlock & Offline App',
    whatYouCanDo: [
      'Choose from 6 built-in themes (Obsidian Gold, Emerald Forest, Midnight Slate, Espresso Bronze, Alabaster Ledger, and Rose Blossom) or cycle themes fast from the sidebar.',
      'Design and save unlimited custom dark or light palettes in the Custom Theme Studio with live preview.',
      'Protect this device with a 4–6 digit PIN and optional biometric unlock (Face ID / Touch ID / fingerprint), automatic 60-second background lock, and a manual Lock button.',
      'Stay informed with the offline connectivity indicator and install the app to your phone or desktop home screen (PWA).',
    ],
    whyItMatters:
      'Comfortable visual contrast makes daily check-ins effortless, while device-level quick unlock protects shared phones or tablets without forcing constant Google sign-ins.',
    firstPrinciples: {
      coreTruth:
        'Personal presentation stays purely client-side (never disrupting other members), while quick-unlock PIN hashes and biometric credentials stay local to your device on top of Google authentication.',
      example:
        'Pick Alabaster Ledger for bright daylight, craft a custom deep-teal theme in Theme Studio for evening use, and enable PIN + biometrics so returning to the app after 60 seconds in the background takes one touch.',
    },
    feynman: {
      plainExplanation:
        'Paint the app any colour you like—just for your own screen—and put a quick passcode or fingerprint lock on your phone so only you can open it.',
      analogy:
        'Installing the app to your home screen turns it into a pocket notebook that works right beside your other apps and warns you immediately if your internet drops.',
      quickCheck:
        'If you build a custom theme or switch to Rose Blossom, does it change anyone else’s screen? Never—themes and PIN locks are saved privately on your own device.',
    },
  },
  {
    id: 'guide',
    view: 'guide',
    shortLabel: 'Simulator',
    title: 'How It Works: Simulator & Denominations',
    whatYouCanDo: [
      'Drag the Pool, Cycle Target, and Tokens-in-Wallets sliders to test live "what if" scenarios and hover over the curve for exact 1 NCL values.',
      'Review the 5-step denomination ladder (PLK → QRK → NCL → ATM → MOL), default task pricing examples, and role permission matrix.',
      'Replay this guided tutorial anytime from the top of How It Works or from the sidebar.',
    ],
    whyItMatters:
      'Testing numbers risk-free builds deep intuition for how supply, demand, and targets interact before real household dollars move.',
    firstPrinciples: {
      coreTruth:
        'Every denomination is an exact power of 100 above the integer Planck (PLK), eliminating floating-point rounding drift in financial accounting.',
      example:
        '100 PLK = 1 QRK (everyday task unit, like a gym session at 60 QRK). 100 QRK = 1 NCL (the headline unit shown on the live exchange rate card).',
    },
    feynman: {
      plainExplanation:
        'Just like 100 cents make $1, 100 Plancks make 1 Quark (QRK) and 100 Quarks make 1 Nucleon (NCL). The sliders let you play "pretend bank manager" safely.',
      analogy:
        'Try dragging "Tokens in wallets" past the dashed Target line on the chart to literally watch the exchange-rate curve bend down and protect the pool.',
      quickCheck:
        'Need a refresher later? Click Guided tutorial in the sidebar or inside How It Works anytime to reopen all steps.',
    },
  },
];

export function tutorialStorageKey(uid: string): string {
  return `molecular-tutorial-done-v2:${hashLocalKey(uid)}`;
}

export function hasCompletedTutorial(uid: string): boolean {
  try {
    return window.localStorage.getItem(tutorialStorageKey(uid)) === '1';
  } catch {
    return true;
  }
}

export function markTutorialCompleted(uid: string): void {
  try {
    window.localStorage.setItem(tutorialStorageKey(uid), '1');
  } catch {
    // ignore storage errors
  }
}
