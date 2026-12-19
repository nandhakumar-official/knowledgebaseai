import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import * as api from '../lib/api';

vi.mock('../lib/api');

describe('App Navigation & Footer', () => {
  beforeEach(() => {
    vi.mocked(api.fetchAuthProviders).mockResolvedValue({ google: false, local: true });
    vi.mocked(api.fetchMe).mockResolvedValue({
      id: 'u1',
      name: 'Nandha',
      email: 'nandha@example.com',
      authProvider: 'local',
      createdAt: '2026-12-18T00:00:00.000Z',
    });
    vi.mocked(api.fetchDashboard).mockResolvedValue({
      counts: { notes: 1, documents: 1 },
      recentActivity: [],
    });
  });

  it('toggles the hamburger menu and renders simplified footer without tech stack', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <App />
      </QueryClientProvider>,
    );

    const hamburger = await screen.findByRole('button', { name: /toggle navigation menu/i });
    expect(hamburger).toHaveAttribute('aria-expanded', 'false');

    await userEvent.click(hamburger);
    expect(hamburger).toHaveAttribute('aria-expanded', 'true');

    expect(screen.getByText(/Built by/i)).toHaveTextContent('Built by NandhaKumar Chinnasami');
    expect(screen.queryByText(/MERN \+ TypeScript \+ RAG \+ MCP/i)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^About$/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^Portfolio$/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^GitHub$/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^LinkedIn$/i })).toBeInTheDocument();
  });
});
