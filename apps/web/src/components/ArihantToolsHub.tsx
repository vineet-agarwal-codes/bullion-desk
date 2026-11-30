import { useCallback, useEffect, useState } from 'react';
import type {
  AuthUser,
  BankDetail,
  DealerBroadcast,
  DeliveryChargeItem,
  KycSubmission,
  McxTick,
  RateAlert,
  ScripQuote,
} from '@bullion-desk/shared';
import {
  Bell,
  Building2,
  Calculator,
  CheckCircle2,
  Copy,
  FileCheck2,
  Megaphone,
  Newspaper,
  PhoneCall,
  Share2,
  Trash2,
  TrendingUp,
  Truck,
} from 'lucide-react';
import { api } from '../api';

interface Props {
  user: AuthUser;
  tick: McxTick | null;
  quotes: ScripQuote[];
  selectedClientId: string;
}

type ToolTab = 'ALERTS' | 'CALCULATOR' | 'BANK_DELIVERY' | 'KYC' | 'INSIGHTS';

function Sparkline({ values, color }: { values: number[]; color: string }) {
  if (values.length < 2) {
    return <div className="text-xs text-slate-500 py-6 text-center">Collecting live ticks...</div>;
  }
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(1, max - min);
  const pts = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * 280;
      const y = 70 - ((v - min) / span) * 56;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <svg viewBox="0 0 280 80" className="w-full h-20 overflow-visible">
      <polyline fill="none" stroke={color} strokeWidth="2.2" points={pts} />
    </svg>
  );
}

