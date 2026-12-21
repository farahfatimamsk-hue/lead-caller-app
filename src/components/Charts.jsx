import { useEffect, useMemo, useRef, useState } from 'react'

/**
 * The dashboard's charts, drawn as plain SVG.
 *
 * Colours come from the validated set rather than taste: violet and aqua for
 * the two trend series (CVD ΔE 27), aqua/amber/red for the outcome split, and
 * a single-hue purple ramp for the funnel, which is ordered rather than
 * categorical. Aqua and amber sit under 3:1 on white, so every mark that uses
 * them carries a visible label — that is the relief, not decoration.
 */

export const C = {
  calls: '#6a4ce2',
  positive: '#00b894',
  followup: '#f2a600',
  lost: '#ec4647',
  grid: '#e7e4f5',
  axis: '#8c88a8',
}

export const FUNNEL_RAMP = ['#b3a3f2', '#9c88ec', '#8268df', '#6558c9', '#473a9e']

/** Respect the OS setting; everything here animates, so it has to be asked. */
function useReducedMotion() {
  const [reduced, setReduced] = useState(false)
  useEffect(() => {
    const q = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReduced(q.matches)
    update()
    q.addEventListener('change', update)
    return () => q.removeEventListener('change', update)
  }, [])
  return reduced
}

/** Counts up to a number once, then follows it. */
export function useCountUp(target, ms = 900) {
  const reduced = useReducedMotion()
  const [value, setValue] = useState(reduced ? target : 0)
  const from = useRef(0)

  useEffect(() => {
    if (reduced) {
      setValue(target)
      return
    }
    const start = performance.now()
    const begin = from.current
    let frame

    const tick = (now) => {
      const t = Math.min((now - start) / ms, 1)
      // Ease out: fast at first, settles on the number.
      const eased = 1 - Math.pow(1 - t, 3)
      setValue(Math.round(begin + (target - begin) * eased))
      if (t < 1) frame = requestAnimationFrame(tick)
      else from.current = target
    }

    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [target, ms, reduced])

  return value
}

/* ------------------------------------------------------------------ trend */

const CHART_H = 230
const PAD = { top: 18, right: 78, bottom: 24, left: 32 }

function niceTop(max) {
  if (max <= 4) return 4
  const pow = Math.pow(10, Math.floor(Math.log10(max)))
  return Math.ceil(max / (pow / 2)) * (pow / 2)
}

/** The rendered width, so the chart can draw at 1 unit = 1 pixel. */
function useWidth() {
  const ref = useRef(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    ro.observe(el)
    setWidth(el.getBoundingClientRect().width)
    return () => ro.disconnect()
  }, [])
  return [ref, width]
}

