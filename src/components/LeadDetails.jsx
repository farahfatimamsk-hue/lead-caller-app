/**
 * Renders a lead's write-up from one JSON column.
 *
 * Every box on this part of the page used to be its own database column, so
 * a new kind of note meant a migration. Now the shape is the data:
 *
 *   [
 *     { "title": "Pitch Line", "accent": true,
 *       "blocks": [ { "heading": "Opener", "text": "..." } ] },
 *     { "title": "Pain Points",
 *       "blocks": [ { "heading": "Social", "items": ["...", "..."] } ] }
 *   ]
 *
 * Sections print in the order given. One may set `accent: true` and is drawn
 * in gold; if several do, only the first keeps it, so the page always has a
 * single focal point.
 */

import Icon from './Icon'

/** Be forgiving about shape: hand-written JSON goes wrong in small ways. */
function normalise(details) {
  if (!details) return []

  let raw = details
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw)
    } catch {
      // Not JSON at all — show it as a single plain section rather than
      // dropping the text on the floor.
      return [{ title: 'Details', blocks: [{ text: details }] }]
    }
  }
  if (!Array.isArray(raw)) {
    raw = Array.isArray(raw?.sections) ? raw.sections : [raw]
  }

  let accentTaken = false

  return raw
    .filter((s) => s && typeof s === 'object')
    .map((s) => {
      const blocks = (Array.isArray(s.blocks) ? s.blocks : [])
        .filter((b) => b && typeof b === 'object')
        .map((b) => ({
          heading: typeof b.heading === 'string' ? b.heading.trim() : '',
          text: typeof b.text === 'string' ? b.text.trim() : '',
          items: Array.isArray(b.items)
            ? b.items.map((i) => String(i).trim()).filter(Boolean)
            : [],
        }))
        .filter((b) => b.heading || b.text || b.items.length)

      const wantsAccent = s.accent === true && !accentTaken
      if (wantsAccent) accentTaken = true

      return {
        title: typeof s.title === 'string' ? s.title.trim() : '',
        accent: wantsAccent,
        blocks,
      }
    })
    .filter((s) => s.title || s.blocks.length)
}

function Block({ block, accent }) {
  return (
    <div
      className={`rounded-[16px] p-4 ${
        accent ? 'bg-white/70 backdrop-blur-sm' : 'bg-white'
      }`}
    >
      {block.heading && (
        <div
          className={`mb-1.5 text-[12px] font-extrabold tracking-wide uppercase ${
            accent ? 'text-[#8a6212]' : 'text-ink'
          }`}
        >
          {block.heading}
        </div>
      )}

      {block.text && (
        <p className="text-[15px] leading-relaxed whitespace-pre-line">{block.text}</p>
      )}

      {block.items.length > 0 && (
        <ul className="mt-1 space-y-1.5">
          {block.items.map((item, i) => (
            <li key={i} className="flex gap-2 text-[15px] leading-relaxed">
              <span className={accent ? 'text-[#b8891f]' : 'text-brand-500'}>•</span>
              <span>{item}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function SectionCard({ section }) {
  if (section.accent) {
    return (
      <section className="accent-section rounded-[22px] p-[22px]">
        {section.title && (
          <h3 className="mb-3 flex items-center gap-2 text-[17px] font-extrabold text-[#6b4a06]">
            <Icon name="star" filled size={16} className="text-[#d79a1e]" />
            {section.title}
          </h3>
        )}
        <div className="grid gap-3">
          {section.blocks.map((block, i) => (
            <Block key={i} block={block} accent />
          ))}
        </div>
      </section>
    )
  }

  return (
    <section className="card-soft rounded-[22px] p-[22px]">
      {section.title && (
        <h3 className="mb-3 text-[17px] font-extrabold">{section.title}</h3>
      )}
      <div className="border-brand-300 grid gap-3 border-l-[3px] pl-[18px]">
        {section.blocks.map((block, i) => (
          <Block key={i} block={block} />
        ))}
      </div>
    </section>
  )
}

export default function LeadDetails({ details }) {
  const sections = normalise(details)

  if (sections.length === 0) {
    return (
      <div className="card-soft mt-[18px] rounded-[22px] p-[22px]">
        <p className="text-ink-soft text-[15px]">
          Is lead ki abhi koi tafseel nahi daali gayi.
        </p>
      </div>
    )
  }

  // One column on a phone, two from large up.
  //
  // CSS columns rather than a grid: grid rows are as tall as their tallest
  // card, which left a hole under every short one. Columns let each card sit
  // directly under the last, and `column-span: all` still gives the accent
  // section the full width without moving it out of its place in the order.
  return (
    <div className="mt-[18px] lg:columns-2 lg:gap-[18px]">
      {sections.map((section, i) => (
        <div
          key={i}
          className={`mb-[18px] break-inside-avoid ${
            section.accent ? 'lg:[column-span:all]' : ''
          }`}
        >
          <SectionCard section={section} />
        </div>
      ))}
    </div>
  )
}
