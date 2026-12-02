import { useEffect, useRef } from 'react';
import { AlertTriangle, FileSpreadsheet, Keyboard, X } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import {
  getRouteNavIndicator,
  useNavigationAwareness,
} from '@/components/layout/useNavigationAwareness';
import { ShortcutKeycap } from '@/components/shortcuts/ShortcutKeycap';
import { BrandMark } from '@/components/ui/BrandMark';
import { WORKSPACE_ROUTES } from '@/config/navigation';
import { cn, formatCount } from '@/utils';

interface MobileDrawerProps {
  open: boolean;
  onClose: () => void;
  onOpenShortcuts?: () => void;
}

/**
 * Responsive navigation drawer for tablet and mobile viewports (< lg).
 * Mirrors Sidebar dataset awareness, live factual findings/cases/reports
 * indicators, restrained cyan active highlighting, Escape/backdrop dismissal,
 * and accessible touch targets.
 */
export function MobileDrawer({
  open,
  onClose,
  onOpenShortcuts,
}: MobileDrawerProps) {
  const drawerRef = useRef<HTMLElement | null>(null);
  const awareness = useNavigationAwareness();

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);

    const frame = window.requestAnimationFrame(() => {
      const container = drawerRef.current;
      if (!container) return;
      const target =
        container.querySelector<HTMLElement>('nav a[aria-current="page"]') ??
        container.querySelector<HTMLElement>('nav a');
      target?.focus();
    });

    return () => {
      window.cancelAnimationFrame(frame);
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  const workspaceRoutes = WORKSPACE_ROUTES.filter(
    (route) => route.group === 'workspace',
  );
  const systemRoutes = WORKSPACE_ROUTES.filter(
    (route) => route.group === 'system',
  );
  const hasAnomalies = (awareness.anomalyFindingsCount ?? 0) > 0;

  return (
    <div
      className={cn(
        'fixed inset-0 z-[var(--dd-z-overlay)] lg:hidden',
        open ? 'pointer-events-auto' : 'pointer-events-none',
      )}
      aria-hidden={!open}
    >
      {/* Backdrop scrim */}
      <div
        onClick={onClose}
        className={cn(
          'fixed inset-0 bg-[var(--dd-surface-overlay)] backdrop-blur-[2px] transition-opacity duration-200',
          open ? 'opacity-100' : 'opacity-0',
        )}
      />

      {/* Drawer panel */}
      <aside
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        aria-label="Mobile workspace navigation"
        data-testid="mobile-drawer"
        className={cn(
          'fixed inset-y-0 left-0 flex w-[284px] max-w-[85vw] flex-col border-r border-[var(--dd-border-default)] bg-[var(--dd-bg-canvas)] shadow-[var(--dd-shadow-elevated)] transition-transform duration-200 ease-[var(--dd-ease-settle)]',
          open ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex h-14 items-center justify-between border-b border-[var(--dd-border-default)] bg-[var(--dd-bg-backdrop)] px-4">
          <NavLink
            to="/"
            onClick={onClose}
            className="min-w-0 rounded-[var(--dd-radius-sm)]"
          >
            <BrandMark />
          </NavLink>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-[var(--dd-radius-sm)] text-[var(--dd-text-secondary)] transition-colors hover:bg-[var(--dd-surface-elevated)] hover:text-[var(--dd-text-primary)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4">
          <div className="mb-2.5 px-2.5 font-mono text-[0.65rem] font-medium tracking-[0.1em] text-[var(--dd-text-muted)] uppercase">
            Operations
          </div>

          <ul className="space-y-1">
            {workspaceRoutes.map((route) => {
              const Icon = route.icon;
              const indicator = getRouteNavIndicator(route.id, awareness);
              const isAwaitingDataset =
                route.requiresDataset &&
                !awareness.hasDataset &&
                !(route.id === 'reports' && awareness.sessionReportsCount > 0);

              return (
                <li key={route.id}>
                  <NavLink
                    to={route.path}
                    end={route.path === '/'}
                    onClick={onClose}
                    data-dataset-state={
                      isAwaitingDataset ? 'awaiting-dataset' : 'ready'
                    }
                    className={({ isActive }) =>
                      cn(
                        'flex min-h-[44px] items-center justify-between gap-2.5 rounded-[var(--dd-radius-sm)] px-3 py-2.5 text-[0.875rem] font-medium transition-colors',
                        isActive
                          ? 'bg-[var(--dd-surface-elevated)] text-[var(--dd-text-primary)] shadow-[inset_2px_0_0_var(--dd-accent-cyan),inset_0_0_0_1px_var(--dd-border-default)]'
                          : isAwaitingDataset
                            ? 'text-[var(--dd-text-muted)] hover:bg-[var(--dd-surface-primary)] hover:text-[var(--dd-text-secondary)]'
                            : 'text-[var(--dd-text-secondary)] hover:bg-[var(--dd-surface-primary)] hover:text-[var(--dd-text-primary)]',
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <span className="flex min-w-0 items-center gap-3">
                          <Icon
                            className={cn(
                              'h-4 w-4 shrink-0',
                              isActive
                                ? 'text-[var(--dd-accent-cyan)]'
                                : isAwaitingDataset
                                  ? 'text-[var(--dd-text-muted)] opacity-55'
                                  : 'text-[var(--dd-text-muted)]',
                            )}
                            aria-hidden="true"
                          />
                          <span className="truncate whitespace-nowrap">
                            {route.label}
                          </span>
                        </span>

                        {indicator && (
                          <span
                            data-testid={`drawer-indicator-${route.id}`}
                            className={cn(
                              'font-mono text-[0.7rem] dd-tabular shrink-0 whitespace-nowrap',
                              indicator.tone === 'verified'
                                ? 'text-[var(--dd-status-verified)]'
                                : indicator.tone === 'warning'
                                  ? 'text-[var(--dd-accent-amber)]'
                                  : indicator.tone === 'analytical'
                                    ? 'text-[var(--dd-accent-cyan)]'
                                    : 'text-[var(--dd-text-muted)]',
                            )}
                          >
                            <span aria-hidden="true">{indicator.display}</span>
                            <span className="sr-only">
                              {' '}
                              ({indicator.srLabel})
                            </span>
                          </span>
                        )}
                      </>
                    )}
                  </NavLink>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* Active Dataset Context Panel */}
        <div
          data-testid="drawer-dataset-status"
          className="border-t border-[var(--dd-border-subtle)] px-3 py-3"
        >
          <div className="mb-2 px-1 font-mono text-[0.625rem] font-medium tracking-[0.09em] text-[var(--dd-text-muted)] uppercase">
            Active Dataset
          </div>

          {awareness.hasDataset && awareness.datasetFileName ? (
            <div className="rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-default)] bg-[var(--dd-surface-primary)] p-2.5 space-y-2">
              <div className="flex items-start gap-2 min-w-0">
                <FileSpreadsheet
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--dd-accent-cyan)]"
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1">
                  <div
                    title={awareness.datasetFileName}
                    className="truncate text-[0.78rem] font-medium text-[var(--dd-text-primary)]"
                  >
                    {awareness.datasetFileName}
                  </div>
                  <div className="mt-0.5 font-mono text-[0.68rem] text-[var(--dd-text-muted)] dd-tabular">
                    {awareness.datasetDimensions} · Loaded
                  </div>
                </div>
              </div>

              {(awareness.qualityScore !== null || hasAnomalies) && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--dd-border-subtle)] pt-1.5 font-mono text-[0.68rem] dd-tabular">
                  {awareness.qualityScore !== null && (
                    <span className="text-[var(--dd-text-secondary)]">
                      Quality{' '}
                      <span className="text-[var(--dd-accent-cyan)]">
                        {awareness.qualityScore}/100
                      </span>
                    </span>
                  )}
                  {hasAnomalies && awareness.anomalyFindingsCount !== null && (
                    <span className="inline-flex items-center gap-1 text-[var(--dd-accent-amber)]">
                      <AlertTriangle
                        className="h-3 w-3 shrink-0"
                        aria-hidden="true"
                      />
                      <span>
                        {formatCount(awareness.anomalyFindingsCount)}{' '}
                        {awareness.anomalyFindingsCount === 1
                          ? 'anomaly'
                          : 'anomalies'}
                      </span>
                    </span>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-subtle)] bg-[var(--dd-surface-recessed)] px-2.5 py-2 text-[0.78rem] text-[var(--dd-text-secondary)]">
              No dataset loaded
            </div>
          )}
        </div>

        <div className="border-t border-[var(--dd-border-subtle)] px-3 py-3">
          <ul className="space-y-1">
            {systemRoutes.map((route) => {
              const Icon = route.icon;
              return (
                <li key={route.id}>
                  <NavLink
                    to={route.path}
                    onClick={onClose}
                    className={({ isActive }) =>
                      cn(
                        'flex min-h-[44px] items-center justify-between gap-2.5 rounded-[var(--dd-radius-sm)] px-3 py-2.5 text-[0.875rem] font-medium transition-colors',
                        isActive
                          ? 'bg-[var(--dd-surface-elevated)] text-[var(--dd-text-primary)] shadow-[inset_2px_0_0_var(--dd-accent-cyan),inset_0_0_0_1px_var(--dd-border-default)]'
                          : 'text-[var(--dd-text-secondary)] hover:bg-[var(--dd-surface-primary)] hover:text-[var(--dd-text-primary)]',
                      )
                    }
                  >
                    {({ isActive }) => (
                      <span className="flex min-w-0 items-center gap-3">
                        <Icon
                          className={cn(
                            'h-4 w-4 shrink-0',
                            isActive
                              ? 'text-[var(--dd-accent-cyan)]'
                              : 'text-[var(--dd-text-muted)]',
                          )}
                          aria-hidden="true"
                        />
                        <span className="truncate whitespace-nowrap">
                          {route.label}
                        </span>
                      </span>
                    )}
                  </NavLink>
                </li>
              );
            })}

            {onOpenShortcuts && (
              <li>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenShortcuts();
                  }}
                  className="flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-2.5 rounded-[var(--dd-radius-sm)] px-3 py-2.5 text-[0.875rem] font-medium text-[var(--dd-text-secondary)] transition-colors hover:bg-[var(--dd-surface-primary)] hover:text-[var(--dd-text-primary)]"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <Keyboard
                      className="h-4 w-4 shrink-0 text-[var(--dd-text-muted)]"
                      aria-hidden="true"
                    />
                    <span className="truncate whitespace-nowrap">
                      Shortcuts
                    </span>
                  </span>
                  <ShortcutKeycap keys={['?']} size="sm" />
                </button>
              </li>
            )}
          </ul>
        </div>
      </aside>
    </div>
  );
}
