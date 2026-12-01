import { type KeyboardEvent as ReactKeyboardEvent, type RefObject } from 'react';
import {
  AlertTriangle,
  FileSpreadsheet,
  Keyboard,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { NavLink } from 'react-router-dom';
import {
  getRouteNavIndicator,
  useNavigationAwareness,
} from '@/components/layout/useNavigationAwareness';
import { ShortcutKeycap } from '@/components/shortcuts/ShortcutKeycap';
import { BrandMark } from '@/components/ui/BrandMark';
import { WORKSPACE_ROUTES } from '@/config/navigation';
import { cn, formatCount } from '@/utils';

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  onOpenShortcuts: () => void;
  sidebarRef?: RefObject<HTMLElement | null>;
}

/**
 * Desktop forensic intelligence sidebar.
 * Features collapsible rail mode (72px), full workstation navigation (260px),
 * restrained cyan active illumination, live factual active-dataset context panel,
 * programmatic focus via keyboard shortcut, and roving Up/Down arrow navigation.
 */
export function Sidebar({
  collapsed,
  onToggleCollapse,
  onOpenShortcuts,
  sidebarRef,
}: SidebarProps) {
  const awareness = useNavigationAwareness();

  const workspaceRoutes = WORKSPACE_ROUTES.filter(
    (route) => route.group === 'workspace',
  );
  const systemRoutes = WORKSPACE_ROUTES.filter(
    (route) => route.group === 'system',
  );

  const handleSidebarKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    if (
      event.key !== 'ArrowDown' &&
      event.key !== 'ArrowUp' &&
      event.key !== 'Home' &&
      event.key !== 'End'
    ) {
      return;
    }

    const container = event.currentTarget;
    const items = Array.from(
      container.querySelectorAll<HTMLElement>('[data-sidebar-nav-item="true"]'),
    );
    if (items.length === 0) return;

    const currentIndex = items.findIndex(
      (item) => item === document.activeElement,
    );
    if (currentIndex === -1) return;

    event.preventDefault();
    let nextIndex = currentIndex;
    if (event.key === 'ArrowDown') {
      nextIndex = (currentIndex + 1) % items.length;
    } else if (event.key === 'ArrowUp') {
      nextIndex = (currentIndex - 1 + items.length) % items.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = items.length - 1;
    }

    items[nextIndex]?.focus();
  };

  const hasAnomalies = (awareness.anomalyFindingsCount ?? 0) > 0;

  return (
    <aside
      ref={sidebarRef}
      tabIndex={-1}
      onKeyDown={handleSidebarKeyDown}
      aria-label="Primary workspace navigation"
      data-testid="desktop-sidebar"
      className={cn(
        'hidden lg:flex lg:flex-col lg:shrink-0 border-r border-[var(--dd-border-subtle)] bg-[var(--dd-bg-backdrop)] transition-[width] duration-200 ease-[var(--dd-ease-settle)] focus:outline-none',
        collapsed ? 'w-[72px]' : 'w-[260px]',
      )}
    >
      {/* Brand identity header */}
      <div
        className={cn(
          'flex h-14 items-center border-b border-[var(--dd-border-subtle)]',
          collapsed ? 'justify-center px-3' : 'justify-between px-4',
        )}
      >
        <NavLink
          to="/"
          className="min-w-0 rounded-[var(--dd-radius-sm)] focus-visible:outline-2 focus-visible:outline-[var(--dd-accent-cyan)]"
          aria-label="Data Detective Overview"
        >
          <BrandMark compact={collapsed} />
        </NavLink>

        {!collapsed && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Collapse sidebar"
            aria-expanded={!collapsed}
            title="Collapse sidebar ([ or Ctrl/⌘+B)"
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[var(--dd-radius-sm)] text-[var(--dd-text-muted)] transition-colors hover:bg-[var(--dd-surface-hover)] hover:text-[var(--dd-text-primary)]"
          >
            <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Expand button when collapsed */}
      {collapsed && (
        <div className="flex justify-center border-b border-[var(--dd-border-subtle)] py-2.5">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Expand sidebar"
            aria-expanded={!collapsed}
            title="Expand sidebar ([ or Ctrl/⌘+B)"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-[var(--dd-radius-sm)] text-[var(--dd-text-muted)] transition-colors hover:bg-[var(--dd-surface-hover)] hover:text-[var(--dd-text-primary)]"
          >
            <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Primary analytical navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4">
        {!collapsed && (
          <div className="mb-2.5 px-2.5 font-mono text-[0.65rem] font-medium tracking-[0.09em] text-[var(--dd-text-muted)] uppercase">
            Workspace
          </div>
        )}

        <ul className="space-y-1">
          {workspaceRoutes.map((route) => {
            const Icon = route.icon;
            const indicator = getRouteNavIndicator(route.id, awareness);
            const isAwaitingDataset =
              route.requiresDataset &&
              !awareness.hasDataset &&
              !(route.id === 'reports' && awareness.sessionReportsCount > 0);

            const shortcutTitle = indicator
              ? `${route.label} — ${indicator.title} (G then ${route.shortcutKey})`
              : isAwaitingDataset
                ? `${route.label} — Load a dataset on Overview (G then ${route.shortcutKey})`
                : `${route.label} (G then ${route.shortcutKey})`;

            return (
              <li key={route.id}>
                <NavLink
                  to={route.path}
                  end={route.path === '/'}
                  data-sidebar-nav-item="true"
                  data-dataset-state={
                    isAwaitingDataset ? 'awaiting-dataset' : 'ready'
                  }
                  title={shortcutTitle}
                  className={({ isActive }) =>
                    cn(
                      'group relative flex items-center rounded-[var(--dd-radius-sm)] text-[0.8125rem] font-medium transition-colors duration-150',
                      collapsed
                        ? 'justify-center px-2 py-2.5'
                        : 'justify-between gap-2 px-2.5 py-2',
                      isActive
                        ? 'bg-[var(--dd-accent-cyan-dim)] text-[var(--dd-text-primary)] shadow-[inset_0_0_0_1px_var(--dd-accent-cyan-border)]'
                        : isAwaitingDataset
                          ? 'text-[var(--dd-text-muted)] hover:bg-[var(--dd-surface-primary)] hover:text-[var(--dd-text-secondary)]'
                          : 'text-[var(--dd-text-secondary)] hover:bg-[var(--dd-surface-primary)] hover:text-[var(--dd-text-primary)]',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span className="flex min-w-0 items-center gap-2.5">
                        <Icon
                          className={cn(
                            'h-4 w-4 shrink-0 transition-colors',
                            isActive
                              ? 'text-[var(--dd-accent-cyan)]'
                              : isAwaitingDataset
                                ? 'text-[var(--dd-text-muted)] opacity-55 group-hover:opacity-90'
                                : 'text-[var(--dd-text-muted)] group-hover:text-[var(--dd-text-secondary)]',
                          )}
                          aria-hidden="true"
                        />
                        {!collapsed && (
                          <span className="truncate whitespace-nowrap">
                            {route.label}
                          </span>
                        )}
                      </span>

                      {!collapsed && indicator && (
                        <span
                          data-testid={`sidebar-indicator-${route.id}`}
                          className={cn(
                            'font-mono text-[0.68rem] dd-tabular shrink-0 whitespace-nowrap',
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

      {/* Active Dataset Context Panel (expanded mode only) */}
      {!collapsed && (
        <div
          data-testid="sidebar-dataset-status"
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
                    className="truncate text-[0.75rem] font-medium text-[var(--dd-text-primary)]"
                  >
                    {awareness.datasetFileName}
                  </div>
                  <div className="mt-0.5 font-mono text-[0.65rem] text-[var(--dd-text-muted)] dd-tabular">
                    {awareness.datasetDimensions} · Loaded
                  </div>
                </div>
              </div>

              {(awareness.qualityScore !== null || hasAnomalies) && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--dd-border-subtle)] pt-1.5 font-mono text-[0.65rem] dd-tabular">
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
            <div className="rounded-[var(--dd-radius-sm)] border border-[var(--dd-border-subtle)] bg-[var(--dd-surface-recessed)] px-2.5 py-2 text-[0.75rem] text-[var(--dd-text-secondary)]">
              No dataset loaded
            </div>
          )}
        </div>
      )}

      {/* System section (Settings & Keyboard Shortcuts) */}
      <div className="border-t border-[var(--dd-border-subtle)] px-3 py-3">
        <ul className="space-y-1">
          {systemRoutes.map((route) => {
            const Icon = route.icon;
            const shortcutTitle = `${route.label} (G then ${route.shortcutKey})`;
            return (
              <li key={route.id}>
                <NavLink
                  to={route.path}
                  data-sidebar-nav-item="true"
                  title={shortcutTitle}
                  className={({ isActive }) =>
                    cn(
                      'group flex items-center rounded-[var(--dd-radius-sm)] text-[0.8125rem] font-medium transition-colors duration-150',
                      collapsed
                        ? 'justify-center px-2 py-2.5'
                        : 'justify-between gap-2.5 px-2.5 py-2',
                      isActive
                        ? 'bg-[var(--dd-accent-cyan-dim)] text-[var(--dd-text-primary)] shadow-[inset_0_0_0_1px_var(--dd-accent-cyan-border)]'
                        : 'text-[var(--dd-text-secondary)] hover:bg-[var(--dd-surface-primary)] hover:text-[var(--dd-text-primary)]',
                    )
                  }
                >
                  {({ isActive }) => (
                    <span className="flex min-w-0 items-center gap-2.5">
                      <Icon
                        className={cn(
                          'h-4 w-4 shrink-0 transition-colors',
                          isActive
                            ? 'text-[var(--dd-accent-cyan)]'
                            : 'text-[var(--dd-text-muted)] group-hover:text-[var(--dd-text-secondary)]',
                        )}
                        aria-hidden="true"
                      />
                      {!collapsed && (
                        <span className="truncate whitespace-nowrap">
                          {route.label}
                        </span>
                      )}
                    </span>
                  )}
                </NavLink>
              </li>
            );
          })}

          <li>
            <button
              type="button"
              onClick={onOpenShortcuts}
              data-sidebar-nav-item="true"
              aria-label="Keyboard Shortcuts"
              title="Keyboard Shortcuts (?)"
              className={cn(
                'group flex w-full cursor-pointer items-center rounded-[var(--dd-radius-sm)] text-[0.8125rem] font-medium text-[var(--dd-text-secondary)] transition-colors duration-150 hover:bg-[var(--dd-surface-primary)] hover:text-[var(--dd-text-primary)]',
                collapsed
                  ? 'justify-center px-2 py-2.5'
                  : 'justify-between gap-2.5 px-2.5 py-2',
              )}
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <Keyboard
                  className="h-4 w-4 shrink-0 text-[var(--dd-text-muted)] transition-colors group-hover:text-[var(--dd-text-secondary)]"
                  aria-hidden="true"
                />
                {!collapsed && (
                  <span className="truncate whitespace-nowrap">Shortcuts</span>
                )}
              </span>
              {!collapsed && <ShortcutKeycap keys={['?']} size="sm" />}
            </button>
          </li>
        </ul>
      </div>
    </aside>
  );
}
