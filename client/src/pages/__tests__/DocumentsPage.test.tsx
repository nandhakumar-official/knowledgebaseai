import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import * as api from '../../lib/api';
import { ToastProvider } from '../../lib/toast';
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

  it('shows extracted key points and dates in a toast instead of inside the document pane', async () => {
    vi.mocked(api.fetchDocuments).mockResolvedValue([
      {
        id: 'd1',
        title: 'Project Plan',
        filename: 'plan.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 2048,
        pageCount: 1,
        preview: 'Launch on Oct 12.',
        createdAt: '2026-12-18T00:00:00.000Z',
        updatedAt: '2026-12-18T00:00:00.000Z',
      },
    ]);
    vi.mocked(api.fetchDocument).mockResolvedValue({
      id: 'd1',
      title: 'Project Plan',
      filename: 'plan.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 2048,
      pageCount: 1,
      preview: 'Launch on Oct 12.',
      createdAt: '2026-12-18T00:00:00.000Z',
      updatedAt: '2026-12-18T00:00:00.000Z',
      pages: [{ pageNumber: 1, text: 'Launch on Oct 12 with full RAG support.' }],
    });
    vi.mocked(api.extractDocumentInsights).mockResolvedValue({
      summary: 'Short plan covering the October release.',
      keyPoints: [{ point: 'Includes full RAG support', pageNumber: 1 }],
      dates: [{ date: 'Oct 12', event: 'Release launch', pageNumber: 1 }],
    });

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <ToastProvider>
        <QueryClientProvider client={client}>
          <MemoryRouter>
            <DocumentsPage />
          </MemoryRouter>
        </QueryClientProvider>
      </ToastProvider>,
    );

    const insightsButton = await screen.findByRole(
      'button',
      { name: /key points & dates/i },
      { timeout: 3000 },
    );
    await userEvent.click(insightsButton);

    const toast = await screen.findByRole('status', undefined, { timeout: 3000 });
    expect(toast).toHaveTextContent('Short plan covering the October release.');
    expect(toast).toHaveTextContent('Includes full RAG support (p. 1)');
    expect(toast).toHaveTextContent('Oct 12: Release launch (p. 1)');
    expect(screen.queryByText(/extracted insights/i)).not.toBeInTheDocument();
  });

  it('shows a plain-English error toast when AI extraction fails', async () => {
    vi.mocked(api.fetchDocuments).mockResolvedValue([
      {
        id: 'd1',
        title: 'Project Plan',
        filename: 'plan.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 2048,
        pageCount: 1,
        preview: 'Launch on Oct 12.',
        createdAt: '2026-12-18T00:00:00.000Z',
        updatedAt: '2026-12-18T00:00:00.000Z',
      },
    ]);
    vi.mocked(api.fetchDocument).mockResolvedValue({
      id: 'd1',
      title: 'Project Plan',
      filename: 'plan.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 2048,
      pageCount: 1,
      preview: 'Launch on Oct 12.',
      createdAt: '2026-12-18T00:00:00.000Z',
      updatedAt: '2026-12-18T00:00:00.000Z',
      pages: [{ pageNumber: 1, text: 'Launch on Oct 12.' }],
    });
    const rawApiErr = Object.assign(
      new Error('Gemini request failed (429): {"error":"quota exceeded"}'),
      { status: 429 },
    );
    vi.mocked(api.extractDocumentInsights).mockRejectedValue(rawApiErr);

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <ToastProvider>
        <QueryClientProvider client={client}>
          <MemoryRouter>
            <DocumentsPage />
          </MemoryRouter>
        </QueryClientProvider>
      </ToastProvider>,
    );

    const insightsButton = await screen.findByRole(
      'button',
      { name: /key points & dates/i },
      { timeout: 3000 },
    );
    await userEvent.click(insightsButton);

    const alertToast = await screen.findByRole('alert', undefined, { timeout: 3000 });
    expect(alertToast).toHaveTextContent('Could not extract key points');
    expect(alertToast).toHaveTextContent(/AI service is busy right now/i);
    expect(alertToast).not.toHaveTextContent('quota exceeded');
  });

  it('shows storage limit error toast and skips upload when 15 MB quota would be exceeded', async () => {
    vi.clearAllMocks();
    vi.mocked(api.fetchDocuments).mockResolvedValue([
      {
        id: 'd1',
        title: 'Large Archive',
        filename: 'archive.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 15 * 1024 * 1024,
        pageCount: 10,
        preview: 'Big doc...',
        createdAt: '2026-12-18T00:00:00.000Z',
        updatedAt: '2026-12-18T00:00:00.000Z',
      },
    ]);
    vi.mocked(api.fetchDocument).mockResolvedValue({
      id: 'd1',
      title: 'Large Archive',
      filename: 'archive.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 15 * 1024 * 1024,
      pageCount: 10,
      preview: 'Big doc...',
      createdAt: '2026-12-18T00:00:00.000Z',
      updatedAt: '2026-12-18T00:00:00.000Z',
      pages: [{ pageNumber: 1, text: 'Archive page 1' }],
    });

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <ToastProvider>
        <QueryClientProvider client={client}>
          <MemoryRouter>
            <DocumentsPage />
          </MemoryRouter>
        </QueryClientProvider>
      </ToastProvider>,
    );

    await screen.findByText('15.00 MB / 15 MB', undefined, { timeout: 3000 });

    const fileInput = screen.getByLabelText(/document file/i);
    const nextFile = new File(['hello'], 'new-note.txt', { type: 'text/plain' });
    await userEvent.upload(fileInput, nextFile);
    await userEvent.click(screen.getByRole('button', { name: /^upload$/i }));

    const alertToast = await screen.findByRole('alert', undefined, { timeout: 3000 });
    expect(alertToast).toHaveTextContent('Storage limit reached');
    expect(alertToast).toHaveTextContent(/15 MB storage limit/i);
    expect(api.uploadDocument).not.toHaveBeenCalled();
  });
});
