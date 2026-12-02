import { useState } from 'react';
import {
  CheckCircle2,
  Keyboard,
  PanelLeft,
  RotateCcw,
  Save,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useOutletContext } from 'react-router-dom';
import type { AppShellContext } from '@/components/layout/AppShell';
import { PageContainer } from '@/components/layout/PageContainer';
import { WorkspaceHeader } from '@/components/layout/WorkspaceHeader';
import {
  readAgencyPreferences,
  resetAgencyPreferences,
  saveAgencyPreferences,
  type AgencyPreferences,
} from '@/config/agencySettings';
import { APP_CONFIG } from '@/config/app.config';
import { useKeyboardShortcuts } from '@/context/KeyboardShortcutsContext';
import {
  REPORT_TYPE_META,
  REPORT_TYPE_ORDER,
} from '@/engine/reports/reportTemplates';
import {
  CASE_PRIORITY_META,
  CASE_PRIORITY_ORDER,
} from '@/features/investigation/caseLabels';
import { useReducedMotion } from '@/hooks';
import type { InvestigationCasePriority, ReportType } from '@/types';

/**
 * Agency Configuration & Workstation Settings (`/settings`, SEC-07).
 * Unites genuine client-local investigator profile/defaults, appearance & shell
 * preferences, investigation/report defaults, live accessibility inspection,
 * and an explicit governance boundary distinguishing active client/session
 * features from unimplemented multi-user or cloud capabilities.
 */
