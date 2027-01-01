import type { AppView } from '../types';
import { hashLocalKey } from './crypto';

export interface TutorialStep {
  id: string;
  view: AppView;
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
    title: 'Overview & Live Treasury',
    whatYouCanDo: [
      'Check your token balance (QRK) and its live NZD value at a glance.',
      'Track the total Reward Pool, Savings Vault, and live exchange rate (1 NCL).',
      'Review and approve/decline pending household requests directly from the Approval Queue.',
      'Monitor active goals and recent ledger activity without leaving the home screen.',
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
    id: 'exchange-rate',
    view: 'dashboard',
    title: 'How the Exchange Rate Protects Everyone',
    whatYouCanDo: [
      'Read the Claims-on-the-Pool bar to see each member’s share and unclaimed percentage.',
      'Compare your tokens (QRK) against the cycle target floor.',
      'Understand why the live rate adjusts automatically whenever cash or tokens change.',
    ],
    whyItMatters:
      'Fixed dollar prices per chore can accidentally bankrupt a household on a tight month. A floating rate backed by a real pool guarantees solvency automatically.',
    firstPrinciples: {
      coreTruth:
        'Rate = Pool ÷ Supply Base, where Supply Base = max(tokens in wallets, cycle target − tokens already cashed, 25% of target). Dividing fixed real dollars by at least the target means total claims can never exceed 100% of the pool.',
      example:
        'Pool = $600, Target = 3,500 QRK. With only 500 QRK in wallets, Supply Base stays 3,500 QRK → 100 QRK (1 NCL) ≈ $17.14. If wallets balloon to 7,000 QRK, Supply Base becomes 7,000 QRK → 1 NCL halves to $8.57, preventing overspending.',
    },
    feynman: {
      plainExplanation:
        'Suppose you bake one cake for a party and hand out raffle tickets for slices. If you only hand out 5 tickets early on, you don’t give the first guest the whole cake—you save space for the expected 35 guests.',
      analogy:
        'The cycle target stops the very first chore from grabbing the whole pizza, and if way too many tickets are printed, each ticket simply buys a slightly thinner slice.',
      quickCheck:
        'Why doesn’t the first person to hit the gym on day 1 win the entire $600 pool? Because the cycle target acts as a minimum floor in the denominator.',
    },
  },
  {
    id: 'goals',
    view: 'goals',
    title: 'Personal & Shared Goals',
    whatYouCanDo: [
      'Propose Personal goals (just for you) or Shared goals (for the entire household).',
      'Require unanimous approval from every household member before any proposed goal becomes active.',
      'Request changes with feedback, revise declined proposals, and log progress right to 100%.',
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
    title: 'Earning Tokens with Proof',
    whatYouCanDo: [
      'Search and filter active habits by Daily tasks or Milestones.',
      'Submit a task claim with the date, a short note, an optional link, or a compressed proof photo.',
      'Avoid accidental duplicate claims on daily habits—the app flags them automatically.',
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
    title: 'Redeeming Catalog Perks, Cash-Outs & Transfers',
    whatYouCanDo: [
      'Redeem tokens from the Reward Catalog for household perks, treats, or experiences.',
      'Request an NZD cash-out at the live exchange rate (default 5% fee stays in the reward pool).',
      'Send tokens directly to another household member with written terms (default 2% fee burned).',
    ],
    whyItMatters:
      'Tokens must buy things you genuinely want—otherwise nobody bothers earning them. Fees staying in the pool gently reward patience and long-term holding.',
    firstPrinciples: {
      coreTruth:
        'A token economy needs real exit ramps (redemption) and anti-churn friction (small pool-retained fees) so value circulates back to committed holders.',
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
    title: 'The Shared Append-Only Ledger',
    whatYouCanDo: [
      'Search and filter every transaction by type (Earn, Cash-out, Reward, Transfer, Pay day, Vault) and status.',
      'Expand any row to inspect proof photos, external links, and Admin decision notes.',
      'Export a complete JSON backup of the household ledger anytime.',
    ],
    whyItMatters:
      'Permanent history eliminates memory disputes and lets you audit every single dollar and token across pay cycles.',
    firstPrinciples: {
      coreTruth:
        'Balances should always be derivable from an immutable event log, never overwritten blindly. If you can replay the history, you can verify every number.',
      example:
        'If someone asks "Why is my balance 140 QRK instead of 200 QRK?", filter the Ledger by their name: you will see +200 QRK earned and −60 QRK redeemed, with dates and decision notes attached.',
    },
    feynman: {
      plainExplanation:
        'Think of the Ledger as a family notebook written in pen, never pencil. Nothing gets erased—mistakes or cancellations stay visible with a clear note explaining why.',
      analogy:
        'It works just like your bank statement: instead of only showing a mystery number, it shows every step that led to that number.',
      quickCheck:
        'Can old approved entries be deleted? No—every entry stays in history so the math can always be double-checked.',
    },
  },
  {
    id: 'treasury',
    view: 'treasury',
    adminOnlyView: true,
    title: 'Treasury: Pay Days, Cycle Closes & Savings Vault',
    whatYouCanDo: [
      'Record pay days as Income − CAPEX − OPEX = Leftover NZD added to the reward pool.',
      'Close a pay cycle to sweep the configured share (default 50%) of unclaimed pool cash into the Savings Vault.',
      'Log Savings Vault withdrawals with a clear stated purpose.',
    ],
    whyItMatters:
      'Putting mandatory costs first protects household stability. Sweeping unclaimed rewards turns idle potential into real long-term savings.',
    firstPrinciples: {
      coreTruth:
        'Real cash allocation follows strict priority: survival & fixed commitments (OPEX/CAPEX) first, discretionary incentive pool second, long-term reserves (Vault) from leftovers.',
      example:
        'On pay day: $5,000 income − $800 CAPEX − $3,600 OPEX = $600 to the Reward Pool. At cycle close, if $200 remains unclaimed with a 50% sweep rule, $100 moves into the Savings Vault.',
    },
    feynman: {
      plainExplanation:
        'Imagine three envelopes on pay day: Bills Envelope first, Fun Reward Jar second, and Future Dream Vault last. Only Admins manage these envelopes.',
      analogy:
        'When the month ends, half of the leftover reward money nobody claimed gets tucked safely into the Dream Vault for emergencies, holidays, or big upgrades.',
      quickCheck:
        'Members cannot edit Treasury numbers directly—only Admins record pay days, close cycles, and log vault withdrawals with a reason.',
    },
  },
  {
    id: 'settings',
    view: 'settings',
    title: 'Profile Customisation, Themes & Household Roles',
    whatYouCanDo: [
      'Customise your display name, focus motto/bio, accent colour, and avatar (Google photo, monogram, or custom upload).',
      'Switch between 4 themes—Obsidian Gold, Midnight Slate, Espresso Bronze, or Alabaster Ledger (light mode).',
      'Share or rotate the household invite code, and (for Admins) manage roles, rules, tasks, and the reward catalog.',
    ],
    whyItMatters:
      'Personalising your profile makes the dashboard feel like home, while clean role controls keep governance simple as your household grows.',
    firstPrinciples: {
      coreTruth:
        'Adoption rises when tools feel personal and legible (identity & theme comfort) while authority remains explicit (Admin vs Member permissions).',
      example:
        'Pick a warm light theme on your phone during the day and switch to Obsidian Gold at night, upload a portrait avatar, and add a short motto like "Consistency beats intensity".',
    },
    feynman: {
      plainExplanation:
        'Settings is where you decorate your own name tag, repaint the room’s colours just for your screen, and (if you’re an Admin) invite new players or tweak the rulebook.',
      analogy:
        'Changing your theme only changes your own view—it never affects anyone else’s device.',
      quickCheck:
        'Can a Member promote themselves to Admin? No—only an existing Admin can change roles, and the household Owner cannot be demoted or removed.',
    },
  },
  {
    id: 'guide',
    view: 'guide',
    title: 'The Rate Simulator & Denominations',
    whatYouCanDo: [
      'Drag the Pool, Cycle Target, and Tokens-in-Wallets sliders to test live "what if" scenarios.',
      'Hover over the curve to inspect exact 1 NCL exchange rates and total wallet claims.',
      'Review the 5-step denomination ladder (PLK → QRK → NCL → ATM → MOL) and default pricing examples.',
    ],
    whyItMatters:
      'Playing with numbers risk-free builds deep intuition before real dollars move.',
    firstPrinciples: {
      coreTruth:
        'Every denomination is an exact power of 100 above the integer Planck (PLK), eliminating floating-point rounding drift in financial accounting.',
      example:
        '100 PLK = 1 QRK (everyday task unit, like a gym session at 60 QRK). 100 QRK = 1 NCL (the headline unit you see on the rate card).',
    },
    feynman: {
      plainExplanation:
        'Just like 100 cents make $1, 100 Plancks make 1 Quark (QRK) and 100 Quarks make 1 Nucleon (NCL). The sliders let you play "pretend bank manager" safely.',
      analogy:
        'Try dragging "Tokens in wallets" all the way past the dashed Target line on the chart to literally watch the curve bend down.',
      quickCheck:
        'You can replay this entire tutorial anytime from the Tutorial button in the sidebar or inside How It Works.',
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
