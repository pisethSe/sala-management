// @vitest-environment jsdom
import React from 'react';
import { render, screen, waitFor, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Stub the Supabase browser client before the module under test imports it.
const authMock = {
  getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
  onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
  signInWithPassword: vi.fn().mockResolvedValue({ data: { session: { user: { app_metadata: { role: 'Admin' } } } }, error: null }),
  signUp: vi.fn().mockResolvedValue({ data: {}, error: null }),
  signOut: vi.fn().mockResolvedValue({ error: null }),
};
vi.mock('@/lib/supabase/client', () => ({ createClient: () => ({ auth: authMock }) }));

// The UI primitives only need to render as plain elements.
vi.mock('@/components/ui/skeleton', () => ({ Skeleton: ({ className }) => <div className={className} /> }));

const load = () => import('./LoginScreen');

const DEMO = [
  ['admin@sala-school.com', 'Admin'],
  ['teacher@sala-school.com', 'Teacher'],
  ['accountant@sala-school.com', 'Accountant'],
];

afterEach(() => { cleanup(); vi.clearAllMocks(); });

const sessionOf = role => ({ user: { email: 'admin@sala-school.com', app_metadata: role ? { role } : {} } });

const loadProvider = () => import('./AuthProvider').then(m => m.default);

describe('AuthProvider', () => {
  it('renders the app children once a session exists', async () => {
    authMock.getSession.mockResolvedValue({ data: { session: sessionOf('Admin') } });
    const Provider = await loadProvider();
    render(<Provider><div>APP CONTENT</div></Provider>);
    await waitFor(() => expect(screen.getByText('APP CONTENT')).toBeDefined());
    expect(screen.queryByText('Sala Secondary School')).toBeNull();
  });

  it('shows the login screen when signed out', async () => {
    authMock.getSession.mockResolvedValue({ data: { session: null } });
    const Provider = await loadProvider();
    render(<Provider><div>APP CONTENT</div></Provider>);
    await waitFor(() => expect(screen.getByText('Sala Secondary School')).toBeDefined());
    expect(screen.queryByText('APP CONTENT')).toBeNull();
  });

  it('exposes the role from app_metadata', async () => {
    authMock.getSession.mockResolvedValue({ data: { session: sessionOf('Accountant') } });
    const Mod = await import('./AuthProvider');
    let ctx;
    const Probe = () => { ctx = Mod.useAuth(); return null; };
    render(<Mod.default><Probe /></Mod.default>);
    await waitFor(() => expect(ctx).not.toBeNull());
    expect(ctx.role).toBe('Accountant');
  });

  it('defaults the role to Admin when app_metadata has none', async () => {
    authMock.getSession.mockResolvedValue({ data: { session: sessionOf(null) } });
    const Mod = await import('./AuthProvider');
    let ctx;
    const Probe = () => { ctx = Mod.useAuth(); return null; };
    render(<Mod.default><Probe /></Mod.default>);
    await waitFor(() => expect(ctx).not.toBeNull());
    expect(ctx.role).toBe('Admin');
  });

  it('signs out through supabase', async () => {
    authMock.getSession.mockResolvedValue({ data: { session: sessionOf('Admin') } });
    const Mod = await import('./AuthProvider');
    let ctx;
    const Probe = () => { ctx = Mod.useAuth(); return null; };
    render(<Mod.default><Probe /></Mod.default>);
    await waitFor(() => expect(ctx).not.toBeNull());
    ctx.signOut();
    expect(authMock.signOut).toHaveBeenCalled();
  });
});

describe('LoginScreen', () => {
  beforeEach(async () => {
    authMock.getSession.mockResolvedValue({ data: { session: null } });
    authMock.signInWithPassword.mockResolvedValue({ data: { session: {} }, error: null });
    authMock.signInWithPassword.mockClear();
  });

  it('renders the school name and sign-in description', async () => {
    const LoginScreen = (await load()).default;
    render(<LoginScreen />);
    expect(screen.getByText('Sala Secondary School')).toBeDefined();
    expect(screen.getByText(/School management system\. Sign in to continue\./)).toBeDefined();
  });

  it('shows all three demo accounts with their roles and the shared password', async () => {
    const LoginScreen = (await load()).default;
    const { container } = render(<LoginScreen />);
    const rows = [...container.querySelectorAll('.truncate')].map(n => n.textContent);
    for (const [email, role] of DEMO) {
      expect(rows).toContainEqual(`${role} ${email} · Demo@12345`);
    }
  });

  it('pre-fills the form from a demo row Use button', async () => {
    const LoginScreen = (await load()).default;
    render(<LoginScreen />);
    const [useBtns] = screen.getAllByRole('button', { name: 'Use' });
    await userEvent.click(useBtns);
    expect(screen.getByLabelText('Email').value).toBe('admin@sala-school.com');
    expect(screen.getByLabelText('Password').value).toBe('Demo@12345');
  });

  it('signs in with the credentials typed into the form', async () => {
    const LoginScreen = (await load()).default;
    render(<LoginScreen />);
    await userEvent.type(screen.getByLabelText('Email'), 'admin@sala-school.com');
    await userEvent.type(screen.getByLabelText('Password'), 'Demo@12345');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(authMock.signInWithPassword).toHaveBeenCalledWith({ email: 'admin@sala-school.com', password: 'Demo@12345' });
  });

  it('shows the Supabase error message when sign-in fails', async () => {
    authMock.signInWithPassword.mockResolvedValue({ data: {}, error: { message: 'Invalid login credentials' } });
    const LoginScreen = (await load()).default;
    render(<LoginScreen />);
    await userEvent.type(screen.getByLabelText('Email'), 'admin@sala-school.com');
    await userEvent.type(screen.getByLabelText('Password'), 'wrong');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    await waitFor(() => expect(screen.getByText('Invalid login credentials')).toBeDefined());
  });

  it('trims the email before signing in', async () => {
    const LoginScreen = (await load()).default;
    render(<LoginScreen />);
    await userEvent.type(screen.getByLabelText('Email'), '  admin@sala-school.com  ');
    await userEvent.type(screen.getByLabelText('Password'), 'Demo@12345');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(authMock.signInWithPassword).toHaveBeenCalledWith({ email: 'admin@sala-school.com', password: 'Demo@12345' });
  });

  it('switches to sign-up mode and uses the new-password autocomplete', async () => {
    const LoginScreen = (await load()).default;
    render(<LoginScreen />);
    await userEvent.click(screen.getByRole('button', { name: 'Need an account? Sign up' }));
    expect(screen.getByRole('button', { name: 'Create account' })).toBeDefined();
    expect(screen.getByLabelText('Password').autocomplete).toBe('new-password');
  });

  it('shows the check-your-email card after a successful sign-up', async () => {
    const LoginScreen = (await load()).default;
    render(<LoginScreen />);
    await userEvent.click(screen.getByRole('button', { name: 'Need an account? Sign up' }));
    await userEvent.type(screen.getByLabelText('Email'), 'new@sala-school.com');
    await userEvent.type(screen.getByLabelText('Password'), 'Demo@12345');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
    await waitFor(() => expect(screen.getByText('Check your email')).toBeDefined());
  });
});

describe('demo account data', () => {
  it('exposes exactly one row per role, each with a valid email', async () => {
    const LoginScreen = (await load()).default;
    const { container } = render(<LoginScreen />);
    const rows = [...container.querySelectorAll('.truncate')].map(n => n.textContent);
    expect(rows.length).toBe(DEMO.length);
    DEMO.forEach(([email, role], i) => {
      expect(rows[i]).toContain(role);
      expect(rows[i]).toContain(email);
      expect(rows[i]).toContain('Demo@12345');
    });
  });

  it('renders one Use button per demo row', async () => {
    const LoginScreen = (await load()).default;
    render(<LoginScreen />);
    expect(screen.getAllByRole('button', { name: 'Use' }).length).toBe(DEMO.length);
  });
});