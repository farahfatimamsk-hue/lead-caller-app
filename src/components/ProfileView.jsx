import { BusinessAvatar, Pill, TierBadge } from './Badges'
import LeadDetails from './LeadDetails'
import LeadWorkPanel from './LeadWorkPanel'
import Socials from './Socials'
import Icon from './Icon'

function Line({ icon, children }) {
  if (!children) return null
  return (
    <div className="text-ink-soft my-[7px] flex items-start gap-2.5 text-[15px]">
      {/* The icon sits in its own tinted tile so a column of them reads as a
          list rather than as stray marks beside the text. */}
      <span className="text-brand-500 mt-[1px] flex h-[22px] w-[22px] flex-none items-center justify-center rounded-[7px] bg-brand-50">
        <Icon name={icon} size={14} strokeWidth={1.9} />
      </span>
      <span className="min-w-0 break-words">{children}</span>
    </div>
  )
}

/**
 * The score, and why it is that score.
 *
 * A number on its own tells a caller nothing they can use. The reason is
 * what they open the call with, so it sits next to the number rather than
 * buried in the write-up below.
 */
function ScoreRail({ score, reason, tier }) {
  if (score == null && !reason) return null

  return (
    <div className="score-rail rise-in mt-[18px] flex items-start gap-4 p-4">
      {score != null && (
        <div className="score-orb flex h-[58px] w-[58px] flex-none flex-col items-center justify-center rounded-[18px] text-white">
          <span className="text-[22px] leading-none font-black">{score}</span>
          <span className="text-[9px] font-bold tracking-wider uppercase opacity-90">
            score
          </span>
        </div>
      )}
      <div className="min-w-0 flex-1">
        <div className="text-[12px] font-extrabold tracking-wide text-[#8a5a00] uppercase">
          {tier?.toUpperCase() === 'HOT' ? 'Ye lead hot kyun hai' : 'Ye score kyun hai'}
        </div>
        <p className="mt-1 text-[15px] leading-[1.5] font-semibold text-[#5c4322]">
          {reason || 'Is lead ke score ki wajah abhi nahi likhi gayi.'}
        </p>
      </div>
    </div>
  )
}

export default function ProfileView({
  lead,
  position,
  total,
  response,
  onDone,
  onSkip,
  onPrev,
  onNext,
  onSchedule,
  workRefreshKey,
}) {
  if (!lead) return null

  // City and country read as one place, and either may be missing.
  const place = [lead.city, lead.country].filter(Boolean).join(', ')

  return (
    <>
      {/* top bar */}
      <div className="card-lift flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <div>
          <h2 className="text-[22px] font-extrabold">Business Profile</h2>
          <div className="text-ink-soft text-[13px]">
            Profile {position} of {total} · {lead.lead_id}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {response && (
            <Pill tone={response.action === 'done' ? 'go' : 'skip'}>
              <Icon
                name={response.action === 'done' ? 'check' : 'skip'}
                size={13}
                strokeWidth={2.4}
                className="mr-1.5"
              />
              {response.action === 'done' ? 'Done' : 'Skipped'}
              {response.status ? ` · ${response.status}` : ''}
            </Pill>
          )}
          <TierBadge tier={lead.tier} />
          {lead.owner_title && lead.owner_title !== 'unknown' && (
            <Pill tone="muted">{lead.owner_title}</Pill>
          )}
          {lead.score != null && <Pill>Score {lead.score}</Pill>}
        </div>
      </div>

      <ScoreRail score={lead.score} reason={lead.score_reason} tier={lead.tier} />

      {/* hero card */}
      <div
        className="card-lift hero-grad rise-in mt-[18px] p-[26px]"
        style={{ animationDelay: '60ms' }}
      >
        <div className="flex flex-col items-center gap-[26px] text-center md:flex-row md:items-start md:text-left">
          <BusinessAvatar
            name={lead.business_name}
            tier={lead.tier}
            imageUrl={lead.image_url}
          />

          <div className="min-w-0 flex-1">
            <h1 className="mb-2.5 text-[30px] leading-tight font-extrabold break-words md:text-[34px]">
              {lead.business_name}
            </h1>

            <Line icon="mapPin">{place}</Line>
            <Line icon="user">
              {/* One string, not two children: an array of empty values is
                  still truthy, and the row would draw a bare icon. */}
              {lead.owner_name
                ? lead.owner_name + (lead.owner_role ? ` — ${lead.owner_role}` : '')
                : null}
            </Line>
            <Line icon="phone">
              {lead.phone && (
                <a
                  href={`tel:${lead.phone.replace(/[^\d+]/g, '')}`}
                  className="text-brand-600 font-bold hover:underline"
                >
                  {lead.phone}
                </a>
              )}
            </Line>
            <Line icon="mail">
              {lead.email && (
                <a
                  href={`mailto:${lead.email}`}
                  className="text-brand-600 font-bold break-all hover:underline"
                >
                  {lead.email}
                </a>
              )}
            </Line>
            <Line icon="globe">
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
            <Line icon="star">
              {lead.rating
                ? `${lead.rating} (${lead.reviews_count ?? 0} reviews)`
                : null}
            </Line>

            <Socials socials={lead.socials} className="mt-4" />
          </div>
        </div>

        {/* actions */}
        <div className="mt-[22px] flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={onDone}
            className="done-grad inline-flex min-w-[150px] flex-1 items-center justify-center gap-2 rounded-[16px] px-4 py-[15px] font-black text-white shadow-[0_10px_24px_#35c48d4d]"
          >
            <Icon name="check" size={18} strokeWidth={2.4} />
            Done + Feedback
          </button>
          <button
            type="button"
            onClick={onSkip}
            className="text-brand-ink soft-grad inline-flex min-w-[150px] flex-1 items-center justify-center gap-2 rounded-[16px] px-4 py-[15px] font-black"
          >
            <Icon name="skip" size={18} strokeWidth={2} />
            Skip + Reason
          </button>
        </div>

        <div className="mt-2.5 flex gap-2.5">
          <button
            type="button"
            onClick={onPrev}
            disabled={position <= 1}
            className="text-brand-ink soft-grad inline-flex flex-1 items-center justify-center gap-2 rounded-[16px] px-4 py-3 font-black disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Icon name="chevronLeft" size={17} strokeWidth={2.2} />
            Previous
          </button>
          <button
            type="button"
            onClick={onNext}
            disabled={position >= total}
            className="panel-grad inline-flex flex-1 items-center justify-center gap-2 rounded-[16px] px-4 py-3 font-black text-white shadow-[0_10px_24px_#6558c940] disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none"
          >
            Next
            <Icon name="chevronRight" size={17} strokeWidth={2.2} />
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
        <div className="card-lift mt-[18px] p-5">
          <h3 className="mb-2 text-[16px] font-extrabold">Your last note</h3>
          <p className="text-ink-soft text-[15px]">{response.note}</p>
        </div>
      )}
    </>
  )
}
