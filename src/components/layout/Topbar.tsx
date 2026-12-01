import { ChevronRight, FileSpreadsheet, Menu, Upload } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { WorkspaceRouteConfig } from '@/config/navigation';
import { useDataset } from '@/context/DatasetContext';
import { cn, formatCount } from '@/utils';

interface TopbarProps {
  readonly currentRoute: WorkspaceRouteConfig;
  readonly onOpenMobileMenu: () => void;
}

/**
 * Forensic intelligence workstation Topbar.
 * Displays contextual breadcrumbs with the sole document H1 on the left and a
 * compact, interactive dataset context indicator linking directly to Overview
 * dataset management on the right.
 */
export function Topbar({ currentRoute, onOpenMobileMenu }: TopbarProps) {
  const { activeDataset } = useDataset();

  return (
    <header className="sticky top-0 z-[var(--dd-z-sticky)] flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[var(--dd-border-subtle)] bg-[var(--dd-bg-backdrop)]/92 px-4 backdrop-blur-md sm:gap-4 sm:px-6">
      {/* Left zone: Mobile drawer toggle + Forensic breadcrumb trail (sole H1) */}
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-subtle)] bg-[var(--dd-surface-primary)] text-[var(--dd-text-secondary)] transition-colors hover:border-[var(--dd-border-default)] hover:text-[var(--dd-text-primary)] lg:hidden"
        >
          <Menu className="h-4 w-4" aria-hidden="true" />
        </button>

        <div
          aria-label="Workspace breadcrumb"
          className="flex min-w-0 items-center gap-2"
        >
          <span className="hidden text-[0.75rem] font-medium text-[var(--dd-text-muted)] sm:inline whitespace-nowrap shrink-0">
            Workspace
          </span>
          <ChevronRight
            className="hidden h-3.5 w-3.5 shrink-0 text-[var(--dd-border-strong)] sm:inline"
            aria-hidden="true"
          />
          <span className="hidden font-mono text-[0.72rem] tracking-[0.05em] text-[var(--dd-accent-cyan)] dd-tabular md:inline whitespace-nowrap shrink-0">
            {currentRoute.sectionCode}
          </span>
          <ChevronRight
            className="hidden h-3.5 w-3.5 shrink-0 text-[var(--dd-border-strong)] md:inline"
            aria-hidden="true"
          />
          <h1 className="truncate text-[0.9375rem] font-semibold tracking-[-0.015em] text-[var(--dd-text-primary)] whitespace-nowrap">
            {currentRoute.label}
          </h1>
        </div>
      </div>

      {/* Right zone: Interactive responsive dataset context indicator */}
      <div className="flex min-w-0 items-center shrink-0">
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
            'inline-flex min-h-[36px] min-w-0 items-center gap-2 rounded-[var(--dd-radius-sm)] border px-3 py-1.5 text-[0.8125rem] transition-colors whitespace-nowrap',
            activeDataset
              ? 'border-[var(--dd-accent-cyan-border)] bg-[var(--dd-surface-primary)] text-[var(--dd-text-primary)] shadow-[inset_0_1px_0_rgba(50,197,207,0.12)] hover:border-[var(--dd-accent-cyan)] hover:bg-[var(--dd-surface-elevated)]'
              : 'border-[var(--dd-border-default)] bg-[var(--dd-surface-primary)] text-[var(--dd-text-secondary)] hover:border-[var(--dd-border-strong)] hover:text-[var(--dd-text-primary)]',
          )}
        >
          {activeDataset ? (
            <>
              <FileSpreadsheet
                className="h-3.5 w-3.5 shrink-0 text-[var(--dd-accent-cyan)]"
                aria-hidden="true"
              />
              <span className="max-w-[110px] truncate font-medium sm:max-w-[190px] md:max-w-[260px]">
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
