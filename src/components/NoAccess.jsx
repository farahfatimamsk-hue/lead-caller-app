import { useAuth } from '../lib/AuthContext'

/** An account that exists but has been switched off, or never set up. */
export default function NoAccess() {
  const { user, signOut } = useAuth()

  return (
    <div className="sidebar-grad flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-[440px] rounded-[26px] bg-white p-8 text-center shadow-2xl">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#fff1ec] text-[30px]">
          🔒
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
          className="bg-brand-600 mt-6 w-full rounded-[16px] px-4 py-3.5 font-black text-white"
        >
          Sign out
        </button>
      </div>
    </div>
  )
}
