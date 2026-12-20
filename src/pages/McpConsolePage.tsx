import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  KeyRound,
  Lock,
  LogOut,
  Play,
  Radio,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useI18n } from '../i18n/translations';

interface McpConsolePageProps {
  ownerToken: string | null;
  onOwnerTokenChange: (token: string | null) => void;
  bridgeEnabled: boolean;
  onBridgeEnabledChange: (enabled: boolean) => void;
  lastSnapshotAt: string | null;
  onNavigate: (route: string) => void;
}

interface AuthStatus {
  configured: boolean;
  envManaged: boolean;
  authenticated: boolean;
  actor: string | null;
  appUrl: string;
  mcpUrl: string;
}

interface OverviewPayload {
  appUrl: string;
  mcpUrl: string;
  discovery: {
    protectedResource: string;
    authServer: string;
    authorize: string;
    token: string;
    register: string;
    revoke: string;
  };
  scopes: Array<{ id: string; description: { vi: string; en: string } }>;
  clients: Array<{
    client_id: string;
    client_name: string;
    redirect_uris: string[];
    token_endpoint_auth_method: string;
    scope: string;
    created_at: string;
    active_grants: number;
  }>;
  latestSnapshot: {
    route: string;
    title: string;
    lang: string;
    updatedAt: string;
    headings: string[];
    buttons: Array<{ id: string; label: string; disabled?: boolean }>;
  } | null;
  auditLogs: Array<{
    id: string;
    timestamp: string;
    actor: string;
    clientId?: string;
    action: string;
    target: string;
    outcome: 'success' | 'denied' | 'error';
    detail: string;
  }>;
}

const SAMPLE_TOOLS: Array<{
  id: string;
  labelVi: string;
  labelEn: string;
  args: Record<string, unknown>;
}> = [
  { id: 'ui_get_sitemap', labelVi: 'Đọc sơ đồ toàn bộ trang web', labelEn: 'Get full site map', args: { domain: 'all' } },
  { id: 'ui_read_current_page', labelVi: 'Đọc giao diện tab đang mở', labelEn: 'Read active browser UI', args: {} },
  {
    id: 'run_chem_lab3d_experiment',
    labelVi: 'Chạy FeSO4 + H2SO4 + HNO3 (Lab 3D)',
    labelEn: 'Run FeSO4 + H2SO4 + HNO3 (Lab 3D)',
    args: { presetId: 'feso4_h2so4_hno3' },
  },
  {
    id: 'run_physics_simulation',
    labelVi: 'Chạy ném xiên (Physics)',
    labelEn: 'Run Projectile Motion (Physics)',
    args: { modelId: 'projectile', params: { v0: 25, angleDeg: 45 }, maxSamples: 8 },
  },
  {
    id: 'run_titration_experiment',
    labelVi: 'Chạy chuẩn độ CH3COOH + NaOH',
    labelEn: 'Run CH3COOH + NaOH Titration',
    args: { presetId: 'ch3cooh_naoh', indicatorId: 'phenolphthalein' },
  },
  {
    id: 'validate_chemical_equation',
    labelVi: 'Kiểm chứng Cu + 4HNO3 -> Cu(NO3)2 + 2NO2 + 2H2O',
    labelEn: 'Validate Cu + 4HNO3 redox equation',
    args: { equation: 'Cu + 4HNO3 -> Cu(NO3)2 + 2NO2 + 2H2O' },
  },
  {
    id: 'run_biology_genetics_cross',
    labelVi: 'Lai Aa × Aa (Genetics)',
    labelEn: 'Cross Aa × Aa (Genetics)',
    args: { mode: 'monohybrid', paternalGenotype: 'Aa', maternalGenotype: 'Aa', dominance: 'complete' },
  },
  {
    id: 'run_reaction_chamber_tests',
    labelVi: 'Chạy kiểm thử Reaction Chamber',
    labelEn: 'Run Reaction Chamber tests',
    args: {},
  },
];