export function SettingsPage() {
  const {
    sidebarCollapsed,
    toggleSidebar,
    replayBootSequence,
    skipBootOnStartup,
    setSkipBootOnStartup,
  } = useOutletContext<AppShellContext>();

  const {
    enabled: shortcutsEnabled,
    setEnabled: setShortcutsEnabled,
    openHelp: openShortcutsHelp,
  } = useKeyboardShortcuts();

  const prefersReducedMotion = useReducedMotion();
  const maxMb = Math.round(APP_CONFIG.intake.maxFileSizeBytes / (1024 * 1024));

  const [prefs, setPrefs] = useState<AgencyPreferences>(() =>
    readAgencyPreferences(),
  );
  const [saveBanner, setSaveBanner] = useState<string | null>(null);

  const handleSavePrefs = (e: React.FormEvent) => {
    e.preventDefault();
    const saved = saveAgencyPreferences(prefs);
    setPrefs(saved);
    setSaveBanner('Saved to browser preferences (dd_agency_settings).');
  };

  const handleResetPrefs = () => {
    const reset = resetAgencyPreferences();
    setPrefs(reset);
    setSaveBanner('Restored factory agency defaults.');
  };

  return (
    <PageContainer width="standard">
      <div
        className="dd-anim-file-enter space-y-8"
        data-testid="settings-agency-workspace"
      >
        {/* Header */}
        <WorkspaceHeader
          code="SEC-07"
          sectionLabel="Agency Configuration"
          title="Settings"
          description="Configure client-local agency identity, investigation and report defaults, shell layout, keyboard navigation, and verify privacy boundaries."
          navigationLinks={[
            {
              label: 'Case Registry',
              to: '/cases',
              testId: 'settings-nav-cases',
            },
            {
              label: 'Reports & Export',
              to: '/reports',
              testId: 'settings-nav-reports',
            },
          ]}
        />

        {/* Agency Profile, Investigation Defaults & Report Defaults */}
        <form
          onSubmit={handleSavePrefs}
          data-testid="agency-preferences-form"
          className="dd-surface-primary overflow-hidden"
        >
          <div
            className="h-px bg-[linear-gradient(90deg,var(--dd-accent-cyan-border),transparent_65%)]"
            aria-hidden="true"
          />
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--dd-border-subtle)] bg-[var(--dd-surface-recessed)]/60 px-6 py-3.5">
            <div>
              <h2 className="font-mono text-[0.7rem] font-semibold uppercase tracking-[0.12em] text-[var(--dd-text-secondary)]">
                Investigator Profile, Investigation &amp; Report Defaults
              </h2>
              <p className="mt-0.5 text-[0.75rem] text-[var(--dd-text-muted)]">
                Stored locally in browser preferences only. Prefills new cases
                and generated dossiers without uploading credentials or PII.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="reset-agency-prefs-btn"
                onClick={handleResetPrefs}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-3 py-1.5 font-mono text-[0.75rem] text-[var(--dd-text-secondary)] hover:border-[var(--dd-border-strong)] hover:text-[var(--dd-text-primary)]"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset Defaults</span>
              </button>
              <button
                type="submit"
                data-testid="save-agency-prefs-btn"
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--dd-radius-sm)] border border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan)] px-3.5 py-1.5 font-mono text-[0.75rem] font-semibold text-[var(--dd-text-inverse)] hover:bg-[var(--dd-accent-cyan-hover)]"
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Save Preferences</span>
              </button>
            </div>
          </div>

          <div className="space-y-6 p-6">
            {saveBanner && (
              <div
                role="status"
                data-testid="agency-prefs-saved-banner"
                className="flex items-center gap-2 rounded-[var(--dd-radius-sm)] border border-[var(--dd-status-verified-border)] bg-[var(--dd-status-verified-dim)] px-3.5 py-2 font-mono text-[0.75rem] text-[var(--dd-status-verified)]"
              >
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{saveBanner}</span>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="pref-agency-name"
                  className="font-mono text-[0.6875rem] uppercase tracking-[0.06em] text-[var(--dd-text-muted)]"
                >
                  Workspace / Unit Name
                </label>
                <input
                  id="pref-agency-name"
                  type="text"
                  maxLength={120}
                  value={prefs.agencyName}
                  onChange={(e) =>
                    setPrefs((p) => ({ ...p, agencyName: e.target.value }))
                  }
                  className="w-full rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-3 py-2 text-[0.84375rem] text-[var(--dd-text-primary)] outline-none focus:border-[var(--dd-accent-cyan-border)]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="pref-investigator-name"
                  className="font-mono text-[0.6875rem] uppercase tracking-[0.06em] text-[var(--dd-text-muted)]"
                >
                  Default Investigator Name
                </label>
                <input
                  id="pref-investigator-name"
                  type="text"
                  maxLength={100}
                  value={prefs.defaultInvestigatorName}
                  onChange={(e) =>
                    setPrefs((p) => ({
                      ...p,
                      defaultInvestigatorName: e.target.value,
                    }))
                  }
                  placeholder="Optional analyst signature"
                  className="w-full rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-3 py-2 text-[0.84375rem] text-[var(--dd-text-primary)] placeholder:text-[var(--dd-text-muted)] outline-none focus:border-[var(--dd-accent-cyan-border)]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="pref-investigator-role"
                  className="font-mono text-[0.6875rem] uppercase tracking-[0.06em] text-[var(--dd-text-muted)]"
                >
                  Default Investigator Role
                </label>
                <input
                  id="pref-investigator-role"
                  type="text"
                  maxLength={100}
                  value={prefs.defaultInvestigatorRole}
                  onChange={(e) =>
                    setPrefs((p) => ({
                      ...p,
                      defaultInvestigatorRole: e.target.value,
                    }))
                  }
                  className="w-full rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-3 py-2 text-[0.84375rem] text-[var(--dd-text-primary)] outline-none focus:border-[var(--dd-accent-cyan-border)]"
                />
              </div>
            </div>

            <div className="grid gap-4 border-t border-[var(--dd-border-subtle)] pt-5 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="pref-case-priority"
                  className="font-mono text-[0.6875rem] uppercase tracking-[0.06em] text-[var(--dd-text-muted)]"
                >
                  Default New Case Priority
                </label>
                <select
                  id="pref-case-priority"
                  value={prefs.defaultCasePriority}
                  onChange={(e) =>
                    setPrefs((p) => ({
                      ...p,
                      defaultCasePriority: e.target
                        .value as InvestigationCasePriority,
                    }))
                  }
                  className="w-full rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-3 py-2 font-mono text-[0.8125rem] text-[var(--dd-text-primary)] outline-none focus:border-[var(--dd-accent-cyan-border)]"
                >
                  {CASE_PRIORITY_ORDER.map((pr) => (
                    <option key={pr} value={pr}>
                      {CASE_PRIORITY_META[pr].label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="pref-report-type"
                  className="font-mono text-[0.6875rem] uppercase tracking-[0.06em] text-[var(--dd-text-muted)]"
                >
                  Default Report Template
                </label>
                <select
                  id="pref-report-type"
                  value={prefs.defaultReportType}
                  onChange={(e) =>
                    setPrefs((p) => ({
                      ...p,
                      defaultReportType: e.target.value as ReportType,
                    }))
                  }
                  className="w-full rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-3 py-2 font-mono text-[0.8125rem] text-[var(--dd-text-primary)] outline-none focus:border-[var(--dd-accent-cyan-border)]"
                >
                  {REPORT_TYPE_ORDER.map((rt) => (
                    <option key={rt} value={rt}>
                      {REPORT_TYPE_META[rt].label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-6 border-t border-[var(--dd-border-subtle)] pt-4">
              <label className="inline-flex cursor-pointer items-center gap-2 text-[0.8125rem] text-[var(--dd-text-secondary)]">
                <input
                  type="checkbox"
                  checked={prefs.defaultIncludeTraceability}
                  onChange={(e) =>
                    setPrefs((p) => ({
                      ...p,
                      defaultIncludeTraceability: e.target.checked,
                    }))
                  }
                  className="h-4 w-4 accent-[var(--dd-accent-cyan)]"
                />
                <span>Include Source Traceability Matrix in new reports</span>
              </label>

              <label className="inline-flex cursor-pointer items-center gap-2 text-[0.8125rem] text-[var(--dd-text-secondary)]">
                <input
                  type="checkbox"
                  checked={prefs.showEpistemicBadges}
                  onChange={(e) =>
                    setPrefs((p) => ({
                      ...p,
                      showEpistemicBadges: e.target.checked,
                    }))
                  }
                  className="h-4 w-4 accent-[var(--dd-accent-cyan)]"
                />
                <span>Display Epistemic Tier Labels on AI hypotheses</span>
              </label>
            </div>
          </div>
        </form>

        {/* Functional Workstation Controls & System Readout */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="dd-surface-primary overflow-hidden lg:col-span-7">
            <div
              className="h-px bg-[linear-gradient(90deg,var(--dd-accent-cyan-border),transparent_65%)]"
              aria-hidden="true"
            />
            <div className="border-b border-[var(--dd-border-subtle)] bg-[var(--dd-surface-recessed)]/60 px-6 py-3.5">
              <h2 className="font-mono text-[0.7rem] font-semibold uppercase tracking-[0.12em] text-[var(--dd-text-secondary)]">
                Workstation Controls
              </h2>
            </div>

            <div className="divide-y divide-[var(--dd-border-subtle)]">
              {/* Sidebar preference */}
              <div className="flex flex-col gap-4 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <h3 className="text-[0.9375rem] font-medium text-[var(--dd-text-primary)]">
                    Desktop Sidebar Layout
                  </h3>
                  <p className="text-[0.8125rem] text-[var(--dd-text-secondary)]">
                    Switch between the expanded dossier rail and compact icon
                    navigation on desktop screens.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={toggleSidebar}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-4 py-2 text-[0.8125rem] font-medium text-[var(--dd-text-primary)] transition-colors hover:border-[var(--dd-accent-cyan-border)]"
                >
                  <PanelLeft
                    className="h-4 w-4 text-[var(--dd-accent-cyan)]"
                    aria-hidden="true"
                  />
                  <span>
                    {sidebarCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
                  </span>
                </button>
              </div>

              {/* Global keyboard shortcuts */}
              <div className="flex flex-col gap-4 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <h3 className="text-[0.9375rem] font-medium text-[var(--dd-text-primary)]">
                    Global Keyboard Shortcuts
                  </h3>
                  <p className="text-[0.8125rem] text-[var(--dd-text-secondary)]">
                    Navigate sections with G chords (e.g. G then O for Overview),
                    focus the sidebar with S, or press ? for the full reference.
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2.5">
                  <button
                    type="button"
                    onClick={openShortcutsHelp}
                    className="inline-flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-3.5 py-2 text-[0.8125rem] font-medium text-[var(--dd-text-primary)] transition-colors hover:border-[var(--dd-accent-cyan-border)]"
                  >
                    <Keyboard
                      className="h-4 w-4 text-[var(--dd-accent-cyan)]"
                      aria-hidden="true"
                    />
                    <span>View Map</span>
                  </button>
                  <button
                    type="button"
                    role="switch"
                    aria-label="Enable global keyboard shortcuts"
                    aria-checked={shortcutsEnabled}
                    onClick={() => setShortcutsEnabled(!shortcutsEnabled)}
                    className={
                      shortcutsEnabled
                        ? 'inline-flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-[var(--dd-radius-sm)] border border-[var(--dd-status-verified-border)] bg-[var(--dd-status-verified-dim)] px-3.5 py-2 font-mono text-[0.75rem] font-medium text-[var(--dd-status-verified)] transition-colors hover:border-[var(--dd-status-verified)]'
                        : 'inline-flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-3.5 py-2 font-mono text-[0.75rem] text-[var(--dd-text-secondary)] transition-colors hover:border-[var(--dd-border-strong)] hover:text-[var(--dd-text-primary)]'
                    }
                  >
                    <span>{shortcutsEnabled ? 'Enabled' : 'Disabled'}</span>
                  </button>
                </div>
              </div>

              {/* Boot sequence replay */}
              <div className="flex flex-col gap-4 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <h3 className="text-[0.9375rem] font-medium text-[var(--dd-text-primary)]">
                    Cinematic Initialization Sequence
                  </h3>
                  <p className="text-[0.8125rem] text-[var(--dd-text-secondary)]">
                    Replay the terminal boot sequence on demand without clearing
                    your browser session.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={replayBootSequence}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-[var(--dd-radius-sm)] border border-[var(--dd-accent-cyan-border)] bg-[var(--dd-accent-cyan-dim)] px-4 py-2 text-[0.8125rem] font-medium text-[var(--dd-accent-cyan)] transition-colors hover:bg-[var(--dd-accent-cyan)]/20"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>Replay Initialization</span>
                </button>
              </div>

              {/* Startup boot preference */}
              <div className="flex flex-col gap-4 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <h3 className="text-[0.9375rem] font-medium text-[var(--dd-text-primary)]">
                    Skip Initialization on Startup
                  </h3>
                  <p className="text-[0.8125rem] text-[var(--dd-text-secondary)]">
                    Bypass the terminal loading sequence automatically when
                    starting a new browser session.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={skipBootOnStartup}
                  onClick={() => setSkipBootOnStartup(!skipBootOnStartup)}
                  className={
                    skipBootOnStartup
                      ? 'inline-flex shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-[var(--dd-radius-sm)] border border-[var(--dd-status-verified-border)] bg-[var(--dd-status-verified-dim)] px-3.5 py-2 font-mono text-[0.75rem] font-medium text-[var(--dd-status-verified)] transition-colors hover:border-[var(--dd-status-verified)]'
                      : 'inline-flex shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] px-3.5 py-2 font-mono text-[0.75rem] text-[var(--dd-text-secondary)] transition-colors hover:border-[var(--dd-border-strong)] hover:text-[var(--dd-text-primary)]'
                  }
                >
                  <span>{skipBootOnStartup ? 'Enabled' : 'Disabled'}</span>
                </button>
              </div>
            </div>
          </section>

          {/* Read-only System & Accessibility Readout */}
          <aside className="dd-surface-primary overflow-hidden lg:col-span-5">
            <div className="border-b border-[var(--dd-border-subtle)] bg-[var(--dd-surface-recessed)]/60 px-6 py-3.5">
              <h3 className="font-mono text-[0.7rem] font-semibold uppercase tracking-[0.12em] text-[var(--dd-text-secondary)]">
                Environment &amp; Accessibility
              </h3>
            </div>

            <dl className="divide-y divide-[var(--dd-border-subtle)] px-6 text-[0.8125rem]">
              <div className="flex items-center justify-between gap-4 py-4">
                <dt className="text-[var(--dd-text-muted)]">
                  OS Reduced Motion
                </dt>
                <dd className="font-mono text-[var(--dd-text-primary)]">
                  {prefersReducedMotion ? 'Reduced (Active)' : 'Standard'}
                </dd>
              </div>

              <div className="flex items-center justify-between gap-4 py-4">
                <dt className="text-[var(--dd-text-muted)]">
                  Configured Formats
                </dt>
                <dd className="font-mono text-[var(--dd-text-secondary)]">
                  {APP_CONFIG.intake.supportedExtensions.join(', ')}
                </dd>
              </div>

              <div className="flex items-center justify-between gap-4 py-4">
                <dt className="text-[var(--dd-text-muted)]">Intake Limits</dt>
                <dd className="font-mono text-[var(--dd-text-secondary)] dd-tabular">
                  {maxMb} MB ·{' '}
                  {APP_CONFIG.intake.maxRows.toLocaleString('en-US')} rows ·{' '}
                  {APP_CONFIG.intake.maxColumns} cols
                </dd>
              </div>

              <div className="flex items-center justify-between gap-4 py-4">
                <dt className="text-[var(--dd-text-muted)]">
                  AI Investigation Service
                </dt>
                <dd className="font-mono text-[var(--dd-text-secondary)]">
                  Server-side (aggregate summaries only)
                </dd>
              </div>
            </dl>
          </aside>
        </div>

        {/* Honest Capability & Governance Boundaries */}
        <section
          data-testid="settings-capability-boundaries"
          className="grid gap-6 md:grid-cols-2"
        >
          <div className="dd-surface-primary overflow-hidden p-5">
            <div className="mb-3 flex items-center gap-2 font-mono text-[0.7rem] font-semibold uppercase tracking-[0.1em] text-[var(--dd-status-verified)]">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>Active Local &amp; Session Capabilities</span>
            </div>
            <ul className="space-y-1.5 text-[0.8125rem] leading-relaxed text-[var(--dd-text-secondary)]">
              <li>
                · Browser-local CSV/XLSX parsing, statistical engine, charts,
                and synchronous A4 PDF generation.
              </li>
              <li>
                · In-memory session storage for datasets, Evidence Wall graphs,
                hypotheses, cases, and report snapshots (0 rows written to
                browser storage).
              </li>
              <li>
                · Non-sensitive UI &amp; agency template defaults stored locally
                in browser preferences.
              </li>
            </ul>
          </div>

          <div className="dd-surface-primary overflow-hidden p-5">
            <div className="mb-3 flex items-center gap-2 font-mono text-[0.7rem] font-semibold uppercase tracking-[0.1em] text-[var(--dd-status-warning)]">
              <ShieldAlert className="h-4 w-4" aria-hidden="true" />
              <span>Unsupported Capabilities (Architectural Boundary)</span>
            </div>
            <ul className="space-y-1.5 text-[0.8125rem] leading-relaxed text-[var(--dd-text-secondary)]">
              <li>
                · Multi-user authentication, SSO sign-in, and Role-Based Access
                Control (RBAC) are not implemented in this single-analyst
                workstation.
              </li>
              <li>
                · Cloud database persistence for datasets, cases, or audit logs
                is intentionally disabled to protect evidentiary privacy.
              </li>
            </ul>
          </div>
        </section>
      </div>
    </PageContainer>
  );
}
