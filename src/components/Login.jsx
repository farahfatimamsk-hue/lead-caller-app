import { useState } from 'react'
import { supabase } from '../lib/supabase'

export default function Login() {
  const [mode, setMode] = useState('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    setNotice('')

    try {
      if (mode === 'signin') {
        const { error: err } = await supabase.auth.signInWithPassword({
          email,
          password,
        })
        if (err) throw err
      } else {
        const { data, error: err } = await supabase.auth.signUp({
          email,
          password,
        })
        if (err) throw err
        if (!data.session) {
          setNotice('Account created. Check your email to confirm, then sign in.')
        }
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="sidebar-grad flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-[420px] rounded-[26px] bg-white p-7 shadow-2xl">
        <div className="text-ink-soft text-[13px]">Dashboard</div>
        <h1 className="mt-1 text-[26px] leading-tight font-extrabold">
          Lead Profile
          <br />
          Calling App
        </h1>
        <p className="text-ink-soft mt-3 text-[14px]">
          This list holds business owners&rsquo; names and phone numbers. Sign in
          to continue.
        </p>

        <form onSubmit={submit} className="mt-5">
          <label className="block text-[14px] font-bold">
            Email
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              className="border-brand-300 mt-2 mb-3 w-full rounded-[13px] border px-3 py-3 text-[15px] outline-none"
            />
          </label>

          <label className="block text-[14px] font-bold">
            Password
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={
                mode === 'signin' ? 'current-password' : 'new-password'
              }
              className="border-brand-300 mt-2 w-full rounded-[13px] border px-3 py-3 text-[15px] outline-none"
            />
          </label>

          {error && (
            <p className="mt-3 rounded-xl bg-[#fff1ec] px-3 py-2 text-[14px] font-semibold text-[#8c2d12]">
              {error}
            </p>
          )}
          {notice && (
            <p className="mt-3 rounded-xl bg-[#e9fbf4] px-3 py-2 text-[14px] font-semibold text-[#14694c]">
              {notice}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="bg-brand-600 mt-4 w-full rounded-[16px] px-4 py-3.5 font-black text-white disabled:opacity-50"
          >
            {busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : 'Create account'}
          </button>
        </form>

        <button
          type="button"
          onClick={() => {
            setMode(mode === 'signin' ? 'signup' : 'signin')
            setError('')
            setNotice('')
          }}
          className="text-brand-600 mt-4 w-full text-[14px] font-bold"
        >
          {mode === 'signin'
            ? 'No account yet? Create one'
            : 'Already have an account? Sign in'}
        </button>
      </div>
    </div>
  )
}