export function McpConsolePage({
  ownerToken,
  onOwnerTokenChange,
  bridgeEnabled,
  onBridgeEnabledChange,
  lastSnapshotAt,
  onNavigate,
}: McpConsolePageProps) {
  const { lang } = useI18n();
  const isVi = lang !== 'en';

  const [status, setStatus] = useState<AuthStatus | null>(null);
  const [overview, setOverview] = useState<OverviewPayload | null>(null);
  const [passcode, setPasscode] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [selectedTool, setSelectedTool] = useState(SAMPLE_TOOLS[0].id);
  const [toolResult, setToolResult] = useState<string | null>(null);
  const [toolRunning, setToolRunning] = useState(false);

  const clientOrigin = typeof window !== 'undefined' ? window.location.origin : '';

  const loadStatus = useCallback(async () => {
    try {
      const headers: Record<string, string> = {};
      if (ownerToken) headers['Authorization'] = `Bearer ${ownerToken}`;
      const res = await fetch('/api/mcp/auth/status', { headers });
      if (res.ok) {
        const data = (await res.json()) as AuthStatus;
        setStatus(data);
        if (ownerToken && !data.authenticated) {
          onOwnerTokenChange(null);
        }
      }
    } catch {
      // ignore transient error
    }
  }, [ownerToken, onOwnerTokenChange]);

  const loadOverview = useCallback(async () => {
    if (!ownerToken) return;
    try {
      const res = await fetch('/api/mcp/admin/overview', {
        headers: { Authorization: `Bearer ${ownerToken}` },
      });
      if (res.status === 401) {
        onOwnerTokenChange(null);
        return;
      }
      if (res.ok) {
        const data = (await res.json()) as OverviewPayload;
        setOverview(data);
      }
    } catch {
      // ignore
    }
  }, [ownerToken, onOwnerTokenChange]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    if (ownerToken) {
      void loadOverview();
    } else {
      setOverview(null);
    }
  }, [ownerToken, loadOverview]);

  const copyText = (key: string, value: string) => {
    if (navigator.clipboard) {
      void navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1600);
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setLoading(true);
    try {
      const endpoint = status?.configured ? '/api/mcp/auth/login' : '/api/mcp/auth/setup';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode }),
      });
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        setAuthError(data.error || (isVi ? 'Xác thực thất bại.' : 'Authentication failed.'));
        return;
      }
      setPasscode('');
      onOwnerTokenChange(data.token);
      onBridgeEnabledChange(true);
    } catch {
      setAuthError(isVi ? 'Không thể kết nối máy chủ.' : 'Unable to reach server.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    if (ownerToken) {
      await fetch('/api/mcp/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${ownerToken}` },
      }).catch(() => {});
    }
    onBridgeEnabledChange(false);
    onOwnerTokenChange(null);
  };

  const handleRevokeClient = async (clientId: string) => {
    if (!ownerToken) return;
    const res = await fetch(`/api/mcp/admin/clients/${encodeURIComponent(clientId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    if (res.ok) {
      void loadOverview();
    }
  };

  const handleRunTestTool = async () => {
    if (!ownerToken) return;
    const spec = SAMPLE_TOOLS.find((t) => t.id === selectedTool) ?? SAMPLE_TOOLS[0];
    setToolRunning(true);
    setToolResult(null);
    try {
      const res = await fetch('/api/mcp/admin/test-tool', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerToken}`,
        },
        body: JSON.stringify({ name: spec.id, arguments: spec.args }),
      });
      const data = (await res.json()) as { content?: Array<{ text?: string }>; isError?: boolean };
      const text = data.content?.[0]?.text ?? JSON.stringify(data, null, 2);
      setToolResult(text.slice(0, 6000));
      void loadOverview();
    } catch (err) {
      setToolResult(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setToolRunning(false);
    }
  };

  const displayBase =
    overview?.appUrl && !overview.appUrl.includes('localhost')
      ? overview.appUrl
      : status?.appUrl && !status.appUrl.includes('localhost')
        ? status.appUrl
        : clientOrigin;

  const urlRows = [
    { key: 'mcp', label: isVi ? 'MCP Server URL (dán vào ChatGPT)' : 'MCP Server URL (paste in ChatGPT)', value: `${displayBase}/mcp` },
    { key: 'prm', label: 'Protected Resource Metadata (RFC 9728)', value: `${displayBase}/.well-known/oauth-protected-resource` },
    { key: 'as', label: 'OAuth 2.1 Discovery Metadata (RFC 8414)', value: `${displayBase}/.well-known/oauth-authorization-server` },
    { key: 'auth', label: 'Authorization Endpoint (PKCE S256)', value: `${displayBase}/oauth/authorize` },
    { key: 'token', label: 'Token Endpoint', value: `${displayBase}/oauth/token` },
    { key: 'reg', label: 'Dynamic Client Registration (RFC 7591)', value: `${displayBase}/oauth/register` },
  ];

  return (
    <main className="mx-auto max-w-6xl px-5 py-10 sm:px-8 text-slate-100">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-cyan-500/20 pb-6">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-cyan-300">
            MCP Streamable HTTP · OAuth 2.1 · PKCE S256
          </p>
          <h1 className="mt-2 font-display text-3xl font-medium text-cyan-50">
            {isVi ? 'Kết nối ChatGPT MCP & OAuth 2.1' : 'ChatGPT MCP & OAuth 2.1 Console'}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-400">
            {isVi
              ? 'Cho phép ChatGPT đọc sơ đồ & giao diện đang mở, điều hướng phòng thí nghiệm và chạy mô phỏng Vật lý (142 mô hình), Hóa học 3D, Chuẩn độ pH và Sinh học qua chuẩn OAuth 2.1 bảo mật.'
              : 'Allow ChatGPT to inspect the active UI, navigate labs, and run Physics (142 models), 3D Chemistry, pH Titration, and Biology simulations via OAuth 2.1.'}
          </p>
        </div>

        {ownerToken && (
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onBridgeEnabledChange(!bridgeEnabled)}
              className={`inline-flex h-10 items-center gap-2 rounded-lg border px-4 text-xs font-semibold transition-colors ${
                bridgeEnabled
                  ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200'
                  : 'border-cyan-500/30 bg-[#0A1224] text-slate-300 hover:border-cyan-400/60'
              }`}
            >
              <Radio className="h-3.5 w-3.5" />
              {bridgeEnabled
                ? isVi
                  ? 'Live UI Bridge: BẬT'
                  : 'Live UI Bridge: ON'
                : isVi
                  ? 'Live UI Bridge: TẮT'
                  : 'Live UI Bridge: OFF'}
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0A1224] px-3.5 text-xs font-medium text-slate-300 hover:border-rose-400/50 hover:text-rose-200"
            >
              <LogOut className="h-3.5 w-3.5" />
              {isVi ? 'Đăng xuất' : 'Sign out'}
            </button>
          </div>
        )}
      </div>

      {/* Endpoint URLs */}
      <section className="mt-8 rounded-2xl border border-cyan-500/20 bg-[#0A1224] p-6">
        <div className="flex items-center gap-2 text-cyan-200">
          <ShieldCheck className="h-4 w-4" />
          <h2 className="text-base font-semibold">
            {isVi ? 'Địa chỉ kết nối dành cho ChatGPT' : 'ChatGPT Connector Endpoints'}
          </h2>
        </div>
        <div className="mt-4 grid gap-3">
          {urlRows.map((row) => (
            <div
              key={row.key}
              className="flex flex-col gap-2 rounded-xl border border-cyan-500/15 bg-[#040814] p-3.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-slate-400">{row.label}</p>
                <p className="mt-0.5 truncate font-mono text-xs text-cyan-200">{row.value}</p>
              </div>
              <button
                type="button"
                onClick={() => copyText(row.key, row.value)}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-cyan-500/30 bg-[#0A1224] px-3 text-[11px] font-medium text-cyan-100 hover:border-cyan-400"
              >
                {copiedKey === row.key ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedKey === row.key ? (isVi ? 'Đã sao chép' : 'Copied') : isVi ? 'Sao chép' : 'Copy'}
              </button>
            </div>
          ))}
        </div>

        <ol className="mt-5 list-decimal space-y-1.5 pl-5 text-xs leading-relaxed text-slate-300">
          <li>
            {isVi
              ? 'Trong ChatGPT, bật Developer Mode (Settings → Connectors → Advanced).'
              : 'In ChatGPT, enable Developer Mode (Settings → Connectors → Advanced).'}
          </li>
          <li>
            {isVi
              ? 'Chọn Create Connector, dán MCP Server URL (/mcp) ở trên và chọn xác thực OAuth.'
              : 'Click Create Connector, paste the MCP Server URL (/mcp) above, and choose OAuth.'}
          </li>
          <li>
            {isVi
              ? 'ChatGPT tự đọc cấu hình RFC 9728 / RFC 8414, đăng ký client (RFC 7591) và mở màn hình cấp quyền OAuth 2.1 PKCE S256.'
              : 'ChatGPT auto-discovers RFC 9728 / RFC 8414 metadata, registers via RFC 7591, and opens the OAuth 2.1 PKCE S256 consent screen.'}
          </li>
          <li>
            {isVi
              ? 'Đăng nhập bên dưới và bật Live UI Bridge để AI có thể đọc trực tiếp trang mô phỏng bạn đang mở.'
              : 'Sign in below and keep Live UI Bridge enabled so AI can read your active simulation tab.'}
          </li>
        </ol>
      </section>

      {/* Owner Auth Gate */}
      {!ownerToken ? (
        <section className="mt-8 rounded-2xl border border-cyan-500/20 bg-[#0A1224] p-6">
          <div className="flex items-center gap-2 text-cyan-200">
            <Lock className="h-4 w-4" />
            <h2 className="text-base font-semibold">
              {status?.configured
                ? isVi
                  ? 'Đăng nhập chủ sở hữu MCP'
                  : 'MCP Owner Sign-In'
                : isVi
                  ? 'Thiết lập mật khẩu chủ sở hữu lần đầu'
                  : 'First-Run Owner Passcode Setup'}
            </h2>
          </div>
          <p className="mt-1.5 text-xs text-slate-400">
            {status?.configured
              ? isVi
                ? 'Nhập mật khẩu chủ sở hữu để quản lý OAuth client, bật Live UI Bridge và kiểm thử 12 MCP tools.'
                : 'Enter your owner passcode to manage OAuth clients, enable Live UI Bridge, and test MCP tools.'
              : isVi
                ? 'Tạo mật khẩu tối thiểu 8 ký tự. Mật khẩu này cũng được dùng để xác nhận khi ChatGPT yêu cầu ủy quyền OAuth 2.1.'
                : 'Create a passcode (≥ 8 characters). This same passcode protects OAuth 2.1 consent approval for ChatGPT.'}
          </p>

          <form onSubmit={(e) => void handleAuthSubmit(e)} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
            <label className="flex-1 text-xs text-slate-300">
              <span className="flex items-center gap-1.5 mb-1.5">
                <KeyRound className="h-3.5 w-3.5 text-cyan-300" />
                {isVi ? 'Mật khẩu chủ sở hữu MCP' : 'MCP Owner Passcode'}
              </span>
              <input
                type="password"
                required
                minLength={status?.configured ? 1 : 8}
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder={status?.configured ? '••••••••' : isVi ? 'Tối thiểu 8 ký tự' : 'Minimum 8 characters'}
                className="h-10 w-full rounded-lg border border-cyan-500/30 bg-[#040814] px-3 text-sm text-white outline-none focus:border-cyan-400"
              />
            </label>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex h-10 items-center justify-center rounded-lg bg-cyan-400 px-5 text-xs font-semibold text-[#040814] hover:bg-cyan-300 disabled:opacity-50"
            >
              {loading
                ? '...'
                : status?.configured
                  ? isVi
                    ? 'Mở khóa quản trị'
                    : 'Unlock Console'
                  : isVi
                    ? 'Lưu & mở khóa'
                    : 'Save & Unlock'}
            </button>
          </form>
          {authError && (
            <p className="mt-3 rounded-lg border border-rose-400/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">
              {authError}
            </p>
          )}
        </section>
      ) : (
        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          {/* Live UI Bridge Status */}
          <section className="rounded-2xl border border-cyan-500/20 bg-[#0A1224] p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-cyan-100">
                {isVi ? 'Live UI Bridge (Đọc & điều khiển tab)' : 'Live UI Bridge'}
              </h2>
              <button
                type="button"
                onClick={() => void loadOverview()}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-cyan-500/25 bg-[#040814] px-2.5 text-[11px] text-cyan-200 hover:border-cyan-400"
              >
                <RefreshCw className="h-3 w-3" />
                {isVi ? 'Làm mới' : 'Refresh'}
              </button>
            </div>
            <p className="mt-1.5 text-xs text-slate-400">
              {isVi
                ? 'Khi bật, tab trình duyệt này định kỳ gửi bản chụp giao diện đã ẩn mật khẩu lên server để AI đọc và nhận lệnh điều hướng an toàn.'
                : 'When active, this tab pushes sanitized snapshots (passwords excluded) and polls allowlisted navigation/UI commands.'}
            </p>
            <div className="mt-4 rounded-xl border border-cyan-500/15 bg-[#040814] p-4 text-xs">
              <div className="flex justify-between text-slate-300">
                <span>{isVi ? 'Trạng thái' : 'Status'}</span>
                <span className={bridgeEnabled ? 'text-emerald-300 font-semibold' : 'text-slate-400'}>
                  {bridgeEnabled ? (isVi ? 'Đang phát' : 'Streaming') : isVi ? 'Đang tắt' : 'Paused'}
                </span>
              </div>
              <div className="mt-2 flex justify-between text-slate-300">
                <span>{isVi ? 'Lần gửi gần nhất' : 'Last snapshot'}</span>
                <span className="font-mono text-[11px] text-cyan-200">
                  {lastSnapshotAt || overview?.latestSnapshot?.updatedAt || '—'}
                </span>
              </div>
              {overview?.latestSnapshot && (
                <div className="mt-3 border-t border-slate-800 pt-3 text-slate-300">
                  <p className="font-mono text-[11px] text-cyan-300">
                    {overview.latestSnapshot.route} ({overview.latestSnapshot.lang})
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    {overview.latestSnapshot.headings.slice(0, 4).join(' · ') || overview.latestSnapshot.title}
                  </p>
                </div>
              )}
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onNavigate('/chemistry/lab-3d')}
                className="rounded-lg border border-cyan-500/30 bg-[#040814] px-3 py-1.5 text-[11px] text-cyan-200 hover:border-cyan-400"
              >
                {isVi ? 'Mở Hóa học 3D' : 'Open 3D Chemistry'}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/sims/projectile')}
                className="rounded-lg border border-cyan-500/30 bg-[#040814] px-3 py-1.5 text-[11px] text-cyan-200 hover:border-cyan-400"
              >
                {isVi ? 'Mở Mô phỏng Vật lý' : 'Open Physics Sim'}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/chemistry/titration')}
                className="rounded-lg border border-cyan-500/30 bg-[#040814] px-3 py-1.5 text-[11px] text-cyan-200 hover:border-cyan-400"
              >
                {isVi ? 'Mở Chuẩn độ pH' : 'Open Titration'}
              </button>
            </div>
          </section>

          {/* OAuth Clients */}
          <section className="rounded-2xl border border-cyan-500/20 bg-[#0A1224] p-6">
            <h2 className="text-base font-semibold text-cyan-100">
              {isVi ? 'Ứng dụng OAuth 2.1 đã đăng ký' : 'Registered OAuth 2.1 Clients'}
            </h2>
            <p className="mt-1.5 text-xs text-slate-400">
              {isVi
                ? 'Bạn có thể thu hồi bất kỳ kết nối AI nào ngay lập tức.'
                : 'Revoke any connected AI client at any time.'}
            </p>
            <div className="mt-4 space-y-2.5">
              {(overview?.clients ?? []).length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-700 bg-[#040814] p-4 text-xs text-slate-400">
                  {isVi ? 'Chưa có OAuth client nào được đăng ký.' : 'No OAuth clients registered yet.'}
                </div>
              ) : (
                overview?.clients.map((c) => (
                  <div
                    key={c.client_id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-cyan-500/15 bg-[#040814] p-3.5"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-cyan-100">{c.client_name}</p>
                      <p className="mt-0.5 truncate font-mono text-[11px] text-slate-400">{c.client_id}</p>
                      <p className="mt-1 text-[11px] text-slate-400">
                        {c.scope} · {isVi ? 'phiên hoạt động' : 'active grants'}: {c.active_grants}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleRevokeClient(c.client_id)}
                      className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-950/30 px-2.5 text-[11px] text-rose-200 hover:bg-rose-900/40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {isVi ? 'Thu hồi' : 'Revoke'}
                    </button>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Tool Tester */}
          <section className="rounded-2xl border border-cyan-500/20 bg-[#0A1224] p-6 lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-cyan-100">
                  {isVi ? 'Kiểm thử nhanh MCP Tools (12 công cụ)' : 'Interactive MCP Tool Tester'}
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  {isVi
                    ? 'Chạy thử đúng engine mà ChatGPT gọi qua giao thức MCP JSON-RPC 2.0.'
                    : 'Run the exact tools ChatGPT invokes over MCP JSON-RPC 2.0.'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  aria-label="MCP Tool"
                  value={selectedTool}
                  onChange={(e) => setSelectedTool(e.target.value)}
                  className="h-9 rounded-lg border border-cyan-500/30 bg-[#040814] px-3 text-xs text-cyan-100 outline-none"
                >
                  {SAMPLE_TOOLS.map((t) => (
                    <option key={t.id} value={t.id}>
                      {isVi ? t.labelVi : t.labelEn}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={toolRunning}
                  onClick={() => void handleRunTestTool()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-cyan-400 px-4 text-xs font-semibold text-[#040814] hover:bg-cyan-300 disabled:opacity-50"
                >
                  <Play className="h-3.5 w-3.5" />
                  {toolRunning ? '...' : isVi ? 'Chạy thử' : 'Run'}
                </button>
              </div>
            </div>
            {toolResult && (
              <pre className="mt-4 max-h-80 overflow-auto rounded-xl border border-cyan-500/15 bg-[#040814] p-4 font-mono text-[11px] leading-relaxed text-cyan-100">
                {toolResult}
              </pre>
            )}
          </section>

          {/* Audit Log */}
          <section className="rounded-2xl border border-cyan-500/20 bg-[#0A1224] p-6 lg:col-span-2">
            <h2 className="text-base font-semibold text-cyan-100">
              {isVi ? 'Nhật ký ủy quyền & lệnh MCP gần đây' : 'Recent OAuth & MCP Audit Log'}
            </h2>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-cyan-500/15 text-[11px] text-slate-400">
                    <th className="pb-2 pr-3 font-medium">{isVi ? 'Thời gian' : 'Time'}</th>
                    <th className="pb-2 pr-3 font-medium">{isVi ? 'Hành động' : 'Action'}</th>
                    <th className="pb-2 pr-3 font-medium">{isVi ? 'Mục tiêu' : 'Target'}</th>
                    <th className="pb-2 pr-3 font-medium">{isVi ? 'Kết quả' : 'Outcome'}</th>
                    <th className="pb-2 font-medium">{isVi ? 'Chi tiết' : 'Detail'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {(overview?.auditLogs ?? []).slice(0, 15).map((entry) => (
                    <tr key={entry.id} className="text-slate-300">
                      <td className="py-2 pr-3 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                        {entry.timestamp.slice(11, 19)}
                      </td>
                      <td className="py-2 pr-3 font-mono text-[11px] text-cyan-200 whitespace-nowrap">
                        {entry.action}
                      </td>
                      <td className="py-2 pr-3 font-mono text-[11px] whitespace-nowrap">{entry.target}</td>
                      <td className="py-2 pr-3 whitespace-nowrap">
                        <span
                          className={
                            entry.outcome === 'success'
                              ? 'text-emerald-300'
                              : entry.outcome === 'denied'
                                ? 'text-amber-300'
                                : 'text-rose-300'
                          }
                        >
                          {entry.outcome}
                        </span>
                      </td>
                      <td className="py-2 text-[11px] text-slate-400">{entry.detail}</td>
                    </tr>
                  ))}
                  {(overview?.auditLogs ?? []).length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-4 text-center text-slate-500">
                        {isVi ? 'Chưa có sự kiện nào.' : 'No events recorded yet.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
