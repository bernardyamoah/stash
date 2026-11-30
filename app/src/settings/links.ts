// About's links (desktop/Settings.tsx and the phone's app/about.tsx), each opened in the browser.
import { Code, Globe, type LucideIcon, Scale, Sparkles } from 'lucide-react-native';

const REPO = 'https://github.com/bernardyamoah/stash';

export const ABOUT_LINKS: { title: string; value: string | null; url: string; icon: LucideIcon }[] = [
  { title: "What's new", value: null, url: `${REPO}/releases`, icon: Sparkles },
  { title: 'Source code', value: 'GitHub', url: REPO, icon: Code },
  { title: 'Website', value: 'stash.bernardyamoah.com', url: 'https://stash.bernardyamoah.com', icon: Globe },
  { title: 'Licence', value: null, url: `${REPO}/blob/main/LICENSE`, icon: Scale },
];
