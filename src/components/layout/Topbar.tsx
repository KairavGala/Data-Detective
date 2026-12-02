import {
  ChevronRight,
  Crosshair,
  FileSpreadsheet,
  Menu,
  Upload,
} from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useNavigationAwareness } from '@/components/layout/useNavigationAwareness';
import type { WorkspaceRouteConfig } from '@/config/navigation';
import { useDataset } from '@/context/DatasetContext';
import { cn, formatCount } from '@/utils';

interface TopbarProps {
  readonly currentRoute: WorkspaceRouteConfig;
  readonly onOpenMobileMenu: () => void;
}

/**
 * Forensic intelligence workstation Topbar.
 * Displays contextual breadcrumbs with the sole document H1 on the left, plus
 * factual investigation context and an interactive dataset context link on the right.
 */
export function Topbar({ currentRoute, onOpenMobileMenu }: TopbarProps) {
  const { activeDataset } = useDataset();
  const awareness = useNavigationAwareness();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const selectedCaseId = searchParams.get('case');
  const focusedCase =
    selectedCaseId
      ? (awareness.activeCases.find((c) => c.id === selectedCaseId) ??
        awareness.activeCases[0] ??
        null)
      : (awareness.activeCases[0] ?? null);

  const hasAnomalies = (awareness.anomalyFindingsCount ?? 0) > 0;
  const findingsCount = awareness.findingsCount ?? 0;

  return (
    <header className="sticky top-0 z-[var(--dd-z-sticky)] flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[var(--dd-border-default)] bg-[var(--dd-bg-backdrop)]/92 px-4 backdrop-blur-md sm:gap-4 sm:px-6">
      {/* Left zone: Mobile drawer toggle + Forensic breadcrumb trail (sole H1) */}
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-primary)] text-[var(--dd-text-secondary)] transition-colors hover:border-[var(--dd-accent-cyan-border)] hover:text-[var(--dd-text-primary)] lg:hidden"
        >
          <Menu className="h-4 w-4" aria-hidden="true" />
        </button>

        <div
          aria-label="Workspace breadcrumb"
          className="flex min-w-0 items-center gap-2"
        >
          <span className="hidden font-mono text-[0.68rem] uppercase tracking-[0.07em] text-[var(--dd-text-muted)] lg:inline whitespace-nowrap shrink-0">
            Workspace
          </span>
          <ChevronRight
            className="hidden h-3.5 w-3.5 shrink-0 text-[var(--dd-border-strong)] lg:inline"
            aria-hidden="true"
          />
          <span className="hidden rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-default)] bg-[var(--dd-evidence-surface)] px-1.5 py-0.5 font-mono text-[0.68rem] tracking-[0.06em] text-[var(--dd-accent-cyan)] dd-tabular sm:inline whitespace-nowrap shrink-0">
            {currentRoute.sectionCode}
          </span>
          <ChevronRight
            className="hidden h-3.5 w-3.5 shrink-0 text-[var(--dd-border-strong)] sm:inline"
            aria-hidden="true"
          />
          <h1 className="min-w-0 truncate text-[0.9375rem] font-semibold tracking-[-0.015em] text-[var(--dd-text-primary)] whitespace-nowrap">
            {currentRoute.label}
          </h1>
          <span className="hidden font-mono text-[0.68rem] text-[var(--dd-text-muted)] xl:inline whitespace-nowrap shrink-0">
            // {currentRoute.plannedModule}
          </span>
        </div>
      </div>

      {/* Right zone: Factual investigation context + interactive dataset context link */}
      <div className="flex min-w-0 items-center gap-2 shrink-0">
        {activeDataset && (awareness.activeCasesCount > 0 || findingsCount > 0) && (
          <button
            type="button"
            data-testid="topbar-investigation-context"
            onClick={() =>
              navigate(
                focusedCase
                  ? `/investigation?case=${encodeURIComponent(focusedCase.id)}`
                  : '/investigation',
              )
            }
            title={
              focusedCase
                ? `Open active case: ${focusedCase.title} (${formatCount(awareness.activeCasesCount)} active ${awareness.activeCasesCount === 1 ? 'case' : 'cases'})`
                : `Open Investigation Center (${formatCount(findingsCount)} findings)`
            }
            className="hidden xl:inline-flex min-h-[34px] min-w-0 cursor-pointer items-center gap-2 rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-evidence-surface)] px-2.5 py-1 text-[0.78rem] text-[var(--dd-text-secondary)] transition-colors hover:border-[var(--dd-accent-cyan-border)] hover:text-[var(--dd-text-primary)] whitespace-nowrap"
          >
            <span
              className={cn(
                'h-1.5 w-1.5 shrink-0 rounded-full',
                focusedCase?.priority === 'critical'
                  ? 'bg-[var(--dd-status-critical)]'
                  : hasAnomalies
                    ? 'bg-[var(--dd-accent-amber)]'
                    : 'bg-[var(--dd-status-verified)]',
              )}
              aria-hidden="true"
            />
            <Crosshair
              className="h-3.5 w-3.5 shrink-0 text-[var(--dd-accent-manila)]"
              aria-hidden="true"
            />
            {focusedCase ? (
              <span className="max-w-[150px] truncate font-medium text-[var(--dd-text-primary)]">
                {focusedCase.title}
              </span>
            ) : (
              <span className="font-mono text-[0.7rem] uppercase tracking-[0.04em] dd-tabular">
                {formatCount(findingsCount)}{' '}
                {findingsCount === 1 ? 'Finding' : 'Findings'}
              </span>
            )}
            {awareness.activeCasesCount > 1 && (
              <span className="font-mono text-[0.65rem] text-[var(--dd-accent-cyan)] dd-tabular">
                +{formatCount(awareness.activeCasesCount - 1)}
              </span>
            )}
          </button>
        )}

        <Link
          to="/"
          data-testid="topbar-dataset-context"
          title={
            activeDataset
              ? `Manage active dataset: ${activeDataset.fileName}${activeDataset.sheetName ? ` (${activeDataset.sheetName})` : ''}`
              : 'Import a dataset on Overview'
          }
          aria-label={
            activeDataset
              ? `Active dataset ${activeDataset.fileName} (${formatCount(activeDataset.rowCount)} rows by ${formatCount(activeDataset.columnCount)} columns). Open dataset overview.`
              : 'No file loaded. Open Overview to import a dataset.'
          }
          className={cn(
            'inline-flex min-h-[34px] min-w-0 items-center gap-2 rounded-[var(--dd-radius-sm)] border px-3 py-1.5 text-[0.8125rem] transition-colors whitespace-nowrap',
            activeDataset
              ? 'border-[var(--dd-accent-cyan-border)] bg-[var(--dd-evidence-surface)] text-[var(--dd-text-primary)] shadow-[inset_0_1px_0_rgba(56,189,248,0.14)] hover:border-[var(--dd-accent-cyan)] hover:bg-[var(--dd-surface-elevated)]'
              : 'border-[var(--dd-border-default)] bg-[var(--dd-surface-primary)] text-[var(--dd-text-secondary)] hover:border-[var(--dd-border-strong)] hover:text-[var(--dd-text-primary)]',
          )}
        >
          {activeDataset ? (
            <>
              <FileSpreadsheet
                className="h-3.5 w-3.5 shrink-0 text-[var(--dd-accent-cyan)]"
                aria-hidden="true"
              />
              <span className="max-w-[110px] truncate font-medium sm:max-w-[180px] md:max-w-[240px]">
                {activeDataset.fileName}
              </span>
              <span
                aria-hidden="true"
                className="hidden text-[var(--dd-border-strong)] sm:inline"
              >
                ·
              </span>
              <span className="font-mono text-[0.7rem] text-[var(--dd-text-muted)] dd-tabular shrink-0">
                {formatCount(activeDataset.rowCount)}×
                {formatCount(activeDataset.columnCount)}
              </span>
              <span className="hidden font-mono text-[0.68rem] uppercase text-[var(--dd-accent-cyan)] md:inline shrink-0">
                {activeDataset.fileType}
              </span>
              {awareness.qualityScore !== null && (
                <span className="hidden rounded-[var(--dd-radius-xs)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-elevated)] px-1.5 py-0.5 font-mono text-[0.625rem] text-[var(--dd-status-verified)] dd-tabular lg:inline shrink-0">
                  Q{awareness.qualityScore}
                </span>
              )}
            </>
          ) : (
            <>
              <Upload
                className="h-3.5 w-3.5 shrink-0 text-[var(--dd-accent-cyan)]"
                aria-hidden="true"
              />
              <span className="text-[0.78rem] sm:text-[0.8125rem]">
                No file loaded
              </span>
            </>
          )}
        </Link>
      </div>
    </header>
  );
}
