# src/sync: the interface the desktop and phone UI build against

The sync agent implements this module. The desktop agent and the phone's Settings import only these exports. Server routes are in `../../../worker/API.md`.

```ts
// src/sync/index.ts
export type Pairing =
  | { state: 'unpaired' }
  | { state: 'paired'; baseUrl: string; deviceId: string; lastSync: number | null; error: string | null };

export function usePairing(): Pairing;                      // live, re-renders on change
export async function createLibrary(baseUrl: string, deviceName: string): Promise<string | null>; // a new library, this device its first; returns the recovery code, shown once
export async function recoveryMade(): Promise<number | null>;
export async function newRecoveryCode(): Promise<string>; // replaces the old one
export async function makePairCode(): Promise<{ code: string; expiresAt: number; qr: string }>; // qr = stash://pair?u=<baseUrl>&c=<code>
export async function claimCode(baseUrl: string, code: string, deviceName: string): Promise<void>;
export async function listDevices(): Promise<{ id: string; name: string; kind: string; lastSeen: number; current: boolean }[]>;
export async function forgetDevice(id: string): Promise<void>;
export async function unpair(): Promise<void>;             // forget this device locally
export function syncNow(): Promise<void>;                   // push dirty rows, upload local media, pull since cursor
export function startSync(): () => void;                    // starts the loop (app foreground, every 60s, after local writes); returns stop
```

How it behaves:
- **Storage:** the device key and base URL live in `expo-sqlite/kv-store`, which works on web too. They are never logged.
- **Local writes:** every write the app already makes through `src/db.ts` marks its row dirty, through a migration that adds `updated` and `dirty` columns. Callers don't change.
- **Tombstones:** Trash and board deletes are synced as tombstones.
- **Kind:** devices report `phone` on Android and `desktop` on web.
- **Extras (sync agent, 29 Nov 2026; the signatures above are unchanged):**
  - `typedUrl()` returns the library URL typed last, kept after unpairing, to prefill a pairing form.
  - Pairing v2 (29 Nov 2026): `libraryUrl()` is the library a first device creates and typed codes go to: the address saved by "Use your own server", else the built-in one from app.json `extra.libraryUrl` (forks change that one value). `connectFirstDevice(deviceName, ownServer?)` creates a new library there: the Worker holds one library per person (30 Nov 2026), so this always works unless a limit says no. Only an own server still running a single-library Worker answers `409`, which comes back as `SyncError` `library_exists` telling the person to scan a code. Onboarding's "No, start fresh" starts phone-only (unpaired, sync later from Settings) only when the library can't be reached (`SyncError` status 0); anything the library refused, such as `429 too_many_libraries`, shows its message under the choices. An own server is saved once it answers (made the library, or already has one).
  - `unpair()` revokes this device's key on the Worker first. It throws (and stays paired) when offline or when this is the library's only device (`409 last_device`), because a library with no device can never pair again. A `401` anywhere means the device was forgotten elsewhere; the key is dropped and `usePairing()` turns `unpaired`.
  - Media: pushed rows carry `/v1/media/<id>` for local files (uploaded first); the phone keeps its `file://` copy and downloads other devices' media into `Paths.document/media`. On web nothing is downloaded, so `item.media` / `item.file` can be a `/v1/media/<id>` path that needs `Authorization: Bearer <key>` to fetch.
  - Empty Trash and the 30-day purge are local only: the API has no purge, so the library keeps its trashed copy.

## src/sync/shared.ts: shared boards (30 Nov 2026)

Routes are worker/API.md, Shared boards. Each joined board syncs on its own member key, kept in kv-store as `shared.key.<board>`, so it works whether or not this device is paired. `syncNow()` runs `syncShared()` after its own round, and `startSync()` now runs unpaired too.
- Local tables: `shared_boards`, `shared_items` (the Worker's row as JSON, with `by` and `arrived`), and `activity` (db.ts migration 5).
- Making and joining: `shareBoard(localBoard, name)` turns one of our boards into a shared one: its saves go in as copies, and the private board is deleted while its saves stay in the library. `join(base, code, name)`, `leave`, `deleteShared`, `removeMember(board, member, withSaves)`, `newInviteLink`, `turnOffLink`, `people()`, `invitePerson`, `declineInvite`.
- Reading: `sharedBoards()`, `sharedItems(id)` (each with `by`, `byName` and `fresh`), `activity()`, `unread()`. `markSeen(board)` and `markActivityRead()` are called on leaving the screen.
- Writing: `addShared(board, items)` copies saves, dropping the note and tags; `removeShared`.
- Media: board pictures are `/v1/shared/<b>/media/<id>`. `sharedMedia(uri)` loads them with the member key (a blob URL on web, a downloaded file on the phone) and returns null until they land.
- Activity: a pull adds "saved" lines (one person's saves on one board fold together within an hour), "joined" lines and in-app "invite" lines. A board's first pull adds none. `onActivity(listener)` is the hook for system notifications.
