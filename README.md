# When Pigs Fly 3D

Launch Pip the pig, upgrade the gear and fly through six sky layers to the Moon. A launch-and-upgrade game (the Learn to Fly
loop) with its own twist: a timing launch, visible gear for every upgrade tier, tricks and a sky full of things to bounce off or
dodge. Vanilla HTML5 canvas, no build step, no image or audio files (all art and sound are procedural), made for
[CrazyGames](https://www.crazygames.com) with the HTML5 SDK v3. The full build spec is in [PROMPT.md](PROMPT.md).

## Run
```bash
npm run serve    # no-cache static server on http://localhost:8770 (?debug exposes window.wpf, &sandbox = memory-only save)
npm test         # unit tests
npm run balance  # one-button players in four styles: flight times, first time in each world (about a minute)
npm run stats    # play stats of the last 7 days: where players leave, playtime, next-day return
npm run pack     # one upload zip per portal in dist/ (see PUBLISHING.md)
```

Covers and preview videos are made from the game's own models:
```bash
node tools/cover-final.mjs               # three covers in covers/v3 (about 10 s)
node tools/preview-film.mjs landscape    # videos/v3/preview-landscape.mp4 (about a minute, needs ffmpeg); also: portrait
```

## Layout
- Rules (pure, tested): `js/config.js` constants and sky layers, `js/physics.js` + `js/collide.js` flight model,
  `js/world.js` + `js/terrain.js` seeded sky and ground, `js/upgrades.js` gear and skins, `js/economy.js` payout and medals,
  `js/missions.js`, `js/starter.js` first five flights, `js/stops.js` next world on the way, `js/overnight.js` launcher built
  overnight, `js/launch.js` power meter, `js/save.js` validated immutable save
- Presentation: `js/render.js`, `js/camera.js`, `js/fx.js`, `js/juice.js`, `js/three/*` (pig, farm, sky objects, scenery, shop pictures),
  `js/audio.js` (WebAudio synth), `js/ui.js` + `js/panels.js` (DOM screens), `js/input.js`
- Glue: `js/main.js` (state machine and loop), `js/sdk.js` (CrazyGames SDK wrapper), `js/bot.js` (balance bot / autoplay)
- Tools: `tools/session-sim.mjs` (how real players play), `tools/balance-sim.mjs` (old autoplay bot, `npm run balance:bot`), `tools/cover-final.*` (covers), `tools/preview-film.mjs` (videos), `tools/serve.mjs`, `tools/pack.ps1`
