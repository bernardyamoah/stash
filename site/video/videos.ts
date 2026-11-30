import { activity, boards, macapp, share, shared } from './features'
import { intro } from './intro'
import type { Video } from './player'
export const VIDEOS: Record<string, Video> = { intro, share, boards, shared, activity, macapp }
