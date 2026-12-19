import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import * as api from '../../lib/api';
import { AboutPage } from '../AboutPage';

vi.mock('../../lib/api');

describe('AboutPage', () => {
  it('displays creator links, project motivation, and AI agent architecture cards', () => {
    vi.mocked(api.fetchMe).mockResolvedValue(null);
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
    expect(screen.getByText(/Why I Built This Website & AI Agents/i)).toBeInTheDocument();
    expect(screen.getByText(/Model Context Protocol \(MCP\)/i)).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /Project Architecture & Request Flow Diagram/i }),
    ).toBeInTheDocument();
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
