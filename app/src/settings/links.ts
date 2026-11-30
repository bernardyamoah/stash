// About's links (desktop/Settings.tsx and the phone's app/about.tsx), opened in the browser. What's new opens
// in the app instead (`inApp`); its url stays for anything that can't.
import { Code, Globe, type LucideIcon, Scale, Sparkles } from 'lucide-react-native';

const REPO = 'https://github.com/bernardyamoah/stash';

export const ABOUT_LINKS: { title: string; value: string | null; url: string; icon: LucideIcon; inApp?: boolean }[] = [
  { title: "What's new", value: null, url: `${REPO}/releases`, icon: Sparkles, inApp: true },
  { title: 'Source code', value: 'GitHub', url: REPO, icon: Code },
  { title: 'Website', value: 'stash.bernardyamoah.com', url: 'https://stash.bernardyamoah.com', icon: Globe },
  { title: 'Licence', value: null, url: `${REPO}/blob/main/LICENSE`, icon: Scale },
];
