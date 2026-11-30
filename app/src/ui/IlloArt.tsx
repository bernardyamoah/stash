// The spot illustrations from stash.pen (Empty states · illustrations v2), drawn from the colours they're given.
// Illo.tsx passes the theme's; the menu-bar popover (desktop/Tray.tsx) can't load theme.ts and
// passes the colours the main window sends it. One drawing each, one cobalt accent each (DESIGN.md).
// One family: a 200x160 box, a sunken ground ellipse, 1.5 hairlines, and depth from a border-tinted
// twin 3 below each raised sheet instead of a shadow.
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';
import type { Colors } from '../theme';

type Art = { c: Colors };

/** Light draws with the theme's own steps. Dark grounds sit only a few steps apart, so a drawing made of
 *  them sinks into the page and its ink parts glare brighter than the line under it: there sheets step
 *  up off the page, wells sit below the sheet, and ink drops to the secondary text tone. */
const tones = (c: Colors) => parseInt(c.bg.slice(1, 3), 16) < 0x80
  ? { ground: c.surfaceRaised, sheet: '#262630', well: '#1A1A21', line: '#363642', twin: c.sunken, ink: c.textSecondary }
  : { ground: c.sunken, sheet: c.surface, well: c.sunken, line: c.border, twin: c.border, ink: c.textPrimary };

/** "Illo home": a saved card on top of two more, the cobalt add badge on its corner. */
export function HomeArt({ c }: Art) {
  const t = tones(c);
  return (
    <Svg width={200} height={160} viewBox="0 0 200 160">
      <Ellipse cx={100} cy={148} rx={58} ry={6} fill={t.ground} />
      <Path d="M41.24 47.15L86.68 39.96A10 10 0 0 1 98.12 48.27L109.07 117.41A10 10 0 0 1 100.76 128.85L55.32 136.04A10 10 0 0 1 43.88 127.73L32.93 58.59A10 10 0 0 1 41.24 47.15Z" fill={t.twin} />
      <Path d="M41.24 44.15L86.68 36.96A10 10 0 0 1 98.12 45.27L109.07 114.41A10 10 0 0 1 100.76 125.85L55.32 133.04A10 10 0 0 1 43.88 124.73L32.93 55.59A10 10 0 0 1 41.24 44.15Z" fill={t.well} stroke={t.line} strokeWidth={1.5} />
      <Path d="M113.32 35.96L158.76 43.15A10 10 0 0 1 167.07 54.59L156.12 123.73A10 10 0 0 1 144.68 132.04L99.24 124.85A10 10 0 0 1 90.93 113.41L101.88 44.27A10 10 0 0 1 113.32 35.96Z" fill={t.twin} />
      <Path d="M113.32 32.96L158.76 40.15A10 10 0 0 1 167.07 51.59L156.12 120.73A10 10 0 0 1 144.68 129.04L99.24 121.85A10 10 0 0 1 90.93 110.41L101.88 41.27A10 10 0 0 1 113.32 32.96Z" fill={c.accentSoft} stroke={t.line} strokeWidth={1.5} />
      <Rect x={62} y={27} width={76} height={106} rx={10} fill={t.twin} />
      <Rect x={62} y={24} width={76} height={106} rx={10} fill={t.sheet} stroke={t.line} strokeWidth={1.5} />
      <Rect x={69} y={31} width={62} height={50} rx={6} fill={t.well} />
      <Circle cx={116.12} cy={45} r={5} fill={t.line} />
      <Path d="M69 70L85.74 54Q89.46 51 93.18 54L106.82 67L113.02 62Q116.12 59.5 119.22 62L131 73V75A6 6 0 0 1 125 81H75A6 6 0 0 1 69 75Z" fill={t.line} />
      <Rect x={69} y={90} width={44} height={5} rx={2.5} fill={c.textTertiary} />
      <Rect x={69} y={101} width={28} height={5} rx={2.5} fill={t.line} />
      <Circle cx={71.5} cy={117.5} r={2.5} fill={t.line} />
      <Rect x={78} y={115} width={22} height={5} rx={2.5} fill={t.line} />
      <Circle cx={138} cy={26} r={14} fill={c.accent} stroke={c.bg} strokeWidth={3} />
      <Path d="M138 20v12M132 26h12" fill="none" stroke="#FFFFFF" strokeWidth={1.75} strokeLinecap="round" />
    </Svg>
  );
}

