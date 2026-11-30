# Stash sync API (v1)

This is the one personal library behind one Worker. There are no accounts (brief A1). Devices pair once and get a device key.

**Base URL:** set per device. The deployed library is `https://stash.bernardyamoah.com/api`; during local development it's `http://localhost:8787`.

**Auth:** every route except `POST /v1/library` (first device only) and `POST /v1/pair/claim` needs `Authorization: Bearer <deviceKey>`.
- Device keys are random, 32 bytes, base64url.
- The Worker stores only their SHA-256.
- A key is bound to one device row and revoked when that device is forgotten. This follows Desk sync's device-key model; there is never a shared key.

## Devices and pairing

| Route | Body | Returns |
| --- | --- | --- |
| `POST /v1/library` | `{ deviceName, kind }` | `201 { deviceKey, deviceId, recoveryCode }`. Returns `409` if a library already exists. `recoveryCode` (`ABCD-EFGH-JKMN-PQRS`, 16 Crockford characters) is shown once; the Worker keeps only its SHA-256. |
| `POST /v1/pair` | — | `{ code: "ABCD-EFGH", expiresAt }`. The code is 8 characters of Crockford base32 in two groups of four, single use, and lasts 10 minutes. The QR encodes `stash://pair?u=<baseUrl>&c=<code>`. |
| `POST /v1/pair/claim` | `{ code, deviceName, kind }` | `{ deviceKey, deviceId }`. Returns `410` if the code expired or was used, `404` if there's no such code, `400` if it isn't 8 characters or a 16-character recovery code, and `429` after 10 bad codes per IP per hour (every failed claim counts). The code is read the Crockford way: any case, dash optional, O as 0, I and L as 1. |
| `GET /v1/recovery` | — | `{ made }`: when the recovery code was made (ms), or `null` for a library made before recovery codes. |
| `POST /v1/recovery` | — | `{ code, made }`. A new recovery code; the old one stops working. A recovery code claims like a pairing code but isn't used up and doesn't expire. |
| `GET /v1/devices` | — | `{ devices: [{ id, name, kind, created, lastSeen, current }] }` |
| `PATCH /v1/devices/me` | `{ name }` (at most 60 characters) | `{ name }`. Renames the device making the call. |
| `DELETE /v1/devices/:id` | — | `204` (revokes the key and any pairing code that device made). Returns `409` for the only device left. |

`kind` is `"phone" | "desktop" | "extension"`. `deviceName` is 1 to 60 characters.

## Items and boards

