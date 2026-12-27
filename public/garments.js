// Flat drawings of each garment, tinted to the real piece's colour.
import { hsl } from './engine.js';

const TOP = 'M34 12 Q50 24 66 12 L84 20 L98 48 L82 56 L77 44 L77 108 L23 108 L23 44 L18 56 L2 48 L16 20Z';
const LONG = 'M34 10 Q50 20 66 10 L82 17 Q90 30 97 96 L83 99 L77 48 L77 110 L23 110 L23 48 L17 99 L3 96 Q10 30 18 17Z';
const LEGS = 'M26 6 H74 L82 116 H58 L50 40 L42 116 H18Z';
const SHORT = 'M24 14 H76 L86 74 H55 L50 44 L45 74 H14Z';
const pair = (d, extra = '') => `<g transform="translate(-1 -6)">${d}${extra}</g><g transform="translate(5 32)">${d}${extra}</g>`;

const DRAW = {
  tee: [TOP, 'M34 12 Q50 30 66 12'],
  'training top': [TOP, 'M34 12 Q50 28 66 12 M23 60 Q30 80 23 100 M77 60 Q70 80 77 100'],
  polo: [TOP, 'M34 12 L44 28 L50 20 L56 28 L66 12 M50 20 V44 M47 44 H53'],
  'short-sleeve shirt': [TOP, 'M34 12 L43 28 L50 19 L57 28 L66 12 M50 19 V108 M58 46 H70 V60 H58Z'],
  shirt: [LONG, 'M34 10 L42 26 L50 16 L58 26 L66 10 M50 16 V110 M5 88 L18 91 M95 88 L82 91'],
  knit: [LONG, 'M34 10 Q50 27 66 10 M23 102 H77 M5 88 L18 91 M95 88 L82 91'],
  sweatshirt: [LONG, 'M34 10 Q50 26 66 10 M46 19 L50 26 L54 19 M23 101 H77 M5 88 L18 91 M95 88 L82 91'],
  hoodie: [LONG, 'M32 11 Q50 46 68 11 M45 30 V46 M55 30 V46 M34 104 L39 78 H61 L66 104 M23 104 H77'],
  overshirt: [LONG, 'M34 10 L42 27 L50 16 L58 27 L66 10 M50 16 V110 M30 44 H44 V60 H30Z M56 44 H70 V60 H56Z'],
  waistcoat: ['M34 10 L50 46 L66 10 L76 18 L74 48 L80 104 L50 112 L20 104 L26 48 L24 18Z', 'M50 46 V112 M30 78 H42 M58 78 H70'],
  blazer: [LONG, 'M34 10 L50 62 L66 10 M34 10 L30 34 L38 36 L50 62 M66 10 L70 34 L62 36 L50 62 V110 M28 82 H42 M58 82 H72 M60 48 H70'],
  jacket: [LONG, 'M34 10 L42 24 L50 15 L58 24 L66 10 M50 15 V110 M30 46 H44 V62 H30Z M56 46 H70 V62 H56Z M23 100 H77'],
  'rain jacket': [LONG, 'M32 11 Q50 -8 68 11 Q50 32 32 11 M50 22 V110 M30 72 L42 86 M70 72 L58 86'],
  puffer: [LONG, 'M34 10 L42 4 H58 L66 10 M50 6 V110 M23 32 H77 M23 50 H77 M23 68 H77 M23 86 H77 M10 44 L20 46 M7 62 L19 65 M5 80 L18 83 M90 44 L80 46 M93 62 L81 65 M95 80 L82 83'],
  coat: ['M34 6 Q50 14 66 6 L82 13 Q92 30 96 88 L83 90 L78 50 L82 118 H18 L22 50 L17 90 L4 88 Q8 30 18 13Z', 'M34 6 L50 56 L66 6 M34 6 L28 32 L50 56 M66 6 L72 32 L50 56 V118 M27 80 H40 M60 80 H73'],
  trousers: [LEGS, 'M25 14 H75 M50 6 V40 M36 18 L31 114 M64 18 L69 114'],
  chinos: [LEGS, 'M25 14 H75 M50 6 V40 M28 16 L24 32 M72 16 L76 32'],
  jeans: [LEGS, 'M25 14 H75 M50 6 V40 M27 16 Q36 30 42 15 M73 16 Q64 30 58 15 M19 108 H43 M57 108 H81'],
  joggers: ['M26 6 H74 L82 106 L76 116 H62 L58 106 L50 40 L42 106 L38 116 H24 L18 106Z', 'M25 14 H75 M46 14 V30 M54 14 V26 M18 106 H42 M58 106 H82'],
  shorts: [SHORT, 'M23 22 H77 M50 14 V44 M28 24 L23 42 M72 24 L77 42'],
  'gym shorts': [SHORT, 'M23 22 H77 M46 22 V36 M54 22 V33 M27 26 L20 74 M73 26 L80 74'],
  tie: ['M43 6 H57 L60 18 L55 24 L62 92 L50 114 L38 92 L45 24 L40 18Z', 'M40 18 H60 M42 50 L58 38 M40 70 L60 54'],
  belt: ['M50 24 A36 36 0 1 1 49.9 24Z M50 36 A24 24 0 1 0 50.1 36Z', 'M42 20 H58 V40 H42Z'],
  watch: ['M40 4 H60 L63 38 Q74 48 74 60 Q74 72 63 82 L60 116 H40 L37 82 Q26 72 26 60 Q26 48 37 38Z', 'M50 42 A18 18 0 1 1 49.9 42 M50 60 V48 M50 60 L58 64'],
  cap: ['M14 70 Q14 30 50 30 Q80 30 82 64 Q98 68 98 78 Q74 70 50 74 Q28 78 14 70Z', 'M50 30 Q42 50 46 74 M82 64 Q60 60 46 74'],
  beanie: ['M18 72 Q18 24 50 24 Q82 24 82 72 V90 H18Z', 'M18 70 H82 M34 72 V90 M50 72 V90 M66 72 V90'],
  scarf: ['M28 12 Q50 34 72 12 L80 24 Q70 38 58 42 L64 112 H42 L42 46 Q26 40 20 24Z', 'M42 46 Q52 46 58 42 M42 102 H63'],
  umbrella: ['M50 14 Q92 18 96 62 Q86 52 74 62 Q62 52 50 62 Q38 52 26 62 Q14 52 4 62 Q8 18 50 14Z', 'M50 14 V102 Q50 112 41 110 M50 14 Q34 34 26 62 M50 14 Q66 34 74 62'],
};
const SHOE = {
  sneakers: ['M8 26 Q18 30 28 18 L40 20 Q54 40 78 44 Q88 47 88 58 H8Z', 'M8 50 H88 M36 28 L43 22 M43 34 L50 28 M50 39 L56 33'],
  trainers: ['M6 22 Q18 30 28 16 L40 18 Q56 38 80 42 Q92 46 90 60 L8 58Z', 'M7 48 Q50 58 90 50 M20 46 Q34 30 50 46 M38 28 L45 22 M46 35 L52 29'],
  'dress shoes': ['M10 26 Q20 32 32 24 Q50 42 78 46 Q90 49 90 58 H40 L38 54 H28 V60 H10Z', 'M10 53 H90 M34 30 L42 26 M41 36 L48 31 M62 43 Q58 48 60 53'],
  boots: ['M12 0 H40 L42 28 Q58 42 80 44 Q90 48 90 58 H10Z', 'M10 50 H90 M12 8 H40 M34 16 H42 M34 24 H42 M38 32 L46 30'],
};