/** "Illo filter": filter chips, one picked, over a grid of empty slots. */
export function FilterArt({ c }: Art) {
  const t = tones(c);
  return (
    <Svg width={200} height={160} viewBox="0 0 200 160">
      <Ellipse cx={100} cy={148} rx={58} ry={6} fill={t.ground} />
      <Rect x={34} y={20} width={36} height={20} rx={10} fill={t.well} />
      <Rect x={43} y={28} width={18} height={4} rx={2} fill={t.line} />
      <Rect x={76} y={20} width={48} height={20} rx={10} fill={c.ink} />
      <Circle cx={88} cy={30} r={3} fill={c.accent} />
      <Rect x={95} y={28} width={20} height={4} rx={2} fill={c.onInk} />
      <Rect x={130} y={20} width={36} height={20} rx={10} fill={t.well} />
      <Rect x={139} y={28} width={18} height={4} rx={2} fill={t.twin} />
      <Rect x={34} y={50} width={40} height={48} rx={8} fill={t.well} stroke={t.line} strokeWidth={1.5} />
      <Rect x={80} y={50} width={40} height={34} rx={8} fill={t.well} stroke={t.line} strokeWidth={1.5} />
      <Rect x={126} y={50} width={40} height={48} rx={8} fill={t.well} stroke={t.line} strokeWidth={1.5} />
      <Rect x={34} y={104} width={40} height={34} rx={8} fill="none" stroke={t.line} strokeWidth={1.5} />
      <Rect x={80} y={90} width={40} height={48} rx={8} fill="none" stroke={t.line} strokeWidth={1.5} />
      <Rect x={126} y={104} width={40} height={34} rx={8} fill="none" stroke={t.line} strokeWidth={1.5} />
    </Svg>
  );
}

/** "Illo trash": an empty bin with its lid lifted, one cobalt glint. */
export function TrashArt({ c }: Art) {
  const t = tones(c);
  return (
    <Svg width={200} height={160} viewBox="0 0 200 160">
      <Ellipse cx={100} cy={148} rx={58} ry={6} fill={t.ground} />
      <Path d="M90.26 35.97L89.64 33.04A4 4 0 0 1 92.72 28.29L102.5 26.21A4 4 0 0 1 107.24 29.29L107.87 32.23" fill="none" stroke={t.line} strokeWidth={3} strokeLinecap="round" />
      <Path d="M64.34 41.48L133.79 26.72A4.5 4.5 0 0 1 139.13 30.18L139.13 30.18A4.5 4.5 0 0 1 135.66 35.52L66.21 50.28A4.5 4.5 0 0 1 60.87 46.82L60.87 46.82A4.5 4.5 0 0 1 64.34 41.48Z" fill={t.sheet} stroke={t.line} strokeWidth={1.5} />
      <Path d="M66 65H134L128 128.6Q127.2 137 118.8 137H81.2Q72.8 137 72 128.6Z" fill={t.twin} />
      <Path d="M66 62H134L128 125.6Q127.2 134 118.8 134H81.2Q72.8 134 72 125.6Z" fill={t.sheet} stroke={t.line} strokeWidth={1.5} strokeLinejoin="round" />
      <Path d="M86 78L87.5 120M100 78V120M114 78L112.5 120" fill="none" stroke={t.line} strokeWidth={3} strokeLinecap="round" />
      <Rect x={61} y={56} width={78} height={9} rx={4.5} fill={t.sheet} stroke={t.line} strokeWidth={1.5} />
      <Path d="M150 31Q151.17 38.83 159 40Q151.17 41.17 150 49Q148.83 41.17 141 40Q148.83 38.83 150 31Z" fill={c.accent} />
      <Path d="M48 53Q48.65 57.35 53 58Q48.65 58.65 48 63Q47.35 58.65 43 58Q47.35 57.35 48 53Z" fill={c.textTertiary} />
    </Svg>
  );
}

