# Mobile pass components

Shared Material 3 pieces for the Android redesign (`stash/MOBILE-PASS.md`). Each one implements a
component from `copy/design/stash.pen`, System › "02 Components", using the tokens in
`src/theme.ts`. The screens that use them are in "Mobile · Android" › "Flow · Mobile pass (29 Nov
2026)"; PNGs are in `stash/design-pass/after/`.

The rules they all follow:

- Press feedback is the house `Press` (scale 0.97, no ripple). Every target is 48dp: through layout
  for icon buttons and rows, through `hitSlop` only for text buttons and 30dp chips.
- Icons are Lucide at stroke 1.75: 24dp in bars and buttons, 20dp leading list icons.
- Motion is UI-thread Reanimated. Timed animations keep Reanimated's default
  `ReduceMotion.System`, so they jump when the system asks for less motion; scroll-linked motion
  follows the finger.
- The pen draws 450 and 550 as 500. Code uses the real weights: labels and buttons 450, titles
  and subheaders 550, the wordmark 600.

| Component | File | Pen component |
| --- | --- | --- |
| `AppBar`, `useAppBarScroll`, `useAppBarInset` | `m3/AppBar.tsx` | Top app bar · small (64), Top app bar · large (152) |
| `IconButton` | `m3/IconButton.tsx` | Icon button (48) |
| `BottomNav`, `NAV_HEIGHT` | `ui/BottomNav.tsx` | Bottom nav · 80 |
| `BottomAppBar` | `m3/BottomAppBar.tsx` | Bottom app bar |
| `ListSubheader`, `ListRow`, `ListThumb`, `ListDivider` | `m3/List.tsx` | List subheader, List row · 56 / · 72 |
| `Switch`, `SwitchFace` | `m3/Switch.tsx` | "Switch on" inside List row · 72 (Settings) |
| `Fab` (with `label` it is the extended FAB), `FAB_GAP` | `organise/Fab.tsx` | FAB, Extended FAB |
| `PillSearchBar` | `m3/PillSearchBar.tsx` | Search bar · pill (56) |
| `TextButton` | `m3/TextButton.tsx` | Text button (40) |
| `AddTagChip` | `m3/AddTagChip.tsx` | Assist chip |
| (no component) | | Drag handle: in-app sheets are native form sheets with the platform grabber (`ui/Sheet.tsx`); the quick-save sheet draws its own |

## AppBar

```ts
type AppBarProps = {
  variant?: 'small' | 'large';      // default 'small'
  title?: ReactNode | ((big: boolean) => ReactNode); // a string gets the house style; a node renders as given;
                                    // a function gets true for the large title, false for the inline one
  supporting?: string;              // large only: one line under the large title
  wordmark?: boolean;               // 600 weight, for Home's "Stash"
  back?: boolean | (() => void);    // leading back arrow; true = router.back()
  leading?: ReactNode;              // custom leading (close X); wins over back
  actions?: ReactNode;              // trailing IconButtons / TextButton
  below?: ReactNode;                // pinned under the bar (Home's filter chips), shares the fill
  scrollY?: SharedValue<number>;    // from useAppBarScroll(); without it nothing collapses or fills
  overlay?: boolean;                // small only: transparent over a hero; title shows once filled
  fillAt?: number;                  // scroll offset where the fill lands; default 0 small, 88 large
  context?: { visible: boolean; leading?: ReactNode; title?: Title; actions?: ReactNode };
                                    // contextual bar (selection) crossfaded over this one in place
};
```

- **Small** (64dp) sits in flow: put it first in the screen's column, no inset needed. With
  `scrollY`, it fills with `surface` and a bottom hairline as soon as content scrolls (t-micro fade).
- **Large** (152dp) floats over the content, so pad the content by
  `useAppBarInset('large', belowHeight)`. As the content scrolls, the title block rides up 1:1 and
  fades out over the first 60% of the 88dp collapse, the inline 20dp title fades in over the last
  30%, and once collapsed the bar fills. `below` collapses with it and stays pinned under the 64dp row.
