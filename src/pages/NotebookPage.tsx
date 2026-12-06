import { useState } from 'react';
import { Plus, Trash2, ArrowUpRight } from 'lucide-react';
import { MODELS_CATALOG } from '../data/catalog';
import { useI18n } from '../i18n/translations';
import {
  NotebookEntry,
  deleteNotebookEntry,
  loadNotebookEntries,
  saveNotebookEntry,
  updateNotebookEntry,
} from '../store/notebookStore';

interface NotebookPageProps {
  onNavigate: (path: string) => void;
}

export function NotebookPage({ onNavigate }: NotebookPageProps) {
  const { lang, t } = useI18n();
  const [entries, setEntries] = useState<NotebookEntry[]>(() => loadNotebookEntries());
  const [creating, setCreating] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newModelId, setNewModelId] = useState('projectile');
  const [newNote, setNewNote] = useState('');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const model = MODELS_CATALOG.find((m) => m.id === newModelId) || MODELS_CATALOG[0];
    saveNotebookEntry({
      modelId: model.id,
      modelName: lang === 'en' ? model.nameEn : model.name,
      title: newTitle.trim(),
      note: newNote.trim(),
      params: {},
    });
    setEntries(loadNotebookEntries());
    setCreating(false);
    setNewTitle('');
    setNewNote('');
  };

  const handleDelete = (id: string) => {
    setEntries(deleteNotebookEntry(id));
  };

  const handleUpdateNote = (id: string, note: string) => {
    setEntries(updateNotebookEntry(id, { note }));
  };

  return (
    <main className="mx-auto max-w-5xl px-6 pt-10">
      <div className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium tracking-[0.14em] text-muted-foreground">
            {t('notebook.eyebrow')}
          </p>
          <h1 className="mt-2 font-display text-[clamp(1.9rem,4vw,2.8rem)] font-medium leading-tight text-foreground">
            {t('notebook.title')}
          </h1>
          <p className="mt-2 max-w-xl text-[14px] leading-relaxed text-muted-foreground">
            {t('notebook.lead')}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCreating((v) => !v)}
          className="inline-flex items-center gap-2 rounded-full bg-foreground px-4 py-2.5 text-xs font-medium text-background transition-transform hover:-translate-y-0.5 whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{t('notebook.new')}</span>
        </button>
      </div>

      {creating && (
        <form
          onSubmit={handleCreate}
          className="mt-6 rounded-2xl border border-border bg-card p-6 space-y-4"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-foreground">
                {lang === 'en' ? 'Experiment title' : 'Tiêu đề thí nghiệm'}
              </label>
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder={lang === 'en' ? 'e.g. Moon gravity range test' : 'Ví dụ: Thử tầm bay trên Mặt Trăng'}
                className="mt-1.5 w-full rounded-xl border border-border bg-lab-paper px-3.5 py-2 text-sm text-foreground focus:border-foreground focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-foreground">
                {t('nav.models')}
              </label>
              <select
                value={newModelId}
                onChange={(e) => setNewModelId(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-border bg-lab-paper px-3.5 py-2 text-sm text-foreground focus:border-foreground focus:outline-none"
              >
                {MODELS_CATALOG.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.index}. {lang === 'en' ? m.nameEn : m.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-foreground">
              {lang === 'en' ? 'Observations & results' : 'Nhận xét & kết quả đo'}
            </label>
            <textarea
              rows={3}
              value={newNote}
              onChange={(e) => setNewNote(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-border bg-lab-paper px-3.5 py-2 text-sm text-foreground focus:border-foreground focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreating(false)}
              className="rounded-lg border border-border px-4 py-2 text-xs font-medium text-foreground"
            >
              {lang === 'en' ? 'Cancel' : 'Huỷ'}
            </button>
            <button
              type="submit"
              className="rounded-lg bg-foreground px-4 py-2 text-xs font-medium text-background"
            >
              {lang === 'en' ? 'Save entry' : 'Lưu ghi chú'}
            </button>
          </div>
        </form>
      )}

      {entries.length === 0 ? (
        <div className="mt-10 rounded-2xl border border-dashed border-border bg-card/50 p-12 text-center">
          <p className="text-sm text-muted-foreground">{t('notebook.empty')}</p>
          <a
            href="#/sims/projectile"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/sims/projectile');
            }}
            className="mt-4 inline-flex items-center gap-2 rounded-full bg-foreground px-4 py-2 text-xs font-medium text-background"
          >
            {t('cta.lab')} →
          </a>
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          {entries.map((entry) => (
            <article
              key={entry.id}
              className="rounded-2xl border border-border bg-card p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span>{entry.modelName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular">
                      {new Date(entry.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <h2 className="mt-1 font-display text-xl font-medium text-foreground">
                    {entry.title}
                  </h2>
                </div>

                <div className="flex items-center gap-2">
                  {entry.chemSceneId ? (
                    <button
                      type="button"
                      onClick={() =>
                        onNavigate(`/chemistry?scene=${encodeURIComponent(entry.chemSceneId!)}`)
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-medium text-cyan-700 hover:bg-cyan-500/20"
                    >
                      <span>Mở 3D Studio</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onNavigate(`/sims/${entry.modelId}`)}
                      className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-secondary"
                    >
                      <span>{t('browser.open')}</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDelete(entry.id)}
                    aria-label="Delete entry"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border text-muted-foreground hover:text-lab-accel"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {entry.chemSummary && (
                <div className="mt-3 rounded-xl border border-cyan-500/30 bg-[#070B14] px-3.5 py-2.5 text-xs text-cyan-100">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-cyan-400">
                      {entry.chemFormula || '3D Scene'}
                    </span>
                    <span className="font-mono text-[10px] text-cyan-300/80">
                      Scene ID: {entry.chemSceneId}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-300">{entry.chemSummary}</p>
                </div>
              )}

              {Object.keys(entry.params).length > 0 && (
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-muted-foreground">
                  {Object.entries(entry.params).map(([k, v]) => (
                    <span key={k}>
                      {k} = {v}
                    </span>
                  ))}
                </div>
              )}

              <textarea
                rows={2}
                value={entry.note}
                onChange={(e) => handleUpdateNote(entry.id, e.target.value)}
                className="mt-3 w-full rounded-xl border border-border bg-lab-paper px-3 py-2 text-xs leading-relaxed text-foreground focus:border-foreground focus:outline-none"
              />
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
