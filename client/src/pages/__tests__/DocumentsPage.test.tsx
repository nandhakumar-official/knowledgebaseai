import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import * as api from '../../lib/api';
import { DocumentsPage } from '../DocumentsPage';

vi.mock('../../lib/api');

describe('DocumentsPage', () => {
  it('renders uploaded documents and page-by-page extracted text', async () => {
    vi.mocked(api.fetchDocuments).mockResolvedValue([
      {
        id: 'd1',
        title: 'System Spec',
        filename: 'spec.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 4096,
        pageCount: 2,
        preview: 'Page one overview...',
        createdAt: '2026-12-18T00:00:00.000Z',
        updatedAt: '2026-12-18T00:00:00.000Z',
      },
    ]);
    vi.mocked(api.fetchDocument).mockResolvedValue({
      id: 'd1',
      title: 'System Spec',
      filename: 'spec.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 4096,
      pageCount: 2,
      preview: 'Page one overview...',
      createdAt: '2026-12-18T00:00:00.000Z',
      updatedAt: '2026-12-18T00:00:00.000Z',
      pages: [
        { pageNumber: 1, text: 'Page one overview text' },
        { pageNumber: 2, text: 'Page two detailed text' },
      ],
    });

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <DocumentsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Page one overview text')).toBeInTheDocument();
      expect(screen.getByText('Page two detailed text')).toBeInTheDocument();
      expect(screen.getByText('Page 1')).toBeInTheDocument();
      expect(screen.getByText('Page 2')).toBeInTheDocument();
    });
  });
});