export function ArihantToolsHub({ user, tick, quotes, selectedClientId }: Props) {
  const [tab, setTab] = useState<ToolTab>('ALERTS');
  const [alerts, setAlerts] = useState<RateAlert[]>([]);
  const [broadcasts, setBroadcasts] = useState<DealerBroadcast[]>([]);
  const [banks, setBanks] = useState<BankDetail[]>([]);
  const [charges, setCharges] = useState<DeliveryChargeItem[]>([]);
  const [dockets, setDockets] = useState<
    Array<{
      id: string;
      amountInr: number;
      utrNumber: string;
      status: string;
      deliveryToken: string | null;
      barSerial: string | null;
      measuredGrams: number | null;
      ewayBillNo: string | null;
    }>
  >([]);
  const [kycs, setKycs] = useState<KycSubmission[]>([]);
  const [insights, setInsights] = useState<{
    history: Array<{ timestamp: number; goldMcx: number; silverMcx: number }>;
    bounds: { goldHigh: number; goldLow: number; silverHigh: number; silverLow: number };
    news: Array<{ id: string; title: string; source: string; time: string; impact: string }>;
    economicCalendar: Array<{ id: string; time: string; event: string; impact: string; forecast: string }>;
  } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Alert form
  const [alertScripId, setAlertScripId] = useState('gold-999-rtgs');
  const [alertDir, setAlertDir] = useState<'ABOVE' | 'BELOW'>('BELOW');
  const [alertRate, setAlertRate] = useState('125000');

  // Broadcast form (Admin)
  const [bcTitle, setBcTitle] = useState('');
  const [bcBody, setBcBody] = useState('');

  // TDS/TCS Calculator state
  const [calcMetal, setCalcMetal] = useState<'GOLD' | 'SILVER'>('GOLD');
  const [calcWeight, setCalcWeight] = useState('10');
  const [calcRate, setCalcRate] = useState(String(tick?.goldMcx ?? 125000));
  const [calcGst, setCalcGst] = useState('3');
  const [calcTdsPct, setCalcTdsPct] = useState('0.1');

  // KYC form
  const [kycForm, setKycForm] = useState({
    firmName: user.displayName,
    gstin: '',
    panNumber: '',
    aadhaarLast4: '',
    bankAccount: '',
    ifsc: '',
  });

  const loadAll = useCallback(async () => {
    try {
      const [a, b, bk, dc, dk, k, ins] = await Promise.all([
        api.getAlerts(user.role === 'ADMIN' ? selectedClientId : undefined),
        api.getBroadcasts(),
        api.getBankDetails(),
        api.getDeliveryCharges(),
        api.getDeliveryDockets(user.role === 'ADMIN' ? selectedClientId : undefined),
        api.getKyc(),
        api.getMarketInsights(),
      ]);
      setAlerts(a);
      setBroadcasts(b);
      setBanks(bk);
      setCharges(dc);
      setDockets(dk);
      setKycs(k);
      setInsights(ins);
    } catch {
      // ignore transient fetch errors
    }
  }, [user.role, selectedClientId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3500);
  };

  const shareText = async (title: string, text: string) => {
    if (navigator.share) {
      try {
        await navigator.share({ title, text });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    await navigator.clipboard?.writeText(text);
    showNotice('Copied to clipboard for WhatsApp sharing!');
  };

  const handleCreateAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    const scrip = quotes.find((q) => q.scripId === alertScripId) ?? quotes[0];
    if (!scrip) return;
    await api.createAlert({
      clientId: selectedClientId || undefined,
      scripId: scrip.scripId,
      scripCode: scrip.code,
      targetRate: Number(alertRate),
      direction: alertDir,
    });
    showNotice(`Rate alert set for ${scrip.code} ${alertDir} ₹${Number(alertRate).toLocaleString('en-IN')}`);
    loadAll();
  };

  const handleCreateBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bcTitle.trim() || !bcBody.trim()) return;
    await api.createBroadcast({ title: bcTitle, body: bcBody, category: 'CIRCULAR' });
    setBcTitle('');
    setBcBody('');
    showNotice('Broadcast sent to all sub-dealers.');
    loadAll();
  };

  const handleSubmitKyc = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.submitKyc({ ...kycForm, clientId: selectedClientId || undefined });
    showNotice('KYC submitted for dealer verification.');
    loadAll();
  };

  // Calculator math (mirrors Arihant TDS_Calculator.js)
  const w = Math.max(0, Number(calcWeight) || 0);
  const r = Math.max(0, Number(calcRate) || 0);
  const unitDiv = calcMetal === 'GOLD' ? 10 : 1000;
  const baseAmt = Math.round((w / unitDiv) * r);
  const gstAmt = Math.round(baseAmt * ((Number(calcGst) || 0) / 100));
  const tdsAmt = Math.round(baseAmt * ((Number(calcTdsPct) || 0) / 100));
  const netPayable = baseAmt + gstAmt + tdsAmt;

  return (
    <div className="space-y-4">
      {notice && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-2.5 text-xs font-medium text-emerald-200">
          {notice}
        </div>
      )}

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-800 bg-slate-900/70 p-2">
        {(
          [
            ['ALERTS', 'Alerts & Circulars', Bell],
            ['CALCULATOR', 'TDS/TCS Calculator', Calculator],
            ['BANK_DELIVERY', 'Bank & Delivery', Building2],
            ['KYC', 'Firm KYC', FileCheck2],
            ['INSIGHTS', 'Charts & News', TrendingUp],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${
              tab === id
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* 1. RATE ALERTS & DEALER BROADCASTS */}
      {tab === 'ALERTS' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-100">
              <Bell className="h-4 w-4 text-amber-400" />
              <span>Price Rate Alerts</span>
            </div>
            <form onSubmit={handleCreateAlert} className="grid gap-2 sm:grid-cols-4">
              <select
                value={alertScripId}
                onChange={(e) => setAlertScripId(e.target.value)}
                className="sm:col-span-2 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-slate-100"
              >
                {quotes.map((q) => (
                  <option key={q.scripId} value={q.scripId}>
                    {q.name} (₹{q.sellRate.toLocaleString('en-IN')})
                  </option>
                ))}
              </select>
              <select
                value={alertDir}
                onChange={(e) => setAlertDir(e.target.value as 'ABOVE' | 'BELOW')}
                className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-slate-100"
              >
                <option value="BELOW">Falls Below</option>
                <option value="ABOVE">Rises Above</option>
              </select>
              <input
                type="number"
                value={alertRate}
                onChange={(e) => setAlertRate(e.target.value)}
                placeholder="Target ₹"
                className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 font-mono text-xs text-slate-100"
              />
              <button
                type="submit"
                className="sm:col-span-4 rounded-lg bg-amber-500 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
              >
                Set Rate Alert
              </button>
            </form>

            <div className="divide-y divide-slate-800">
              {alerts.length === 0 ? (
                <div className="py-4 text-center text-xs text-slate-500">No active rate alerts.</div>
              ) : (
                alerts.map((a) => (
                  <div key={a.id} className="flex items-center justify-between py-2.5 text-xs">
                    <div>
                      <span className="font-semibold text-slate-200">{a.scripCode}</span>{' '}
                      <span className="text-slate-400">
                        {a.direction} ₹{a.targetRate.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                          a.triggered
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {a.triggered ? 'TRIGGERED' : 'WATCHING'}
                      </span>
                      <button
                        onClick={async () => {
                          await api.deleteAlert(a.id);
                          loadAll();
                        }}
                        className="text-slate-500 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-100">
              <Megaphone className="h-4 w-4 text-sky-400" />
              <span>Dealer Desk Broadcasts & Circulars</span>
            </div>
            {user.role === 'ADMIN' && (
              <form onSubmit={handleCreateBroadcast} className="space-y-2 border-b border-slate-800 pb-3">
                <input
                  type="text"
                  value={bcTitle}
                  onChange={(e) => setBcTitle(e.target.value)}
                  placeholder="Broadcast Title (e.g. Market Holiday / Timing Change)"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100"
                />
                <textarea
                  rows={2}
                  value={bcBody}
                  onChange={(e) => setBcBody(e.target.value)}
                  placeholder="Message for all sub-dealers..."
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-sky-400"
                >
                  Publish Circular
                </button>
              </form>
            )}
            <div className="space-y-2.5 max-h-72 overflow-y-auto">
              {broadcasts.map((b) => (
                <div key={b.id} className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-100">{b.title}</span>
                    <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] text-sky-300">
                      {b.category}
                    </span>
                  </div>
                  <p className="text-slate-400">{b.body}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 2. TDS / TCS & GST CALCULATOR */}
      {tab === 'CALCULATOR' && (
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-4 max-w-xl">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-100">
              <Calculator className="h-4 w-4 text-amber-400" />
              <span>Gold & Silver TDS/TCS + GST Calculator</span>
            </div>
            <div className="flex gap-1 rounded-lg bg-slate-950 p-1 border border-slate-800">
              {(['GOLD', 'SILVER'] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => {
                    setCalcMetal(m);
                    setCalcWeight(m === 'GOLD' ? '10' : '1000');
                    setCalcRate(String(m === 'GOLD' ? tick?.goldMcx ?? 125000 : tick?.silverMcx ?? 153000));
                  }}
                  className={`rounded px-3 py-1 text-xs font-bold ${
                    calcMetal === m ? 'bg-amber-500 text-slate-950' : 'text-slate-400'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 text-xs">
            <div>
              <label className="block text-slate-400 mb-1">Weight (grams)</label>
              <input
                type="number"
                value={calcWeight}
                onChange={(e) => setCalcWeight(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-slate-100"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">
                Rate (₹ per {calcMetal === 'GOLD' ? '10g' : '1kg'})
              </label>
              <input
                type="number"
                value={calcRate}
                onChange={(e) => setCalcRate(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-slate-100"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">GST % (3% RTGS / 0% Cash)</label>
              <input
                type="number"
                step="0.5"
                value={calcGst}
                onChange={(e) => setCalcGst(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-slate-100"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">TDS / TCS % (0.1% Sec 194Q/206C)</label>
              <input
                type="number"
                step="0.05"
                value={calcTdsPct}
                onChange={(e) => setCalcTdsPct(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-slate-100"
              />
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-slate-950 p-3.5 text-xs space-y-1.5">
            <div className="flex justify-between">
              <span className="text-slate-400">Taxable Metal Value:</span>
              <span className="font-mono text-slate-200">₹{baseAmt.toLocaleString('en-IN')}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">GST ({calcGst}%):</span>
              <span className="font-mono text-slate-200">₹{gstAmt.toLocaleString('en-IN')}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">TDS / TCS ({calcTdsPct}%):</span>
              <span className="font-mono text-slate-200">₹{tdsAmt.toLocaleString('en-IN')}</span>
            </div>
            <div className="flex justify-between border-t border-slate-800 pt-2 text-sm font-bold text-amber-400">
              <span>Net Payable (RTGS Invoice):</span>
              <span className="font-mono">₹{netPayable.toLocaleString('en-IN')}</span>
            </div>
          </div>
        </div>
      )}

      {/* 3. BANK DETAILS, BOOKING DESK, DELIVERY CHARGES & DOCKETS */}
      {tab === 'BANK_DELIVERY' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-100">
                <Building2 className="h-4 w-4 text-emerald-400" />
                <span>RTGS Bank Details</span>
              </div>
              <button
                onClick={() =>
                  shareText(
                    'Shubh Jewellers Bank Details',
                    banks
                      .map(
                        (b) =>
                          `${b.bankName}\nA/C: ${b.accountName}\nNo: ${b.accountNumber}\nIFSC: ${b.ifsc}\nBranch: ${b.branch}`
                      )
                      .join('\n\n')
                  )
                }
                className="flex items-center gap-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 text-[11px] font-semibold text-emerald-300"
              >
                <Share2 className="h-3 w-3" /> Share All
              </button>
            </div>
            <div className="space-y-2.5">
              {banks.map((b) => (
                <div key={b.id} className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-100">{b.bankName}</span>
                    <button
                      onClick={() =>
                        shareText(
                          b.bankName,
                          `${b.bankName} | ${b.accountName} | A/C ${b.accountNumber} | IFSC ${b.ifsc}`
                        )
                      }
                      className="text-slate-400 hover:text-emerald-300"
                      title="Copy bank details"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="font-mono text-slate-300">A/C: {b.accountNumber} • IFSC: {b.ifsc}</div>
                  <div className="text-slate-400">{b.accountName} • {b.branch}</div>
                  <div className="text-[11px] text-slate-500">{b.settlementNote}</div>
                </div>
              ))}
            </div>
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs flex items-center justify-between">
              <div>
                <div className="font-bold text-amber-300">Booking & Dispatch Desk</div>
                <div className="text-slate-300">Kucha Mahajani, Chandni Chowk • +91 99999-99999</div>
              </div>
              <PhoneCall className="h-4 w-4 text-amber-400" />
            </div>
          </div>

          <div className="space-y-4">
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-100">
                <Truck className="h-4 w-4 text-sky-400" />
                <span>Physical Delivery Charges & Timelines</span>
              </div>
              <div className="divide-y divide-slate-800 text-xs">
                {charges.map((c) => (
                  <div key={c.id} className="flex items-center justify-between py-2">
                    <div>
                      <div className="font-semibold text-slate-200">{c.city}</div>
                      <div className="text-[11px] text-slate-400">{c.metal} • {c.estimatedHours}</div>
                    </div>
                    <span className="font-mono font-bold text-emerald-300">
                      {c.chargeInr === 0 ? 'FREE' : `₹${c.chargeInr.toLocaleString('en-IN')}`}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-2.5">
              <div className="text-sm font-bold text-slate-100">Delivery Dockets & Vault Tokens</div>
              {dockets.length === 0 ? (
                <div className="text-xs text-slate-500 py-3">No RTGS delivery dockets issued yet.</div>
              ) : (
                dockets.map((d) => (
                  <div key={d.id} className="rounded-lg border border-slate-800 bg-slate-950 p-2.5 text-xs space-y-1">
                    <div className="flex justify-between font-mono">
                      <span className="text-emerald-300 font-bold">{d.deliveryToken ?? d.status}</span>
                      <span className="text-slate-300">₹{d.amountInr.toLocaleString('en-IN')}</span>
                    </div>
                    <div className="text-[11px] text-slate-400">
                      UTR: {d.utrNumber} {d.barSerial ? `• Bar: ${d.barSerial}` : ''}{' '}
                      {d.ewayBillNo ? `• eWay: ${d.ewayBillNo}` : ''}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* 4. KYC */}
      {tab === 'KYC' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <form
            onSubmit={handleSubmitKyc}
            className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-3 text-xs"
          >
            <div className="flex items-center gap-2 text-sm font-bold text-slate-100">
              <FileCheck2 className="h-4 w-4 text-amber-400" />
              <span>Sub-Dealer Firm KYC</span>
            </div>
            <input
              required
              value={kycForm.firmName}
              onChange={(e) => setKycForm({ ...kycForm, firmName: e.target.value })}
              placeholder="Registered Firm Legal Name"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                value={kycForm.gstin}
                onChange={(e) => setKycForm({ ...kycForm, gstin: e.target.value.toUpperCase() })}
                placeholder="GSTIN"
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-slate-100"
              />
              <input
                required
                value={kycForm.panNumber}
                onChange={(e) => setKycForm({ ...kycForm, panNumber: e.target.value.toUpperCase() })}
                placeholder="PAN Number"
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-slate-100"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input
                required
                maxLength={4}
                value={kycForm.aadhaarLast4}
                onChange={(e) => setKycForm({ ...kycForm, aadhaarLast4: e.target.value })}
                placeholder="Aadhaar Last 4"
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-slate-100"
              />
              <input
                required
                value={kycForm.bankAccount}
                onChange={(e) => setKycForm({ ...kycForm, bankAccount: e.target.value })}
                placeholder="Bank Account No."
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-slate-100"
              />
              <input
                required
                value={kycForm.ifsc}
                onChange={(e) => setKycForm({ ...kycForm, ifsc: e.target.value.toUpperCase() })}
                placeholder="IFSC Code"
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-slate-100"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-lg bg-amber-500 py-2 font-bold text-slate-950 hover:bg-amber-400"
            >
              Submit / Update KYC
            </button>
          </form>

          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-2.5 text-xs">
            <div className="text-sm font-bold text-slate-100">KYC Verification Status</div>
            {kycs.length === 0 ? (
              <div className="text-slate-500 py-4">No KYC record submitted yet.</div>
            ) : (
              kycs.map((k) => (
                <div key={k.id} className="rounded-lg border border-slate-800 bg-slate-950 p-3 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-100">{k.firmName}</span>
                    <span
                      className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold ${
                        k.status === 'VERIFIED'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : k.status === 'REJECTED'
                            ? 'bg-rose-500/20 text-rose-300'
                            : 'bg-amber-500/20 text-amber-300'
                      }`}
                    >
                      <CheckCircle2 className="h-3 w-3" /> {k.status}
                    </span>
                  </div>
                  <div className="font-mono text-[11px] text-slate-400">
                    GSTIN: {k.gstin} • PAN: {k.panNumber} • Bank: {k.bankAccount} ({k.ifsc})
                  </div>
                  {user.role === 'ADMIN' && (
                    <div className="flex gap-2 pt-1">
                      <button
                        onClick={async () => {
                          await api.updateKycStatus(k.id, 'VERIFIED');
                          loadAll();
                        }}
                        className="rounded bg-emerald-500/20 px-2 py-1 text-[11px] text-emerald-300 hover:bg-emerald-500/30"
                      >
                        Approve
                      </button>
                      <button
                        onClick={async () => {
                          await api.updateKycStatus(k.id, 'REJECTED');
                          loadAll();
                        }}
                        className="rounded bg-rose-500/20 px-2 py-1 text-[11px] text-rose-300 hover:bg-rose-500/30"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* 5. CHARTS, HISTORICAL TRENDS, NEWS & ECONOMIC CALENDAR */}
      {tab === 'INSIGHTS' && insights && (
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-amber-400">MCX GOLD (10g) Intraday Trend</span>
                <span className="font-mono text-slate-400">
                  H: ₹{insights.bounds.goldHigh.toLocaleString('en-IN')} | L: ₹{insights.bounds.goldLow.toLocaleString('en-IN')}
                </span>
              </div>
              <Sparkline values={insights.history.map((h) => h.goldMcx)} color="#fbbf24" />
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-200">MCX SILVER (1kg) Intraday Trend</span>
                <span className="font-mono text-slate-400">
                  H: ₹{insights.bounds.silverHigh.toLocaleString('en-IN')} | L: ₹{insights.bounds.silverLow.toLocaleString('en-IN')}
                </span>
              </div>
              <Sparkline values={insights.history.map((h) => h.silverMcx)} color="#94a3b8" />
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-100">
                <Newspaper className="h-4 w-4 text-amber-400" />
                <span>Bullion Market News</span>
              </div>
              {insights.news.map((n) => (
                <div key={n.id} className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5 text-xs">
                  <div className="font-semibold text-slate-200">{n.title}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {n.source} • {n.time}
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-2.5">
              <div className="text-sm font-bold text-slate-100">Economic Calendar (IST)</div>
              {insights.economicCalendar.map((ec) => (
                <div key={ec.id} className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/70 p-2.5 text-xs">
                  <div>
                    <div className="font-semibold text-slate-200">{ec.event}</div>
                    <div className="text-[11px] text-slate-400">{ec.time} • Est: {ec.forecast}</div>
                  </div>
                  <span
                    className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                      ec.impact === 'HIGH' ? 'bg-rose-500/20 text-rose-300' : 'bg-amber-500/20 text-amber-300'
                    }`}
                  >
                    {ec.impact}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
