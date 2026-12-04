import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError, PASSWORD_CHANGE_EVENT, UNAUTHORIZED_EVENT } from '../src/api/client';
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
    vi.spyOn(api, 'authStatus').mockResolvedValue({ authenticated: true, passwordConfigured: true, mustChangePassword: false });
    renderGate();
    expect(await screen.findByText('Secret diary')).toBeInTheDocument();
  });

  it('logs in and shows an error for a wrong password', async () => {
    vi.spyOn(api, 'authStatus').mockResolvedValue({ authenticated: false, passwordConfigured: true, mustChangePassword: false });
    const login = vi
      .spyOn(api, 'login')
      .mockRejectedValueOnce(new ApiError(401, 'wrong_password', 'Wrong password'))
      .mockResolvedValueOnce({ authenticated: true, passwordConfigured: true, mustChangePassword: false });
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
    vi.spyOn(api, 'authStatus').mockResolvedValue({ authenticated: true, passwordConfigured: true, mustChangePassword: false });
    renderGate();
    await screen.findByText('Secret diary');
    act(() => {
      window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
    });
    expect(await screen.findByLabelText('Password')).toBeInTheDocument();
    expect(screen.queryByText('Secret diary')).toBeNull();
  });

  it('explains when no password is configured', async () => {
    vi.spyOn(api, 'authStatus').mockResolvedValue({ authenticated: false, passwordConfigured: false, mustChangePassword: false });
    renderGate();
    expect(await screen.findByRole('alert')).toHaveTextContent('DIARY_PASSWORD');
  });

  it('requires a new password after logging in with the default one', async () => {
    vi.spyOn(api, 'authStatus').mockResolvedValue({ authenticated: false, passwordConfigured: true, mustChangePassword: false });
    vi.spyOn(api, 'login').mockResolvedValue({ authenticated: true, passwordConfigured: true, mustChangePassword: true });
    const change = vi.spyOn(api, 'changePassword').mockResolvedValue({ ok: true });
    renderGate();
    await userEvent.type(await screen.findByLabelText('Password'), 'changeme{Enter}');

    expect(await screen.findByRole('heading', { name: /choose a new password/i })).toBeInTheDocument();
    expect(screen.queryByText('Secret diary')).toBeNull();
    // The password typed at login is not asked again.
    expect(screen.queryByLabelText('Current password')).toBeNull();
    const save = screen.getByRole('button', { name: /save password/i });
    await userEvent.type(screen.getByLabelText('New password'), 'short');
    expect(screen.getByText(/at least 8 characters/i)).toHaveClass('field-error');
    await userEvent.clear(screen.getByLabelText('New password'));
    await userEvent.type(screen.getByLabelText('New password'), 'my-own-pass');
    await userEvent.type(screen.getByLabelText('Repeat new password'), 'my-own-pass');
    expect(save).toBeEnabled();
    await userEvent.click(save);

    expect(await screen.findByText('Secret diary')).toBeInTheDocument();
    expect(change).toHaveBeenCalledWith('changeme', 'my-own-pass');
  });

  it('asks for the current password when the change is required after a reload', async () => {
    vi.spyOn(api, 'authStatus').mockResolvedValue({ authenticated: true, passwordConfigured: true, mustChangePassword: false });
    renderGate();
    await screen.findByText('Secret diary');
    act(() => {
      window.dispatchEvent(new Event(PASSWORD_CHANGE_EVENT));
    });
    expect(await screen.findByLabelText('Current password')).toBeInTheDocument();
  });
});
