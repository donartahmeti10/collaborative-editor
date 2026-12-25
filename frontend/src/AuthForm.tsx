import { useState } from 'react';
import type { FormEvent } from 'react';
import { request } from './api';
import type { Session } from './api';

const AuthForm = ({ onLogin }: { onLogin: (session: Session) => void }) => {
  const [register, setRegister] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const session = await request<Session>(register ? '/register' : '/login', undefined, 'POST',
        register ? { name, email, password } : { email, password });
      onLogin(session);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Request failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen grid place-items-center bg-[#f2f4f7] p-5">
      <section className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-7">
        <h1 className="mb-2 text-2xl font-bold">Collaborative Editor</h1>
        <p className="mb-6 text-sm text-slate-500">{register ? 'Create your account' : 'Sign in to your account'}</p>
        <form className="flex flex-col gap-3" onSubmit={submit}>
          {register && <>
            <label htmlFor="name">Name</label>
            <input id="name" required autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
          </>}
          <label htmlFor="email">Email</label>
          <input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <label htmlFor="password">Password</label>
          <input id="password" type="password" required minLength={10} autoComplete={register ? 'new-password' : 'current-password'}
            value={password} onChange={(e) => setPassword(e.target.value)} />
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          <button className="primary-button mt-2" disabled={loading}>{register ? 'Create account' : 'Sign in'}</button>
        </form>
        <button className="mt-5 text-sm text-[#315bbb]" type="button" onClick={() => { setRegister(!register); setError(''); }}>
          {register ? 'Already have an account? Sign in' : 'Create an account'}
        </button>
      </section>
    </main>
  );
};

export default AuthForm;
