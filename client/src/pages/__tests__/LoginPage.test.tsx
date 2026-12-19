import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import * as api from '../../lib/api';
import { ToastProvider } from '../../lib/toast';
import { LoginPage } from '../LoginPage';

vi.mock('../../lib/api');

describe('LoginPage', () => {
  it('renders Sign In, Sign Up toggle, and Google OAuth button when enabled', async () => {
    vi.mocked(api.fetchAuthProviders).mockResolvedValue({ google: true, local: true });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <ToastProvider>
        <QueryClientProvider client={client}>
          <MemoryRouter>
            <LoginPage />
          </MemoryRouter>
        </QueryClientProvider>
      </ToastProvider>,
    );

    expect(screen.getByRole('heading', { name: /sign in/i })).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByRole('link', { name: /continue with google/i })).toBeInTheDocument();
    });

    await userEvent.click(screen.getByRole('button', { name: /^sign up$/i }));
    expect(screen.getByLabelText(/full name/i)).toBeInTheDocument();
  });

  it('submits login credentials and calls loginUser', async () => {
    vi.mocked(api.fetchAuthProviders).mockResolvedValue({ google: false, local: true });
    vi.mocked(api.loginUser).mockResolvedValue({
      token: 'jwt-123',
      user: {
        id: 'u1',
        name: 'Alex',
        email: 'alex@example.com',
        authProvider: 'local',
        createdAt: '2026-12-18T00:00:00.000Z',
      },
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <ToastProvider>
        <QueryClientProvider client={client}>
          <MemoryRouter>
            <LoginPage />
          </MemoryRouter>
        </QueryClientProvider>
      </ToastProvider>,
    );

    await userEvent.type(screen.getByLabelText(/email address/i), 'alex@example.com');
    await userEvent.type(screen.getByLabelText(/^password$/i), 'Password123!');
    const signInButtons = screen.getAllByRole('button', { name: /^sign in$/i });
    await userEvent.click(signInButtons[signInButtons.length - 1]!);

    await waitFor(() => {
      expect(vi.mocked(api.loginUser).mock.calls[0]?.[0]).toEqual({
        email: 'alex@example.com',
        password: 'Password123!',
      });
    });
  });

  it('validates password complexity on Sign Up before submitting', async () => {
    vi.mocked(api.fetchAuthProviders).mockResolvedValue({ google: false, local: true });
    vi.mocked(api.registerUser).mockResolvedValue({
      token: 'jwt-123',
      user: {
        id: 'u1',
        name: 'Alex',
        email: 'alex@example.com',
        authProvider: 'local',
        createdAt: '2026-12-18T00:00:00.000Z',
      },
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <ToastProvider>
        <QueryClientProvider client={client}>
          <MemoryRouter>
            <LoginPage />
          </MemoryRouter>
        </QueryClientProvider>
      </ToastProvider>,
    );

    await userEvent.click(screen.getByRole('button', { name: /^sign up$/i }));
    expect(screen.getByLabelText(/password requirements/i)).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText(/full name/i), 'Alex');
    await userEvent.type(screen.getByLabelText(/email address/i), 'alex@example.com');
    await userEvent.type(screen.getByLabelText(/^password$/i), 'weakpass');
    await userEvent.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/password requirements/i);
    expect(api.registerUser).not.toHaveBeenCalled();

    await userEvent.clear(screen.getByLabelText(/^password$/i));
    await userEvent.type(screen.getByLabelText(/^password$/i), 'StrongPass1!');
    await userEvent.click(screen.getByRole('button', { name: /create account/i }));

    await waitFor(() => {
      expect(vi.mocked(api.registerUser).mock.calls[0]?.[0]).toEqual({
        name: 'Alex',
        email: 'alex@example.com',
        password: 'StrongPass1!',
      });
    });
  });
});
