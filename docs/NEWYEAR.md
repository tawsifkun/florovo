# New Year edition

A tiny snowy town in a ceramic bowl. Friends send fireworks, each with a wish inside. Before midnight the owner sees only rockets standing in the snow and a count. At midnight on January 1, 2027, where the owner lives, the clock strikes and everything goes up.

It is its own page at `/newyear`, in the same repo, Worker and database as the Easter garden. Neither edition loads the other's code.

## The people and the flow

| Who | Before midnight | After midnight | December 31, 2027 |
|---|---|---|---|
| Owner | Decorates, shares, watches the count and a live countdown, buries a prediction | Watches the show, replays it, reads every wish in a list, removes one if need be, buries a prediction (two weeks), then makes an Easter garden | Opens the capsules |
| Friend | Sends up to 5 fireworks or lanterns and 2 capsules, then makes a town of their own | Watches the same sky without names or words, with their own fireworks pointed out | |
| Anyone | Watches an example show | | |

## Rules

- Before midnight nobody, the owner included, is sent anything about a gift except how many there are of each kind. Capsules stay that way until their own day. The server enforces this.
- After midnight only the owner is ever sent names and wishes. Everyone else is sent shapes and colours.
- Midnight is decided on the server from the owner's time zone when the town is made. It can't be changed afterwards.
- Editing a town never touches its gifts.
- A town is cleared away 60 days after midnight, or 60 days after its capsules open if it has any.
- No accounts, no ads, no tracking.

## Look

The same family as the Easter garden: glazed ceramic, handmade miniature, Young Serif and Onest, one yolk accent, words straight on the sky. Its own night: deep winter blue, blue-white snow, windows the colour of honey, and firework light that lands on the snow, the roofs and the glaze.

- **Colour.** Sky `#0a1330` at the top to `#2b4474` low down, always with real depth and never flat black. Snow in moonlight `#cfdcf2`, in shade `#7d92c6`. Windows and lamps `#ffbe5c`. Ink `#f6f0e2`. Yolk `#f6b91a` only on the primary action. Warm against cold is the whole picture, so guard both.
- **Shape.** Thick, soft, slightly wonky, as if pressed from clay by hand: rounded roof edges, fat snow caps, crooked chimneys. Chunky enough to read at 320 px wide.
- **Buttons.** One filled yolk primary per screen. Every other action is a real button with a visible shape and, where it helps, an icon. No bare underlined words.
- **Paper** appears only for things that are paper: a wish, a capsule's note, the help sheet.
- **Motion.** Snow, smoke and lamplight are slow. One authored moment: midnight.
- **Never.** Glass panels, purple gradients, card grids, eyebrow labels, emoji, strobing.

## Midnight

The part people will film, so on screen it is only sky, town and words.

1. **Ten to one.** The panel leaves, the camera settles low so the sky takes over, the clock's hands meet. Large numerals.
2. **The stroke.** The bell. Gold sparks fly together and spell 2027, hold, and fall as glitter.
3. **The gifts.** One rocket at a time leaves the snow, climbs, opens in the shape and colours its friend chose, and two smaller ones answer it. Its sender's name comes up in the heart of the burst, and the wish stands under the town just long enough to read aloud. Lanterns rise in the quiet moments between and stay in the sky.
4. **The finale.** Everyone's once more, close together and each with its name, then three great golden willows.
5. **After.** Smoke, embers, lanterns far up. The list of wishes, a replay, a picture to share. A painted egg lies in the snow. Friends' fireworks go on going up over the town, one every few seconds, each with its name.

## Who sent it

Point at a firework or a lantern, or tap it, and a paper tag says who sent it, with the beginning of the wish. `src/newyear/ui/names.tsx` draws the names and the tag; the scene only says where each light is (`lights()`) and what stands in the snow (`standing()`).

- The owner sees names, after midnight. A friend's own are marked "Yours", and the others say that only the owner can see who sent them, because the server never sent the name.
- Before midnight the rockets, lanterns and mounds in the snow say when they open, and nothing else.

## Coming back

The browser that made a town remembers it, in its own storage and in a cookie from the server, for when a browser clears the first. The front page then shows that town as it was last seen, with "Go to my town". On somebody else's town the same button leads home, and whoever has no town yet finds "Make your own town" there.

`src/newyear/plan.ts` decides the timing and `test/newyear-plan.test.ts` holds it to at most three flashes in any second. With reduced motion there are no rockets, camera moves or flashes: each burst opens softly in place and fades.

## Speed

Nothing in the picture was given up for speed, and nothing should be.

- **Loading.** The first town is built in short slices (`scene/slowly.ts`), so the page answers taps while it grows. Shaders are compiled in the background, and the year's numerals and the first gifts are prepared once the town stands.
- **Drawing.** `scene/shading.ts` leaves out light that can't be seen: on faces turned away, and from fireworks that are out. It changes Three.js's own shader text, and warns in the console of the dev site if an update of Three.js no longer matches.
- **Slow devices.** `scene/pace.ts` lowers the number of pixels when a device can't keep up and gives them back when it can. Models, lights and sparks stay as they are.

## API

Errors are `{ error: sentence, code }`, as for gardens. `Authorization: Bearer <key>` or the owner's cookie proves ownership.

| Call | Who | Does |
|---|---|---|
| `POST /api/towns` `{ name, look, tz }` | anyone | 201 `{ id, key }`. 400 `past` once January 1 has begun in `tz`. |
| `GET /api/towns/:id` | anyone, or with codes if locked | `TownView` in `shared/newyear.ts` |
| `PATCH /api/towns/:id` `{ closed?, locked?, look? }` | owner | |
| `DELETE /api/towns/:id` | owner | The town, its gifts and its codes |
| `GET`, `POST /api/towns/:id/codes` | owner | `{ tree, access }`, `POST` makes new ones |
| `POST /api/visit-town` `{ tree, access }` | anyone | `{ id }` |
| `POST /api/towns/:id/gifts` `{ kind, style, from, message }` | friends: anything. Owner: capsules only | 201 `{ ok, counts, left }`. 409 `open`, `closed`, `full`, `enough`, `too_late` |
| `DELETE /api/towns/:id/gifts/:gift` | owner, once it has opened | 403 `not_open` before, the same whether or not it exists |

## Seeing midnight early, on this computer only

`npm run midnight` moves the towns in the local database to 20 seconds before midnight. The dev site has a small button that does the same. Both only touch the local database file, and neither exists in the built site.
