// Placeholder until the settings screen lands (M2).
import { Text, View } from 'react-native';
import { type as ty, useColors } from '../../theme';

export default function Screen() {
  const c = useColors();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={[ty.display, { color: c.textPrimary }]}>Settings</Text>
    </View>
  );
}