An item has the same fields as the phone's `Item` (`app/src/db.ts`), plus `updated` (ms) and `deleted` (ms or null, a tombstone).
- `media` and `file` are either a `/v1/media/<id>` path or an http(s) URL, never a device-local `file://`. `url` and `icon` are http(s) URLs.
- Tags are an array of strings. The Worker trims and lower-cases them and drops repeats.
- `id` is 1 to 64 letters, digits, `-` or `_` (the phone's `newId()` fits).

| Route | Body | Returns |
| --- | --- | --- |
| `GET /v1/items?since=<cursor>` | — | `{ items, cursor }`. Changes after `cursor`, oldest first, up to 500. Repeat until `items` is empty. Leave out `since` to start from the beginning. |
| `POST /v1/items` | `{ items }` | `{ cursor }`. Upserts up to 500. The last write wins on `updated`: a write only replaces the stored row if its `updated` is greater. An `updated` more than a day in the future is refused. |
| `GET /v1/boards?since=<cursor>` / `POST /v1/boards` | `{ boards }` | Same rules, with `{ boards, cursor }`. Board rows: `{ id, name, description, created, updated, deleted, items: string[] }` |
| `PUT /v1/media/:id` | raw bytes, `Content-Type` | `{ path: "/v1/media/<id>" }` (stored in R2). `Content-Type` must be `image/*`, `video/*` or `audio/*` (not SVG). At most 100 MB (`413`). |
| `GET /v1/media/:id` | — | the bytes |

**Cursors** are opaque strings. They follow the order the Worker stored changes in, not `updated`, so a device with a slow clock can't hide a change behind another device's cursor. The `cursor` from `POST` is the newest one after the write. Keep pulling from your own cursor rather than jumping to it, or you'd skip other devices' changes; your own writes come back once, which is harmless.

## Server-side saving (extension and desktop)

| Route | Body | Returns |
| --- | --- | --- |
| `POST /v1/save` | `{ url?, text?, title?, pageUrl?, source?, imageUrl? }` | `{ status: "saved" \| "duplicate", item, classification }` (`classification` only when saved). See below. |
| `POST /v1/unfurl` | `{ url }` | Card fields only: `{ title?, text?, author?, handle?, image?, w?, h?, icon?, ogType?, readMin?, video?, duration? }`. An X post comes from X's syndication endpoint (oEmbed if that fails): `icon` is the author's avatar, `image` the first photo or the clip's poster, `video` the clip's mp4 and `duration` its length in ms. Nothing is stored. `400 blocked_url` for localhost and private addresses, `502` if the page can't be read. |
| `POST /v1/items/:id/classify` | — | `{ item, classification }`. Reruns classification. Uses Jev when `TYPESAFE_API_KEY` is set (brief A2: type as Choice, tags as Noul at 0.7 or higher, board as Choice), otherwise the rules. |

How `/v1/save` reads its body:
- **`imageUrl`** saves an Image. Its `url` is the cleaned image URL, `media` is the image URL as sent, and `source` is the page's host when `pageUrl` is given.
- **`url`** saves a link. The Worker cleans it (`cleanUrl`), unfurls it (oEmbed, then Open Graph) and classifies it. An X clip is saved as a Video, with the mp4 in `file`. If the page can't be read, the item is still stored, with `status: "failed"`, so the phone offers Retry.
- **`text`** with no `url` saves a Quote (or Code, or Colour). A selection with `pageUrl` keeps its page: the cleaned page URL becomes its `url` and the page's host its `source`. Otherwise `source` is what you sent.
- **Duplicates** match on the cleaned URL against items not in Trash. Quotes, notes, code and colours never count, so a second quote from the same page is a new item.

`classification` is `{ engine: "jev" | "rules", confidence, ask, board }`:
- `confidence` is Jev's confidence in the type, or `null` for the rules.
- `ask` is `[likelier, other]` when Jev isn't sure (confidence under 0.6), so the sheet asks between the two (A01e). Otherwise it's `null`.
- `board` is `{ id, confidence }` when Jev is confident (0.8 or higher) that one board fits. The Worker never adds the item to it.
- Jev only moves an item within its family: text stays text (quote, note, code, colour) and web stays web. It never retypes a note or a shared file.
- Without Jev, a rerun keeps the type (the rules no longer have the page's `og:type` or the file's MIME type) and adds rule tags. Reruns keep the tags already on the item, since some may be the user's.

## Errors

The body is `{ error: "<code>", message }` with HTTP status 400, 401, 404, 409, 410, 413, 429 or 502.

| Status | `error` |
| --- | --- |
| 400 | `bad_request`, `blocked_url` |
| 401 | `unauthorized` |
| 404 | `not_found`, `bad_code` |
| 409 | `library_exists`, `last_device` |
| 410 | `code_expired` |
| 413 | `too_large` (media over 100 MB, JSON over 5 MB) |
| 429 | `too_many_attempts` |
| 502 | `unfurl_failed` |

## Changes made while building the Worker (29 Nov 2026)

- **Last device:** forgetting the only device is refused (`409 last_device`). With no device left, nobody could make a pairing code, and `POST /v1/library` stays closed for good, so the library would be locked.
- **Cursor:** spelled out as server order rather than `updated`, with what the `POST` cursor is for. The first draft left both open, and a cursor on `updated` would lose changes between devices whose clocks differ.
- **Claim errors:** added `404` for an unknown code and `400` for a malformed one. Both count towards the rate limit.
- **Boards:** the body and response key is `boards`, not `items`.
- **New fields and statuses:** `classification` on save and classify, because the sheet needs Jev's confidence and runner-up to ask "Video or Post". Added `413` for oversized bodies and `502` when unfurl can't read a page; neither fitted the original status list.
