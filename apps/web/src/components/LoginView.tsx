import { useState } from 'react';
import type { AuthUser } from '@bullion-desk/shared';
import { CheckCircle2, Crown, KeyRound, ShieldAlert, ShieldCheck, Store, UserPlus } from 'lucide-react';
import { api, setAuthToken } from '../api';

interface Props {
  onLogin: (user: AuthUser) => void;
  onClose?: () => void;
}

const DEMO_ACCOUNTS = [
  { label: 'Dealer Admin (Owner)', user: 'admin', pass: 'admin123', role: 'ADMIN' },
  { label: 'Mehra Sons Bullion', user: 'mehra', pass: 'mehra123', role: 'SUB_DEALER' },
  { label: 'Agarwal Payal & Co', user: 'agarwal', pass: 'agarwal123', role: 'SUB_DEALER' },
  { label: 'Sharma Chains', user: 'sharma', pass: 'sharma123', role: 'SUB_DEALER' },
];

export function LoginView({ onLogin, onClose }: Props) {
  const [mode, setMode] = useState<'LOGIN' | 'REGISTER' | 'ACTIVATE'>('LOGIN');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Registration request state (manual approval by Shubh Jewellers)
  const [regForm, setRegForm] = useState({
    name: '',
    firmName: '',
    phone: '',
    city: '',
    gstin: '',
    email: '',
    notes: '',
  });
  const [regSuccess, setRegSuccess] = useState(false);

  // One-time invite activation state (sub-dealer sets own username & password)
  const [inviteForm, setInviteForm] = useState({
    inviteCode: '',
    phone: '',
    username: '',
    password: '',
  });

  const performLogin = async (u: string, p: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.login(u, p);
      setAuthToken(res.token);
      onLogin(res.user);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await api.submitRegistrationRequest(regForm);
      setRegSuccess(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleActivateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await api.activateInvite(inviteForm);
      setAuthToken(res.token);
      onLogin(res.user);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900/80 p-6 shadow-2xl space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500 text-slate-950">
              <Crown className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-100">Shubh Jewellers</h1>
              <p className="text-xs text-slate-400">
                Wholesale Bullion Trading Desk
              </p>
            </div>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs font-semibold text-slate-300 hover:bg-slate-800"
            >
              ✕ Rates
            </button>
          )}
        </div>

        <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-950 p-1 border border-slate-800">
          <button
            type="button"
            onClick={() => {
              setMode('LOGIN');
              setError(null);
            }}
            className={`rounded-lg py-2 text-[11px] font-bold transition ${
              mode === 'LOGIN' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            data-testid="tab-activate-invite"
            onClick={() => {
              setMode('ACTIVATE');
              setError(null);
            }}
            className={`rounded-lg py-2 text-[11px] font-bold transition ${
              mode === 'ACTIVATE'
                ? 'bg-emerald-500 text-slate-950'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Have Invite?
          </button>
          <button
            type="button"
            data-testid="tab-register-request"
            onClick={() => {
              setMode('REGISTER');
              setError(null);
              setRegSuccess(false);
            }}
            className={`rounded-lg py-2 text-[11px] font-bold transition ${
              mode === 'REGISTER'
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            New Dealer
          </button>
        </div>

        {error && (
          <div
            data-testid="login-error"
            className="flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"
          >
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {mode === 'ACTIVATE' ? (
          <form onSubmit={handleActivateInvite} className="space-y-3 text-xs">
            <p className="text-slate-400">
              Enter the one-time invite code shared by Shubh Jewellers to create your username and password.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                data-testid="activate-code-input"
                value={inviteForm.inviteCode}
                onChange={(e) => setInviteForm({ ...inviteForm, inviteCode: e.target.value.toUpperCase() })}
                placeholder="Invite Code (e.g. SJ-...)"
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-slate-100"
              />
              <input
                required
                data-testid="activate-phone-input"
                value={inviteForm.phone}
                onChange={(e) => setInviteForm({ ...inviteForm, phone: e.target.value })}
                placeholder="Mobile (+91...)"
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
              />
            </div>
            <input
              required
              minLength={3}
              data-testid="activate-username-input"
              value={inviteForm.username}
              onChange={(e) => setInviteForm({ ...inviteForm, username: e.target.value })}
              placeholder="Choose Username (min 3 chars)"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
            />
            <input
              required
              minLength={6}
              type="password"
              data-testid="activate-password-input"
              value={inviteForm.password}
              onChange={(e) => setInviteForm({ ...inviteForm, password: e.target.value })}
              placeholder="Set Your Password (min 6 chars)"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
            />
            <button
              type="submit"
              disabled={loading}
              data-testid="activate-submit-btn"
              className="w-full rounded-xl bg-emerald-500 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
            >
              {loading ? 'Activating...' : 'Activate Account & Sign In'}
            </button>
          </form>
        ) : mode === 'REGISTER' ? (
          regSuccess ? (
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 space-y-2 text-xs text-emerald-200">
              <div className="flex items-center gap-2 font-bold text-sm text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
                <span>Request Sent to Shubh Jewellers</span>
              </div>
              <p className="text-slate-300">
                Our Kucha Mahajani desk will verify your firm details and share your login credentials
                after manual approval. For urgent onboarding, call <strong>+91 99999-99999</strong>.
              </p>
              <button
                type="button"
                onClick={() => setMode('LOGIN')}
                className="w-full rounded-lg bg-emerald-500 py-2 font-bold text-slate-950"
              >
                Back to Sign In
              </button>
            </div>
          ) : (
            <form onSubmit={handleRegisterRequest} className="space-y-3 text-xs">
              <p className="text-slate-400">
                Submit your firm details. Accounts are activated manually after verification by Shubh Jewellers.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <input
                  required
                  value={regForm.name}
                  onChange={(e) => setRegForm({ ...regForm, name: e.target.value })}
                  placeholder="Contact Person Name *"
                  className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
                />
                <input
                  required
                  value={regForm.phone}
                  onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })}
                  placeholder="Mobile (+91...) *"
                  className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
                />
              </div>
              <input
                required
                value={regForm.firmName}
                onChange={(e) => setRegForm({ ...regForm, firmName: e.target.value })}
                placeholder="Firm / Jewellers Name *"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  required
                  value={regForm.city}
                  onChange={(e) => setRegForm({ ...regForm, city: e.target.value })}
                  placeholder="City / Market *"
                  className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
                />
                <input
                  value={regForm.gstin}
                  onChange={(e) => setRegForm({ ...regForm, gstin: e.target.value.toUpperCase() })}
                  placeholder="GSTIN (Optional)"
                  className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-slate-100"
                />
              </div>
              <input
                value={regForm.email}
                onChange={(e) => setRegForm({ ...regForm, email: e.target.value })}
                placeholder="Email (Optional)"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
              />
              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-amber-500 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
              >
                <UserPlus className="h-4 w-4" />
                {loading ? 'Submitting...' : 'Request Account Approval'}
              </button>
            </form>
          )
        ) : (
          <>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            performLogin(username, password);
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">
              Username or Registered Phone
            </label>
            <input
              data-testid="login-username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. admin or mehra or +919811001122"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-amber-500 focus:outline-none"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">Password</label>
            <input
              data-testid="login-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-amber-500 focus:outline-none"
              required
            />
          </div>

          <button
            data-testid="login-submit"
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-amber-500 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
          >
            <KeyRound className="h-4 w-4" />
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <div className="border-t border-slate-800 pt-4 space-y-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Quick Demo Accounts (RBAC)
          </div>
          <div className="grid grid-cols-2 gap-2">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.user}
                type="button"
                data-testid={`demo-login-${acc.user}`}
                onClick={() => performLogin(acc.user, acc.pass)}
                className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-2 text-left text-xs text-slate-300 hover:border-amber-500/50 hover:text-amber-300"
              >
                {acc.role === 'ADMIN' ? (
                  <ShieldCheck className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                ) : (
                  <Store className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                )}
                <div className="truncate">
                  <div className="font-semibold truncate">{acc.label}</div>
                  <div className="text-[10px] text-slate-500">
                    {acc.user} / {acc.pass}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
          </>
        )}
      </div>
    </div>
  );
}
