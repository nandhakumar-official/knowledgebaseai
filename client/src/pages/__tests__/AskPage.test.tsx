import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import * as api from '../../lib/api';
import { AskPage } from '../AskPage';

vi.mock('../../lib/api');

describe('AskPage', () => {
  it('submits a question and displays grounded answer with citations', async () => {
    vi.mocked(api.askKnowledgeBase).mockResolvedValue({
      answer: 'Releases happen every Tuesday at 10 AM.',
      grounded: true,
      topScore: 0.91,
      searchMode: 'atlas_vector',
      citations: [
        {
          sourceType: 'document',
          sourceId: 'doc-1',
          sourceTitle: 'Ops Handbook',
          pageNumber: 2,
          score: 0.91,
          excerpt: 'Releases happen every Tuesday at 10 AM.',
        },
      ],
    });

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <AskPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await userEvent.type(
      screen.getByPlaceholderText(/ask a question/i),
      'When do releases happen?',
    );
    await userEvent.click(screen.getByRole('button', { name: /^ask$/i }));

    await waitFor(() => {
      expect(screen.getByText('Grounded Answer')).toBeInTheDocument();
      expect(screen.getByText(/Ops Handbook · Page 2/)).toBeInTheDocument();
    });
  });

  it('displays Outside Knowledge Base badge when query is out of scope', async () => {
    vi.mocked(api.askKnowledgeBase).mockResolvedValue({
      answer: 'No matching information was found in your saved notes or uploaded PDFs.',
      grounded: false,
      kind: 'out_of_scope',
      topScore: 0.55,
      searchMode: 'atlas_vector',
      citations: [],
    });

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <AskPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await userEvent.type(screen.getByPlaceholderText(/ask a question/i), 'Unknown topic?');
    await userEvent.click(screen.getByRole('button', { name: /^ask$/i }));

    await waitFor(() => {
      expect(screen.getByText('Outside Knowledge Base')).toBeInTheDocument();
      expect(
        screen.getByText('No matching information was found in your saved notes or uploaded PDFs.'),
      ).toBeInTheDocument();
    });
  });
});
