import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import * as api from '../../lib/api';
import { DashboardPage } from '../DashboardPage';

vi.mock('../../lib/api');

describe('DashboardPage', () => {
  it('displays user welcome, note/document counts, and recent activity', async () => {
    vi.mocked(api.fetchMe).mockResolvedValue({
      id: 'u1',
      name: 'Nandha',
      email: 'nandha@example.com',
      authProvider: 'google',
      createdAt: '2026-12-18T00:00:00.000Z',
    });
    vi.mocked(api.fetchHealth).mockResolvedValue({
      status: 'ok',
      service: 'mern-rag-mcp-server',
      database: 'connected',
      timestamp: '2026-12-18T00:00:00.000Z',
    });
    vi.mocked(api.fetchDashboard).mockResolvedValue({
      counts: { notes: 3, documents: 2 },
      recentActivity: [
        {
          id: 'n1',
          type: 'note',
          title: 'Architecture Notes',
          updatedAt: '2026-12-18T12:00:00.000Z',
        },
      ],
    });

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <DashboardPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText(/welcome back, nandha/i)).toBeInTheDocument();
      expect(screen.getByText('3')).toBeInTheDocument();
      expect(screen.getByText('2')).toBeInTheDocument();
      expect(screen.getByText('Architecture Notes')).toBeInTheDocument();
    });
  });
});
