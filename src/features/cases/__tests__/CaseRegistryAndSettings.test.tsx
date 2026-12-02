import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppWorkspace } from '@/App';
import { AGENCY_SETTINGS_STORAGE_KEY } from '@/config/agencySettings';

function createCsvFile(name: string, content: string): File {
  return new File([content], name, { type: 'text/csv' });
}

const LEDGER_CSV = [
  'record_id,region,amount',
  'R-01,North,100',
  'R-02,North,105',
  'R-03,South,98',
  'R-04,South,99999',
].join('\n');

describe('Milestone E Part 3 — Case Registry & Agency Configuration', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          new Response(
            JSON.stringify({
              ok: true,
              configured: false,
              investigationEnabled: false,
              model: 'gemini-4-hydrogen',
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        ),
      ),
    );
  });

  it('saves agency defaults on /settings without leaking raw data and honors explicit governance boundaries', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/settings']}>
        <AppWorkspace initialSkipBoot />
      </MemoryRouter>,
    );

    expect(
      await screen.findByTestId('settings-agency-workspace'),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId('settings-capability-boundaries'),
    ).toHaveTextContent(/Role-Based Access Control \(RBAC\) are not implemented/i);

    const unitInput = screen.getByLabelText(/Workspace \/ Unit Name/i);
    await user.clear(unitInput);
    await user.type(unitInput, 'Special Audit Taskforce');

    const investigatorInput = screen.getByLabelText(
      /Default Investigator Name/i,
    );
    await user.type(investigatorInput, 'J. Hawthorne');

    await user.selectOptions(
      screen.getByLabelText(/Default New Case Priority/i),
      'high',
    );

    await user.click(screen.getByTestId('save-agency-prefs-btn'));
    expect(
      await screen.findByTestId('agency-prefs-saved-banner'),
    ).toBeInTheDocument();

    const stored = JSON.parse(
      window.localStorage.getItem(AGENCY_SETTINGS_STORAGE_KEY) ?? '{}',
    ) as { agencyName?: string; defaultInvestigatorName?: string; defaultCasePriority?: string };
    expect(stored.agencyName).toBe('Special Audit Taskforce');
    expect(stored.defaultInvestigatorName).toBe('J. Hawthorne');
    expect(stored.defaultCasePriority).toBe('high');
  });

  it('manages cases on /cases (create, filter, status/priority edit, archive/reopen, and Evidence Wall navigation)', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/cases']}>
        <AppWorkspace initialSkipBoot />
      </MemoryRouter>,
    );

    // Empty state before any case exists
    expect(
      await screen.findByTestId('case-registry-empty-state'),
    ).toBeInTheDocument();

    // Load dataset via Overview intake link
    await user.click(
      screen.getByRole('link', { name: /Go to Overview Intake/i }),
    );
    await user.upload(
      await screen.findByTestId('evidence-file-input'),
      createCsvFile('audit_records.csv', LEDGER_CSV),
    );
    await user.click(
      await screen.findByRole('button', { name: 'Import Dataset' }),
    );
    await screen.findByTestId('overview-loaded-workspace');

    // Navigate to Case Registry via Sidebar
    await user.click(
      screen.getAllByRole('link', { name: /Case Registry/i })[0]!,
    );
    await screen.findByTestId('case-registry-workspace');

    // Create a new case
    await user.click(screen.getByTestId('registry-new-case-btn'));
    await user.type(
      screen.getByLabelText(/Case Title/i),
      'South Region Outlier Inquiry',
    );
    await user.type(
      screen.getByLabelText(/Investigative Mandate/i),
      'Audit 99,999 ledger spike in South region.',
    );
    await user.click(screen.getByTestId('registry-submit-case-btn'));

    const inspector = await screen.findByTestId('registry-case-inspector');
    expect(inspector).toHaveTextContent('South Region Outlier Inquiry');

    // Update status & priority inline
    await user.selectOptions(
      screen.getByTestId('registry-inspector-status'),
      'under_review',
    );
    await user.selectOptions(
      screen.getByTestId('registry-inspector-priority'),
      'critical',
    );
    await waitFor(() => {
      expect(screen.getByTestId('case-registry-workspace')).toHaveTextContent(
        'Under Review · Critical',
      );
    });

    // Archive and toggle Archived Only filter, then reopen and return to active list
    await user.click(screen.getByRole('button', { name: /Archive/i }));
    const archivedToggle = screen.getByLabelText(/Archived Only/i);
    await user.click(archivedToggle);
    await user.click(screen.getByRole('button', { name: /Reopen/i }));
    await user.click(archivedToggle);

    // Open Evidence Wall from registry
    await user.click(screen.getByTestId('registry-open-wall-btn'));
    expect(
      await screen.findByTestId('investigation-case-detail'),
    ).toBeInTheDocument();

    // Ensure no raw dataset rows leaked to localStorage
    const rawStorageDump = JSON.stringify(window.localStorage);
    expect(rawStorageDump).not.toContain('99999');
    expect(rawStorageDump).not.toContain('audit_records.csv');
  });
});
