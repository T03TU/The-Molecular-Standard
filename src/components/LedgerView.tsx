import { useMemo, useState } from 'react';
import { Download, ExternalLink, Search } from 'lucide-react';
import { formatNzd, formatQrk } from '../lib/economy';
import { exportLedgerJson } from '../lib/householdService';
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
  close: 'Cycle close',
  vault: 'Vault',
  rule: 'Settings',
};

export function LedgerView({ household, currentMember, transactions, notify }: LedgerViewProps) {
  const canExport = hasPermission(currentMember, 'ledger:export');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | TxType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | TxStatus>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);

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

  function handleExport() {
    if (!canExport) {
      notify('Only household Admins can export the ledger backup.', 'error');
      return;
    }
    exportLedgerJson(household, transactions);
    notify('Ledger backup exported as JSON.', 'gold');
  }

  function formatTokens(tx: LedgerTransaction): string {
    if (tx.type === 'earn') return `+${formatQrk(tx.amt)}`;
    if (tx.type === 'cashout' || tx.type === 'reward') return `−${formatQrk(tx.amt)}`;
    if (tx.type === 'transfer') return `${formatQrk(tx.amt)}`;
    return '—';
  }

  function formatMoney(tx: LedgerTransaction): string {
    if (tx.type === 'deposit') return `+${formatNzd(tx.leftCents)}`;
    if (tx.type === 'cashout') {
      return tx.status === 'approved' ? `${formatNzd(tx.netCents)}` : 'Pending lock';
    }
    if (tx.type === 'reward' && tx.netCents > 0) return `−${formatNzd(tx.netCents)}`;
    if (tx.type === 'close') {
      return tx.status === 'approved' ? `${formatNzd(tx.sweptCents)} vault` : 'Pending';
    }
    if (tx.type === 'vault') return `−${formatNzd(tx.vaultCents)}`;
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
      case 'close':
        return 'Close pay cycle';
      case 'vault':
        return 'Vault withdrawal';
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
          <h1 className="font-serif text-4xl text-gold-bright">Shared Ledger</h1>
          <p className="text-sm text-stone mt-1">
            Every approved, pending, declined, and cancelled entry across the household.
          </p>
        </div>

        {canExport && (
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-2 px-4 py-2 border border-line-strong text-gold-bright text-xs font-medium rounded-lg hover:bg-panel-elevated transition-colors cursor-pointer whitespace-nowrap shrink-0 w-fit"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export JSON</span>
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px] max-w-xs">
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
          className="bg-panel border border-line rounded-lg px-3 py-2 text-sm text-ivory"
        >
          {(Object.keys(TYPE_LABELS) as Array<'all' | TxType>).map((k) => (
            <option key={k} value={k}>
              {TYPE_LABELS[k]}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-1 p-1 bg-panel border border-line rounded-lg">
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
        <table className="w-full min-w-[720px] text-left border-collapse text-sm">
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
                const hasExtra = Boolean(tx.photoData || tx.proofUrl || tx.decisionNote || tx.decidedByName);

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
                      {tx.note && (
                        <p className="text-xs text-stone mt-0.5 leading-relaxed break-words">
                          {tx.note}
                        </p>
                      )}
                      {tx.type === 'deposit' && (
                        <p className="text-xs text-stone-dim mt-0.5 font-mono tabular-nums">
                          Income {formatNzd(tx.incTotal)} · CAPEX {formatNzd(tx.capex)} · OPEX {formatNzd(tx.opex)}
                        </p>
                      )}
                      {tx.type === 'cashout' && tx.status === 'approved' && (
                        <p className="text-xs text-stone-dim mt-0.5 font-mono tabular-nums">
                          Fee kept in pool: {formatNzd(tx.feeCents)}
                        </p>
                      )}
                      {tx.type === 'transfer' && (
                        <p className="text-xs text-stone-dim mt-0.5 font-mono tabular-nums">
                          Burn fee: {formatQrk(tx.feePlk)}
                        </p>
                      )}
                      {tx.proofUrl && (
                        <a
                          href={tx.proofUrl}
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
    </div>
  );
}
