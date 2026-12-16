import { randomUUID } from 'crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'fs';
import path from 'path';
import {
  buildP1RecordsFromAuthoringPackage,
  buildPackageFromP1Reaction,
  createBlankDraftPackage,
  seedInitialAuthoringStateFromP1,
} from '../../src/chemistry/reactionChamber/authoring/p1Adapter.ts';
import type {
  AuthoringAuditEntry,
  AuthoringDatabaseState,
  AuthoringRole,
  AuthoringValidationReport,
  ReactionAuthoringPackage,
  ReactionVersionSnapshot,
} from '../../src/chemistry/reactionChamber/authoring/types.ts';
import { validateReactionAuthoringPackage } from '../../src/chemistry/reactionChamber/authoring/validationEnginePart03.ts';
import type { ReactionChamberStore } from './reactionChamberStore.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const AUTHORING_DB_PATH = path.join(DATA_DIR, 'reaction-authoring-db.json');

function bumpMinorSemver(current: string): string {
  const clean = current.replace(/-draft$/, '');
  const parts = clean.split('.').map((n) => Number(n));
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return '1.1.0';
  }
  return `${parts[0]}.${parts[1] + 1}.0`;
}

function nextDraftSemver(current: string): string {
  if (current.endsWith('-draft')) return current;
  return `${bumpMinorSemver(current)}-draft`;
}

export class ReactionAuthoringStore {
  private state: AuthoringDatabaseState;
  private p1Store: ReactionChamberStore;

  constructor(p1Store: ReactionChamberStore, filePath = AUTHORING_DB_PATH) {
    this.p1Store = p1Store;
    this.filePath = filePath;
    this.state = this.loadOrSeed();
    this.syncMissingSeedPackages();
  }

  private filePath: string;

  private loadOrSeed(): AuthoringDatabaseState {
    try {
      if (!existsSync(DATA_DIR)) {
        mkdirSync(DATA_DIR, { recursive: true });
      }
      if (existsSync(this.filePath)) {
        const raw = readFileSync(this.filePath, 'utf8');
        const parsed = JSON.parse(raw) as Partial<AuthoringDatabaseState>;
        if (
          parsed &&
          parsed.schema_version === '3.0.0' &&
          Array.isArray(parsed.packages) &&
          Array.isArray(parsed.snapshots) &&
          Array.isArray(parsed.audit_logs)
        ) {
          return parsed as AuthoringDatabaseState;
        }
      }
    } catch {
      // fall through to clean seed
    }

    const seeded = seedInitialAuthoringStateFromP1(this.p1Store.getDatabase());
    this.persist(seeded);
    return seeded;
  }

  private syncMissingSeedPackages(): void {
    const p1Db = this.p1Store.getDatabase();
    const existingRxnIds = new Set(this.state.packages.map((p) => p.reaction_id));
    let added = 0;

    for (const rxn of p1Db.reactions) {
      if (!rxn.reaction_code.startsWith('SEED-') || existingRxnIds.has(rxn.id)) {
        continue;
      }
      const pkg = buildPackageFromP1Reaction(p1Db, rxn.id, {
        version: '1.0.0',
        workflow_status: 'PUBLISHED',
        actor: 'system-seed',
      });
      if (!pkg) continue;
      this.state.packages.push(pkg);
      this.saveSnapshot(pkg, 'system-seed', `Synced curated seed reaction ${rxn.reaction_code} v1.0.0.`);
      existingRxnIds.add(rxn.id);
      added++;
    }

    if (added > 0) {
      this.persist();
    }
  }

