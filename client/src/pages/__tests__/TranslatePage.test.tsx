import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import * as api from '../../lib/api';
import { TranslatePage } from '../TranslatePage';

vi.mock('../../lib/api');

describe('TranslatePage', () => {
  it('translates custom text into Tanglish and displays output', async () => {
    vi.mocked(api.fetchNotes).mockResolvedValue([]);
    vi.mocked(api.translateNoteOrText).mockResolvedValue({
      translatedText: 'Naalaiku 10 AM ku meeting irukku.',
      sourceLanguage: 'auto',
      targetLanguage: 'tanglish',
      detectedLanguage: 'english',
    });

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <TranslatePage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await userEvent.click(screen.getByRole('button', { name: /custom text/i }));
    await userEvent.selectOptions(screen.getByLabelText(/target language/i), 'tanglish');
    await userEvent.type(
      screen.getByLabelText(/text to translate/i),
      'There is a meeting tomorrow at 10 AM.',
    );
    await userEvent.click(screen.getByRole('button', { name: /^translate$/i }));

    await waitFor(() => {
      expect(screen.getByText('Naalaiku 10 AM ku meeting irukku.')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /save as new note/i })).toBeInTheDocument();
    });
  });
});
