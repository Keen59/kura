"use client"

function makeStars(count: number, seed: number) {
  const stars: { x: number; y: number; size: number; delay: number; dur: number }[] = []
  let s = seed
  for (let i = 0; i < count; i++) {
    s = (s * 16807) % 2147483647
    const x = (s % 10000) / 100
    s = (s * 16807) % 2147483647
    const y = (s % 10000) / 100
    s = (s * 16807) % 2147483647
    const size = 1 + (s % 3)
    s = (s * 16807) % 2147483647
    const delay = (s % 80) / 10
    s = (s * 16807) % 2147483647
    const dur = 2.4 + (s % 40) / 10
    stars.push({ x, y, size, delay, dur })
  }
  return stars
}

const FAR = makeStars(90, 17)
const NEAR = makeStars(22, 91)

export function Starfield() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      <div className="stage-nebula absolute inset-0" />
      {FAR.map((star, index) => (
        <span
          key={`f-${index}`}
          className="kura-star absolute rounded-full bg-white/80"
          style={{
            left: `${star.x}%`,
            top: `${star.y}%`,
            width: star.size,
            height: star.size,
            animationDelay: `${star.delay}s`,
            animationDuration: `${star.dur}s`,
          }}
        />
      ))}
      {NEAR.map((star, index) => (
        <span
          key={`n-${index}`}
          className="kura-star kura-star-near absolute rounded-full"
          style={{
            left: `${star.x}%`,
            top: `${star.y}%`,
            width: star.size + 1.5,
            height: star.size + 1.5,
            animationDelay: `${star.delay}s`,
            animationDuration: `${star.dur + 1.2}s`,
          }}
        />
      ))}
    </div>
  )
}
