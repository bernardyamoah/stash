// What's new, newest first (stash.pen "What's new variants"). Every release adds its entry here, written with
// the copywriting skill: a 2 to 4 word title and one line. Pictures are faux UI exported from stash.pen into
// assets/whatsnew, light and dark. See AGENTS.md, "Every release".
import { BookOpen, KeyRound, type LucideIcon, MessageSquare, SlidersHorizontal, SquarePlus } from 'lucide-react-native';

export type Note = { title: string; line: string; icon: LucideIcon; picture?: { light: number; dark: number } };
export type Release = { version: string; date: string; notes: Note[] };

export const RELEASES: Release[] = [
  {
    version: '0.4.14',
    date: '30 Nov',
    notes: [
      {
        title: 'Free, no account', line: 'Install Stash and start saving. Your library is yours alone.', icon: KeyRound,
        picture: { light: require('../../assets/whatsnew/no-account.png'), dark: require('../../assets/whatsnew/no-account-dark.png') },
      },
      {
        title: 'Start fresh anywhere', line: 'No, start fresh gives you a new library. No server to set up.', icon: SquarePlus,
        picture: { light: require('../../assets/whatsnew/start-fresh.png'), dark: require('../../assets/whatsnew/start-fresh-dark.png') },
      },
    ],
  },
  {
    version: '0.4.13',
    date: '29 Nov',
    notes: [
      { title: 'Cleaner articles', line: "The reader leads with the article's own image, not the author's face.", icon: BookOpen },
      { title: 'Tidier controls', line: 'Sort, view and Select sit together on Mac and the web.', icon: SlidersHorizontal },
      { title: 'Smoother dialogs', line: 'Menus, tooltips and toasts open and close the same way everywhere.', icon: MessageSquare },
    ],
  },
];
