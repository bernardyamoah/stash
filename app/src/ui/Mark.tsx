import Svg, { Rect } from 'react-native-svg';
import { useColors } from '../theme';

/** The Stagger mark (DESIGN.md Logo): two white cards on a cobalt square, on a 16-unit grid. desktop/ui.tsx draws the same in DOM svg. */
export function Mark({ size = 22 }: { size?: number }) {
  const c = useColors();
  return (
    <Svg width={size} height={size} viewBox="0 0 16 16" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Rect width={16} height={16} rx={3.75} fill={c.accent} />
      <Rect x={3} y={3} width={4} height={7} rx={1.25} fill="#FFFFFF" />
      <Rect x={9} y={6} width={4} height={7} rx={1.25} fill="#FFFFFF" />
    </Svg>
  );
}
