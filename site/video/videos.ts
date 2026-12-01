import { activity, boards, macapp, share, shared, wnActivity, wnCommand, wnMeaning } from './features'
import { intro } from './intro'
import { sCards, sFind, sPing, sSave, sTogether } from './social'
import type { Video } from './player'
export const VIDEOS: Record<string, Video> = { intro, share, boards, shared, activity, macapp, 's-save': sSave, 's-cards': sCards, 's-find': sFind, 's-together': sTogether, 's-ping': sPing, 'wn-meaning': wnMeaning, 'wn-activity': wnActivity, 'wn-command': wnCommand }