- **Overlay** (small over a hero, item detail): floats and stays transparent until
  `scrollY > fillAt`; pass `fillAt = heroHeight - BAR_SMALL - insets.top`. The title fades in with
  the fill, so pass the item's title from the start. Icons default to `text-primary`; over a dark
  hero, pass your own `leading`/`actions` with `color`, and set the status bar style yourself.

```tsx
const bar = useAppBarScroll();
const top = useAppBarInset('large', 48); // 48: the chips row

<View style={{ flex: 1, backgroundColor: c.bg }}>
  <Grid items={items} top={top} onScroll={bar.onScroll} />
  <AppBar variant="large" title="Stash" wordmark scrollY={bar.scrollY} below={<Chips />} />
  <Fab onPress={add} lift />
</View>
```

For a ScrollView, use `<Animated.ScrollView onScroll={bar.onScroll} scrollEventThrottle={16}
contentContainerStyle={{ paddingTop: top }}>`. If the scroller is swapped out (Home's filter remount),
call `bar.scrollY.set(0)` so the bar reopens with the fresh list. A floating bar has `zIndex: 1`;
render it after the scroller anyway, so the order reads top to bottom.

Selection mode (A12) is the `context` prop: `leading` a Close `IconButton`, `title={(big) =>
<SelectedCount big={big} />}`, `actions` a list-checks "Select all" `IconButton`. Both rows (and,
on a large bar, both large titles) stay mounted and crossfade, 180ms in and 160ms out, ease-out
(motion-spec 2.4); collapse, fill and `below` are shared, so Home's chips stay put.

## IconButton

`{ label: string; onPress; icon?: LucideIcon; color?: string; disabled?: boolean; children?: ReactNode; style? }`

48 × 48 target, 24dp icon, `text-primary` by default, 40% when disabled. `children` replaces the
icon for a swap.

```tsx
<IconButton icon={EllipsisVertical} label="More" onPress={openMenu} />
```

## BottomNav

The tab bar from `app/(tabs)/_layout.tsx`. 80dp above the gesture inset (plus a 1px top hairline),
64 × 32 indicator pill, 24dp icons, 12/450 labels. It still hosts `SelectionBar`, which fills it
and crossfades in while selecting. A tab screen ends at the nav's top edge, so nothing on it adds
`NAV_HEIGHT`; use the constant only for things positioned over the nav (the snackbar uses 81).

## BottomAppBar

`{ actions?: ReactNode; primary?: { label: string; icon?: LucideIcon; onPress } }`

80dp plus the gesture inset, `surface`, top hairline. Icon actions on the left, the one ink button
(52dp, 10px radius, 15/450) on the right.

```tsx
<BottomAppBar
  actions={<>
    <IconButton icon={Share2} label="Share" onPress={share} />
    <IconButton icon={Link} label="Copy link" onPress={copy} />
  </>}
  primary={{ label: 'Add to board', icon: FolderPlus, onPress: pick }}
/>
```

## Lists

- `ListSubheader { title }`: 48dp, 14/550 `text-secondary`, header role.
- `ListDivider`: 1px `border` line with 8dp above and below, between sections.
- `ListThumb { uri?, icon? }`: 56dp square, 8px radius, for 72dp rows. An image gets the 10%
  media edge; without one it is a `sunken` square with an optional icon ("New board").
- `ListRow`:

```ts
type ListRowProps = {
  title: string;
  supporting?: string;
  icon?: LucideIcon;              // leading 20dp, text-secondary
  leading?: ReactNode;            // e.g. <ListThumb>; wins over icon
  value?: string;                 // trailing value before the chevron ("Auto")
  chevron?: boolean;
  toggle?: { value: boolean; onValueChange: (next: boolean) => void }; // whole row toggles
  trailing?: ReactNode;           // anything else: TextButton, checkbox
  checked?: boolean;              // the row reads as a checkbox (board picker); draw the box in trailing
  height?: 56 | 72 | 88;          // default 56, or 72 with supporting; 88 wraps supporting to 2 lines
  onPress?: () => void;
  onLongPress?: () => void;
  danger?: boolean;               // title and icon in danger
  disabled?: boolean;
  accessibilityLabel?: string;
};
```

Rows are full-bleed with 16dp side padding. Inside a native `<Sheet>` (its body pads 16dp), wrap
rows in `<View style={{ marginHorizontal: -16 }}>`.

```tsx
<ListSubheader title="Saving" />
<ListRow icon={Clipboard} title="Ask to save what I copy" supporting="When you open Stash" toggle={{ value: offer, onValueChange: setOffer }} />
<ListDivider />
<ListRow icon={SunMoon} title="Theme" value="Auto" chevron onPress={openTheme} />
<ListRow leading={<ListThumb uri={cover} />} title="Paywalls" supporting="18 items" height={72} trailing={<Check />} onPress={toggle} />
```

## Switch

`Switch { value; onValueChange; label?; disabled? }` stands alone (48dp target via hitSlop);
`SwitchFace { value }` is the track alone, used by `ListRow toggle`. 52 × 32: on is the cobalt
track with a 24dp white thumb; off is `sunken` with an outline and a 16dp thumb. The thumb slides
160ms ease-out, the track colour changes over t-micro.

## Fab and the extended FAB

```ts
type FabProps = {
  onPress: () => void;
  label?: string;                  // makes it the extended FAB; also the accessibility label
  icon?: LucideIcon;               // default Plus
  bottom?: number;                 // default FAB_GAP (16): 16dp above the nav on a tab screen
  hidden?: boolean;                // fades out (selection mode)
  lift?: boolean;                  // rises with the snackbar
  scrollY?: SharedValue<number>;   // extended only: folds to 56dp on scroll down, opens on scroll up / at top
};
```

Right edge 16dp. A screen without the nav passes `bottom={insets.bottom + 16}`. The fold is a
crossfade at the right anchor (200ms open, 160ms fold, ease-out): the pill fades and scales to
0.92 towards its trailing edge while the 56dp FAB fades in, so only transform and opacity animate
(motion-spec 5.10). Reduced motion keeps the fade and drops the scale.

```tsx
<Fab label="New board" scrollY={bar.scrollY} onPress={newBoard} />
```

## PillSearchBar

```ts
type PillSearchBarProps = {
  value: string;
  onChangeText: (text: string) => void;
  onSubmit?: (text: string) => void;  // return key, labelled Search (returnKeyType overridable)
  placeholder?: string;               // default 'Search your stash'
  onBack?: () => void;                // back arrow replaces the search icon (focused search view)
  onClear?: () => void;               // default onChangeText('')
  inputRef?: Ref<ComponentRef<typeof TextInput>>;
  style?: StyleProp<ViewStyle>;       // e.g. { backgroundColor: 'transparent', borderRadius: 0 } for a docked bar
  onFocus?, onBlur?, autoFocus?, returnKeyType?;
};
```

56dp `sunken` pill, 24dp leading icon, 15/400 text, a 48dp clear button while there's text.

## TextButton

`{ label; onPress; tone?: 'secondary' | 'primary' | 'danger'; disabled? }`: 40dp, 14/450,
10px radius, 12dp side padding, 48dp hit area. `danger` only for destructive actions.

```tsx
<AppBar back actions={<TextButton label="Empty Trash" tone="danger" onPress={confirm} />} />
```

## AddTagChip

`{ onPress; label?: string }` ("Tag" by default): 30dp outlined pill with a 16dp plus, the same
face as `TagChip`, 48dp hit area. Opening a field is the caller's job; `capture/AddTag.tsx`
already uses it.
