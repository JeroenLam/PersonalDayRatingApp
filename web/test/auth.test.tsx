import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError, UNAUTHORIZED_EVENT } from '../src/api/client';
import { AuthGate } from '../src/auth/AuthGate';

afterEach(() => vi.restoreAllMocks());

const renderGate = () =>
  render(
    <AuthGate>
      <p>Secret diary</p>
    </AuthGate>,
  );

describe('AuthGate', () => {
  it('shows the app when already signed in', async () => {
    vi.spyOn(api, 'authStatus').mockResolvedValue({ authenticated: true, passwordConfigured: true });
    renderGate();
    expect(await screen.findByText('Secret diary')).toBeInTheDocument();
  });

  it('logs in and shows an error for a wrong password', async () => {
    vi.spyOn(api, 'authStatus').mockResolvedValue({ authenticated: false, passwordConfigured: true });
    const login = vi
      .spyOn(api, 'login')
      .mockRejectedValueOnce(new ApiError(401, 'wrong_password', 'Wrong password'))
      .mockResolvedValueOnce({ authenticated: true, passwordConfigured: true });
    renderGate();
    const input = await screen.findByLabelText('Password');
    expect(screen.queryByText('Secret diary')).toBeNull();

    await userEvent.type(input, 'bad{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent('Wrong password');

    await userEvent.type(screen.getByLabelText('Password'), 'good');
    await userEvent.click(screen.getByRole('button', { name: /log in/i }));
    expect(await screen.findByText('Secret diary')).toBeInTheDocument();
    expect(login).toHaveBeenLastCalledWith('good');
  });

  it('returns to the login screen when a request is unauthorized', async () => {
    vi.spyOn(api, 'authStatus').mockResolvedValue({ authenticated: true, passwordConfigured: true });
    renderGate();
    await screen.findByText('Secret diary');
    act(() => {
      window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
    });
    expect(await screen.findByLabelText('Password')).toBeInTheDocument();
    expect(screen.queryByText('Secret diary')).toBeNull();
  });

  it('explains when no password is configured', async () => {
    vi.spyOn(api, 'authStatus').mockResolvedValue({ authenticated: false, passwordConfigured: false });
    renderGate();
    expect(await screen.findByRole('alert')).toHaveTextContent('DIARY_PASSWORD');
  });
});
