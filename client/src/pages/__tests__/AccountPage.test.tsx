import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import * as api from '../../lib/api';
import { AccountPage } from '../AccountPage';

vi.mock('../../lib/api');

describe('AccountPage', () => {
  it('shows profile details and deletes account after typing DELETE', async () => {
    vi.mocked(api.fetchMe).mockResolvedValue({
      id: 'u1',
      name: 'Nandha',
      email: 'nandha@example.com',
      authProvider: 'local',
      createdAt: '2026-12-18T00:00:00.000Z',
    });
    vi.mocked(api.deleteAccount).mockResolvedValue({ ok: true });

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <AccountPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Nandha' })).toBeInTheDocument();
    });

    await userEvent.click(screen.getByRole('button', { name: /delete my account/i }));
    const confirmInput = screen.getByLabelText(/type delete/i);
    await userEvent.type(confirmInput, 'DELETE');
    await userEvent.click(screen.getByRole('button', { name: /permanently delete account/i }));

    await waitFor(() => {
      expect(api.deleteAccount).toHaveBeenCalledTimes(1);
    });
  });
});
