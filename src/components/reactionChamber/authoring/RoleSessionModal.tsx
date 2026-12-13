import { useState } from 'react';
import { CheckCircle2, KeyRound, Lock, LogOut, Shield, UserCheck, X } from 'lucide-react';
import type { AuthoringRole } from '../../../chemistry/reactionChamber/authoring/types';

export interface RoleConfigEntry {
  configured: boolean;
  envManaged: boolean;
}

export interface RoleStatusMap {
  EDITOR: RoleConfigEntry;
  REVIEWER: RoleConfigEntry;
  ADMIN: RoleConfigEntry;
}

interface RoleSessionModalProps {
  open: boolean;
  currentRole: AuthoringRole;
  currentActor: string;
  rolesConfigured: RoleStatusMap;
  token: string | null;
  onClose: () => void;
  onAuthenticated: (payload: { token: string; role: AuthoringRole; actor: string }) => void;
  onLogout: () => void;
  onRefreshStatus: () => Promise<void>;
}

const PRIVILEGED_ROLES: Array<'EDITOR' | 'REVIEWER' | 'ADMIN'> = ['EDITOR', 'REVIEWER', 'ADMIN'];

const ROLE_SUMMARIES: Record<AuthoringRole, string> = {
  VIEWER: 'Read published reaction records, scientific metadata, and run Part 02 simulations.',
  EDITOR: 'Create drafts, import Part 01 records, edit stages/conditions, run validation, and submit for review.',
  REVIEWER: 'Inspect scientific evidence, review 6-pillar validation reports, and approve or reject submissions.',
  ADMIN: 'Publish approved reactions, archive releases, restore snapshots, inspect full audit history, and manage role passcodes.',
};

