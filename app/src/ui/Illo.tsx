// "Illo home" from stash.pen (03 Illustrations), redrawn with tokens so dark mode follows.
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { useColors } from '../theme';

export function IlloHome() {
  const c = useColors();
  return (
    <Svg width={200} height={160} viewBox="0 0 200 160">
      <Rect transform="matrix(0.984808 -0.173648 0.173648 0.984808 36 44)" width={72} height={96} rx={12} fill={c.border} />
      <Rect transform="matrix(0.984808 0.173648 -0.173648 0.984808 94 32)" width={72} height={96} rx={12} fill={c.textTertiary} />
      <Rect x={64} y={28} width={76} height={104} rx={12} fill={c.surface} stroke={c.border} strokeWidth={1.5} />
      <Rect x={71} y={35} width={62} height={48} rx={7} fill={c.border} />
      <Rect x={71} y={90} width={46} height={6} rx={3} fill={c.textTertiary} />
      <Rect x={71} y={103} width={30} height={6} rx={3} fill={c.border} />
      <Circle cx={139} cy={31} r={15} fill={c.accent} />
      <Path d="M139 25v12M133 31h12" stroke="#FFFFFF" strokeWidth={1.75} strokeLinecap="round" />
    </Svg>
  );
}
