/** A small engraved wire model. Deterministic vector paths keep the print sharp
 * at any zoom level, with a separate projection for each lesson. */
export function logo() {
  const rings = Array.from({ length: 5 }, (_, i) => {
    const x = 9 + i * 5.6
    return '<ellipse cx="' + x + '" cy="18" rx="6" ry="15.5" transform="rotate(24 ' + x + ' 18)"/>'
  })
  return (
    '<svg viewBox="-1 0 43 36" fill="none" stroke="currentColor" stroke-width="2.2">' +
    rings.join('') +
    '</svg>'
  )
}

export function sun() {
  const spokes = Array.from(
    { length: 24 },
    (_, i) => '<path transform="rotate(' + i * 15 + ' 14 14)" d="M14 0.5V10" />',
  )
  return (
    '<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.45">' +
    spokes.join('') +
    '</svg>'
  )
}

export function plate(number: number) {
  const turn = Math.PI * 2
  const points = (f: (t: number) => number[], count = 120) =>
    Array.from({ length: count + 1 }, (_, i) =>
      f((i / count) * turn)
        .map((v) => v.toFixed(1))
        .join(','),
    ).join(' ')
  let shapes = ''
  // A ribbon with continuously varying radius and twist.
  const palette = ['#de603e', '#477c6e', '#cd8730']
  for (let i = 0; i < 122; i++) {
    const t = i / 121
    const angle = t * (1.45 + number * 0.36) * turn + 0.32
    const cx = 20 + t * 315
    const cy = 88 + 23 * Math.sin(angle)
    const r = 43 + 8 * Math.cos(angle - 0.75)
    const tilt = 0.82 * Math.cos(angle) + 0.36
    const w = 12 + (15 * (1 + Math.sin(angle + 1.6))) / 2
    const phi = t * turn
    const shape =
      number === 1
        ? points(
            (a) => [
              173 +
                93 * Math.cos(phi) +
                (36 + 13 * Math.sin(3 * phi)) * Math.cos(a) * Math.cos(phi) -
                10 * Math.sin(a),
              90 + 42 * Math.sin(phi) + 24 * Math.cos(a) * Math.sin(phi) + 32 * Math.sin(a),
            ],
            48,
          )
        : number === 2
          ? points(
              (a) => [
                172 + (88 + 45 * Math.cos(3 * phi)) * Math.cos(phi) + 30 * Math.cos(a),
                86 + (44 + 26 * Math.sin(3 * phi)) * Math.sin(phi) + 26 * Math.sin(a),
              ],
              50,
            )
          : points(
              (a) => [
                cx + w * Math.cos(a) + tilt * r * Math.sin(a) * 0.62,
                cy + r * Math.sin(a) + 6 * Math.cos(a * 2 + angle),
              ],
              60,
            )
    shapes += '<polygon points="' + shape + '"/>'
  }
  return `<svg viewBox="0 0 360 174" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <pattern id="grid" width="13" height="13" patternUnits="userSpaceOnUse">
        <path d="M0 13V0H13" stroke="#847d68" opacity=".42" fill="none" stroke-width=".7"/>
      </pattern>
      <filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".65" numOctaves="3" stitchTiles="stitch"/></filter>
    </defs>
    <path fill="#e9e4d5" d="M0 0H360V174H0z"/>
    <path fill="#f3f0e6" d="M88 0L82 9 84 13 79 35 73 45 74 49 63 74 58 79 51 101 48 103 35 132 25 150 26 152 14 174H360V0Z"/>
    <path d="M-3 119L77 91 92 96 122 82 128 85 144 87 168 112 198 141 212 180H-3Z" fill="#e7c15a" opacity=".86"/>
    <rect width="360" height="174" fill="url(#grid)"/>
    <circle cx="${number === 1 ? 133 : 266}" cy="${number === 1 ? 78 : 53}" r="43" fill="${palette[number % palette.length]}" style="mix-blend-mode:multiply"/>
    <g fill="none" stroke="#141413" stroke-width="1.05" stroke-linejoin="round" transform="rotate(-9 180 87) translate(4 1) scale(.99 .97)">${shapes}</g>
    <path d="M19 20h12m-6-6v12M330 149h12m-6-6v12" stroke="#141413" stroke-width="1.1"/>
    <rect width="100%" height="100%" filter="url(#grain)" opacity=".28" style="mix-blend-mode:multiply"/>
  </svg>`
}
