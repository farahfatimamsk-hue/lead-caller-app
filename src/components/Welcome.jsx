/**
 * Shown once, right after someone clicks the confirm link in their email.
 * Without it they land straight in the queue with no sign that anything
 * worked — and before this screen existed, on a broken URL and an error.
 */
import Icon from './Icon'

export default function Welcome({ email, onStart }) {
  return (
    <div className="sidebar-grad flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-[460px] rounded-[26px] bg-white p-8 text-center shadow-2xl">
        <div className="avatar-grad text-brand-900 mx-auto flex h-20 w-20 items-center justify-center rounded-full">
          <Icon name="check" size={38} strokeWidth={2.4} />
        </div>

        <h1 className="mt-5 text-[26px] leading-tight font-extrabold">
          Email confirm ho gaya
        </h1>

        <p className="text-ink-soft mt-3 text-[15px]">
          {email ? (
            <>
              <span className="text-ink font-bold">{email}</span> tayyar hai.
            </>
          ) : (
            'Aap ka account tayyar hai.'
          )}{' '}
          Top 50 leads aap ke naam ho chuki hain.
        </p>

        <div className="bg-app-bg mt-5 rounded-[16px] px-4 py-4 text-left">
          <p className="text-[14px] font-bold">Aage kya karna hai</p>
          <ol className="text-ink-soft mt-2 space-y-1.5 text-[14px]">
            <li>1. Profile parhein — naam, owner aur kya kami hai.</li>
            <li>2. Call karein, phir Done ya Skip par apna jawab likhein.</li>
          </ol>
        </div>

        <button
          type="button"
          onClick={onStart}
          className="panel-grad mt-6 w-full rounded-[16px] px-4 py-3.5 font-black text-white shadow-[0_10px_26px_#6558c94d]"
        >
          Kaam shuru karein
        </button>
      </div>
    </div>
  )
}
