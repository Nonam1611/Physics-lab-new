import { useEffect, useRef } from 'react';
import { useI18n } from '../i18n/translations';

interface McpUiBridgeProps {
  enabled: boolean;
  ownerToken: string | null;
  route: string;
  onNavigate: (route: string) => void;
  onSnapshotSent?: (updatedAt: string) => void;
}

const BLOCKED_BUTTON_RE =
  /(password|passcode|mật khẩu|secret|bí mật|revoke|thu hồi|delete|xóa|logout|đăng xuất|login|đăng nhập|setup|thiết lập|sign.?out|sign.?in)/i;

const SAFE_ROUTE_RE = /^\/[a-zA-Z0-9/_-]{0,120}(\?[a-zA-Z0-9=&_-]{0,120})?$/;

function isSafeRoute(target: string): boolean {
  if (!SAFE_ROUTE_RE.test(target)) return false;
  if (target.startsWith('//') || target.includes('..') || target.includes('\\')) return false;
  return true;
}

function isElementVisible(el: Element): boolean {
  if (!(el instanceof HTMLElement)) return false;
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function captureSanitizedSnapshot(tabId: string, route: string, lang: 'vi' | 'en') {
  const headings = Array.from(document.querySelectorAll('h1, h2, h3'))
    .filter(isElementVisible)
    .map((el) => (el.textContent || '').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .slice(0, 24);

  const readouts: Array<{ label: string; value: string }> = [];
  for (const dt of Array.from(document.querySelectorAll('dt')).slice(0, 24)) {
    if (!isElementVisible(dt)) continue;
    const dd = dt.nextElementSibling;
    const label = (dt.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    const value = dd && dd.tagName === 'DD' ? (dd.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 120) : '';
    if (label && value) readouts.push({ label, value });
  }
  for (const el of Array.from(document.querySelectorAll('[data-mcp-readout]')).slice(0, 16)) {
    if (!isElementVisible(el)) continue;
    const label = (el.getAttribute('data-mcp-label') || el.getAttribute('aria-label') || '').trim();
    const value = (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 120);
    if (value) readouts.push({ label: label || 'readout', value });
  }

  const buttons = Array.from(document.querySelectorAll('button'))
    .filter(isElementVisible)
    .map((btn) => {
      const label = (btn.getAttribute('aria-label') || btn.textContent || '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 100);
      return {
        id: (btn.id || '').slice(0, 64),
        label,
        disabled: btn.disabled,
      };
    })
    .filter((b) => b.label && !BLOCKED_BUTTON_RE.test(`${b.id} ${b.label}`))
    .slice(0, 40);

  const controls: Array<{ id: string; label: string; type: string; value?: string }> = [];
  for (const rawEl of Array.from(document.querySelectorAll('input, select')).slice(0, 40)) {
    if (!(rawEl instanceof HTMLInputElement) && !(rawEl instanceof HTMLSelectElement)) {
      continue;
    }
    const el = rawEl;
    if (!isElementVisible(el)) continue;
    if (el instanceof HTMLInputElement && (el.type.toLowerCase() === 'password' || el.type.toLowerCase() === 'hidden')) {
      continue;
    }
    const id = (el.id || el.name || '').slice(0, 64);
    const labelEl = el.id ? document.querySelector(`label[for="${CSS.escape(el.id)}"]`) : null;
    const label = (
      el.getAttribute('aria-label') ||
      labelEl?.textContent ||
      el.getAttribute('placeholder') ||
      id
    )
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 100);
    const type = el instanceof HTMLSelectElement ? 'select' : el.type || 'text';
    const rawVal =
      el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio')
        ? String(el.checked)
        : String(el.value ?? '').slice(0, 80);
    const safeVal = /secret|token|key|pass/i.test(`${id} ${label}`) ? '[redacted]' : rawVal;
    if (label || id) {
      controls.push({ id, label, type, value: safeVal });
    }
  }

  const mainEl = document.querySelector('main') || document.body;
  const visibleTextExcerpt = (mainEl.innerText || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 2200);

  return {
    tabId,
    route,
    title: document.title || 'Science Lab',
    lang,
    headings,
    readouts: readouts.slice(0, 32),
    buttons,
    controls: controls.slice(0, 30),
    visibleTextExcerpt,
  };
}

function tryClickSafeButton(target: string): boolean {
  const clean = target.trim();
  if (!clean || BLOCKED_BUTTON_RE.test(clean)) return false;
  const buttons = Array.from(document.querySelectorAll('button')).filter(isElementVisible);
  const needle = clean.toLowerCase();
  const match = buttons.find((btn) => {
    if (btn.disabled) return false;
    const id = (btn.id || '').toLowerCase();
    const label = (btn.getAttribute('aria-label') || btn.textContent || '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
    if (BLOCKED_BUTTON_RE.test(`${id} ${label}`)) return false;
    return id === needle || label === needle || label.includes(needle);
  });
  if (match) {
    match.click();
    return true;
  }
  return false;
}

export function McpUiBridge({
  enabled,
  ownerToken,
  route,
  onNavigate,
  onSnapshotSent,
}: McpUiBridgeProps) {
  const { lang, setLang } = useI18n();
  const tabIdRef = useRef<string>(`tab_${Math.random().toString(36).slice(2, 10)}`);
  const latestRef = useRef({ route, lang, onNavigate, setLang, onSnapshotSent });
  latestRef.current = { route, lang, onNavigate, setLang, onSnapshotSent };

  useEffect(() => {
    if (!enabled || !ownerToken) return;
    let cancelled = false;
    let inFlight = false;
    let activeAbort: AbortController | null = null;

    const pushAndPoll = async () => {
      if (cancelled || inFlight || document.visibilityState === 'hidden') return;
      inFlight = true;
      const ctrl = new AbortController();
      activeAbort = ctrl;
      const cur = latestRef.current;
      try {
        const snapshot = captureSanitizedSnapshot(tabIdRef.current, cur.route, cur.lang);
        const snapRes = await fetch('/api/mcp/ui-bridge/snapshot', {
          method: 'POST',
          signal: ctrl.signal,
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${ownerToken}`,
          },
          body: JSON.stringify(snapshot),
        });
        if (snapRes.ok && cur.onSnapshotSent && !cancelled) {
          const data = (await snapRes.json()) as { updatedAt?: string };
          if (data.updatedAt) cur.onSnapshotSent(data.updatedAt);
        }
        if (cancelled) return;

        const cmdRes = await fetch('/api/mcp/ui-bridge/commands', {
          signal: ctrl.signal,
          headers: { Authorization: `Bearer ${ownerToken}` },
        });
        if (!cmdRes.ok || cancelled) return;
        const cmdData = (await cmdRes.json()) as {
          commands?: Array<{ id: string; type: string; target: string }>;
        };
        for (const cmd of cmdData.commands ?? []) {
          if (cmd.type === 'navigate' && isSafeRoute(cmd.target)) {
            cur.onNavigate(cmd.target);
          } else if (cmd.type === 'set_language' && (cmd.target === 'vi' || cmd.target === 'en')) {
            cur.setLang(cmd.target);
          } else if (cmd.type === 'click_button') {
            tryClickSafeButton(cmd.target);
          }
        }
      } catch {
        // Ignore transient network errors or unmount aborts while polling
      } finally {
        if (activeAbort === ctrl) activeAbort = null;
        inFlight = false;
      }
    };

    void pushAndPoll();
    const timer = window.setInterval(() => {
      void pushAndPoll();
    }, 2500);

    return () => {
      cancelled = true;
      activeAbort?.abort();
      window.clearInterval(timer);
    };
  }, [enabled, ownerToken]);

  return null;
}
