# Handoff: When Pigs Fly on CrazyGames

**Status 2027-01-01: "When Pigs Fly 3D" ACCEPTED, live in Basic Launch: https://www.crazygames.com/game/when-pigs-fly-3d. Build = commit `7f46099` on `relaunch/quality-pass`.**

| Entry | Portal id | Result |
|---|---|---|
| When Pigs Fly | f6f93a6e-72b0-488a-ade2-a32e31ccef54 | Basic Launch, rejected 03.10.2026 on its numbers: 1-minute conversion 56 % desktop, 33 % mobile; 5 min playtime |
| When Pigs Fly: Yeet to the Moon | b1cfa4cb-09aa-4122-a1f6-e41ff0a9ab20 | Rejected in review for "overall quality" |
| When Pigs Fly 3D | 112b925e-144a-4735-8808-965f5d84794a (Game ID 294961) | Submitted and accepted 01.01.2027, in Basic Launch |

A rejected game gets no new version. A next try is a NEW entry, with a NEW name and visible improvements. Do not delete the old entries.

## Next version: prepared, NOT uploaded (`BUILD` 2027-01-02a)
- **Why**: on the first day 5 of 17 new players left on the results card after flight 1, three of them within 4 seconds. Those who
  went on mostly pressed the button within seconds, so the card itself read as the end of the game.
- **What** (`js/refit.js`): no card after flight 1. About 1.5 s after the landing Pip sits on the slingshot again, and the first
  three upgrades are bought and go on one by one. Launching works after 0.6 s. The card comes from flight 2 on.
  Players who left on the old card find the gear waiting on their next visit.
- **Check**: `node tools/first-minute-check.mjs` plays flights 1 and 2 with real clicks in four window shapes (about 40 s).
- **Upload** when 30-50 new players have played 2026-12-31a (ask the owner first). Then compare the share that reaches
  flight 2 and the share that plays 1 minute: `node tools/stats-report.mjs 7 --build=2027-01-02a`.

## Checklist of this submission
- [x] **Name**: "When Pigs Fly 3D" (owner, 2026-12-31): the portal refuses "When Pigs Fly" while the rejected
      entry exists. Listing, page and logo must say the same (`tests/name.test.mjs`).
- [x] **Covers**: `covers/v3`, made only from the game's own models. `node tools/cover-final.mjs` makes them again (about 10 s);
      places per size are one table in `tools/cover-final.html`.
- [x] **Play stats** are on since 2026-12-31, see "Play stats" below. Change `BUILD` in `js/stats.js` on every upload.
- [ ] Try it on a real phone. Only emulated phones were tested (the portal box "works on mobile" is ticked on that basis).

## What changed in this build
- **First minute** (`js/starter.js`): flight 1 lasts about 20 s instead of about 40 and has its explosion early; in flight 2 a
  crate of dynamite on balloons throws Pip above 500 m, into the clouds.
- **Faster progress**: a new world about every 4-5 flights, the Moon after 16-21 flights (24-29 min) for simulated players.
  Holding the button all the time no longer loops all the way up.
- **Next stop** (`js/stops.js`): launch screen and flight show the next world and the metres to go.
- **Launcher built overnight** (`js/overnight.js`): from flight 2 on there is a building site next to the slingshot. The results
  card names the launcher that is ready tomorrow; the next day it is free. A missed day loses nothing.
- These four are bets on 1-minute conversion, playtime and next-day return. Only real play stats can prove them.
- **Characters** are modelled (Blender script), not built from code shapes: Pip has faces for calm, brave, scared, dizzy. All
  wings, rockets, helmets and the slingshot are new. The black jagged outlines are gone.
- **First session**: every flight ends on the results card. After flight 1 it offers a bigger slingshot, wings and a first
  rocket, with pictures. Before, the first three flights skipped that card, so the upgrades stayed hidden until flight 4.
- **Screens**: nothing covers Pip any more; one message at a time; Moon, mountains and sky redrawn; sharper on phones.
- **Portal rules**: losing the focus pauses the game but no longer reports `gameplayStop`; the page shows its start picture
  before the SDK has loaded.

