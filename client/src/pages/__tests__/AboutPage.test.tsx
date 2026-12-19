import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as api from '../../lib/api';
import { AboutPage } from '../AboutPage';

vi.mock('../../lib/api');

describe('AboutPage', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    vi.mocked(api.fetchMe).mockResolvedValue(null);
    vi.mocked(api.recordSiteVisit).mockResolvedValue({
      uniqueVisitors: 42,
      totalVisits: 128,
      registeredMembers: 9,
    });
    vi.mocked(api.fetchSiteStats).mockResolvedValue({
      uniqueVisitors: 42,
      totalVisits: 128,
      registeredMembers: 9,
    });
  });

  it('displays creator links, visitor stats, Antigravity motivation, and AI agent architecture cards', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <AboutPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(screen.getByRole('heading', { name: /NandhaKumar Chinnasami/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /portfolio/i })).toHaveAttribute(
      'href',
      'https://nandhakumar-dev.vercel.app/',
    );
    expect(screen.getByRole('link', { name: /linkedin/i })).toHaveAttribute(
      'href',
      'https://www.linkedin.com/in/nandhakumar-chinnasami/',
    );
    expect(screen.getByRole('link', { name: /github/i })).toHaveAttribute(
      'href',
      'https://github.com/nandhakumar-official',
    );
    expect(screen.getByRole('link', { name: /nandhakumarchinnasami@gmail\.com/i })).toHaveAttribute(
      'href',
      'mailto:nandhakumarchinnasami@gmail.com',
    );
    expect(
      screen.getByText(/Built with Antigravity & What It Taught Me About AI Agents/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Built End-to-End with Google Antigravity Prompts/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Model Context Protocol \(MCP\)/i)).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /Project Architecture & Request Flow Diagram/i }),
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('42')).toBeInTheDocument();
      expect(screen.getByText('128')).toBeInTheDocument();
      expect(screen.getByText('9')).toBeInTheDocument();
    });
  });

  it('allows developers to inspect architecture nodes and switch flow tabs', async () => {
    vi.mocked(api.fetchMe).mockResolvedValue(null);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <AboutPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await userEvent.click(screen.getByRole('button', { name: /Google Gemini AI API/i }));
    expect(screen.getByText('server/src/services/geminiService.ts')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /Upload & Indexing/i }));
    expect(screen.getByText(/Rate Limit \+ 15 MB Quota Check/i)).toBeInTheDocument();
  });
});
