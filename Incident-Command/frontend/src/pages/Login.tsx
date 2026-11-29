import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Button, Field, Input, Notice } from '../components/UI';

export function Login() {
  const { login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [organizationSlug, setOrganizationSlug] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login({ username, password, organization_slug: organizationSlug.trim() });
      toast.success('Authenticated. Welcome to the command center.');
      const from = (location.state as { from?: string } | null)?.from || '/dashboard';
      navigate(from, { replace: true });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to sign in');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-backdrop" />
      <div className="auth-card">
        <div className="auth-brand">
          <span className="auth-mark">S</span>
          <span><strong>SENTINEL</strong><small>Incident Command</small></span>
        </div>
        <div className="auth-heading">
          <h1>Welcome back</h1>
          <p>Sign in with your organization slug to access your secure workspace.</p>
        </div>
        <form onSubmit={submit} className="auth-form">
          <Field label="Organization slug" htmlFor="slug">
            <Input id="slug" value={organizationSlug} onChange={(event) => setOrganizationSlug(event.target.value)} placeholder="acme-response" required autoComplete="organization" />
          </Field>
          <Field label="Username" htmlFor="username">
            <Input id="username" value={username} onChange={(event) => setUsername(event.target.value)} placeholder="ops.admin" required autoComplete="username" />
          </Field>
          <Field label="Password" htmlFor="password">
            <Input id="password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="••••••••" required autoComplete="current-password" />
          </Field>
          {error && <Notice kind="error">{error}</Notice>}
          <Button type="submit" loading={submitting} className="button-full">Sign in securely</Button>
        </form>
        <p className="auth-footer">New organization? <Link to="/register">Create a workspace</Link></p>
        <Link className="auth-home" to="/">← Back to overview</Link>
      </div>
    </div>
  );
}