export function RoleSessionModal({
  open,
  currentRole,
  currentActor,
  rolesConfigured,
  token,
  onClose,
  onAuthenticated,
  onLogout,
  onRefreshStatus,
}: RoleSessionModalProps) {
  const [selectedRole, setSelectedRole] = useState<'EDITOR' | 'REVIEWER' | 'ADMIN'>('EDITOR');
  const [actorName, setActorName] = useState('dr.curie');
  const [passcode, setPasscode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Admin passcode management state
  const [manageTarget, setManageTarget] = useState<'EDITOR' | 'REVIEWER' | 'ADMIN'>('EDITOR');
  const [managePasscode, setManagePasscode] = useState('');

  if (!open) return null;

  const isTargetConfigured = rolesConfigured[selectedRole]?.configured ?? false;

  const handleSubmitAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const endpoint = isTargetConfigured
        ? '/api/chem/reaction-chamber/authoring/auth/login'
        : '/api/chem/reaction-chamber/authoring/auth/setup';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role: selectedRole,
          passcode,
          actor: actorName.trim() || `chem-${selectedRole.toLowerCase()}`,
        }),
      });
      const data = (await res.json()) as {
        token?: string;
        role?: AuthoringRole;
        actor?: string;
        error?: string;
      };
      if (!res.ok || !data.token || !data.role) {
        setErrorMsg(data.error ?? `Authentication failed (HTTP ${res.status}).`);
        return;
      }
      setPasscode('');
      await onRefreshStatus();
      onAuthenticated({
        token: data.token,
        role: data.role,
        actor: data.actor ?? actorName,
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Network error during authentication.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminManageRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || currentRole !== 'ADMIN') return;
    setSubmitting(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/chem/reaction-chamber/authoring/auth/manage-role', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          role: manageTarget,
          passcode: managePasscode,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setErrorMsg(data.error ?? `Unable to update ${manageTarget} passcode.`);
        return;
      }
      setManagePasscode('');
      await onRefreshStatus();
      setStatusMsg(`Updated ${manageTarget} credential passcode.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update role passcode.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-xl border border-cyan-500/30 bg-[#0A1224] text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-cyan-500/20 bg-[#070E1F] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <Shield className="h-4 w-4 text-cyan-400" />
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-cyan-400">
                Server Role Authorization (In-Memory Session)
              </p>
              <h2 className="font-display text-base font-medium text-cyan-50">
                Reaction Authoring & Review Access Control
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close role authorization dialog"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-cyan-500/20 text-slate-300 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-xs">
          {/* Active Session Summary */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-cyan-500/20 bg-[#040814] p-3.5">
            <div>
              <div className="flex items-center gap-2 font-mono text-[11px]">
                <UserCheck className="h-3.5 w-3.5 text-cyan-400" />
                <span className="text-slate-400">Active Role:</span>
                <span className="font-semibold text-cyan-300">{currentRole}</span>
                <span className="text-slate-500">·</span>
                <span className="text-slate-300">{currentActor}</span>
              </div>
              <p className="mt-1 text-[11px] text-slate-400">{ROLE_SUMMARIES[currentRole]}</p>
            </div>
            {currentRole !== 'VIEWER' && (
              <button
                type="button"
                onClick={() => {
                  onLogout();
                  setStatusMsg('Returned to read-only VIEWER session.');
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 font-mono text-[11px] text-rose-200 hover:bg-rose-500/20 whitespace-nowrap"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign Out</span>
              </button>
            )}
          </div>

          {!Object.values(rolesConfigured).every((entry) => entry?.configured) && (
            <div className="rounded-lg border border-amber-400/30 bg-amber-400/8 px-3.5 py-2.5 text-[11px] text-amber-200">
              Preview setup: roles marked &ldquo;Needs Setup&rdquo; let you claim an initial workspace
              passcode (min 8 chars) once, or configure environment secrets via{' '}
              <span className="font-mono">CHEM_EDITOR_PASSCODE</span> /{' '}
              <span className="font-mono">CHEM_REVIEWER_PASSCODE</span> /{' '}
              <span className="font-mono">CHEM_ADMIN_PASSCODE</span>.
            </div>
          )}

          {/* Role Sign-In / First-Run Claim Form */}
          <form onSubmit={handleSubmitAuth} className="space-y-3 rounded-lg border border-cyan-500/20 bg-[#070E1F] p-4">
            <div className="grid grid-cols-3 gap-2">
              {PRIVILEGED_ROLES.map((r) => {
                const configured = rolesConfigured[r]?.configured ?? false;
                const active = selectedRole === r;
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() => {
                      setSelectedRole(r);
                      setErrorMsg(null);
                    }}
                    className={`flex flex-col items-start rounded-lg border px-3 py-2 text-left transition-colors ${
                      active
                        ? 'border-cyan-400 bg-cyan-400/15 text-cyan-100'
                        : 'border-cyan-500/20 bg-[#040814] text-slate-300 hover:border-cyan-400/40'
                    }`}
                  >
                    <span className="font-mono text-[11px] font-semibold">{r}</span>
                    <span
                      className={`mt-0.5 font-mono text-[10px] ${
                        configured ? 'text-emerald-400' : 'text-amber-300'
                      }`}
                    >
                      {configured ? 'Configured' : 'Needs Setup'}
                    </span>
                  </button>
                );
              })}
            </div>

            <p className="text-[11px] text-slate-400">{ROLE_SUMMARIES[selectedRole]}</p>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-slate-400">
                  Author / Reviewer Identifier
                </span>
                <input
                  type="text"
                  value={actorName}
                  onChange={(e) => setActorName(e.target.value)}
                  maxLength={48}
                  placeholder="e.g. dr.curie"
                  className="h-9 w-full rounded-lg border border-cyan-500/25 bg-[#040814] px-3 font-mono text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-slate-400">
                  {isTargetConfigured
                    ? `${selectedRole} Passcode`
                    : `Create Initial ${selectedRole} Passcode (8+ chars)`}
                </span>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-cyan-400/70" />
                  <input
                    type="password"
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    placeholder={isTargetConfigured ? 'Enter passcode' : 'Min 8 characters'}
                    required
                    minLength={isTargetConfigured ? 1 : 8}
                    className="h-9 w-full rounded-lg border border-cyan-500/25 bg-[#040814] pl-8 pr-3 font-mono text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
                  />
                </div>
              </label>
            </div>

            {errorMsg && (
              <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-200">
                {errorMsg}
              </div>
            )}
            {statusMsg && (
              <div className="flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-200">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{statusMsg}</span>
              </div>
            )}

            <div className="flex items-center justify-between pt-1">
              <span className="font-mono text-[10px] text-slate-500">
                HMAC-SHA256 Bearer token held in memory only
              </span>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-400 px-4 py-2 font-mono text-xs font-semibold text-[#040814] hover:bg-cyan-300 disabled:opacity-60 whitespace-nowrap"
              >
                <Lock className="h-3.5 w-3.5" />
                <span>
                  {submitting
                    ? 'Verifying...'
                    : isTargetConfigured
                      ? `Sign In as ${selectedRole}`
                      : `Claim ${selectedRole} Setup`}
                </span>
              </button>
            </div>
          </form>

          {/* ADMIN Credential Management Section */}
          {currentRole === 'ADMIN' && token && (
            <form
              onSubmit={handleAdminManageRole}
              className="space-y-2.5 rounded-lg border border-amber-400/25 bg-[#070E1F] p-4"
            >
              <div className="font-mono text-[10px] uppercase tracking-wider text-amber-300">
                Admin · Rotate / Set Role Passcodes
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={manageTarget}
                  onChange={(e) =>
                    setManageTarget(e.target.value as 'EDITOR' | 'REVIEWER' | 'ADMIN')
                  }
                  aria-label="Target role for passcode update"
                  className="h-8 rounded-lg border border-cyan-500/25 bg-[#040814] px-2.5 font-mono text-xs text-slate-100"
                >
                  <option value="EDITOR">EDITOR</option>
                  <option value="REVIEWER">REVIEWER</option>
                  <option value="ADMIN">ADMIN</option>
                </select>
                <input
                  type="password"
                  value={managePasscode}
                  onChange={(e) => setManagePasscode(e.target.value)}
                  placeholder="New passcode (min 8 chars)"
                  minLength={8}
                  required
                  className="h-8 flex-1 rounded-lg border border-cyan-500/25 bg-[#040814] px-3 font-mono text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-8 rounded-lg border border-amber-400/50 bg-amber-400/15 px-3 font-mono text-[11px] font-semibold text-amber-200 hover:bg-amber-400/25 whitespace-nowrap"
                >
                  Update Role Secret
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
