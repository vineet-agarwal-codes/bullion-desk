import { useCallback, useEffect, useState } from 'react';
import type { ClientGroup, MetalType, Order, ScripConfig, ScripQuote } from '@bullion-desk/shared';
import { CheckCircle2, Coins, Download, Lock, RefreshCw, Share2, Unlock, UserPlus, XCircle } from 'lucide-react';
import { api } from '../api';
import { shareContent } from '../share';
import { VoiceCommandBar } from './VoiceCommandBar';

interface Props {
  scrips: ScripConfig[];
  quotes: ScripQuote[];
  isFrozen: boolean;
  freezeReason: string | null;
  orders: Order[];
  positions: Array<{
    metal: string;
    settlement: string;
    buyGrams: number;
    sellGrams: number;
    netGrams: number;
    buyCount: number;
    sellCount: number;
    totalTurnoverInr: number;
  }>;
  onRefresh: () => void;
}

export function DealerDesk({
  scrips,
  quotes,
  isFrozen,
  freezeReason,
  orders,
  positions,
  onRefresh,
}: Props) {
  const [activeMetal, setActiveMetal] = useState<MetalType>('GOLD');
  const [reasonInput, setReasonInput] = useState(freezeReason ?? 'High Volatility');
  const [registrations, setRegistrations] = useState<
    Awaited<ReturnType<typeof api.getRegistrations>>
  >([]);
  const [onboardMsg, setOnboardMsg] = useState<string | null>(null);
  const [issuedInvite, setIssuedInvite] = useState<{
    inviteCode: string;
    firmName: string;
    phone: string;
  } | null>(null);
  const [manualSub, setManualSub] = useState({
    name: '',
    firmName: '',
    phone: '',
    gstin: '',
    clientGroup: 'GROUP_B' as ClientGroup,
  });
  const [approveGroup, setApproveGroup] = useState<Record<string, ClientGroup>>({});

  const loadRegistrations = useCallback(async () => {
    try {
      const list = await api.getRegistrations();
      setRegistrations(list);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadRegistrations();
  }, [loadRegistrations]);

  const adjustOffset = async (scrip: ScripConfig, delta: number) => {
    await api.updateScrip(scrip.id, { manualOffset: scrip.manualOffset + delta });
    onRefresh();
  };

  const toggleActive = async (scrip: ScripConfig) => {
    await api.updateScrip(scrip.id, { isActive: !scrip.isActive });
    onRefresh();
  };

  const toggleFreeze = async () => {
    await api.setFreeze(!isFrozen, !isFrozen ? reasonInput : '');
    onRefresh();
  };

  const exportCsv = () => {
    const header = 'DealNo,Client,Scrip,Side,Qty,TotalGrams,Rate,GST,TotalINR,Status,Source\n';
    const rows = orders
      .map(
        (o) =>
          `${o.dealNumber},"${o.clientName}",${o.scripCode},${o.side},${o.qtyUnits},${o.totalGrams},${o.quotedRate},${o.gstAmount},${o.totalInr},${o.status},${o.source}`
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bullion-orders-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <VoiceCommandBar
        role="DEALER"
        sessionId="dealer-desk-voice"
        samples={[
          'Silver cash 100 rupaye badha do',
          'Aur 50 kam kar do',
          'Gold 995 RTGS spread 200 kar do',
          'Sab rate freeze kar do',
          'Market chalu karo',
        ]}
        onExecuted={() => onRefresh()}
      />
      {/* Kill Switch & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-slate-900/70 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <button
            data-testid="kill-switch-btn"
            onClick={toggleFreeze}
            className={`flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition ${
              isFrozen
                ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                : 'bg-rose-600 text-white hover:bg-rose-500'
            }`}
          >
            {isFrozen ? <Unlock className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
            {isFrozen ? 'Resume Market (Unfreeze)' : 'KILL SWITCH: Freeze All Rates'}
          </button>
          <input
            type="text"
            value={reasonInput}
            onChange={(e) => setReasonInput(e.target.value)}
            placeholder="Freeze reason..."
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-200"
          />
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onRefresh}
            className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
          <button
            onClick={exportCsv}
            className="flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/20"
          >
            <Download className="h-3.5 w-3.5" />
            Export Tally CSV
          </button>
        </div>
      </div>

      {/* Gold / Silver Panel Switcher for Admin Scrip Controls */}
      <div className="grid grid-cols-2 gap-3">
        {(['GOLD', 'SILVER'] as const).map((m) => {
          const sampleQuote = quotes.find((qt) => qt.metal === m);
          const isSelected = activeMetal === m;
          return (
            <button
              key={m}
              type="button"
              data-testid={`admin-select-${m.toLowerCase()}`}
              onClick={() => setActiveMetal(m)}
              className={`flex items-center justify-between rounded-xl border p-3.5 text-left transition ${
                isSelected
                  ? m === 'GOLD'
                    ? 'border-amber-500 bg-amber-500/15 shadow-lg shadow-amber-500/10'
                    : 'border-slate-300 bg-slate-800/90 shadow-lg'
                  : 'border-slate-800 bg-slate-900/70 hover:border-slate-700'
              }`}
            >
              <div>
                <div
                  className={`text-xs sm:text-sm font-bold ${
                    m === 'GOLD' ? 'text-amber-400' : 'text-slate-200'
                  }`}
                >
                  {m === 'GOLD' ? 'GOLD PANEL (10g)' : 'SILVER PANEL (1kg)'}
                </div>
                <div className="font-mono text-xs sm:text-sm text-slate-300 mt-0.5">
                  MCX {sampleQuote ? `₹${sampleQuote.mcxBase.toLocaleString('en-IN')}` : '—'} •{' '}
                  {scrips.filter((s) => s.metal === m).length} scrips
                </div>
              </div>
              <Coins className={`h-5 w-5 ${m === 'GOLD' ? 'text-amber-400' : 'text-slate-300'}`} />
            </button>
          );
        })}
      </div>

      {/* Scrip Master Formula Engine (Filtered by Active Metal) */}
      <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/60">
        <div className="border-b border-slate-800 px-4 py-3 text-sm font-semibold text-slate-200 flex items-center justify-between">
          <span>
            {activeMetal === 'GOLD' ? 'Gold' : 'Silver'} Scrip Master & Live Spread Controls
          </span>
          <span className="text-xs text-slate-400">
            {scrips.filter((s) => s.metal === activeMetal).length} scrips
          </span>
        </div>
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-slate-800 bg-slate-900 text-xs uppercase text-slate-400">
              <th className="px-4 py-2.5">Scrip</th>
              <th className="px-4 py-2.5 text-right">Offset (₹)</th>
              <th className="px-4 py-2.5 text-center">Quick Adjust</th>
              <th className="px-4 py-2.5 text-right">Bid Spread</th>
              <th className="px-4 py-2.5 text-right">Buy (Bid)</th>
              <th className="px-4 py-2.5 text-right">Sell (Ask)</th>
              <th className="px-4 py-2.5 text-center">Active</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {scrips
              .filter((s) => s.metal === activeMetal)
              .map((s) => {
              const q = quotes.find((qt) => qt.scripId === s.id);
              return (
                <tr key={s.id} className="hover:bg-slate-800/30">
                  <td className="px-4 py-2.5">
                    <div className="font-medium text-slate-100">{s.name}</div>
                    <div className="text-xs text-slate-500">
                      {s.code} • Purity {s.purity}
                    </div>
                  </td>
                  <td
                    className="px-4 py-2.5 text-right font-mono font-semibold text-amber-400"
                    data-testid={`offset-val-${s.id}`}
                  >
                    {s.manualOffset >= 0 ? `+${s.manualOffset}` : s.manualOffset}
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="flex items-center justify-center gap-1">
                      {[-100, -50, 50, 100].map((d) => (
                        <button
                          key={d}
                          data-testid={`adjust-${s.id}-${d}`}
                          onClick={() => adjustOffset(s, d)}
                          className="rounded border border-slate-700 bg-slate-950 px-2 py-0.5 font-mono text-xs text-slate-300 hover:border-amber-500 hover:text-amber-300"
                        >
                          {d > 0 ? `+${d}` : d}
                        </button>
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-slate-300">₹{s.bidSpread}</td>
                  <td className="px-4 py-2.5 text-right font-mono text-rose-300">
                    ₹{q?.buyRate.toLocaleString('en-IN') ?? '—'}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-emerald-300">
                    ₹{q?.sellRate.toLocaleString('en-IN') ?? '—'}
                  </td>
                  <td className="px-4 py-2.5 text-center">
                    <input
                      type="checkbox"
                      checked={s.isActive}
                      onChange={() => toggleActive(s)}
                      className="h-4 w-4 accent-amber-500"
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Net Position Summary */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
            Net Open Physical Exposure (Bhaav Book)
          </h3>
          {positions.length === 0 ? (
            <div className="text-xs text-slate-500 py-4">No confirmed positions today.</div>
          ) : (
            <div className="space-y-2 text-xs">
              {positions.map((p) => {
                const fmtWeight = (grams: number) =>
                  p.metal === 'SILVER' ? `${(grams / 1000).toFixed(3)} kg` : `${grams}g`;
                return (
                  <div
                    key={`${p.metal}-${p.settlement}`}
                    className="flex items-center justify-between rounded-lg bg-slate-950 p-3 border border-slate-800"
                  >
                    <div>
                      <span className="font-bold text-amber-400">{p.metal}</span>{' '}
                      <span className="text-slate-400">({p.settlement})</span>
                      <div className="text-slate-500 mt-0.5">
                        Buy: {fmtWeight(p.buyGrams)} | Sell: {fmtWeight(p.sellGrams)}
                      </div>
                    </div>
                    <div className="text-right font-mono">
                      <div className="font-bold text-slate-100">Net: {fmtWeight(p.netGrams)}</div>
                      <div className="text-slate-400">
                        ₹{p.totalTurnoverInr.toLocaleString('en-IN')}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
            Live Order Blotter ({orders.length})
          </h3>
          <div className="max-h-56 overflow-y-auto space-y-1.5 text-xs">
            {orders.map((o) => (
              <div
                key={o.id}
                className="flex items-center justify-between rounded-lg bg-slate-950 px-3 py-2 border border-slate-800"
              >
                <div>
                  <span className="font-mono font-bold text-slate-300">#{o.dealNumber}</span>{' '}
                  <span className="text-slate-400">{o.clientName}</span> —{' '}
                  <span className={o.side === 'BUY' ? 'text-emerald-400' : 'text-rose-400'}>
                    {o.side} {o.qtyUnits}× {o.scripCode}
                  </span>
                </div>
                <div className="font-mono text-slate-200">{o.status}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Sub-Dealer Registration Approvals & Manual Onboarding */}
      {/* Sub-Dealer Registration Approvals & Manual Onboarding (One-Time Invite Code) */}
      {issuedInvite && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div>
            <div className="font-bold text-emerald-300 text-sm">
              Invite Code Generated for {issuedInvite.firmName}
            </div>
            <div className="text-slate-300 mt-0.5">
              Share this one-time code with <span className="font-mono">{issuedInvite.phone}</span> so they can set their own username & password:{' '}
              <span className="font-mono font-bold text-amber-300 text-sm">{issuedInvite.inviteCode}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              shareContent(
                'Shubh Jewellers Sub-Dealer Invite',
                `Welcome to Shubh Jewellers!\nYour one-time invite code: ${issuedInvite.inviteCode}\nRegistered mobile: ${issuedInvite.phone}\n\nOpen the app -> Login -> "Have Invite?" to set your username & password.`
              )
            }
            className="flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 font-bold text-slate-950 hover:bg-emerald-400"
          >
            <Share2 className="h-3.5 w-3.5" /> Share Invite
          </button>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-400">
              Pending Sub-Dealer Requests ({registrations.filter((r) => r.status === 'PENDING').length})
            </h3>
            {onboardMsg && <span className="text-xs text-emerald-300">{onboardMsg}</span>}
          </div>
          {registrations.length === 0 ? (
            <div className="text-xs text-slate-500 py-4">No sub-dealer registration requests yet.</div>
          ) : (
            <div className="space-y-2.5 max-h-72 overflow-y-auto text-xs">
              {registrations.map((r) => {
                const group = approveGroup[r.id] ?? ('GROUP_B' as ClientGroup);
                return (
                  <div key={r.id} className="rounded-lg border border-slate-800 bg-slate-950 p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="font-bold text-slate-100">{r.firmName}</span>{' '}
                        <span className="text-slate-400">({r.name} • {r.city})</span>
                      </div>
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                          r.status === 'APPROVED'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : r.status === 'REJECTED'
                              ? 'bg-rose-500/20 text-rose-300'
                              : 'bg-amber-500/20 text-amber-300'
                        }`}
                      >
                        {r.status}
                      </span>
                    </div>
                    <div className="font-mono text-[11px] text-slate-400">
                      {r.phone} {r.gstin ? `• GSTIN: ${r.gstin}` : ''}{' '}
                      {r.assignedUsername ? `• Code/User: ${r.assignedUsername}` : ''}
                    </div>
                    {r.status === 'PENDING' && (
                      <div className="grid grid-cols-4 gap-1.5 pt-1">
                        <select
                          value={group}
                          onChange={(e) =>
                            setApproveGroup({ ...approveGroup, [r.id]: e.target.value as ClientGroup })
                          }
                          className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-100"
                        >
                          <option value="GROUP_A">GROUP_A (VIP)</option>
                          <option value="GROUP_B">GROUP_B (Std)</option>
                        </select>
                        <button
                          onClick={async () => {
                            try {
                              const res = await api.approveRegistration(r.id, { clientGroup: group });
                              setIssuedInvite({
                                inviteCode: res.inviteCode,
                                firmName: res.firmName,
                                phone: res.phone,
                              });
                              setOnboardMsg(`Invite ${res.inviteCode} generated`);
                              loadRegistrations();
                              onRefresh();
                            } catch (err) {
                              setOnboardMsg((err as Error).message);
                            }
                          }}
                          className="col-span-2 flex items-center justify-center gap-1 rounded bg-emerald-500 py-1 font-bold text-slate-950"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Approve & Invite
                        </button>
                        <button
                          onClick={async () => {
                            await api.rejectRegistration(r.id);
                            loadRegistrations();
                          }}
                          className="flex items-center justify-center gap-1 rounded bg-rose-500/20 py-1 font-semibold text-rose-300"
                        >
                          <XCircle className="h-3.5 w-3.5" /> Reject
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const res = await api.createSubDealer(manualSub);
              setIssuedInvite({
                inviteCode: res.inviteCode,
                firmName: res.firmName,
                phone: res.phone,
              });
              setOnboardMsg(`Invite ${res.inviteCode} generated`);
              setManualSub({
                name: '',
                firmName: '',
                phone: '',
                gstin: '',
                clientGroup: 'GROUP_B',
              });
              onRefresh();
            } catch (err) {
              setOnboardMsg((err as Error).message);
            }
          }}
          className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-2.5 text-xs"
        >
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
            <UserPlus className="h-4 w-4" />
            <span>Add Sub-Dealer Manually (Invite Code)</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              required
              value={manualSub.name}
              onChange={(e) => setManualSub({ ...manualSub, name: e.target.value })}
              placeholder="Owner Name *"
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-slate-100"
            />
            <input
              required
              value={manualSub.phone}
              onChange={(e) => setManualSub({ ...manualSub, phone: e.target.value })}
              placeholder="Mobile (+91...) *"
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-slate-100"
            />
          </div>
          <input
            required
            value={manualSub.firmName}
            onChange={(e) => setManualSub({ ...manualSub, firmName: e.target.value })}
            placeholder="Firm / Jewellers Name *"
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-slate-100"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              value={manualSub.gstin}
              onChange={(e) => setManualSub({ ...manualSub, gstin: e.target.value.toUpperCase() })}
              placeholder="GSTIN (Optional)"
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 font-mono text-slate-100"
            />
            <select
              value={manualSub.clientGroup}
              onChange={(e) => setManualSub({ ...manualSub, clientGroup: e.target.value as ClientGroup })}
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-slate-100"
            >
              <option value="GROUP_A">GROUP_A (VIP)</option>
              <option value="GROUP_B">GROUP_B (Standard)</option>
            </select>
          </div>
          <button
            type="submit"
            className="w-full rounded-lg bg-emerald-500 py-2 font-bold text-slate-950 hover:bg-emerald-400"
          >
            Create Account & Generate Invite Code
          </button>
        </form>
      </div>
    </div>
  );
}