## Play stats
- Read them: `npm run stats` (7 days), or `node tools/stats-report.mjs 3 --build=2026-12-31a --skip=<your device id>`. Shows per
  device type where new players leave, minutes played, height per flight, next-day return, frame rate and errors, each share
  with its likely range. Plays from localhost are marked as tests and left out (`--test` shows only those).
- Stored in the Firebase project `pattywagon-stats`, section `/pigs` (Patty Wagon itself uses `/e`, only test records so far).
  Anyone can add records of the fixed shape, only the owner's login can read. Free plan.
- Publish the rules only from here: `cd stats && firebase deploy --only database`. The older rules file in the patty-wagon folder does
  not know `/pigs`; publishing that one would silently stop these stats.
- Sent: random device id, visit number, device type, language, build, portal, and what happened (loaded, flight, result, purchase,
  goal, minutes, frame rate, errors). No names, accounts or typed text.

## Files
- Build: `node tools/pack.mjs crazygames` -> `dist/when-pigs-fly-crazygames/` (`index.html` at the root, ~770 KB zipped,
  CrazyGames SDK v3, ads OFF in the crazygames adapter, as Basic Launch requires). Tests: `npm test`.
- Preview videos (16 s, 30 pictures a second, no sound, first half second is the cover): `videos/v3/preview-landscape.mp4`
  (1920x1080) and `videos/v3/preview-portrait.mp4` (1080x1620; the portal wants 2:3). Filmed picture by picture from the real
  game: `node tools/preview-film.mjs landscape` (or `portrait`), about a minute each; the shots are a table in that file. Needs ffmpeg.
- Characters: `tools/blender/characters.py` (crate and building site: `props.py`) writes `js/three/characters.data.js` (about 30 s):
  `blender -b --factory-startup -P tools/blender/characters.py -- js/three/characters.data.js`
- Listing text: `SUBMISSION.md`.

## Portal steps (developer.crazygames.com, account "Jaor")
1. My Games > **Submit a game**. Name: When Pigs Fly 3D. Engine HTML5. Saves: Data Module. Mobile: yes, both orientations.
2. Game files: the input is a **folder picker**; a .zip does not work. Upload all files of `dist/when-pigs-fly-crazygames/`
   keeping their relative paths (`css/…`, `js/…`, `js/three/…`, `vendor/…`, `fonts/…`). With browser automation: put the files
   into a temporary `<input multiple>`, then set the portal input's `files` (defineProperty) to an array of Files whose
   `webkitRelativePath`/`path` are `when-pigs-fly/<relative path>`, and dispatch `change`. Save, then **Preview / Go to QA**.
3. QA preview: the game fires `gameplayStart` on the launch screen, so the automatic checks pass. Continue opens the QA checklist:
   answer **Yes** to every row, **N/A** for the T&C row, add notes, tick the confirm box, Continue. (Ask the owner first, every time.)
4. Details: Category **Arcade** ("Casual" is gone); tags 3D, Animal, Physics, Incremental, Collect (pick one at a time); "Which tools
   did you use?" asks for AI tools: Claude; description and controls from
   `SUBMISSION.md` (Quill editors: type paragraph by paragraph). Covers: click each cover's Upload button first (sets UploadType),
   then choose the file and press Submit in the crop dialog. Videos go straight into the two video inputs; wait ~20 s for conversion.
5. Last step: tick **Terms & Conditions** and **PEGI 12**, then **Submit for approval**. (Ask the owner first, every time.)

## Other portals (already done)
- itch.io: live at https://jaorabun.itch.io/when-pigs-fly (no ads; upload `node tools/pack.mjs itch` zip for updates).
- GameMonetize: game id 6xfnrgv6rx2dcoek8c8kikhcmwa79e3s, edit page https://gamemonetize.com/account/editgame.php?id=87675.
  Waiting on "Verify Game" (an ad must play in the owner's logged-in browser with the ad blocker off), then "Request activation".
  Rebuild with `GM_GAME_ID=6xfnrgv6rx2dcoek8c8kikhcmwa79e3s node tools/pack.mjs gamemonetize` before re-uploading.
