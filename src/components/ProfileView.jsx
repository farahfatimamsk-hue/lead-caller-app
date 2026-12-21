import { BusinessAvatar, Pill, TierBadge } from './Badges'
import LeadDetails from './LeadDetails'
import LeadWorkPanel from './LeadWorkPanel'

function Line({ icon, children }) {
  if (!children) return null
  return (
    <div className="text-ink-soft my-[7px] flex items-start gap-2.5 text-[15px]">
      <span aria-hidden="true" className="w-5 shrink-0 text-center">
        {icon}
      </span>
      <span className="min-w-0 break-words">{children}</span>
    </div>
  )
}

function Section({ title, tone = 'lav', children }) {
  const tones = {
    lav: 'bg-brand-50',
    pink: 'bg-soft-pink',
    mint: 'bg-soft-mint',
    cream: 'bg-soft-cream',
    purple: 'pitch-grad text-white',
  }
  return (
    <section className={`rounded-[22px] p-5 ${tones[tone]}`}>
      <h3 className="mb-3 text-[18px] font-extrabold">{title}</h3>
      <div
        className={
          tone === 'purple'
            ? 'text-[15px] leading-[1.55] text-brand-100'
            : 'text-ink-soft text-[15px] leading-[1.55]'
        }
      >
        {children}
      </div>
    </section>
  )
}

export default function ProfileView({
  lead,
  position,
  total,
  response,
  onVoice,
  onDone,
  onSkip,
  onPrev,
  onNext,
  speaking,
  onSchedule,
  workRefreshKey,
}) {
  if (!lead) return null


  return (
    <>
      {/* top bar */}
      <div className="card-soft flex flex-wrap items-center justify-between gap-3 rounded-[22px] px-5 py-4">
        <div>
          <h2 className="text-[22px] font-extrabold">Business Profile</h2>
          <div className="text-ink-soft text-[13px]">
            Profile {position} of {total} · {lead.lead_id}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {response && (
            <Pill tone={response.action === 'done' ? 'go' : 'skip'}>
              {response.action === 'done' ? '✅ Done' : '⏭️ Skipped'}
              {response.status ? ` · ${response.status}` : ''}
            </Pill>
          )}
          <TierBadge tier={lead.tier} />
          {lead.score != null && <Pill>Score {lead.score}</Pill>}
        </div>
      </div>


      {/* hero card */}
      <div className="card-soft mt-[18px] p-[26px]">
        <div className="flex flex-col items-center gap-[26px] text-center md:flex-row md:items-center md:text-left">
          <BusinessAvatar
            name={lead.business_name}
            tier={lead.tier}
            imageUrl={lead.image_url}
          />

          <div className="min-w-0 flex-1">
            <h1 className="mb-2.5 text-[30px] leading-tight font-extrabold break-words md:text-[34px]">
              {lead.business_name}
            </h1>

            <Line icon="📍">{lead.city}</Line>
            <Line icon="👤">
              {/* One string, not two children: an array of empty values is
                  still truthy, and the row would draw a bare icon. */}
              {lead.owner_name
                ? lead.owner_name + (lead.owner_role ? ` — ${lead.owner_role}` : '')
                : null}
            </Line>
            <Line icon="📞">
              {lead.phone && (
                <a
                  href={`tel:${lead.phone.replace(/[^\d+]/g, '')}`}
                  className="text-brand-600 font-bold hover:underline"
                >
                  {lead.phone}
                </a>
              )}
            </Line>
            <Line icon="✉️">
              {lead.email && (
                <a
                  href={`mailto:${lead.email}`}
                  className="text-brand-600 font-bold break-all hover:underline"
                >
                  {lead.email}
                </a>
              )}
            </Line>
            <Line icon="🌐">
              {lead.website && (
                <a
                  href={
                    lead.website.startsWith('http')
                      ? lead.website
                      : `https://${lead.website}`
                  }
                  target="_blank"
                  rel="noreferrer noopener"
                  className="text-brand-600 font-bold break-all hover:underline"
                >
                  {lead.website}
                </a>
              )}
            </Line>
            <Line icon="⭐">
              {lead.rating
                ? `${lead.rating} (${lead.reviews_count ?? 0} reviews)`
                : null}
            </Line>


          </div>
        </div>

        {/* actions */}
        <div className="mt-[18px] flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={onVoice}
            className="voice-grad min-w-[150px] flex-1 rounded-[16px] px-4 py-[15px] font-black text-[#5b1230]"
          >
            {speaking ? '⏹️ Stop Voice' : '🔊 Voice Brief'}
          </button>
          <button
            type="button"
            onClick={onDone}
            className="bg-go min-w-[150px] flex-1 rounded-[16px] px-4 py-[15px] font-black text-white"
          >
            ✅ Done + Feedback
          </button>
          <button
            type="button"
            onClick={onSkip}
            className="text-brand-ink min-w-[150px] flex-1 rounded-[16px] bg-[#e8e4ff] px-4 py-[15px] font-black"
          >
            ⏭️ Skip + Reason
          </button>
        </div>

        <div className="mt-2.5 flex gap-2.5">
          <button
            type="button"
            onClick={onPrev}
            disabled={position <= 1}
            className="text-brand-ink flex-1 rounded-[16px] bg-[#e8e4ff] px-4 py-3 font-black disabled:cursor-not-allowed disabled:opacity-40"
          >
            ◀ Previous
          </button>
          <button
            type="button"
            onClick={onNext}
            disabled={position >= total}
            className="bg-brand-600 flex-1 rounded-[16px] px-4 py-3 font-black text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            Next ▶
          </button>
        </div>
      </div>

      <LeadWorkPanel
        lead={lead}
        refreshKey={workRefreshKey}
        onSchedule={onSchedule}
      />

      <LeadDetails details={lead.details} />

      {response?.note && (
        <div className="card-soft mt-[18px] p-5">
          <h3 className="mb-2 text-[16px] font-extrabold">Your last note</h3>
          <p className="text-ink-soft text-[15px]">{response.note}</p>
        </div>
      )}
    </>
  )
}
