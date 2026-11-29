import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Button, Field, Input, Notice } from '../components/UI';

type FormState = {
  username: string;
  password: string;
  email: string;
  first_name: string;
  last_name: string;
  organization_name: string;
  organization_slug: string;
};

const initial: FormState = {
  username: '', password: '', email: '', first_name: '', last_name: '', organization_name: '', organization_slug: ''
};

export function Register() {
  const { register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState<FormState>(initial);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const update = (key: keyof FormState) => (event: ChangeEvent<HTMLInputElement>) => {
    setForm((current) => ({ ...current, [key]: event.target.value }));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await register(form);
      toast.success('Organization and administrator account created.');
      navigate('/dashboard', { replace: true });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to register');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page auth-page-wide">
      <div className="auth-backdrop" />
      <div className="auth-card auth-card-wide">
        <div className="auth-brand">
          <span className="auth-mark">S</span>
          <span><strong>SENTINEL</strong><small>Incident Command</small></span>
        </div>
        <div className="auth-heading">
          <h1>Create your command workspace</h1>
          <p>Register your organization and its first administrator or manager account.</p>
        </div>
        <form onSubmit={submit} className="auth-form auth-form-grid">
          <Field label="Organization name" htmlFor="organization_name">
            <Input id="organization_name" value={form.organization_name} onChange={update('organization_name')} required placeholder="Acme Response Team" />
          </Field>
          <Field label="Organization slug" htmlFor="organization_slug" hint="Lowercase letters, numbers and hyphens.">
            <Input id="organization_slug" value={form.organization_slug} onChange={update('organization_slug')} required pattern="[a-z0-9-]+" placeholder="acme-response" />
          </Field>
          <Field label="First name" htmlFor="first_name">
            <Input id="first_name" value={form.first_name} onChange={update('first_name')} required placeholder="Alex" />
          </Field>
          <Field label="Last name" htmlFor="last_name">
            <Input id="last_name" value={form.last_name} onChange={update('last_name')} required placeholder="Morgan" />
          </Field>
          <Field label="Username" htmlFor="username">
            <Input id="username" value={form.username} onChange={update('username')} required autoComplete="username" placeholder="ops.admin" />
          </Field>
          <Field label="Email" htmlFor="email">
            <Input id="email" type="email" value={form.email} onChange={update('email')} required autoComplete="email" placeholder="ops@acme.com" />
          </Field>
          <Field label="Password" htmlFor="password" className="field-wide" hint="Use a strong password for the administrator account.">
            <Input id="password" type="password" value={form.password} onChange={update('password')} required minLength={8} autoComplete="new-password" placeholder="At least 8 characters" />
          </Field>
          {error && <Notice kind="error" >{error}</Notice>}
          <Button type="submit" loading={submitting} className="button-full field-wide">Create workspace</Button>
        </form>
        <p className="auth-footer">Already have an account? <Link to="/login">Sign in</Link></p>
        <Link className="auth-home" to="/">← Back to overview</Link>
      </div>
    </div>
  );
}
