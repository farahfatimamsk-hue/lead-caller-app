import { useAuth } from '../lib/AuthContext'
import Icon from './Icon'

/** An account that exists but has been switched off, or never set up. */
export default function NoAccess() {
  const { user, signOut } = useAuth()

  return (
    <div className="sidebar-grad flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-[440px] rounded-[26px] bg-white p-8 text-center shadow-2xl">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-[#fff1ec] to-[#ffe2d6] text-[#d2552b]">
          <Icon name="lock" size={28} strokeWidth={1.9} />
        </div>
        <h1 className="mt-5 text-[22px] font-extrabold">Abhi access nahi hai</h1>
        <p className="text-ink-soft mt-3 text-[15px]">
          <span className="text-ink font-bold">{user?.email}</span> ka account
          mojood hai, lekin abhi iske liye koi leads nahi khuli.
        </p>
        <p className="text-ink-soft mt-3 text-[14px]">
          Apne admin se kahiye ke wo aap ka account chalu kar dein aur leads
          assign kar dein.
        </p>
        <button
          type="button"
          onClick={signOut}
          className="panel-grad mt-6 w-full rounded-[16px] px-4 py-3.5 font-black text-white shadow-[0_10px_26px_#6558c94d]"
        >
          Sign out
        </button>
      </div>
    </div>
  )
}