/** "Illo board": a stack of board covers, the front one with an open slot. */
export function BoardArt({ c }: Art) {
  const t = tones(c);
  return (
    <Svg width={200} height={160} viewBox="0 0 200 160">
      <Ellipse cx={100} cy={148} rx={58} ry={6} fill={t.ground} />
      <Rect x={64} y={14} width={72} height={40} rx={10} fill={t.well} stroke={t.line} strokeWidth={1.5} />
      <Rect x={56} y={22} width={88} height={40} rx={12} fill={t.sheet} stroke={t.line} strokeWidth={1.5} />
      <Rect x={48} y={33} width={104} height={104} rx={14} fill={t.twin} />
      <Rect x={48} y={30} width={104} height={104} rx={14} fill={t.sheet} stroke={t.line} strokeWidth={1.5} />
      <Rect x={55} y={37} width={42.5} height={42.5} rx={8} fill={t.well} />
      <Circle cx={87.3} cy={48.9} r={4.25} fill={t.line} />
      <Path d="M55 70.15L66.47 56.55Q69.03 54 71.58 56.55L80.92 67.6L85.17 63.35Q87.3 61.23 89.43 63.35L97.5 71.5V71.5A8 8 0 0 1 89.5 79.5H63A8 8 0 0 1 55 71.5Z" fill={t.line} />
      <Rect x={102.5} y={37} width={42.5} height={42.5} rx={8} fill={t.line} />
      <Rect x={55} y={84.5} width={42.5} height={42.5} rx={8} fill={c.accentSoft} />
      <Rect x={62} y={94} width={26} height={4} rx={2} fill={t.line} />
      <Rect x={62} y={103} width={18} height={4} rx={2} fill={t.twin} />
      <Rect x={102.5} y={84.5} width={42.5} height={42.5} rx={8} fill={c.bg} stroke={t.line} strokeWidth={1.5} />
      <Path d="M123.75 100.25v11M118.25 105.75h11" fill="none" stroke={c.accent} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}

/** "Illo search": a lens over three cards, finding none. */
export function SearchArt({ c }: Art) {
  const t = tones(c);
  return (
    <Svg width={200} height={160} viewBox="0 0 200 160">
      <Ellipse cx={100} cy={148} rx={58} ry={6} fill={t.ground} />
      <Rect x={22} y={63} width={52} height={68} rx={9} fill={t.twin} />
      <Rect x={22} y={60} width={52} height={68} rx={9} fill={t.sheet} stroke={t.line} strokeWidth={1.5} />
      <Rect x={28} y={66} width={40} height={30} rx={5} fill={t.well} />
      <Rect x={28} y={103} width={30} height={4} rx={2} fill={c.textTertiary} />
      <Rect x={28} y={112} width={20} height={4} rx={2} fill={t.line} />
      <Rect x={74} y={63} width={52} height={68} rx={9} fill={t.twin} />
      <Rect x={74} y={60} width={52} height={68} rx={9} fill={t.sheet} stroke={t.line} strokeWidth={1.5} />
      <Rect x={80} y={66} width={40} height={30} rx={5} fill={t.line} />
      <Rect x={80} y={103} width={30} height={4} rx={2} fill={c.textTertiary} />
      <Rect x={80} y={112} width={20} height={4} rx={2} fill={t.line} />
      <Rect x={126} y={63} width={52} height={68} rx={9} fill={t.twin} />
      <Rect x={126} y={60} width={52} height={68} rx={9} fill={t.sheet} stroke={t.line} strokeWidth={1.5} />
      <Rect x={132} y={66} width={40} height={30} rx={5} fill={t.line} />
      <Rect x={132} y={103} width={30} height={4} rx={2} fill={c.textTertiary} />
      <Rect x={132} y={112} width={20} height={4} rx={2} fill={t.line} />
      <Path d="M125 105L148 128" fill="none" stroke={c.bg} strokeWidth={15} strokeLinecap="round" />
      <Circle cx={104} cy={84} r={35} fill={c.bg} />
      <Path d="M125 105L148 128" fill="none" stroke={t.ink} strokeWidth={9} strokeLinecap="round" />
      <Circle cx={104} cy={84} r={30} fill={c.accentSoft} stroke={t.ink} strokeWidth={5} />
      <Path d="M85.5 76.5A20 20 0 0 1 97 65.2" fill="none" stroke={t.sheet} strokeWidth={3} strokeLinecap="round" />
      <Circle cx={104} cy={84} r={3} fill={c.accent} />
    </Svg>
  );
}

/** "Illo clipboard": a clip board holding one page, its corner folded in cobalt. */
export function ClipboardArt({ c }: Art) {
  const t = tones(c);
  return (
    <Svg width={200} height={160} viewBox="0 0 200 160">
      <Ellipse cx={100} cy={148} rx={58} ry={6} fill={t.ground} />
      <Rect x={52} y={25} width={96} height={116} rx={12} fill={t.twin} />
      <Rect x={52} y={22} width={96} height={116} rx={12} fill={t.well} stroke={t.line} strokeWidth={1.5} />
      <Path d="M64 36H136A4 4 0 0 1 140 40V112L122 130H64A4 4 0 0 1 60 126V40A4 4 0 0 1 64 36Z" fill={t.sheet} stroke={t.line} strokeWidth={1} strokeLinejoin="round" />
      <Path d="M122 130V116A4 4 0 0 1 126 112H140Z" fill={c.accent} />
      <Rect x={72} y={54} width={16} height={16} rx={4.5} fill={t.well} />
      <Rect x={94} y={56} width={34} height={4.5} rx={2.25} fill={c.textTertiary} />
      <Rect x={94} y={64.5} width={22} height={4} rx={2} fill={t.line} />
      <Rect x={72} y={82} width={56} height={4} rx={2} fill={t.line} />
      <Rect x={72} y={93} width={40} height={4} rx={2} fill={t.line} />
      <Circle cx={100} cy={16} r={9} fill={t.ink} />
      <Rect x={79} y={16} width={42} height={15} rx={5} fill={t.ink} />
      <Circle cx={100} cy={14} r={3} fill={t.well} />
    </Svg>
  );
}