  private persist(target: AuthoringDatabaseState = this.state): void {
    const dir = path.dirname(this.filePath);
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }
    const tmp = `${this.filePath}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(target, null, 2), { encoding: 'utf8', mode: 0o600 });
    renameSync(tmp, this.filePath);
  }

  appendAudit(entry: Omit<AuthoringAuditEntry, 'audit_id' | 'timestamp'>): void {
    this.state.audit_logs.unshift({
      ...entry,
      audit_id: `aud_p3_${randomUUID().slice(0, 8)}`,
      timestamp: new Date().toISOString(),
    });
    if (this.state.audit_logs.length > 250) {
      this.state.audit_logs = this.state.audit_logs.slice(0, 250);
    }
    this.persist();
  }

  private saveSnapshot(pkg: ReactionAuthoringPackage, savedBy: string, note: string): void {
    this.state.snapshots.unshift({
      snapshot_id: `snap_${randomUUID().slice(0, 8)}`,
      authoring_id: pkg.authoring_id,
      reaction_id: pkg.reaction_id,
      version: pkg.version,
      workflow_status: pkg.workflow_status,
      saved_at: new Date().toISOString(),
      saved_by: savedBy,
      note,
      package_snapshot: JSON.parse(JSON.stringify(pkg)) as ReactionAuthoringPackage,
    });
    if (this.state.snapshots.length > 120) {
      this.state.snapshots = this.state.snapshots.slice(0, 120);
    }
  }

  getFullStateForRole(role: AuthoringRole): {
    packages: ReactionAuthoringPackage[];
    snapshots: ReactionVersionSnapshot[];
    audit_logs: AuthoringAuditEntry[];
  } {
    // VIEWER can only read PUBLISHED records (drafts/validation-failed/archived remain isolated)
    if (role === 'VIEWER') {
      const published = this.state.packages.filter((p) => p.workflow_status === 'PUBLISHED');
      const pubIds = new Set(published.map((p) => p.authoring_id));
      return {
        packages: published,
        snapshots: this.state.snapshots.filter(
          (s) => pubIds.has(s.authoring_id) && s.workflow_status === 'PUBLISHED'
        ),
        audit_logs: [],
      };
    }

    return {
      packages: this.state.packages,
      snapshots: this.state.snapshots,
      audit_logs: this.state.audit_logs.slice(0, 100),
    };
  }

  getPublishedPackagesMap(): Record<string, ReactionAuthoringPackage> {
    const map: Record<string, ReactionAuthoringPackage> = {};
    for (const pkg of this.state.packages) {
      if (pkg.workflow_status === 'PUBLISHED') {
        map[pkg.reaction_id] = pkg;
      }
    }
    return map;
  }

  getPublishedReactionIds(): string[] {
    return this.state.packages
      .filter((p) => p.workflow_status === 'PUBLISHED')
      .map((p) => p.reaction_id);
  }

  createDraft(params: {
    reaction_code: string;
    reaction_name: string;
    actor: string;
    role: AuthoringRole;
  }): ReactionAuthoringPackage {
    const slug = params.reaction_name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 28);
    const rxnId = `rxn_p3_${slug || 'custom'}_${randomUUID().slice(0, 5)}`;
    const draft = createBlankDraftPackage({
      reactionId: rxnId,
      reactionCode: params.reaction_code || `RXN-${Math.floor(100 + Math.random() * 900)}`,
      reactionName: params.reaction_name,
      actor: params.actor,
    });
    this.state.packages.unshift(draft);
    this.saveSnapshot(draft, params.actor, 'Created new reaction draft.');
    this.appendAudit({
      actor: params.actor,
      role: params.role,
      action: 'create_draft',
      reaction_id: draft.reaction_id,
      version: draft.version,
      outcome: 'success',
      detail: `Created new draft "${draft.info.reaction_name}" (${draft.info.reaction_code}).`,
    });
    return draft;
  }

  importFromP1Reaction(params: {
    p1ReactionId: string;
    asNewCopy?: boolean;
    actor: string;
    role: AuthoringRole;
  }): { ok: boolean; error?: string; pkg?: ReactionAuthoringPackage } {
    const p1Db = this.p1Store.getDatabase();
    const existing = this.state.packages.find(
      (p) => p.reaction_id === params.p1ReactionId && p.workflow_status !== 'PUBLISHED'
    );
    if (existing && !params.asNewCopy) {
      return { ok: true, pkg: existing };
    }

    const basePkg = buildPackageFromP1Reaction(p1Db, params.p1ReactionId, {
      version: '0.1.0-draft',
      workflow_status: 'DRAFT',
      actor: params.actor,
    });
    if (!basePkg) {
      return { ok: false, error: `Part 01 reaction "${params.p1ReactionId}" not found.` };
    }

    if (params.asNewCopy) {
      const newId = `${params.p1ReactionId}_copy_${randomUUID().slice(0, 5)}`;
      basePkg.authoring_id = `auth_${newId}`;
      basePkg.reaction_id = newId;
      basePkg.info.reaction_code = `${basePkg.info.reaction_code}-COPY`;
      basePkg.info.reaction_name = `${basePkg.info.reaction_name} (Copy)`;
      basePkg.participants = basePkg.participants.map((p, idx) => ({
        ...p,
        participant_id: `part_${newId}_${idx}`,
      }));
    } else {
      basePkg.authoring_id = `auth_draft_${params.p1ReactionId}_${randomUUID().slice(0, 4)}`;
      basePkg.parent_version = '1.0.0';
      basePkg.version = '1.1.0-draft';
    }

    this.state.packages.unshift(basePkg);
    this.saveSnapshot(
      basePkg,
      params.actor,
      params.asNewCopy
        ? `Duplicated from ${params.p1ReactionId}.`
        : `Imported/cloned from Part 01 record ${params.p1ReactionId}.`
    );
    this.appendAudit({
      actor: params.actor,
      role: params.role,
      action: params.asNewCopy ? 'clone_draft' : 'import_record',
      reaction_id: basePkg.reaction_id,
      version: basePkg.version,
      outcome: 'success',
      detail: `Created editable draft "${basePkg.info.reaction_name}" (${basePkg.version}).`,
    });
    return { ok: true, pkg: basePkg };
  }

  clonePackageToDraft(params: {
    authoringId: string;
    asNewReaction?: boolean;
    actor: string;
    role: AuthoringRole;
  }): { ok: boolean; error?: string; pkg?: ReactionAuthoringPackage } {
    const source = this.state.packages.find((p) => p.authoring_id === params.authoringId);
    if (!source) {
      return { ok: false, error: `Authoring package "${params.authoringId}" not found.` };
    }

    const cloned = JSON.parse(JSON.stringify(source)) as ReactionAuthoringPackage;
    const now = new Date().toISOString();

    if (params.asNewReaction) {
      const newRxnId = `rxn_dup_${randomUUID().slice(0, 6)}`;
      cloned.authoring_id = `auth_${newRxnId}`;
      cloned.reaction_id = newRxnId;
      cloned.version = '0.1.0-draft';
      cloned.parent_version = null;
      cloned.info.reaction_code = `${source.info.reaction_code}-DUP`;
      cloned.info.reaction_name = `${source.info.reaction_name} (Duplicate)`;
      cloned.participants = cloned.participants.map((p, idx) => ({
        ...p,
        participant_id: `part_${newRxnId}_${idx}`,
      }));
    } else {
      // Editing a published reaction creates a separate draft version without altering live v1.0.0
      const existingDraft = this.state.packages.find(
        (p) =>
          p.reaction_id === source.reaction_id &&
          p.authoring_id !== source.authoring_id &&
          p.workflow_status !== 'PUBLISHED' &&
          p.workflow_status !== 'ARCHIVED'
      );
      if (existingDraft) {
        return { ok: true, pkg: existingDraft };
      }
      cloned.authoring_id = `auth_draft_${source.reaction_id}_${randomUUID().slice(0, 4)}`;
      cloned.parent_version = source.version;
      cloned.version = nextDraftSemver(source.version);
    }

    cloned.workflow_status = 'DRAFT';
    cloned.published_at = null;
    cloned.archived_at = null;
    cloned.reviewed_by = null;
    cloned.reviewed_at = null;
    cloned.review_notes = null;
    cloned.created_by = params.actor;
    cloned.created_at = now;
    cloned.updated_by = params.actor;
    cloned.updated_at = now;

    this.state.packages.unshift(cloned);
    this.saveSnapshot(
      cloned,
      params.actor,
      `Cloned ${source.info.reaction_code} v${source.version} to draft ${cloned.version}.`
    );
    this.appendAudit({
      actor: params.actor,
      role: params.role,
      action: 'clone_draft',
      reaction_id: cloned.reaction_id,
      version: cloned.version,
      outcome: 'success',
      detail: `Cloned ${source.reaction_id} (${source.version}) -> ${cloned.authoring_id} (${cloned.version}).`,
    });
    return { ok: true, pkg: cloned };
  }

  updateDraft(params: {
    authoringId: string;
    patch: Partial<ReactionAuthoringPackage>;
    actor: string;
    role: AuthoringRole;
  }): { ok: boolean; error?: string; pkg?: ReactionAuthoringPackage } {
    const idx = this.state.packages.findIndex((p) => p.authoring_id === params.authoringId);
    if (idx < 0) return { ok: false, error: 'Authoring record not found.' };

    const current = this.state.packages[idx];
    if (current.workflow_status === 'PUBLISHED' || current.workflow_status === 'ARCHIVED') {
      return {
        ok: false,
        error: `Published or archived version ${current.version} is immutable. Clone it into a new draft version to edit.`,
      };
    }

    const updated: ReactionAuthoringPackage = {
      ...current,
      ...params.patch,
      authoring_id: current.authoring_id,
      reaction_id: current.reaction_id,
      schema_version: '3.0.0',
      version: current.version,
      // Any edit moves record back into DRAFT so validation & review must be re-run
      workflow_status: 'DRAFT',
      updated_by: params.actor,
      updated_at: new Date().toISOString(),
    };

    // Quick validation check against P1 so live validation badge reflects edits
    const report = validateReactionAuthoringPackage(updated, this.p1Store.getDatabase());
    updated.last_validation = report;

    this.state.packages[idx] = updated;
    this.appendAudit({
      actor: params.actor,
      role: params.role,
      action: 'update_draft',
      reaction_id: updated.reaction_id,
      version: updated.version,
      outcome: 'success',
      detail: `Updated draft ${updated.info.reaction_code} (${updated.version}).`,
    });
    return { ok: true, pkg: updated };
  }

  runValidation(params: {
    authoringId: string;
    actor: string;
    role: AuthoringRole;
  }): { ok: boolean; error?: string; pkg?: ReactionAuthoringPackage; report?: AuthoringValidationReport } {
    const idx = this.state.packages.findIndex((p) => p.authoring_id === params.authoringId);
    if (idx < 0) return { ok: false, error: 'Authoring record not found.' };

    const pkg = this.state.packages[idx];
    const report = validateReactionAuthoringPackage(pkg, this.p1Store.getDatabase());
    pkg.last_validation = report;
    pkg.updated_by = params.actor;
    pkg.updated_at = new Date().toISOString();

    if (pkg.workflow_status !== 'PUBLISHED' && pkg.workflow_status !== 'ARCHIVED') {
      pkg.workflow_status = report.overall_status === 'FAILED' ? 'VALIDATION_FAILED' : 'DRAFT';
    }

    this.state.packages[idx] = pkg;
    this.appendAudit({
      actor: params.actor,
      role: params.role,
      action: 'validate_record',
      reaction_id: pkg.reaction_id,
      version: pkg.version,
      outcome: report.overall_status === 'FAILED' ? 'failed' : 'success',
      detail: `6-Pillar validation result: ${report.overall_status} (${report.pillars.filter((pl) => pl.passed).length}/6 pillars passed).`,
    });
    return { ok: true, pkg, report };
  }

  submitForReview(params: {
    authoringId: string;
    actor: string;
    role: AuthoringRole;
  }): { ok: boolean; error?: string; pkg?: ReactionAuthoringPackage } {
    const idx = this.state.packages.findIndex((p) => p.authoring_id === params.authoringId);
    if (idx < 0) return { ok: false, error: 'Authoring record not found.' };

    const pkg = this.state.packages[idx];
    if (pkg.workflow_status === 'PUBLISHED' || pkg.workflow_status === 'ARCHIVED') {
      return { ok: false, error: 'Only editable drafts can be submitted for review.' };
    }

    pkg.workflow_status = 'IN_VALIDATION';
    const report = validateReactionAuthoringPackage(pkg, this.p1Store.getDatabase());
    pkg.last_validation = report;

    if (report.overall_status === 'FAILED') {
      pkg.workflow_status = 'VALIDATION_FAILED';
      this.state.packages[idx] = pkg;
      this.appendAudit({
        actor: params.actor,
        role: params.role,
        action: 'submit_review',
        reaction_id: pkg.reaction_id,
        version: pkg.version,
        outcome: 'failed',
        detail: 'Submission blocked: unresolved scientific validation errors.',
      });
      return {
        ok: false,
        error: 'Validation failed. Fix unresolved scientific issues before submitting for review.',
        pkg,
      };
    }

    pkg.workflow_status = 'PENDING_REVIEW';
    pkg.updated_by = params.actor;
    pkg.updated_at = new Date().toISOString();
    this.state.packages[idx] = pkg;
    this.saveSnapshot(pkg, params.actor, 'Submitted for scientific peer review.');
    this.appendAudit({
      actor: params.actor,
      role: params.role,
      action: 'submit_review',
      reaction_id: pkg.reaction_id,
      version: pkg.version,
      outcome: 'success',
      detail: `Submitted ${pkg.info.reaction_code} (${pkg.version}) to PENDING_REVIEW.`,
    });
    return { ok: true, pkg };
  }

  reviewRecord(params: {
    authoringId: string;
    decision: 'approve' | 'reject';
    notes: string;
    actor: string;
    role: AuthoringRole;
  }): { ok: boolean; error?: string; pkg?: ReactionAuthoringPackage } {
    const idx = this.state.packages.findIndex((p) => p.authoring_id === params.authoringId);
    if (idx < 0) return { ok: false, error: 'Authoring record not found.' };

    const pkg = this.state.packages[idx];
    if (pkg.workflow_status !== 'PENDING_REVIEW' && pkg.workflow_status !== 'DRAFT') {
      return {
        ok: false,
        error: `Record in status "${pkg.workflow_status}" cannot be reviewed.`,
      };
    }

    const report = validateReactionAuthoringPackage(pkg, this.p1Store.getDatabase());
    pkg.last_validation = report;

    if (params.decision === 'approve' && report.overall_status === 'FAILED') {
      pkg.workflow_status = 'VALIDATION_FAILED';
      this.state.packages[idx] = pkg;
      return {
        ok: false,
        error: 'Cannot approve record with failed scientific validation checks.',
        pkg,
      };
    }

    const now = new Date().toISOString();
    pkg.reviewed_by = params.actor;
    pkg.reviewed_at = now;
    pkg.review_notes = params.notes || (params.decision === 'approve' ? 'Scientifically approved.' : 'Returned to draft for revisions.');
    pkg.workflow_status = params.decision === 'approve' ? 'APPROVED' : 'DRAFT';
    pkg.updated_by = params.actor;
    pkg.updated_at = now;

    this.state.packages[idx] = pkg;
    this.saveSnapshot(
      pkg,
      params.actor,
      `Reviewer decision: ${params.decision.toUpperCase()} — ${pkg.review_notes}`
    );
    this.appendAudit({
      actor: params.actor,
      role: params.role,
      action: params.decision === 'approve' ? 'approve_record' : 'reject_record',
      reaction_id: pkg.reaction_id,
      version: pkg.version,
      outcome: 'success',
      detail: `${params.decision === 'approve' ? 'Approved' : 'Rejected'} ${pkg.info.reaction_code} (${pkg.version}).`,
    });
    return { ok: true, pkg };
  }

  publishRecord(params: {
    authoringId: string;
    actor: string;
    role: AuthoringRole;
  }): { ok: boolean; error?: string; pkg?: ReactionAuthoringPackage } {
    const idx = this.state.packages.findIndex((p) => p.authoring_id === params.authoringId);
    if (idx < 0) return { ok: false, error: 'Authoring record not found.' };

    const pkg = this.state.packages[idx];
    if (pkg.workflow_status !== 'APPROVED') {
      return {
        ok: false,
        error: `Only APPROVED records can be published (current status: ${pkg.workflow_status}).`,
      };
    }

    const report = validateReactionAuthoringPackage(pkg, this.p1Store.getDatabase());
    pkg.last_validation = report;
    if (report.overall_status === 'FAILED') {
      pkg.workflow_status = 'VALIDATION_FAILED';
      this.state.packages[idx] = pkg;
      return { ok: false, error: 'Publication aborted due to failed validation.', pkg };
    }

    const now = new Date().toISOString();
    // Archive any previously PUBLISHED version of the same reaction_id to preserve immutable history
    for (const other of this.state.packages) {
      if (
        other.reaction_id === pkg.reaction_id &&
        other.authoring_id !== pkg.authoring_id &&
        other.workflow_status === 'PUBLISHED'
      ) {
        other.workflow_status = 'ARCHIVED';
        other.archived_at = now;
      }
    }

    const isInitialDraft = pkg.version === '0.1.0-draft' || pkg.version === '0.1.0';
    const finalVersion = isInitialDraft
      ? '1.0.0'
      : pkg.version.endsWith('-draft')
        ? pkg.version.replace(/-draft$/, '')
        : pkg.version;

    pkg.version = finalVersion;
    pkg.workflow_status = 'PUBLISHED';
    pkg.published_at = now;
    pkg.updated_by = params.actor;
    pkg.updated_at = now;

    this.state.packages[idx] = pkg;
    this.saveSnapshot(pkg, params.actor, `Published release v${pkg.version} to ChemLab P1/P2.`);

    // Sync seamlessly into Part 01 store so Part 02 immediately runs this published reaction
    const p1Records = buildP1RecordsFromAuthoringPackage(pkg);
    this.p1Store.syncPublishedAuthoringRecords(p1Records);

    this.appendAudit({
      actor: params.actor,
      role: params.role,
      action: 'publish_record',
      reaction_id: pkg.reaction_id,
      version: pkg.version,
      outcome: 'success',
      detail: `Published ${pkg.info.reaction_code} v${pkg.version} and synchronized P1/P2 registry.`,
    });
    return { ok: true, pkg };
  }

  archiveRecord(params: {
    authoringId: string;
    actor: string;
    role: AuthoringRole;
  }): { ok: boolean; error?: string; pkg?: ReactionAuthoringPackage } {
    const idx = this.state.packages.findIndex((p) => p.authoring_id === params.authoringId);
    if (idx < 0) return { ok: false, error: 'Authoring record not found.' };

    const pkg = this.state.packages[idx];
    const now = new Date().toISOString();
    pkg.workflow_status = 'ARCHIVED';
    pkg.archived_at = now;
    pkg.updated_by = params.actor;
    pkg.updated_at = now;
    this.state.packages[idx] = pkg;
    this.saveSnapshot(pkg, params.actor, `Archived version ${pkg.version}.`);
    this.appendAudit({
      actor: params.actor,
      role: params.role,
      action: 'archive_record',
      reaction_id: pkg.reaction_id,
      version: pkg.version,
      outcome: 'success',
      detail: `Archived ${pkg.info.reaction_code} (${pkg.version}).`,
    });
    return { ok: true, pkg };
  }

  restoreSnapshotAsDraft(params: {
    snapshotId: string;
    actor: string;
    role: AuthoringRole;
  }): { ok: boolean; error?: string; pkg?: ReactionAuthoringPackage } {
    const snap = this.state.snapshots.find((s) => s.snapshot_id === params.snapshotId);
    if (!snap) return { ok: false, error: 'Version snapshot not found.' };

    const restored = JSON.parse(JSON.stringify(snap.package_snapshot)) as ReactionAuthoringPackage;
    const now = new Date().toISOString();
    restored.authoring_id = `auth_restore_${restored.reaction_id}_${randomUUID().slice(0, 4)}`;
    restored.parent_version = snap.version;
    restored.version = `${bumpMinorSemver(snap.version)}-draft`;
    restored.workflow_status = 'DRAFT';
    restored.published_at = null;
    restored.archived_at = null;
    restored.reviewed_by = null;
    restored.reviewed_at = null;
    restored.review_notes = `Restored as draft from snapshot v${snap.version} (${snap.saved_at}).`;
    restored.updated_by = params.actor;
    restored.updated_at = now;

    this.state.packages.unshift(restored);
    this.saveSnapshot(restored, params.actor, `Restored draft from snapshot v${snap.version}.`);
    this.appendAudit({
      actor: params.actor,
      role: params.role,
      action: 'restore_version',
      reaction_id: restored.reaction_id,
      version: restored.version,
      outcome: 'success',
      detail: `Restored ${restored.info.reaction_code} v${snap.version} into draft ${restored.version}.`,
    });
    return { ok: true, pkg: restored };
  }
}
