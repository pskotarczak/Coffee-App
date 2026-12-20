// The mountain picture at the top of a coffee page. Shapes come from the
// mockups (viewBox 390 × 280); the altitude band is placed on top of them.

export const VIEW_W = 390;
export const BACK_RIDGE = 'M0 300 L0 170 L50 145 L95 155 L150 112 L210 92 L250 106 L300 82 L350 110 L390 120 L390 300 Z';
export const FRONT_RIDGE = 'M0 300 L0 222 L60 186 L120 152 L165 110 L200 75 L235 101 L280 122 L330 156 L390 176 L390 300 Z';
export const REF_ALTITUDE = 2000;

// Left slope of the front ridge, from its foot to the summit.
const SLOPE = [[0, 222], [60, 186], [120, 152], [165, 110], [200, 75]];

/** The mockups' scale: 2 000 m at y = 70, 10 units per 100 m. */
const designY = (altitude) => 70 + (2000 - altitude) / 10;

/**
 * Vertical position of the altitude band, in viewBox units.
 * Uses the mockups' scale, then moves the band (and the 2 000 m line with it)
 * so it stays between minY (below the back button) and maxY (above the
 * content sheet). A range too tall for that space is squeezed to fit.
 * -> { top, bottom, ref }  (ref = where the 2 000 m line goes)
 */
export function placeBand(altitude, { minY, maxY }) {
  const top = designY(altitude.max);
  const bottom = designY(altitude.min);
  const room = Math.max(0, maxY - minY);
  const k = bottom - top > room ? room / (bottom - top) : 1;
  const scaled = (y) => top + (y - top) * k;
  let shift = 0;
  if (top < minY) shift = minY - top;
  else if (scaled(bottom) > maxY) shift = maxY - scaled(bottom);
  const y = (alt) => scaled(designY(alt)) + shift;
  return { top: y(altitude.max), bottom: y(altitude.min), ref: y(REF_ALTITUDE) };
}

/** Where a horizontal line at height y meets the left slope of the front ridge. */
export function ridgeX(y) {
  if (y <= SLOPE[SLOPE.length - 1][1]) return SLOPE[SLOPE.length - 1][0];
  for (let i = 0; i < SLOPE.length - 1; i++) {
    const [x1, y1] = SLOPE[i];
    const [x2, y2] = SLOPE[i + 1];
    if (y <= y1 && y >= y2) return x1 + ((y1 - y) / (y1 - y2)) * (x2 - x1);
  }
  return 0;
}

const n = (value) => Number(value.toFixed(1));

/** SVG for the band (a range) or a dashed line (one altitude), with a dot on the ridge. */
export function bandSVG({ top, bottom }) {
  const mid = (top + bottom) / 2;
  const dot = `<circle class="band-dot" cx="${n(Math.max(10, ridgeX(mid)))}" cy="${n(mid)}" r="6"/>`;
  if (bottom - top < 0.5) return `<path class="band-line band-single" d="M0 ${n(top)}H${VIEW_W}"/>${dot}`;
  return `<rect class="band-fill" x="0" y="${n(top)}" width="${VIEW_W}" height="${n(bottom - top)}"/>`
    + `<path class="band-line" d="M0 ${n(top)}H${VIEW_W}M0 ${n(bottom)}H${VIEW_W}"/>${dot}`;
}