export function TrendChart({ daily }) {
  const reduced = useReducedMotion()
  const [hover, setHover] = useState(null)
  const [boxRef, W] = useWidth()
  const svgRef = useRef(null)

  const H = CHART_H
  const innerH = H - PAD.top - PAD.bottom

  const { pointsCalls, pointsPositive, areaCalls, top, xs, ticks, yOf } = useMemo(() => {
    const max = Math.max(1, ...daily.map((d) => Math.max(d.calls, d.positive)))
    const top = niceTop(max)
    const innerW = Math.max(W - PAD.left - PAD.right, 10)

    const x = (i) =>
      PAD.left + (daily.length <= 1 ? innerW / 2 : (i * innerW) / (daily.length - 1))
    const y = (v) => PAD.top + innerH - (v / top) * innerH
    const line = (key) => daily.map((d, i) => `${x(i)},${y(d[key])}`).join(' ')

    return {
      top,
      yOf: y,
      xs: daily.map((_, i) => x(i)),
      pointsCalls: line('calls'),
      pointsPositive: line('positive'),
      areaCalls:
        `M ${x(0)},${PAD.top + innerH} ` +
        daily.map((d, i) => `L ${x(i)},${y(d.calls)}`).join(' ') +
        ` L ${x(daily.length - 1)},${PAD.top + innerH} Z`,
      ticks: [0, top / 2, top].map((v) => ({ v, y: y(v) })),
    }
  }, [daily, W, innerH])

  function onMove(e) {
    const rect = svgRef.current.getBoundingClientRect()
    const rel = e.clientX - rect.left
    let best = 0
    for (let i = 1; i < xs.length; i += 1) {
      if (Math.abs(xs[i] - rel) < Math.abs(xs[best] - rel)) best = i
    }
    setHover(best)
  }

  const last = daily[daily.length - 1] ?? { calls: 0, positive: 0 }
  const point = hover != null ? daily[hover] : null
  const gap = Math.abs(yOf(last.calls) - yOf(last.positive))
  const positiveTop = gap < 18 ? yOf(last.positive) + 18 : yOf(last.positive)

  return (
    <div ref={boxRef} className="relative" style={{ height: H }}>
      {W > 0 && (
        <>
          {/* Labels in HTML, so they keep their real size at any width. */}
          <div className="pointer-events-none absolute inset-0">
            {ticks.map((t) => (
              <span
                key={t.v}
                className="text-ink-soft absolute -translate-y-1/2 text-[11px] tabular-nums"
                style={{ top: t.y, left: 0, width: PAD.left - 8, textAlign: 'right' }}
              >
                {Math.round(t.v)}
              </span>
            ))}

            {/* Named at the ends, so the chart needs no legend. */}
            <span
              className="absolute -translate-y-1/2 text-[12px] font-bold"
              style={{ top: yOf(last.calls), left: W - PAD.right + 10, color: C.calls }}
            >
              Calls {last.calls}
            </span>
            <span
              className="absolute -translate-y-1/2 text-[12px] font-bold text-[#07795f]"
              style={{ top: positiveTop, left: W - PAD.right + 10 }}
            >
              Positive {last.positive}
            </span>
          </div>

          <svg
            ref={svgRef}
            width={W}
            height={H}
            viewBox={`0 0 ${W} ${H}`}
            onMouseMove={onMove}
            onMouseLeave={() => setHover(null)}
            role="img"
            aria-label="Rozana calls aur positive jawab"
          >
            <defs>
              <linearGradient id="callsFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={C.calls} stopOpacity="0.22" />
                <stop offset="100%" stopColor={C.calls} stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* recessive grid — hairlines only */}
            {ticks.map((t) => (
              <line
                key={t.v}
                x1={PAD.left}
                x2={W - PAD.right}
                y1={t.y}
                y2={t.y}
                stroke={C.grid}
                strokeWidth="1"
              />
            ))}

            <path d={areaCalls} fill="url(#callsFill)" className={reduced ? '' : 'chart-fade'} />

            <polyline
              points={pointsCalls}
              fill="none"
              stroke={C.calls}
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className={reduced ? '' : 'chart-draw'}
            />
            <polyline
              points={pointsPositive}
              fill="none"
              stroke={C.positive}
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className={reduced ? '' : 'chart-draw chart-draw-slow'}
            />

            {point && (
              <g>
                <line
                  x1={xs[hover]}
                  x2={xs[hover]}
                  y1={PAD.top}
                  y2={H - PAD.bottom}
                  stroke={C.axis}
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
                <circle cx={xs[hover]} cy={yOf(point.calls)} r="5" fill={C.calls} stroke="#fff" strokeWidth="2" />
                <circle cx={xs[hover]} cy={yOf(point.positive)} r="5" fill={C.positive} stroke="#fff" strokeWidth="2" />
              </g>
            )}
          </svg>

          {point && (
            <div
              className="pointer-events-none absolute top-1 z-10 rounded-[12px] bg-[#23204a] px-3 py-2 text-[12px] whitespace-nowrap text-white shadow-lg"
              style={{
                left: xs[hover],
                transform: xs[hover] > W * 0.6 ? 'translateX(-108%)' : 'translateX(10px)',
              }}
            >
              <div className="font-bold">
                {new Date(point.day).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
              </div>
              <div>Calls: {point.calls}</div>
              <div>Positive: {point.positive}</div>
              <div>Skip: {point.skipped}</div>
            </div>
          )}
        </>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ donut */

export function DonutChart({ slices, total }) {
  const reduced = useReducedMotion()
  const [hover, setHover] = useState(null)

  const R = 54
  const CIRC = 2 * Math.PI * R
  const shown = slices.filter((s) => s.value > 0)
  const sum = shown.reduce((a, s) => a + s.value, 0) || 1

  let offset = 0
  const arcs = shown.map((s) => {
    const frac = s.value / sum
    const arc = { ...s, frac, dash: frac * CIRC, offset }
    offset += frac * CIRC
    return arc
  })

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center sm:gap-6">
      <svg viewBox="0 0 140 140" className="h-[150px] w-[150px] flex-none" role="img" aria-label="Jawabon ki taqseem">
        <g transform="rotate(-90 70 70)">
          {arcs.map((a, i) => (
            <circle
              key={a.label}
              cx="70"
              cy="70"
              r={R}
              fill="none"
              stroke={a.color}
              strokeWidth={hover === i ? 24 : 20}
              /* 2px surface gap between neighbouring fills */
              strokeDasharray={`${Math.max(a.dash - 2, 0.5)} ${CIRC}`}
              strokeDashoffset={-a.offset}
              className={reduced ? '' : 'donut-grow'}
              style={{ animationDelay: `${i * 110}ms`, transition: 'stroke-width 140ms' }}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
            />
          ))}
        </g>
        <text x="70" y="66" textAnchor="middle" fontSize="24" fontWeight="800" fill="#23204a">
          {total}
        </text>
        <text x="70" y="84" textAnchor="middle" fontSize="11" fill={C.axis}>
          jawab
        </text>
      </svg>

      {/* Direct labels — the relief these colours require on a light surface. */}
      <ul className="w-full space-y-2">
        {shown.map((s, i) => (
          <li
            key={s.label}
            className={`flex items-center gap-2.5 rounded-[10px] px-2 py-1.5 text-[13px] transition ${
              hover === i ? 'bg-app-bg' : ''
            }`}
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
          >
            <span
              aria-hidden="true"
              className="h-3 w-3 flex-none rounded-full"
              style={{ background: s.color }}
            />
            <span className="flex-1 font-semibold">{s.label}</span>
            <span className="text-ink-soft tabular-nums">
              {s.value} · {Math.round((s.value / sum) * 100)}%
            </span>
          </li>
        ))}
        {shown.length === 0 && (
          <li className="text-ink-soft text-[13px]">Abhi koi jawab nahi.</li>
        )}
      </ul>
    </div>
  )
}

/* ----------------------------------------------------------------- funnel */

export function FunnelBars({ stages }) {
  const reduced = useReducedMotion()
  const topValue = Math.max(1, ...stages.map((s) => s.value))

  return (
    <ul className="space-y-3">
      {stages.map((s, i) => {
        const pct = (s.value / topValue) * 100
        const ofTop = stages[0].value ? Math.round((s.value / stages[0].value) * 100) : 0
        return (
          <li key={s.label}>
            <div className="mb-1 flex items-baseline justify-between text-[13px]">
              <span className="font-bold">{s.label}</span>
              <span className="text-ink-soft tabular-nums">
                {s.value}
                {i > 0 && <span className="ml-2 text-[12px]">{ofTop}%</span>}
              </span>
            </div>
            <div className="bg-app-bg h-[26px] overflow-hidden rounded-[8px]">
              <div
                className={`h-full rounded-[8px] ${reduced ? '' : 'bar-grow'}`}
                style={{
                  width: `${Math.max(pct, s.value > 0 ? 3 : 0)}%`,
                  background: FUNNEL_RAMP[i] ?? FUNNEL_RAMP[FUNNEL_RAMP.length - 1],
                  animationDelay: `${i * 90}ms`,
                }}
                title={`${s.label}: ${s.value}`}
              />
            </div>
          </li>
        )
      })}
    </ul>
  )
}
