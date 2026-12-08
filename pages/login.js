import { useState } from 'react';
import { useRouter } from 'next/router';
import { signInWithEmailAndPassword, sendPasswordResetEmail } from 'firebase/auth';
import { auth } from '../lib/firebaseClient';

export default function Login() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(false);
  const [resetting, setResetting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setStatus('');
    setLoading(true);
    try {
      await signInWithEmailAndPassword(auth, email, password);
      router.push('/tasks');
    } catch (err) {
      setError('Incorrect email or password.');
    } finally {
      setLoading(false);
    }
  }

  async function handleReset(e) {
    e.preventDefault();
    setError('');
    setStatus('');
    if (!email) {
      setError('Enter your email address first.');
      return;
    }
    setResetting(true);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setStatus('Password reset email sent. Check your inbox (and spam).');
    } catch (err) {
      const code = err && err.code;
      if (code === 'auth/user-not-found') setError('No account found for that email.');
      else if (code === 'auth/invalid-email') setError('Enter a valid email address.');
      else setError('Could not send reset email. Try again.');
    } finally {
      setResetting(false);
    }
  }

  return (
    <div className="auth-screen">
      <form className="auth-card" onSubmit={handleSubmit}>
        <h1>LEMO Dashboard</h1>
        <label>
          Email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
        </label>
        <label>
          Password
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
        </label>
        {error && <p className="form-error">{error}</p>}
        {status && <p className="muted" style={{ marginTop: 8 }}>{status}</p>}
        <button type="submit" disabled={loading}>{loading ? 'Signing in…' : 'Sign in'}</button>
        <button
          type="button"
          onClick={handleReset}
          disabled={resetting}
          style={{ background: 'transparent', color: 'var(--ember)', border: 'none', marginTop: 8, cursor: 'pointer', fontSize: '0.85rem' }}
        >
          {resetting ? 'Sending…' : 'Forgot password?'}
        </button>
      </form>
    </div>
  );
}
