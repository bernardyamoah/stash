// What's new, newest first (stash.pen "What's new variants"). Every release adds its entry here, written with
// the copywriting skill: a 2 to 4 word title and one line. Pictures are faux UI exported from stash.pen into
// assets/whatsnew, light and dark. A feature gets a short video instead (`video`, made with /brag or /stageshow,
// muted and looping, bundled from assets/whatsnew so it plays offline); it wins over the picture. See AGENTS.md, "Every release".
import { AppWindow, PictureInPicture2, Bell, ChartNoAxesColumn, Command, BookOpen, ImageUp, KeyRound, Keyboard, Pin, ScanSearch, Tags, type LucideIcon, MessageSquare, Monitor, NotebookPen, PanelRight, QrCode, Search, SlidersHorizontal, SquarePlus, UserPlus, UserMinus, Users } from 'lucide-react-native';

export type Note = { title: string; line: string; icon: LucideIcon; picture?: { light: number; dark: number }; video?: number };
export type Release = { version: string; date: string; notes: Note[] };

export const RELEASES: Release[] = [
  {
    version: '0.5.4',
    date: '26 Dec',
    notes: [
      { title: 'Send to Quiet', line: 'On the Mac, turn a board into a Quiet note, with its pictures, links and your own notes. Open the board, then its ··· menu.', icon: NotebookPen, video: require('../../assets/whatsnew/send-to-quiet.mp4') },
    ],
  },
  {
    version: '0.5.3',
    date: '4 Dec',
    notes: [
      { title: 'Frames in full screen', line: 'Floating frames now follow Stash into full screen, and a frame always lets go when you do.', icon: PictureInPicture2 },
    ],
  },
  {
    version: '0.5.2',
    date: '4 Dec',
    notes: [
      { title: 'Dock a frame', line: 'Drag a floating frame onto the right edge of Stash to open it in the panel. Pull the panel out to float it again.', icon: PanelRight, picture: { light: require('../../assets/whatsnew/dock-frame.png'), dark: require('../../assets/whatsnew/dock-frame-dark.png') }, video: require('../../assets/whatsnew/dock-frame.mp4') },
    ],
  },
  {
    version: '0.5.1',
    date: '2 Dec',
    notes: [
      { title: 'Usage, your call', line: 'Stash can send anonymous usage and crash reports. Turn it off in Settings, Share anonymous usage.', icon: ChartNoAxesColumn },
    ],
  },
  {
    version: '0.5.0',
    date: '2 Dec',
    notes: [
      { title: 'Sorting, in view', line: 'A new save says Sorting… until Stash has tagged and scanned it. Filed saves name their tags.', icon: Tags },
      { title: 'Scan any save', line: 'Seen by Stash says whether a save is scanned, with a button to scan it right now.', icon: ScanSearch },
      { title: 'Pin a board cover', line: 'Choose the picture a board wears. Right-click a save on the Mac or web.', icon: Pin },
      { title: 'Arrows and Space', line: 'Move over your saves with the arrow keys, and press Space to look.', icon: Keyboard },
    ],
  },
  {
    version: '0.4.20',
    date: '1 Dec',
    notes: [
      { title: 'Activity by board', line: 'See what each friend added, board by board, with invites up top.', icon: Bell, video: require('../../assets/whatsnew/activity-boards.mp4') },
      { title: 'A quicker ⌘K', line: 'Jump anywhere, and see the saves closest to what you type.', icon: Command, video: require('../../assets/whatsnew/command.mp4') },
    ],
  },
  {
    version: '0.4.19',
    date: '1 Dec',
    notes: [
      { title: 'Steady on Windows', line: 'Stash no longer crashes on Windows when you pair or leave it open.', icon: Monitor },
      { title: 'Dropped pictures sync', line: 'Pictures you drop on the web or the Mac now show on your other devices.', icon: ImageUp },
      { title: 'Start fresh anywhere', line: 'No, start fresh now makes your library on the Mac and the web too.', icon: SquarePlus },
    ],
  },
  {
    version: '0.4.18',
    date: '30 Nov',
    notes: [
      { title: 'Search by meaning', line: 'Type what you remember. Stash finds the closest saves and says why.', icon: Search, video: require('../../assets/whatsnew/search-meaning.mp4') },
      { title: 'A calmer Mac window', line: 'A slim top bar, with your library on one floating card.', icon: AppWindow, video: require('../../assets/whatsnew/mac-window.mp4') },
      { title: 'Details, tidied up', line: 'Step through saves with the arrows. Facts line up and the note folds away.', icon: PanelRight },
    ],
  },
  {
    version: '0.4.17',
    date: '30 Nov',
    notes: [
      { title: 'Removing someone', line: 'See what they added first, then keep or take their saves.', icon: UserMinus },
    ],
  },
  {
    version: '0.4.16',
    date: '30 Nov',
    notes: [
      {
        title: 'People, redone', line: "See the board's pictures and everyone in it. Share the invite in one tap.", icon: Users,
        picture: { light: require('../../assets/whatsnew/people.png'), dark: require('../../assets/whatsnew/people-dark.png') },
      },
      { title: 'Links open Stash', line: 'Tap or scan an invite and it opens right in the app.', icon: QrCode },
    ],
  },
  {
    version: '0.4.15',
    date: '30 Nov',
    notes: [
      {
        title: 'Share a board', line: 'Send a link and friends join with just a name. Each card says who added it.', icon: Users,
        picture: { light: require('../../assets/whatsnew/shared-boards.png'), dark: require('../../assets/whatsnew/shared-boards-dark.png') },
        video: require('../../assets/whatsnew/share-board.mp4'),
      },
      {
        title: 'Know when friends add', line: 'Get a notification when someone adds to a board or invites you.', icon: Bell,
        picture: { light: require('../../assets/whatsnew/friend-notifications.png'), dark: require('../../assets/whatsnew/friend-notifications-dark.png') },
      },
      { title: 'Invite from the app', line: 'Ask anyone you already share a board with. No link to send.', icon: UserPlus },
    ],
  },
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
