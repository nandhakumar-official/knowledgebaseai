import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import * as api from '../../lib/api';
import { NotesPage } from '../NotesPage';

vi.mock('../../lib/api');

describe('NotesPage', () => {
  it('lists notes and creates a new note via the form', async () => {
    vi.mocked(api.fetchNotes).mockResolvedValue([
      {
        id: 'n1',
        title: 'Existing Note',
        content: 'Initial note body',
        tags: ['rag'],
        createdAt: '2026-12-18T00:00:00.000Z',
        updatedAt: '2026-12-18T00:00:00.000Z',
      },
    ]);
    vi.mocked(api.createNote).mockResolvedValue({
      id: 'n2',
      title: 'Release Checklist',
      content: 'Verify unit and E2E tests pass.',
      tags: ['qa'],
      createdAt: '2026-12-18T01:00:00.000Z',
      updatedAt: '2026-12-18T01:00:00.000Z',
    });

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <NotesPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Existing Note' })).toBeInTheDocument();
    });

    await userEvent.click(screen.getByRole('button', { name: /new note/i }));
    await userEvent.type(screen.getByLabelText(/^title$/i), 'Release Checklist');
    await userEvent.type(screen.getByLabelText(/tags/i), 'qa');
    await userEvent.type(screen.getByLabelText(/^content$/i), 'Verify unit and E2E tests pass.');
    await userEvent.click(screen.getByRole('button', { name: /create note/i }));

    await waitFor(() => {
      expect(vi.mocked(api.createNote).mock.calls[0]?.[0]).toEqual({
        title: 'Release Checklist',
        content: 'Verify unit and E2E tests pass.',
        tags: ['qa'],
      });
    });
  });
});
