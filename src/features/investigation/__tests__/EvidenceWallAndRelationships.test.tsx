import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { AppWorkspace } from '@/App';

function createCsvFile(name: string, content: string): File {
  return new File([content], name, { type: 'text/csv' });
}

function buildAuditCsv(): string {
  const lines = ['OrderID,Region,Amount,Notes'];
  for (let i = 1; i <= 20; i += 1) {
    const amount = i === 20 ? 9500 : 100 + i;
    const notes = i === 20 ? '' : 'verified';
    lines.push(`ORD-${1000 + i},${i % 2 === 0 ? 'North' : 'South'},${amount},${notes}`);
  }
  return lines.join('\n');
}

function renderWorkspace(initialEntry = '/') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <AppWorkspace initialSkipBoot />
    </MemoryRouter>,
  );
}

describe('Milestone C — Interactive Evidence Wall & 4-Stage Forensic Relationship Builder', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it('supports spatial wall cards, 4-stage relationship creation/editing/deletion, keyboard nudging, zoom/minimap, and safe preference persistence', async () => {
    const user = userEvent.setup();
    renderWorkspace('/');

    // 1. Upload dataset and navigate to Investigation Center -> Create Case
    await user.upload(
      screen.getByTestId('evidence-file-input'),
      createCsvFile('wall_audit.csv', buildAuditCsv()),
    );
    await user.click(
      await screen.findByRole('button', { name: 'Import Dataset' }),
    );
    await screen.findByTestId('dataset-profiling-section');

    await user.keyboard('gi');
    const workspace = await screen.findByTestId('investigation-center-workspace');
    const createButtons = within(workspace).getAllByRole('button', {
      name: /Create Case/i,
    });
    await user.click(createButtons[createButtons.length - 1]!);

    const caseDetail = await screen.findByTestId('investigation-case-detail');

    // 2. Attach an additional Column so there are at least 2 connectable evidence items on the wall
    const board = within(caseDetail).getByTestId('case-evidence-board');
    await user.click(within(board).getByTestId('toggle-add-evidence-button'));
    const picker = within(board).getByTestId('case-evidence-picker');
    await user.click(within(picker).getByRole('tab', { name: /Columns/i }));
    const colButtons = within(picker).getAllByRole('button', {
      name: 'Attach Column',
    });
    await user.click(colButtons[0]!);
    await user.click(within(board).getByTestId('toggle-add-evidence-button'));

    // 3. Verify spatial wall canvas & minimap render + zoom & snap preferences persist to row-free localStorage
    const canvas = within(board).getByTestId('evidence-wall-canvas');
    expect(canvas).toBeInTheDocument();
    expect(within(canvas).getByTestId('wall-minimap')).toBeInTheDocument();

    await user.click(within(board).getByRole('button', { name: 'Snap Grid' }));
    const storedPrefs = window.localStorage.getItem('dd_evidence_wall_prefs');
    expect(storedPrefs).not.toBeNull();
    expect(storedPrefs).toContain('"snapToGrid":true');
    expect(storedPrefs).not.toContain('wall_audit.csv');

    await user.click(within(canvas).getByRole('button', { name: 'Zoom in' }));
    expect(canvas).toHaveTextContent('104%');

    // Keyboard nudge updates card position cleanly without page scroll
    const firstCard = canvas.querySelector<HTMLElement>('[data-wall-card="true"]')!;
    const beforeTransform = firstCard.style.transform;
    firstCard.focus();
    fireEvent.keyDown(firstCard, { key: 'ArrowRight', shiftKey: true });
    expect(firstCard.style.transform).not.toBe(beforeTransform);

    // 4. Launch 4-Stage Forensic Relationship Builder
    await user.click(within(board).getByTestId('open-connect-evidence-button'));
    const modal = await screen.findByTestId('connect-evidence-modal');

    // Stage 1: Select relationship type ("Temporal Relationship") & color ("Amber")
    await user.click(
      within(modal).getByRole('radio', { name: /Temporal Relationship/i }),
    );
    await user.click(within(modal).getByRole('button', { name: /Continue/i }));

    // Stage 2: Reasoning, explanation, supporting observations, strength
    const relTitleInput = within(modal).getByLabelText('Relationship Title');
    await user.clear(relTitleInput);
    await user.type(relTitleInput, 'Outlier aligns with column baseline');

    await user.type(
      within(modal).getByLabelText(/Investigator Explanation/i),
      'The flagged outlier concentrates in the inspected Amount column.',
    );
    await user.type(
      within(modal).getByLabelText('Add supporting observation'),
      'Row #20 sits far above the IQR fence',
    );
    await user.click(within(modal).getByRole('button', { name: 'Add' }));
    await user.click(within(modal).getByRole('button', { name: /Strong/i }));
    await user.click(within(modal).getByRole('button', { name: /Continue/i }));

    // Stage 3: Review & verify unrated investigator confidence stays "Unassessed"
    const reviewStage = await within(modal).findByTestId(
      'relationship-review-stage',
    );
    expect(reviewStage).toHaveTextContent('Unassessed');
    expect(reviewStage).toHaveTextContent('Row #20 sits far above the IQR fence');

    // Stage 4: Establish Connection
    await user.click(
      within(modal).getByRole('button', { name: /Establish Connection/i }),
    );
    expect(
      await within(modal).findByTestId('relationship-established-stage'),
    ).toBeInTheDocument();
    await user.click(within(modal).getByRole('button', { name: /Done/i }));

    // 5. Inspect established string in Contextual Inspector, navigate away & back, edit, and delete
    const inspector = within(caseDetail).getByTestId(
      'selected-relationship-inspector',
    );
    expect(inspector).toHaveTextContent('Outlier aligns with column baseline');
    expect(inspector).toHaveTextContent('Row #20 sits far above the IQR fence');

    // Navigate away to Explorer and back to Investigation -> reopen CASE-001 to confirm session persistence
    await user.keyboard('ge');
    await screen.findByTestId('dataset-explorer-page');
    await user.keyboard('gi');
    const invOverview = await screen.findByTestId(
      'investigation-center-workspace',
    );
    const caseCard = within(invOverview).getByTestId('case-card-CASE-001');
    await user.click(
      within(caseCard).getByRole('button', { name: /Open Case/i }),
    );
    const reopenedDetail = await screen.findByTestId('investigation-case-detail');
    expect(reopenedDetail).toHaveTextContent('Outlier aligns with column baseline');

    // Click string badge on the wall, reopen Relationship Builder in Edit mode, and save updated title
    const stringBadge = reopenedDetail.querySelector<HTMLElement>(
      '[data-testid^="wall-string-"]',
    )!;
    fireEvent.click(stringBadge);

    const relInspector = await within(reopenedDetail).findByTestId(
      'selected-relationship-inspector',
    );
    await user.click(
      within(relInspector).getByRole('button', { name: /Edit Relationship/i }),
    );
    const editModal = await screen.findByTestId('connect-evidence-modal');
    await user.click(within(editModal).getByRole('button', { name: /Continue/i }));
    const editTitle = within(editModal).getByLabelText('Relationship Title');
    await user.clear(editTitle);
    await user.type(editTitle, 'Edited Outlier Relationship');
    await user.click(within(editModal).getByRole('button', { name: /Continue/i }));
    await user.click(within(editModal).getByRole('button', { name: /Save Changes/i }));
    await user.click(within(editModal).getByRole('button', { name: /Done/i }));

    expect(relInspector).toHaveTextContent('Edited Outlier Relationship');

    // Delete relationship with confirmation
    await user.click(within(relInspector).getByRole('button', { name: /^Remove$/i }));
    await user.click(
      within(relInspector).getByRole('button', { name: /Confirm Remove/i }),
    );
    expect(
      within(reopenedDetail).queryByTestId('selected-relationship-inspector'),
    ).not.toBeInTheDocument();
  }, 20_000);
});
