// Recording runs every frame on the stage kit's virtual clock, so it must be installed before any stage code loads.
import { installVirtualClock } from '../src/kit/clock'
if (new URLSearchParams(location.search).has('rec')) installVirtualClock({ fps: 30 })
