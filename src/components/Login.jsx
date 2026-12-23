import { useState } from 'react'
import Icon from './Icon'
import { supabase } from '../lib/supabase'
import { authRedirect } from '../lib/authRedirect'

/**
 * Sign in only. Accounts are made by an admin, who hands the person their
 * email and password — there is no way to create one from here, because the
 * list behind it is business owners' names and phone numbers.
 */
export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(authRedirect.error ?? '')

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const { error: err } = await supabase.auth.signInWithPassword({ email, password })
      if (err) throw err
    } catch (err) {
      setError(
        /invalid login/i.test(err.message)
          ? 'Email ya password gharat hai. Dobara dekh lijiye.'
          : err.message,
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="sidebar-grad flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-[420px] rounded-[26px] border border-white bg-gradient-to-b from-white to-[#fbfaff] p-7 shadow-[0_30px_80px_#1c184055]">
        <div className="brand-mark mb-4 flex h-[46px] w-[46px] items-center justify-center rounded-[15px]">
          <Icon name="phone" size={22} strokeWidth={2} />
        </div>
        <div className="text-ink-soft text-[13px]">Dashboard</div>
        <h1 className="mt-1 text-[26px] leading-tight font-extrabold">
          Lead Profile
          <br />
          Calling App
        </h1>
        <p className="text-ink-soft mt-3 text-[14px]">
          Is list mein business owners ke naam aur phone numbers hain. Andar
          aane ke liye sign in karein.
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
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              className="border-brand-300 mt-2 w-full rounded-[13px] border px-3 py-3 text-[15px] outline-none"
            />
          </label>

          {error && (
            <p className="mt-3 rounded-xl bg-[#fff1ec] px-3 py-2 text-[14px] font-semibold text-[#8c2d12]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="panel-grad mt-4 w-full rounded-[16px] px-4 py-3.5 font-black text-white shadow-[0_10px_26px_#6558c94d] disabled:opacity-50 disabled:shadow-none"
          >
            {busy ? 'Ek lamha…' : 'Sign in'}
          </button>
        </form>

        <p className="text-ink-soft mt-5 border-t border-[#e9e7f6] pt-4 text-center text-[13px]">
          Account apne admin se milta hai. Password bhool gaye hain to unhein
          kahiye, wo naya bana denge.
        </p>
      </div>
    </div>
  )
}
