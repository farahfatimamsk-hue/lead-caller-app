/* One icon set for the whole app.
   -------------------------------------------------------------------------
   These replace the emoji the app used to render. Emoji were never really
   icons: every platform draws them differently, they ignore the text colour,
   they sit off the baseline, and next to a typeface like Inter they read as
   clip art. These are drawn on one grid -- 24x24, 1.75 stroke, round caps
   and joins -- so a row of them lines up and takes the colour of whatever
   it sits on.

   Everything is stroked from `currentColor` and filled with nothing, which
   is what keeps them consistent. The three that stand in for a status --
   flame, star, crown -- also accept `filled`, because on a solid chip a
   hollow shape disappears. Their outlines are closed paths, so filling the
   same path is enough; no second drawing to keep in step. */

const P = {
  menu: () => <path d="M4 7h16M4 12h16M4 17h16" />,

  chevronLeft: () => <path d="M14.5 5.5 8 12l6.5 6.5" />,
  chevronRight: () => <path d="M9.5 5.5 16 12l-6.5 6.5" />,
  chevronsLeft: () => <path d="M11 5.5 5 12l6 6.5M19 5.5 13 12l6 6.5" />,
  chevronsRight: () => <path d="M13 5.5 19 12l-6 6.5M5 5.5 11 12l-6 6.5" />,

  check: () => <path d="m4.5 12.4 5 5 10-10.8" />,
  checkCircle: () => (
    <>
      <circle cx="12" cy="12" r="8.8" />
      <path d="m8.2 12.2 2.7 2.8 5.1-5.6" />
    </>
  ),

  /* Skip: the media "skip forward" mark. A caller leaving a lead alone is
     moving past it, not deleting it, and the bar says where they land. */
  skip: () => (
    <path d="M6 5.6 14.4 12 6 18.4zM18.4 5.4v13.2" strokeLinejoin="round" />
  ),

  /* One path, with the inner tongue traced on the way back up the left side.
     Two separate shapes read as a droplet with a hole in it. */
  flame: () => (
    <path d="M12 2.6c.6 3.2 2.3 5 3.8 6.5 1.6 1.6 2.6 3.1 2.6 5.1a6.4 6.4 0 0 1-12.8 0c0-1.2.4-2.3 1.1-3.2.2 1.3 1.1 2.2 2.3 2.2 1.5 0 2.5-1.1 2.5-2.6 0-1.2-.5-1.9-1-2.8-.9-1.9-.3-3.5 1.5-5.2Z" />
  ),

  star: () => (
    <path d="m12 3.6 2.63 5.33 5.87.86-4.25 4.14 1 5.85L12 17.02l-5.25 2.76 1-5.85L3.5 9.79l5.87-.86Z" />
  ),

  crown: () => (
    <>
      <path d="m4 8.6 3.4 2.7L12 5.6l4.6 5.7L20 8.6l-1.4 8.2H5.4Z" />
      <path d="M6.2 19.6h11.6" />
    </>
  ),

  phone: () => (
    <path d="M7.4 3.6h-.8A2.6 2.6 0 0 0 4 6.2C4 13.9 10.1 20 17.8 20a2.6 2.6 0 0 0 2.6-2.6v-.8c0-.6-.4-1.1-.9-1.3l-3.1-1a1.4 1.4 0 0 0-1.5.4l-.9 1.1a11.4 11.4 0 0 1-5.8-5.8l1.1-.9c.4-.4.6-1 .4-1.5l-1-3.1c-.2-.5-.7-.9-1.3-.9Z" />
  ),

  thumbsUp: () => (
    <>
      <path d="M7.2 10.6 10.8 3.4a2.1 2.1 0 0 1 2.1 2.1v3.3h4.9a2.1 2.1 0 0 1 2.1 2.4l-1.1 6.4a2.1 2.1 0 0 1-2.1 1.8H7.2Z" />
      <path d="M7.2 10.6v8.8H4.9a1.4 1.4 0 0 1-1.4-1.4V12a1.4 1.4 0 0 1 1.4-1.4Z" />
    </>
  ),

  calendar: () => (
    <>
      <rect x="3.6" y="5.2" width="16.8" height="15.2" rx="3" />
      <path d="M3.6 10h16.8M8.2 3.1v4.1M15.8 3.1v4.1" />
    </>
  ),

  trophy: () => (
    <>
      <path d="M7.6 4.3h8.8v4.6a4.4 4.4 0 0 1-8.8 0Z" />
      <path d="M7.6 6.1H5.4a2.6 2.6 0 0 0 2.6 2.6M16.4 6.1h2.2a2.6 2.6 0 0 1-2.6 2.6M12 13.3v3.2M8.3 19.7h7.4" />
    </>
  ),

  x: () => <path d="M6.6 6.6 17.4 17.4M17.4 6.6 6.6 17.4" />,
  xCircle: () => (
    <>
      <circle cx="12" cy="12" r="8.8" />
      <path d="M9.2 9.2 14.8 14.8M14.8 9.2 9.2 14.8" />
    </>
  ),

  paperclip: () => (
    <path d="m18.9 11.4-7.3 7.3a4.2 4.2 0 0 1-6-6l8.2-8.2a2.8 2.8 0 0 1 4 4l-8.2 8.2a1.4 1.4 0 0 1-2-2l7.3-7.3" />
  ),

  lock: () => (
    <>
      <rect x="4.6" y="10.4" width="14.8" height="9.6" rx="2.6" />
      <path d="M8.2 10.4V7.6a3.8 3.8 0 0 1 7.6 0v2.8" />
    </>
  ),

  mapPin: () => (
    <>
      <path d="M12 20.8s6.8-5.8 6.8-10.6a6.8 6.8 0 1 0-13.6 0C5.2 15 12 20.8 12 20.8Z" />
      <circle cx="12" cy="10" r="2.5" />
    </>
  ),

  user: () => (
    <>
      <circle cx="12" cy="8" r="3.7" />
      <path d="M4.8 20.2a7.2 7.2 0 0 1 14.4 0" />
    </>
  ),

  mail: () => (
    <>
      <rect x="3.2" y="5.4" width="17.6" height="13.2" rx="2.6" />
      <path d="m3.9 7.6 6.9 5a2 2 0 0 0 2.4 0l6.9-5" />
    </>
  ),

  globe: () => (
    <>
      <circle cx="12" cy="12" r="8.8" />
      {/* A real ellipse. Two near-vertical curves collapse into one line at
          icon sizes, which turns the globe into a plus sign. */}
      <ellipse cx="12" cy="12" rx="4.1" ry="8.8" />
      <path d="M3.4 12h17.2" />
    </>
  ),

  /* All profiles: a grid, because that is what the screen is. */
  grid: () => (
    <>
      <rect x="4" y="4" width="7" height="7" rx="2.2" />
      <rect x="13" y="4" width="7" height="7" rx="2.2" />
      <rect x="4" y="13" width="7" height="7" rx="2.2" />
      <rect x="13" y="13" width="7" height="7" rx="2.2" />
    </>
  ),

  chart: () => (
    <path d="M4 20.2h16.4M7.6 20.2v-6.6M12 20.2V5.8M16.4 20.2v-9.8" />
  ),

  bell: () => (
    <>
      <path d="M6.4 9.9a5.6 5.6 0 0 1 11.2 0c0 4.9 2 6.4 2 6.4H4.4s2-1.5 2-6.4Z" />
      <path d="M9.9 19.4a2.2 2.2 0 0 0 4.2 0" />
    </>
  ),

  fileText: () => (
    <>
      <path d="M13.6 3.2H7.2a2.6 2.6 0 0 0-2.6 2.6v12.4a2.6 2.6 0 0 0 2.6 2.6h9.6a2.6 2.6 0 0 0 2.6-2.6V9Z" />
      <path d="M13.6 3.2V7.4a1.6 1.6 0 0 0 1.6 1.6h4.2M8.6 13.2h6.8M8.6 16.6h4.8" />
    </>
  ),

  pencil: () => (
    <path d="m16.6 4 3.4 3.4M4 20l.9-3.7L15.9 5.3a1.8 1.8 0 0 1 2.6 0l.2.2a1.8 1.8 0 0 1 0 2.6L7.7 19.1Z" />
  ),

  alert: () => (
    <>
      <path d="M12 4.2 2.9 19.5h18.2Z" strokeLinejoin="round" />
      <path d="M12 10.2v4.1M12 17.1v.1" />
    </>
  ),

  logOut: () => (
    <path d="M15.4 7.6V5.8a2.2 2.2 0 0 0-2.2-2.2H6.6a2.2 2.2 0 0 0-2.2 2.2v12.4a2.2 2.2 0 0 0 2.2 2.2h6.6a2.2 2.2 0 0 0 2.2-2.2v-1.8M10 12h10.4M17.2 8.6 20.6 12l-3.4 3.4" />
  ),

  search: () => (
    <>
      <circle cx="11" cy="11" r="6.6" />
      <path d="m15.9 15.9 4.5 4.5" />
    </>
  ),

  filter: () => (
    <path d="M3.8 5.4h16.4l-6.3 7.4v5.9l-3.8 2.1v-8Z" strokeLinejoin="round" />
  ),

  send: () => (
    <path d="M20.6 3.4 3.6 10.2l6.4 2.6 2.6 6.4Zm0 0-10.6 9.4" strokeLinejoin="round" />
  ),

  refresh: () => (
    <path d="M20 12a8 8 0 1 1-2.4-5.7M20 4.2v4.6h-4.6" />
  ),
}

export default function Icon({
  name,
  size = 20,
  filled = false,
  className = '',
  strokeWidth = 1.75,
  title,
  ...rest
}) {
  const key = filled && P[`${name}Solid`] ? `${name}Solid` : name
  const draw = P[key]
  if (!draw) return null

  // A filled icon still needs a hairline stroke on the same path, or it reads
  // a touch lighter than its outlined neighbours at the same size.
  const solid = filled || key.endsWith('Solid')

  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill={solid ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={solid ? 0.6 : strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
      aria-hidden={title ? undefined : 'true'}
      role={title ? 'img' : undefined}
      focusable="false"
      {...rest}
    >
      {title ? <title>{title}</title> : null}
      {draw()}
    </svg>
  )
}
