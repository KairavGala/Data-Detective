import { useMemo, useState } from 'react';
import {
  Archive,
  ArrowUpRight,
  CheckCircle2,
  FileText,
  FolderOpen,
  History,
  Pin,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { PageContainer } from '@/components/layout/PageContainer';
import { WorkspaceHeader } from '@/components/layout/WorkspaceHeader';
import { StatusIndicator } from '@/components/ui/StatusIndicator';
import { readAgencyPreferences } from '@/config/agencySettings';
import { useDataset } from '@/context/DatasetContext';
import { useInvestigation } from '@/context/InvestigationContext';
import {
  DEFAULT_CASE_FILTER_OPTIONS,
  filterAndSortCases,
  type CaseFilterOptions,
} from '@/engine/cases';
import {
  CASE_PRIORITY_META,
  CASE_PRIORITY_ORDER,
  CASE_STATUS_META,
  CASE_STATUS_ORDER,
  formatCaseTimestamp,
  NOTE_TYPE_META,
} from '@/features/investigation/caseLabels';
import type {
  InvestigationCase,
  InvestigationCasePriority,
  InvestigationCaseStatus,
} from '@/types';
import { cn, formatCount } from '@/utils';

/**
 * Agency-level Case Registry (`/cases`, SEC-08).
 * Unites all active, resolved, archived, and historical-dataset investigation cases
 * with live search, status/priority filtering, inline triage/editing, and direct
 * navigation into the Investigation Room / Evidence Wall, AI Assistant, and Report Studio.
 */
export function CaseRegistryPage() {
  const navigate = useNavigate();
  const { activeDataset, datasetProfile } = useDataset();
  const {
    allCases,
    currentDatasetCases,
    previousDatasetCases,
    createCase,
    updateCase,
    setCaseStatus,
    setCasePriority,
    archiveCaseById,
    reopenCaseById,
  } = useInvestigation();

  const agencyPrefs = useMemo(() => readAgencyPreferences(), []);

  const [filters, setFilters] = useState<CaseFilterOptions>(
    DEFAULT_CASE_FILTER_OPTIONS,
  );
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(
    () => allCases[0]?.id ?? null,
  );

  // Create Case form state
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newPriority, setNewPriority] = useState<InvestigationCasePriority>(
    agencyPrefs.defaultCasePriority,
  );
  const [createError, setCreateError] = useState<string | null>(null);

  // Edit details state
  const [editConclusion, setEditConclusion] = useState<string>('');
  const [conclusionSavedId, setConclusionSavedId] = useState<string | null>(
    null,
  );

  const hasActiveDataset = Boolean(activeDataset && datasetProfile);

  const visibleCases = useMemo(
    () => filterAndSortCases(allCases, filters),
    [allCases, filters],
  );

  const selectedCase = useMemo<InvestigationCase | null>(() => {
    if (visibleCases.length === 0) return null;
    if (selectedCaseId) {
      const exact = visibleCases.find((c) => c.id === selectedCaseId);
      if (exact) return exact;
    }
    return visibleCases[0] ?? null;
  }, [selectedCaseId, visibleCases]);

  const metrics = useMemo(() => {
    let active = 0;
    let resolved = 0;
    let archived = 0;
    let critical = 0;
    for (const c of allCases) {
      if (c.archived) archived += 1;
      else active += 1;
      if (c.status === 'resolved') resolved += 1;
      if (c.priority === 'critical' && !c.archived) critical += 1;
    }
    return {
      total: allCases.length,
      active,
      resolved,
      archived,
      critical,
    };
  }, [allCases]);

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasActiveDataset) return;
    const trimmed = newTitle.trim();
    if (!trimmed) {
      setCreateError('Enter a concise investigation case title.');
      return;
    }
    const result = createCase({
      title: trimmed,
      description: newDescription.trim(),
      priority: newPriority,
    });
    if (!result) return;
    if (!result.created) {
      setCreateError(
        result.duplicateReason ?? 'A matching case already exists.',
      );
      return;
    }
    setCreateError(null);
    setNewTitle('');
    setNewDescription('');
    setShowCreateForm(false);
    setSelectedCaseId(result.caseItem.id);
  };

  const handleSelectCase = (caseItem: InvestigationCase) => {
    setSelectedCaseId(caseItem.id);
    setEditConclusion(caseItem.conclusion);
    setConclusionSavedId(null);
  };

  const isSelectedCurrentDataset = Boolean(
    selectedCase &&
      activeDataset &&
      selectedCase.datasetId === activeDataset.id,
  );

  return (
    <PageContainer width="wide">
      <div
        className="dd-anim-file-enter space-y-6"
        data-testid="case-registry-workspace"
      >
        <WorkspaceHeader
          code="SEC-08"
          sectionLabel="Case Management"
          title="Case Registry"
          status={
            <StatusIndicator
              tone={
                metrics.critical > 0
                  ? 'anomaly'
                  : metrics.active > 0
                    ? 'analytical'
                    : 'neutral'
              }
              label={`${formatCount(metrics.active)} Active · ${formatCount(metrics.archived)} Archived`}
            />
          }
          description={`Session-scoped agency docket tracking investigation cases across active and prior datasets (${agencyPrefs.agencyName}).`}
          navigationLinks={[
            {
              label: 'Investigation Center',
              to: '/investigation',
              testId: 'registry-nav-investigation',
            },
            {
              label: 'Agency Settings',
              to: '/settings',
              testId: 'registry-nav-settings',
            },
          ]}
          actions={
            <button
              type="button"
              data-testid="registry-new-case-btn"
              disabled={!hasActiveDataset}
              onClick={() => setShowCreateForm((v) => !v)}
              className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[var(--dd-radius-sm)] border border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan)] px-3.5 py-2 font-mono text-[0.75rem] font-semibold text-[var(--dd-text-inverse)] transition-colors hover:bg-[var(--dd-accent-cyan-hover)] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>New Investigation Case</span>
            </button>
          }
        />

        {/* Telemetry Summary Strip */}
        <section
          aria-label="Case registry summary telemetry"
          className="grid grid-cols-2 gap-3 sm:grid-cols-4"
        >
          <div className="dd-surface-primary p-4">
            <div className="font-mono text-[0.65rem] uppercase tracking-[0.08em] text-[var(--dd-text-muted)]">
              Total Cases
            </div>
            <div className="mt-1 font-mono text-[1.375rem] font-semibold text-[var(--dd-text-primary)] dd-tabular">
              {formatCount(metrics.total)}
            </div>
            <div className="mt-0.5 text-[0.75rem] text-[var(--dd-text-secondary)]">
              {formatCount(currentDatasetCases.length)} current ·{' '}
              {formatCount(previousDatasetCases.length)} archived dataset
            </div>
          </div>

          <div className="dd-surface-primary p-4">
            <div className="font-mono text-[0.65rem] uppercase tracking-[0.08em] text-[var(--dd-text-muted)]">
              Active Dockets
            </div>
            <div className="mt-1 font-mono text-[1.375rem] font-semibold text-[var(--dd-accent-cyan)] dd-tabular">
              {formatCount(metrics.active)}
            </div>
            <div className="mt-0.5 text-[0.75rem] text-[var(--dd-text-secondary)]">
              In-memory session state
            </div>
          </div>

          <div className="dd-surface-primary p-4">
            <div className="font-mono text-[0.65rem] uppercase tracking-[0.08em] text-[var(--dd-text-muted)]">
              Critical Priority
            </div>
            <div
              className={cn(
                'mt-1 font-mono text-[1.375rem] font-semibold dd-tabular',
                metrics.critical > 0
                  ? 'text-[var(--dd-status-anomaly)]'
                  : 'text-[var(--dd-text-primary)]',
              )}
            >
              {formatCount(metrics.critical)}
            </div>
            <div className="mt-0.5 text-[0.75rem] text-[var(--dd-text-secondary)]">
              Default new priority: {agencyPrefs.defaultCasePriority}
            </div>
          </div>

          <div className="dd-surface-primary p-4">
            <div className="font-mono text-[0.65rem] uppercase tracking-[0.08em] text-[var(--dd-text-muted)]">
              Resolved / Archived
            </div>
            <div className="mt-1 font-mono text-[1.375rem] font-semibold text-[var(--dd-status-verified)] dd-tabular">
              {formatCount(metrics.resolved)} / {formatCount(metrics.archived)}
            </div>
            <div className="mt-0.5 text-[0.75rem] text-[var(--dd-text-secondary)]">
              Closed findings &amp; dossiers
            </div>
          </div>
        </section>

        {/* Inline Create Case Form */}
        {showCreateForm && (
          <form
            onSubmit={handleCreateSubmit}
            data-testid="registry-create-case-form"
            className="dd-surface-primary overflow-hidden border-[var(--dd-accent-cyan-border)]"
          >
            <div className="border-b border-[var(--dd-border-subtle)] bg-[var(--dd-surface-recessed)]/60 px-5 py-3">
              <h2 className="font-mono text-[0.75rem] font-semibold uppercase tracking-[0.08em] text-[var(--dd-accent-cyan)]">
                Open New Case for {activeDataset?.fileName ?? 'Active Dataset'}
              </h2>
            </div>
            <div className="grid gap-4 p-5 md:grid-cols-3">
              <div className="space-y-1.5 md:col-span-2">
                <label
                  htmlFor="registry-new-title"
                  className="font-mono text-[0.6875rem] uppercase tracking-[0.06em] text-[var(--dd-text-muted)]"
                >
                  Case Title
                </label>
                <input
                  id="registry-new-title"
                  type="text"
                  maxLength={140}
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g., Q4 Regional Billing Anomaly Review"
                  className="w-full rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-3 py-2 text-[0.84375rem] text-[var(--dd-text-primary)] outline-none focus:border-[var(--dd-accent-cyan-border)]"
                />
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="registry-new-priority"
                  className="font-mono text-[0.6875rem] uppercase tracking-[0.06em] text-[var(--dd-text-muted)]"
                >
                  Priority
                </label>
                <select
                  id="registry-new-priority"
                  value={newPriority}
                  onChange={(e) =>
                    setNewPriority(e.target.value as InvestigationCasePriority)
                  }
                  className="w-full rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-3 py-2 font-mono text-[0.8125rem] text-[var(--dd-text-primary)] outline-none focus:border-[var(--dd-accent-cyan-border)]"
                >
                  {CASE_PRIORITY_ORDER.map((p) => (
                    <option key={p} value={p}>
                      {CASE_PRIORITY_META[p].label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5 md:col-span-3">
                <label
                  htmlFor="registry-new-desc"
                  className="font-mono text-[0.6875rem] uppercase tracking-[0.06em] text-[var(--dd-text-muted)]"
                >
                  Investigative Mandate / Description
                </label>
                <textarea
                  id="registry-new-desc"
                  rows={2}
                  maxLength={1000}
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="Scope, suspected anomalies, and verification objectives…"
                  className="w-full resize-y rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-3 py-2 text-[0.8125rem] text-[var(--dd-text-primary)] outline-none focus:border-[var(--dd-accent-cyan-border)]"
                />
              </div>
              {createError && (
                <p className="text-[0.8125rem] text-[var(--dd-status-anomaly)] md:col-span-3">
                  {createError}
                </p>
              )}
              <div className="flex justify-end gap-2 md:col-span-3">
                <button
                  type="button"
                  onClick={() => setShowCreateForm(false)}
                  className="cursor-pointer rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-3.5 py-1.5 font-mono text-[0.75rem] text-[var(--dd-text-secondary)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid="registry-submit-case-btn"
                  className="cursor-pointer rounded-[var(--dd-radius-sm)] border border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan)] px-4 py-1.5 font-mono text-[0.75rem] font-semibold text-[var(--dd-text-inverse)]"
                >
                  Create Case
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Search & Filter Toolbar */}
        <section className="dd-surface-primary flex flex-wrap items-center gap-3 p-4">
          <div className="relative min-w-[220px] flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--dd-text-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search cases"
              value={filters.searchQuery}
              onChange={(e) =>
                setFilters((prev) => ({
                  ...prev,
                  searchQuery: e.target.value,
                }))
              }
              placeholder="Search by ID, case title, dataset, or description…"
              className="w-full rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] py-1.5 pl-9 pr-3 text-[0.8125rem] text-[var(--dd-text-primary)] placeholder:text-[var(--dd-text-muted)] outline-none focus:border-[var(--dd-accent-cyan-border)]"
            />
          </div>

          <select
            aria-label="Filter by case status"
            value={filters.statusFilter}
            onChange={(e) =>
              setFilters((prev) => ({
                ...prev,
                statusFilter: e.target.value as InvestigationCaseStatus | 'all',
              }))
            }
            className="rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-2.5 py-1.5 font-mono text-[0.75rem] text-[var(--dd-text-primary)]"
          >
            <option value="all">All Statuses</option>
            {CASE_STATUS_ORDER.map((st) => (
              <option key={st} value={st}>
                {CASE_STATUS_META[st].label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by case priority"
            value={filters.priorityFilter}
            onChange={(e) =>
              setFilters((prev) => ({
                ...prev,
                priorityFilter: e.target.value as
                  | InvestigationCasePriority
                  | 'all',
              }))
            }
            className="rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-2.5 py-1.5 font-mono text-[0.75rem] text-[var(--dd-text-primary)]"
          >
            <option value="all">All Priorities</option>
            {CASE_PRIORITY_ORDER.map((pr) => (
              <option key={pr} value={pr}>
                {CASE_PRIORITY_META[pr].label}
              </option>
            ))}
          </select>

          <label className="inline-flex cursor-pointer items-center gap-1.5 font-mono text-[0.75rem] text-[var(--dd-text-secondary)]">
            <input
              type="checkbox"
              checked={filters.showArchived}
              onChange={(e) =>
                setFilters((prev) => ({
                  ...prev,
                  showArchived: e.target.checked,
                }))
              }
              className="h-3.5 w-3.5 accent-[var(--dd-accent-cyan)]"
            />
            <span>Archived Only</span>
          </label>
        </section>

        {/* Empty State or Master-Detail Registry Split */}
        {allCases.length === 0 ? (
          <section
            data-testid="case-registry-empty-state"
            className="dd-surface-primary space-y-4 p-8 text-center"
          >
            <FolderOpen
              className="mx-auto h-8 w-8 text-[var(--dd-text-muted)]"
              aria-hidden="true"
            />
            <div className="space-y-1.5">
              <h2 className="text-[1.0625rem] font-semibold text-[var(--dd-text-primary)]">
                No Investigation Cases Recorded in Current Session
              </h2>
              <p className="mx-auto max-w-xl text-[0.84375rem] text-[var(--dd-text-secondary)]">
                {hasActiveDataset
                  ? `Active dataset ${activeDataset!.fileName} is ready. Open a new investigation case above or escalate any finding from Investigation Center.`
                  : 'Import a CSV or Excel dataset on Overview first, then open structured investigation cases and pin forensic evidence.'}
              </p>
            </div>
            <div className="flex justify-center gap-3 pt-2">
              {hasActiveDataset ? (
                <button
                  type="button"
                  onClick={() => setShowCreateForm(true)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--dd-radius-sm)] border border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan)] px-4 py-2 font-mono text-[0.78125rem] font-semibold text-[var(--dd-text-inverse)]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Create First Case</span>
                </button>
              ) : (
                <Link
                  to="/"
                  className="inline-flex items-center gap-1.5 rounded-[var(--dd-radius-sm)] border border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan)] px-4 py-2 font-mono text-[0.78125rem] font-semibold text-[var(--dd-text-inverse)]"
                >
                  <span>Go to Overview Intake</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              )}
            </div>
          </section>
        ) : (
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Case Roster List */}
            <div className="space-y-2 lg:col-span-7">
              {visibleCases.length === 0 ? (
                <div className="dd-surface-primary p-6 text-center text-[0.84375rem] text-[var(--dd-text-muted)]">
                  No cases match the active search or filter criteria.
                </div>
              ) : (
                visibleCases.map((c) => {
                  const isSelected = selectedCase?.id === c.id;
                  const isCurrentDs =
                    activeDataset && c.datasetId === activeDataset.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      data-testid={`registry-case-row-${c.id}`}
                      onClick={() => handleSelectCase(c)}
                      className={cn(
                        'dd-surface-primary w-full cursor-pointer p-4 text-left transition-colors',
                        isSelected
                          ? 'border-[var(--dd-accent-cyan-border)] bg-[var(--dd-surface-elevated)]/80'
                          : 'hover:border-[var(--dd-border-strong)]',
                      )}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[0.6875rem] font-semibold text-[var(--dd-accent-cyan)]">
                            {c.id}
                          </span>
                          <span className="text-[0.9375rem] font-semibold text-[var(--dd-text-primary)]">
                            {c.title}
                          </span>
                        </div>
                        <StatusIndicator
                          tone={
                            c.status === 'resolved'
                              ? 'verified'
                              : c.priority === 'critical'
                                ? 'anomaly'
                                : 'analytical'
                          }
                          label={`${CASE_STATUS_META[c.status].label} · ${CASE_PRIORITY_META[c.priority].label}`}
                        />
                      </div>

                      {c.description && (
                        <p className="mt-1.5 line-clamp-2 text-[0.8125rem] text-[var(--dd-text-secondary)]">
                          {c.description}
                        </p>
                      )}

                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[0.6875rem] text-[var(--dd-text-muted)] dd-tabular">
                        <span>
                          Dataset: {c.datasetFileName}
                          {!isCurrentDs && ' (Historical Snapshot)'}
                        </span>
                        <span>
                          {formatCount(c.findingIds.length)} findings ·{' '}
                          {formatCount(c.evidence.length)} evidence ·{' '}
                          {formatCount(c.notes.length)} notes · Updated{' '}
                          {formatCaseTimestamp(c.updatedAt)}
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Selected Case Inspector & Deep Links */}
            <aside className="lg:col-span-5">
              {selectedCase ? (
                <div
                  data-testid="registry-case-inspector"
                  className="dd-surface-primary sticky top-6 overflow-hidden"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--dd-border-subtle)] bg-[var(--dd-surface-recessed)]/60 px-5 py-3.5">
                    <div>
                      <div className="font-mono text-[0.65rem] uppercase tracking-[0.08em] text-[var(--dd-accent-cyan)]">
                        {selectedCase.id} · {selectedCase.datasetFileName}
                      </div>
                      <h2 className="text-[1rem] font-semibold text-[var(--dd-text-primary)]">
                        {selectedCase.title}
                      </h2>
                    </div>

                    {selectedCase.archived ? (
                      <button
                        type="button"
                        onClick={() => reopenCaseById(selectedCase.id)}
                        className="inline-flex min-h-[36px] sm:min-h-0 cursor-pointer items-center gap-1 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-3 py-1.5 sm:px-2.5 sm:py-1 font-mono text-[0.71875rem] text-[var(--dd-text-primary)]"
                      >
                        <RotateCcw className="h-3 w-3" aria-hidden="true" />
                        <span>Reopen</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => archiveCaseById(selectedCase.id)}
                        className="inline-flex min-h-[36px] sm:min-h-0 cursor-pointer items-center gap-1 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-3 py-1.5 sm:px-2.5 sm:py-1 font-mono text-[0.71875rem] text-[var(--dd-text-secondary)] hover:text-[var(--dd-text-primary)]"
                      >
                        <Archive className="h-3 w-3" aria-hidden="true" />
                        <span>Archive</span>
                      </button>
                    )}
                  </div>

                  <div className="space-y-4 p-5">
                    {/* Inline Status & Priority Editors */}
                    <div className="grid grid-cols-2 gap-3">
                      <label className="space-y-1">
                        <span className="font-mono text-[0.65rem] uppercase tracking-[0.06em] text-[var(--dd-text-muted)]">
                          Case Status
                        </span>
                        <select
                          data-testid="registry-inspector-status"
                          value={selectedCase.status}
                          onChange={(e) =>
                            setCaseStatus(
                              selectedCase.id,
                              e.target.value as InvestigationCaseStatus,
                            )
                          }
                          className="w-full rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-2.5 py-1.5 font-mono text-[0.75rem] text-[var(--dd-text-primary)]"
                        >
                          {CASE_STATUS_ORDER.map((st) => (
                            <option key={st} value={st}>
                              {CASE_STATUS_META[st].label}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="space-y-1">
                        <span className="font-mono text-[0.65rem] uppercase tracking-[0.06em] text-[var(--dd-text-muted)]">
                          Priority
                        </span>
                        <select
                          data-testid="registry-inspector-priority"
                          value={selectedCase.priority}
                          onChange={(e) =>
                            setCasePriority(
                              selectedCase.id,
                              e.target.value as InvestigationCasePriority,
                            )
                          }
                          className="w-full rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-2.5 py-1.5 font-mono text-[0.75rem] text-[var(--dd-text-primary)]"
                        >
                          {CASE_PRIORITY_ORDER.map((pr) => (
                            <option key={pr} value={pr}>
                              {CASE_PRIORITY_META[pr].label}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>

                    {/* Case Conclusion Editor */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label
                          htmlFor="registry-inspector-conclusion"
                          className="font-mono text-[0.65rem] uppercase tracking-[0.06em] text-[var(--dd-text-muted)]"
                        >
                          Investigator Conclusion
                        </label>
                        {conclusionSavedId === selectedCase.id && (
                          <span className="inline-flex items-center gap-1 font-mono text-[0.65rem] text-[var(--dd-status-verified)]">
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                            Saved
                          </span>
                        )}
                      </div>
                      <textarea
                        id="registry-inspector-conclusion"
                        rows={2}
                        maxLength={1500}
                        value={
                          editConclusion ||
                          (conclusionSavedId === null
                            ? selectedCase.conclusion
                            : '')
                        }
                        onChange={(e) => setEditConclusion(e.target.value)}
                        onBlur={() => {
                          if (
                            editConclusion.trim() !== selectedCase.conclusion
                          ) {
                            updateCase(selectedCase.id, {
                              conclusion: editConclusion,
                            });
                            setConclusionSavedId(selectedCase.id);
                          }
                        }}
                        placeholder="Record formal case determination grounded in verified evidence…"
                        className="w-full resize-y rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-2.5 py-1.5 text-[0.8125rem] text-[var(--dd-text-primary)] outline-none focus:border-[var(--dd-accent-cyan-border)]"
                      />
                    </div>

                    {/* Pinned Evidence Summary */}
                    <div className="space-y-1.5 border-t border-[var(--dd-border-subtle)] pt-3">
                      <div className="flex items-center gap-1.5 font-mono text-[0.65rem] uppercase tracking-[0.07em] text-[var(--dd-text-muted)]">
                        <Pin className="h-3 w-3 text-[var(--dd-accent-manila)]" aria-hidden="true" />
                        <span>
                          Associated Evidence ({selectedCase.evidence.length})
                        </span>
                      </div>
                      {selectedCase.evidence.length === 0 ? (
                        <p className="text-[0.75rem] text-[var(--dd-text-muted)]">
                          No evidence cards pinned yet. Open the Investigation
                          Room to attach findings, columns, charts, or notes.
                        </p>
                      ) : (
                        <ul className="space-y-1">
                          {selectedCase.evidence.slice(0, 5).map((ev) => (
                            <li
                              key={ev.id}
                              className="flex items-center justify-between gap-2 rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-subtle)] bg-[var(--dd-surface-elevated)]/40 px-2.5 py-1 text-[0.75rem]"
                            >
                              <span className="truncate text-[var(--dd-text-primary)]">
                                {ev.title}
                              </span>
                              <span className="shrink-0 font-mono text-[0.65rem] text-[var(--dd-text-muted)]">
                                {ev.type.replace(/_/g, ' ')}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    {/* Notes & Activity Summary */}
                    <div className="space-y-1.5 border-t border-[var(--dd-border-subtle)] pt-3">
                      <div className="flex items-center gap-1.5 font-mono text-[0.65rem] uppercase tracking-[0.07em] text-[var(--dd-text-muted)]">
                        <History className="h-3 w-3 text-[var(--dd-accent-cyan)]" aria-hidden="true" />
                        <span>
                          Notes ({selectedCase.notes.length}) &amp; Recent
                          Activity ({selectedCase.timeline.length})
                        </span>
                      </div>
                      {selectedCase.notes.length > 0 ? (
                        <ul className="space-y-1">
                          {selectedCase.notes.slice(-3).map((note) => (
                            <li
                              key={note.id}
                              className="rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-subtle)] bg-[var(--dd-surface-recessed)]/60 p-2 text-[0.75rem]"
                            >
                              <span className="mr-1.5 font-mono text-[0.625rem] uppercase text-[var(--dd-accent-cyan)]">
                                {NOTE_TYPE_META[note.type].label}
                              </span>
                              <span className="text-[var(--dd-text-secondary)]">
                                {note.text}
                              </span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-[0.75rem] text-[var(--dd-text-muted)]">
                          Last event:{' '}
                          {selectedCase.timeline[selectedCase.timeline.length - 1]
                            ?.label ?? 'Case initialized'}
                        </p>
                      )}
                    </div>

                    {/* Primary Workspace Navigation CTAs */}
                    <div className="flex flex-wrap gap-2 border-t border-[var(--dd-border-subtle)] pt-3">
                      <button
                        type="button"
                        data-testid="registry-open-wall-btn"
                        disabled={!isSelectedCurrentDataset}
                        onClick={() =>
                          navigate(
                            `/investigation?case=${encodeURIComponent(selectedCase.id)}`,
                          )
                        }
                        className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-[var(--dd-radius-sm)] border border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan)] px-3 py-2 font-mono text-[0.75rem] font-semibold text-[var(--dd-text-inverse)] disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        <span>Open Evidence Wall</span>
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>

                      {isSelectedCurrentDataset && (
                        <>
                          <Link
                            to={`/assistant?caseId=${encodeURIComponent(selectedCase.id)}`}
                            className="inline-flex items-center gap-1 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-elevated)] px-2.5 py-2 font-mono text-[0.71875rem] text-[var(--dd-text-primary)] hover:border-[var(--dd-accent-cyan-border)]"
                          >
                            <Sparkles className="h-3 w-3" aria-hidden="true" />
                            <span>AI Agent</span>
                          </Link>
                          <Link
                            to={`/reports?source=case&caseId=${encodeURIComponent(selectedCase.id)}`}
                            className="inline-flex items-center gap-1 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-elevated)] px-2.5 py-2 font-mono text-[0.71875rem] text-[var(--dd-text-primary)] hover:border-[var(--dd-accent-cyan-border)]"
                          >
                            <FileText className="h-3 w-3" aria-hidden="true" />
                            <span>Dossier</span>
                          </Link>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ) : null}
            </aside>
          </div>
        )}
      </div>
    </PageContainer>
  );
}
