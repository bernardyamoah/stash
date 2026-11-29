// react-native-web has no Appearance.setColorScheme, which theme.ts calls at import and for
// Settings > Theme. This gives web the same contract, so useColorScheme() follows the choice.
// Import it before anything that imports theme.ts.
import { Appearance, type ColorSchemeName } from 'react-native';

type Listener = (p: { colorScheme: ColorSchemeName }) => void;
const listeners = new Set<Listener>();
const system = Appearance.getColorScheme.bind(Appearance);
const addSystem = Appearance.addChangeListener.bind(Appearance);
let choice: 'light' | 'dark' | null = null;

const current = (): ColorSchemeName => choice ?? system() ?? 'light';
Object.assign(Appearance, {
  getColorScheme: current,
  setColorScheme(s: ColorSchemeName | 'auto' | 'unspecified') {
    choice = s === 'light' || s === 'dark' ? s : null;
    listeners.forEach((fn) => fn({ colorScheme: current() }));
  },
  addChangeListener(fn: Listener) {
    listeners.add(fn);
    const sub = addSystem(() => fn({ colorScheme: current() }));
    return { remove: () => { listeners.delete(fn); sub.remove(); } };
  },
});
