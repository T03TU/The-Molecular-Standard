import { useMemo, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { Download, ExternalLink, Lock, Search, ShieldCheck, X } from 'lucide-react';
import { CurrencyValue } from './CurrencyValue';
import { sanitizeSafeUrl } from '../lib/crypto';
import { formatTxRateBreakdown } from '../lib/economy';
import { decryptEncryptedLedgerJson, exportEncryptedLedgerJson } from '../lib/householdService';
import { hasPermission } from '../lib/rbac';
import type { Household, HouseholdMember, LedgerTransaction, TxStatus, TxType } from '../types';

interface LedgerViewProps {
  household: Household;
  currentMember: HouseholdMember;
  transactions: LedgerTransaction[];
  notify: (msg: string, tone?: 'gold' | 'error' | 'sage') => void;
}

const TYPE_LABELS: Record<'all' | TxType, string> = {
  all: 'All types',
  earn: 'Earn',
  cashout: 'Cash-out',
  reward: 'Reward',
  transfer: 'Transfer',
  deposit: 'Pay day',
  adhoc: 'Ad-hoc income',
  close: 'Cycle close',
  vault: 'Vault',
  pool_reset: 'Pool reset',
  rule: 'Settings',
};

export function LedgerView({ household, currentMember, transactions, notify }: LedgerViewProps) {
  const canExport = hasPermission(currentMember, 'ledger:export');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | TxType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | TxStatus>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Encrypted backup modal state
  const [backupOpen, setBackupOpen] = useState(false);
  const [backupTab, setBackupTab] = useState<'export' | 'verify'>('export');
  const [passphrase, setPassphrase] = useState('');
  const [confirmPassphrase, setConfirmPassphrase] = useState('');
  const [verifyPassphrase, setVerifyPassphrase] = useState('');
  const [verifyFileText, setVerifyFileText] = useState('');
  const [verifyResult, setVerifyResult] = useState<{
    household: string;
    exportedAt: string;
    count: number;
  } | null>(null);
  const [backupBusy, setBackupBusy] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
      if (statusFilter !== 'all' && tx.status !== statusFilter) return false;
      if (!q) return true;
      return (
        tx.byName.toLowerCase().includes(q) ||
        tx.note.toLowerCase().includes(q) ||
        tx.taskName.toLowerCase().includes(q) ||
        tx.rewardTitle.toLowerCase().includes(q) ||
        tx.targetName.toLowerCase().includes(q)
      );
    });
  }, [transactions, search, typeFilter, statusFilter]);

  function openBackupModal() {
    if (!canExport) {
      notify('Only household Admins can export the ledger backup.', 'error');
      return;
    }
    setPassphrase('');
    setConfirmPassphrase('');
    setVerifyPassphrase('');
    setVerifyFileText('');
    setVerifyResult(null);
    setBackupTab('export');
    setBackupOpen(true);
  }

  async function handleEncryptedExport(e: FormEvent) {
    e.preventDefault();
    if (!canExport) return;
    if (passphrase.length < 8) {
      notify('Choose a passphrase of at least 8 characters.', 'error');
      return;
    }
    if (passphrase !== confirmPassphrase) {
      notify('Passphrases do not match.', 'error');
      return;
    }
    setBackupBusy(true);
    try {
      await exportEncryptedLedgerJson(household, transactions, passphrase);
      notify('Encrypted AES-256-GCM backup downloaded.', 'sage');
      setPassphrase('');
      setConfirmPassphrase('');
      setBackupOpen(false);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not encrypt backup.', 'error');
    } finally {
      setBackupBusy(false);
    }
  }

  async function handleVerifyFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setVerifyFileText(text);
    setVerifyResult(null);
  }

  async function handleVerifyDecrypt(e: FormEvent) {
    e.preventDefault();
    if (!verifyFileText) {
      notify('Select an encrypted .enc.json backup file first.', 'error');
      return;
    }
    setBackupBusy(true);
    try {
      const data = await decryptEncryptedLedgerJson(verifyFileText, verifyPassphrase);
      setVerifyResult({
        household: data.household,
        exportedAt: data.exportedAt,
        count: Array.isArray(data.transactions) ? data.transactions.length : 0,
      });
      notify('Backup verified and decrypted locally in memory.', 'sage');
    } catch (err) {
      setVerifyResult(null);
      notify(err instanceof Error ? err.message : 'Decryption failed.', 'error');
    } finally {
      setBackupBusy(false);
    }
  }

  function formatTokens(tx: LedgerTransaction): ReactNode {
    if (tx.type === 'earn') return <CurrencyValue plk={tx.amt} prefix="+" prefer="qrk" />;
    if (tx.type === 'cashout') {
      return (
        <CurrencyValue
          plk={tx.amt}
          prefix="−"
          prefer="qrk"
          lockedCents={tx.status === 'approved' ? tx.netCents : undefined}
          altNote={tx.status === 'approved' ? 'Locked payout after fee' : undefined}
        />
      );
    }
    if (tx.type === 'reward') {
      return (
        <CurrencyValue
          plk={tx.amt}
          prefix="−"
          prefer="qrk"
          lockedCents={tx.netCents > 0 ? tx.netCents : undefined}
          altNote={tx.netCents > 0 ? 'Cash-backed pool amount' : undefined}
        />
      );
    }
    if (tx.type === 'transfer') return <CurrencyValue plk={tx.amt} prefer="qrk" />;
    return '—';
  }

  function formatMoney(tx: LedgerTransaction): ReactNode {
    if (tx.type === 'deposit' || tx.type === 'adhoc') {
      return <CurrencyValue cents={tx.leftCents} prefix="+" prefer="nzd" />;
    }
    if (tx.type === 'cashout') {
      return tx.status === 'approved' ? (
        <CurrencyValue
          cents={tx.netCents}
          plk={tx.amt}
          prefer="nzd"
          altNote="Locked payout after fee"
        />
      ) : (
        'Pending lock'
      );
    }
    if (tx.type === 'reward' && tx.netCents > 0) {
      return <CurrencyValue cents={tx.netCents} plk={tx.amt} prefix="−" prefer="nzd" />;
    }
    if (tx.type === 'close') {
      return tx.status === 'approved' ? (
        <CurrencyValue cents={tx.sweptCents} suffix=" vault" prefer="nzd" />
      ) : (
        'Pending'
      );
    }
    if (tx.type === 'vault') return <CurrencyValue cents={tx.vaultCents} prefix="−" prefer="nzd" />;
    if (tx.type === 'pool_reset') {
      return <CurrencyValue cents={tx.leftCents} prefix="−" suffix=" cleared" prefer="nzd" />;
    }
    return '—';
  }

  function entryTitle(tx: LedgerTransaction): string {
    switch (tx.type) {
      case 'earn':
        return tx.taskName || 'Task claim';
      case 'cashout':
        return 'NZD cash-out';
      case 'reward':
        return tx.rewardTitle || 'Reward redemption';
      case 'transfer':
        return `Transfer to ${tx.targetName || 'member'}`;
      case 'deposit':
        return 'Pay day deposit';
      case 'adhoc':
        return 'Ad-hoc income';
      case 'close':
        return 'Close pay cycle';
      case 'vault':
        return 'Vault withdrawal';
      case 'pool_reset':
        return 'Pool reset ($0.00)';
      default:
        return 'Rule change';
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium tracking-[0.18em] uppercase text-gold mb-1">
            Audit Trail
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl text-gold-bright">Shared Ledger</h1>
          <p className="text-sm text-stone mt-1">
            Every approved, pending, declined, and cancelled entry across the household.
          </p>
        </div>

        {canExport && (
          <button
            type="button"
            onClick={openBackupModal}
            className="inline-flex items-center gap-2 px-4 py-2 border border-line-strong text-gold-bright text-xs font-medium rounded-lg hover:bg-panel-elevated transition-colors cursor-pointer whitespace-nowrap shrink-0 w-fit"
          >
            <Lock className="w-3.5 h-3.5 text-gold" />
            <span>Encrypted backup</span>
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3">
        <div className="relative flex-1 min-w-0 sm:min-w-[200px] sm:max-w-xs">
          <Search className="w-4 h-4 text-stone-dim absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search notes, members, tasks…"
            className="w-full bg-panel border border-line rounded-lg pl-9 pr-3 py-2 text-sm text-ivory placeholder:text-stone-dim"
          />
        </div>

        <select
          aria-label="Filter by transaction type"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as 'all' | TxType)}
          className="bg-panel border border-line rounded-lg px-3 py-2 text-sm text-ivory w-full sm:w-auto"
        >
          {(Object.keys(TYPE_LABELS) as Array<'all' | TxType>).map((k) => (
            <option key={k} value={k}>
              {TYPE_LABELS[k]}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-1 p-1 bg-panel border border-line rounded-lg overflow-x-auto max-w-full">
          {(['all', 'pending', 'approved', 'rejected', 'cancelled'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md capitalize transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                statusFilter === st ? 'bg-gold text-obsidian' : 'text-stone hover:text-ivory'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      <div className="border border-line bg-panel rounded-xl overflow-x-auto">
        <table className="w-full min-w-[680px] text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-line text-xs text-stone">
              <th className="py-3 px-4 font-medium">Date</th>
              <th className="py-3 px-4 font-medium">Member</th>
              <th className="py-3 px-4 font-medium">Entry &amp; Details</th>
              <th className="py-3 px-4 font-medium text-right">Tokens</th>
              <th className="py-3 px-4 font-medium text-right">NZD</th>
              <th className="py-3 px-4 font-medium text-right">Status</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-10 px-4 text-center text-stone text-sm">
                  {transactions.length === 0
                    ? 'No transactions recorded yet.'
                    : 'No entries match your current filters.'}
                </td>
              </tr>
            ) : (
              filtered.map((tx) => {
                const statusTone =
                  tx.status === 'approved'
                    ? 'text-sage'
                    : tx.status === 'pending'
                    ? 'text-gold'
                    : 'text-terracotta';
                const isExpanded = expandedId === tx.id;
                const safeProofUrl = sanitizeSafeUrl(tx.proofUrl);
                const hasExtra = Boolean(
                  tx.photoData || safeProofUrl || tx.decisionNote || tx.decidedByName
                );

                return (
                  <tr
                    key={tx.id}
                    onClick={() => hasExtra && setExpandedId(isExpanded ? null : tx.id)}
                    className={`border-b border-line/60 last:border-b-0 transition-colors ${
                      hasExtra ? 'cursor-pointer hover:bg-panel-elevated/70' : 'hover:bg-panel-elevated/40'
                    }`}
                  >
                    <td className="py-3.5 px-4 text-xs text-stone font-mono tabular-nums align-top whitespace-nowrap">
                      {tx.date}
                    </td>
                    <td className="py-3.5 px-4 text-ivory align-top whitespace-nowrap">
                      {tx.byName}
                    </td>
                    <td className="py-3.5 px-4 align-top max-w-[360px]">
                      <p className="text-ivory font-medium">{entryTitle(tx)}</p>
                      {tx.type === 'earn' && formatTxRateBreakdown(tx) && (
                        <p className="text-xs text-stone-dim mt-0.5 font-mono tabular-nums">
                          {formatTxRateBreakdown(tx)}
                        </p>
                      )}
                      {tx.note && (
                        <p className="text-xs text-stone mt-0.5 leading-relaxed break-words">
                          {tx.note}
                        </p>
                      )}
                      {tx.type === 'deposit' && (
                        <p className="text-xs text-stone-dim mt-0.5 font-mono tabular-nums">
                          Income <CurrencyValue cents={tx.incTotal} /> · CAPEX <CurrencyValue cents={tx.capex} /> · OPEX <CurrencyValue cents={tx.opex} />
                        </p>
                      )}
                      {tx.type === 'adhoc' && tx.opex > 0 && (
                        <p className="text-xs text-stone-dim mt-0.5 font-mono tabular-nums">
                          Gross <CurrencyValue cents={tx.incTotal} /> · Costs/set-aside <CurrencyValue cents={tx.opex} />
                        </p>
                      )}
                      {tx.type === 'cashout' && tx.status === 'approved' && (
                        <p className="text-xs text-stone-dim mt-0.5 font-mono tabular-nums">
                          Fee kept in pool: <CurrencyValue cents={tx.feeCents} />
                        </p>
                      )}
                      {tx.type === 'transfer' && (
                        <p className="text-xs text-stone-dim mt-0.5 font-mono tabular-nums">
                          Burn fee: <CurrencyValue plk={tx.feePlk} />
                        </p>
                      )}
                      {safeProofUrl && (
                        <a
                          href={safeProofUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 text-xs text-gold hover:text-gold-bright underline underline-offset-4 mt-1"
                        >
                          <span>Proof link</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      {tx.photoData && (
                        <div className="mt-2">
                          <img
                            src={tx.photoData}
                            alt={`Proof for ${entryTitle(tx)}`}
                            referrerPolicy="no-referrer"
                            className={`rounded-lg border border-line object-cover transition-all ${
                              isExpanded ? 'max-h-56' : 'max-h-14'
                            }`}
                          />
                        </div>
                      )}
                      {isExpanded && tx.decidedByName && (
                        <p className="text-xs text-stone-dim mt-2 pt-2 border-t border-line/50">
                          {tx.status === 'cancelled' ? 'Cancelled' : 'Reviewed'} by {tx.decidedByName}
                          {tx.decisionNote ? ` · “${tx.decisionNote}”` : ''}
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs text-gold-bright tabular-nums align-top whitespace-nowrap">
                      {formatTokens(tx)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs text-ivory tabular-nums align-top whitespace-nowrap">
                      {formatMoney(tx)}
                    </td>
                    <td className={`py-3.5 px-4 text-right text-xs capitalize align-top whitespace-nowrap ${statusTone}`}>
                      {tx.status}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Encrypted Backup Modal (Admin only) */}
      {backupOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
          <div
            className="w-full max-w-md border border-line-strong bg-panel rounded-xl p-5 sm:p-6 space-y-5 max-h-[88dvh] overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-labelledby="backup-modal-title"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium tracking-[0.16em] uppercase text-gold">
                  AES-256-GCM Encryption
                </p>
                <h2 id="backup-modal-title" className="font-serif text-2xl sm:text-3xl text-gold-bright mt-0.5">
                  Encrypted ledger backup
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setBackupOpen(false)}
                className="p-1.5 text-stone hover:text-ivory cursor-pointer"
                aria-label="Close backup modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex items-center gap-1 p-1 bg-obsidian border border-line rounded-lg w-fit">
              <button
                type="button"
                onClick={() => setBackupTab('export')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer transition-colors ${
                  backupTab === 'export' ? 'bg-gold text-obsidian' : 'text-stone hover:text-ivory'
                }`}
              >
                Export encrypted
              </button>
              <button
                type="button"
                onClick={() => setBackupTab('verify')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer transition-colors ${
                  backupTab === 'verify' ? 'bg-gold text-obsidian' : 'text-stone hover:text-ivory'
                }`}
              >
                Verify / decrypt
              </button>
            </div>

            {backupTab === 'export' ? (
              <form onSubmit={handleEncryptedExport} className="space-y-4">
                <p className="text-xs text-stone leading-relaxed">
                  Your ledger is encrypted directly on your device using AES-256-GCM and a key
                  derived from your passphrase (PBKDF2-SHA256, 210,000 rounds). The passphrase is
                  never uploaded or stored.
                </p>
                <div>
                  <label htmlFor="bkPass" className="block text-xs text-stone mb-1.5">
                    Encryption passphrase (8+ characters)
                  </label>
                  <input
                    id="bkPass"
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={passphrase}
                    onChange={(e) => setPassphrase(e.target.value)}
                    placeholder="Choose a strong passphrase"
                    className="w-full bg-obsidian border border-line-strong rounded-lg px-3.5 py-2.5 text-sm text-ivory"
                  />
                </div>
                <div>
                  <label htmlFor="bkConfirm" className="block text-xs text-stone mb-1.5">
                    Confirm passphrase
                  </label>
                  <input
                    id="bkConfirm"
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={confirmPassphrase}
                    onChange={(e) => setConfirmPassphrase(e.target.value)}
                    placeholder="Re-enter passphrase"
                    className="w-full bg-obsidian border border-line-strong rounded-lg px-3.5 py-2.5 text-sm text-ivory"
                  />
                </div>
                <div className="flex items-center justify-end gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setBackupOpen(false)}
                    className="px-4 py-2 text-xs text-stone hover:text-ivory cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={backupBusy}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-gold text-obsidian text-xs font-semibold rounded-lg hover:bg-gold-bright transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{backupBusy ? 'Encrypting…' : 'Download .enc.json'}</span>
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleVerifyDecrypt} className="space-y-4">
                <p className="text-xs text-stone leading-relaxed">
                  Verify that an encrypted <span className="font-mono">.enc.json</span> backup can
                  be unlocked and has not been altered. Decryption happens strictly in memory.
                </p>
                <div>
                  <label htmlFor="bkFile" className="block text-xs text-stone mb-1.5">
                    Select encrypted backup file
                  </label>
                  <input
                    id="bkFile"
                    type="file"
                    accept=".json,application/json"
                    onChange={handleVerifyFileChange}
                    className="w-full text-xs text-stone file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:bg-panel-elevated file:text-gold-bright file:cursor-pointer"
                  />
                </div>
                <div>
                  <label htmlFor="bkVerifyPass" className="block text-xs text-stone mb-1.5">
                    Passphrase
                  </label>
                  <input
                    id="bkVerifyPass"
                    type="password"
                    required
                    value={verifyPassphrase}
                    onChange={(e) => setVerifyPassphrase(e.target.value)}
                    placeholder="Enter backup passphrase"
                    className="w-full bg-obsidian border border-line-strong rounded-lg px-3.5 py-2.5 text-sm text-ivory"
                  />
                </div>
                {verifyResult && (
                  <div className="border border-sage/40 bg-sage/10 rounded-lg p-3 text-xs text-sage space-y-1">
                    <p className="font-medium flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4" />
                      <span>Integrity verified</span>
                    </p>
                    <p>
                      {verifyResult.household} · {verifyResult.count} ledger entries
                    </p>
                  </div>
                )}
                <div className="flex items-center justify-end gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setBackupOpen(false)}
                    className="px-4 py-2 text-xs text-stone hover:text-ivory cursor-pointer"
                  >
                    Close
                  </button>
                  <button
                    type="submit"
                    disabled={backupBusy || !verifyFileText}
                    className="px-4 py-2 bg-gold text-obsidian text-xs font-semibold rounded-lg hover:bg-gold-bright transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {backupBusy ? 'Decrypting…' : 'Verify backup'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