let serial = 0;
/** Markup for one garment. `color` is validated on import, so it is safe to inline. */
export function garment({ type, color, pattern }, label = '') {
  const dark = hsl(color).l < 0.42;
  const line = dark ? 'rgba(255,255,255,.38)' : 'rgba(18,26,46,.5)';
  const id = `g${serial++}`;
  const lined = { striped: 'M0 0V12M6 0V12', checked: 'M0 0V12M0 0H12M6 0V12M0 6H12', printed: 'M3 3h2M9 9h2', textured: 'M0 3H12M0 7H12M0 11H12' }[pattern];
  const defs = lined ? `<defs><pattern id="${id}" width="12" height="12" patternUnits="userSpaceOnUse"><path d="${lined}" stroke="${line}" stroke-width="${pattern === 'printed' ? 2 : 1}" fill="none"/></pattern></defs>` : '';
  const shoe = SHOE[type], [shape, detail] = shoe ?? DRAW[type] ?? DRAW.tee;
  const body = `<path d="${shape}" fill="${color}" stroke="rgba(18,26,46,.45)" stroke-width="1" stroke-linejoin="round" fill-rule="evenodd"/>`
    + (lined ? `<path d="${shape}" fill="url(#${id})" fill-rule="evenodd"/>` : '')
    + `<path d="${detail}" fill="none" stroke="${line}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>`;
  const a11y = label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"';
  return `<svg class="garment" viewBox="0 0 100 ${shoe ? 98 : 120}" ${a11y}>${defs}${shoe ? pair(body) : body}</svg>`;
}

