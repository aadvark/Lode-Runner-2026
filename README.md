# BULLION RUN 3D

An original 3D puzzle-platformer in the tradition of the classic 1983 dig-and-run games, played
from an over-the-shoulder camera. It has three visual styles, a tribute to how computer graphics
change every couple of decades, and you can switch between them at any time:

- **1983** (classic): an early MS-DOS look with chunky pixels, a bold 16-colour palette, flat shading
  and a 5x7 bitmap font.
- **Y2K** (millennium): turn-of-the-century "future" graphics with neon glowing materials, a star-field
  sky, bloom and a chrome-and-glow canvas UI.
- **2026** (modern): a sleek 3D underground mine. Your runner is a miner in a hard hat with a headlamp,
  flannel shirt and pickaxe; the sentinels are hovering robots with scanning red eyes. The vault is
  carved from rough, displaced rock with timber supports, wooden ladders, iron pipes and flickering
  lanterns, rendered with procedural materials, bump mapping, a real headlamp spotlight, several
  point lights, drifting dust, bloom and a cinematic colour grade. Menus and the HUD are a modern
  frosted-glass interface with icons, toggle switches and level cards with mini-maps.

Press **G** (or use the Style control on the title screen, the pause menu or Options, or the style
touch button) to cycle 1983 → Y2K → 2026. Your choice is saved. Gameplay, levels and sound are
identical in all three.

**Play online:** https://aadvark.github.io/Lode-Runner-2026/ (the landing page, with a Launch game
button). The game itself is at https://aadvark.github.io/Lode-Runner-2026/play.html.

**Android app:** download [BullionRun3D.apk](https://github.com/aadvark/Lode-Runner-2026/releases/latest/download/BullionRun3D.apk) on your phone and open it (allow installing from
this source if Android asks). It's the same game, fully offline, full screen and locked to landscape. The back
button pauses, and closes the app from the title screen. The APK is rebuilt automatically by GitHub Actions
(`.github/workflows/android.yml`) whenever `main` changes; the Android project is in `android/`.

**Google Play:** the app is set up for the Play Store: a signed release bundle (`.aab`) is built automatically
once the upload-key secrets are added. [PLAY_STORE.md](PLAY_STORE.md) walks through publishing step by step, and
`store/` holds the listing text, icon, feature graphic and screenshots. Privacy policy: [privacy.html](privacy.html).

**To play offline:** open `index.html` in any modern browser (Chrome, Firefox, Edge or Safari). It's the
game's landing page: hit **Launch game**, or pick an era card to start in that style. You can also open
`play.html` to go straight into the game. There is nothing to install, no build step and no internet
connection needed. Everything (code, procedurally generated textures, models, sound synthesis,
font, landing-page screenshots) is in this folder.

On phones and tablets the game plays in **landscape only**. Held upright, it shows a "turn your
device sideways" screen and pauses. Where the browser allows it, your first tap also switches to
full screen and locks the orientation to landscape.

## The rules

- Take every bar of gold in the vault.
- When the last bar is taken, hidden **escape ladders** appear. Climb one off the top of the vault to clear it.
- You cannot jump and you have no weapons. Your only tool is a shovel: dig a hole in the **brick** floor
  diagonally below you, to the left or right.
- Sentinels chase you and fall into your holes. A trapped sentinel drops any gold it carries and is
  stuck for a short time, so you can walk across its head. Then it climbs out.
- Bricks regrow after a few seconds. Anything still inside the hole is crushed: a sentinel is
  destroyed and reappears near the top of the vault, and so are you.
- Grey **stone** cannot be dug. Some bricks are **false floors** that give way when you step on them.
- Sentinels pick up gold and drop it again somewhere else.
- You start with 5 men and earn an extra one for every vault you clear. Progress, the hi-score and
  settings are saved in the browser.

Scoring: gold 250, trapping a sentinel 75, crushing one 75, clearing a vault 1500.

## Controls

| Keyboard | Action |
|---|---|
| Arrows / WASD | Run, climb ladders, hang along bars, drop from bars |
| Z or J / X or K | Dig down-left / down-right |
| Space | Dig in the direction you face |
| Q / E, R / F | Turn / tilt the camera |
| `-` `=` or mouse wheel | Zoom |
| Tab or C | Toggle the elevated tactical view of the whole vault |
| V | Reset the camera |
| Esc or P | Pause menu |
| M | Sound on/off |
| G | Cycle the visual style: 1983, Y2K, 2026 |
| H | Show or hide the on-screen key guide |
| `` ` `` (backquote) | Type a cheat code |

The controls are shown on the title screen (when playing with a keyboard), on the card before every level, and a small key guide sits in the corner
during play (H hides or shows it; it can also be switched in Options). The full list is under
**Controls & rules** on the title screen.

**Game speed:** Options has Slow (60%), Normal (75%, the default) and Fast (100%, the original pace).
It slows everything evenly (you, the sentinels and how long holes stay open), so every vault plays the same, just calmer.

**Mouse:** drag to turn the camera, left click digs left, right click digs right.

**Touch (landscape):** an on-screen pad, dig buttons and camera buttons appear automatically on touch screens.
Drag to turn the camera and pinch to zoom. You can force them on or off in Options.

Left and right always follow the screen, even when the camera is turned round behind the vault.
Bricks between the camera and your runner turn see-through (this can be switched off in Options).

## Cheat codes

Type a code with the `` ` `` key during play, or toggle cheats in the **CHEAT CODES** menu.

| Code | Effect |
|---|---|
| IRONHIDE | Invincibility (toggle) |
| NINELIVES | Unlimited lives (toggle) |
| MIDASTOUCH | Instantly collect all gold |
| STATUES | Freeze the sentinels (toggle) |
| VANISH | Remove all sentinels |
| QUICKSILVER | Faster running (toggle) |
| SHOVELHAND | Instant digging (toggle) |
| BEDROCK | Bricks never regrow (toggle) |
| REGEN1 … REGEN9 | Brick regrowth speed (1 slow, 5 normal, 9 fast) |
| DRILLBIT | Dig through stone (toggle) |
| SKYLADDER | Raise the escape ladders now |
| SKIPPER | Skip the current level |
| MASTERKEY | Unlock all levels |
| FREECAM | Free camera: fly with WASD, R/F up/down, drag to look (toggle) |
| CLEANSLATE | Turn every cheat off |

## The 20 vaults

FIRST STEPS, SHOVEL WORK, FALSE FLOORS, HAND OVER HAND, UNDERCROFT, THE VAULT, LADDER MAZE,
TWIN TOWERS, SENTRY POSTS, ONE WAY DOWN, STEPPING STONES, THE GAUNTLET, CATACOMBS, SKYWALK,
QUICKSAND, SPIRAL, DEEP DIG, CROSSROADS, CITADEL, MOTHER LODE.

Every level is checked automatically for solvability:

```
node tools/verify-levels.js   # map checks: gold reachable (with digging), a gold order exists, exit reachable
node tools/bot-test.js        # a planning bot clears all 20 levels through the real game engine
node tools/sim-test.js        # random-input physics soak test on every level
node tools/scenario-test.js   # scripted checks: digging, trapping, bars, ladder exit
node tools/show-reach.js 7    # print the cells reachable from the start of level 7
```

The tools need Node.js but the game does not.

## Files

```
index.html        landing page: intro, the three eras, features, gallery and Launch button (open this)
play.html         the game itself (play.html?style=1983|y2k|2026 picks a style)
assets/           screenshots and app icon used by the landing page
privacy.html      privacy policy (the game collects no data), linked from the store listing
store/            Google Play listing text, icon, feature graphic and screenshots
PLAY_STORE.md     step-by-step guide to publishing on Google Play
android/          Android app project: a full-screen WebView that bundles the game (built into an APK by CI)
.github/workflows/android.yml   builds the APK and publishes it to the "android-latest" release
css/style.css     layout, pixelated scaling, touch buttons, 2026 glass interface
js/core.js        game rules, physics, holes, sentinel AI (no browser APIs: also runs in Node)
js/levels.js      the 20 level maps
js/textures.js    procedural textures: 16x16 pixel art (1983) and 64x64 smooth + glow maps (Y2K)
js/renderer.js    WebGL renderer: 1983 flat-shaded, Y2K lit + bloom, 2026 procedural mine materials
                  with spot/point lights, bloom and cinematic grade; smooth mesh primitives
js/world.js       builds the 3D scene: vault blocks, characters, gold, effects, lights, glows
js/audio.js       PC-speaker style square-wave sound effects (WebAudio)
js/font.js        5x7 bitmap font (1983) and system-typeface text (Y2K)
js/input.js       keyboard, mouse and touch input
js/mine.js        2026 style: rock, cave walls, timber, lanterns, miner and robot models, lighting
js/ui2026.js      2026 style: HTML/CSS menus, HUD, level cards and toasts
js/main.js        screens, menus, camera system, HUD, cheats, saving, main loop
tools/            level verifier, solver bot and tests (Node.js)
```

## About

BULLION RUN 3D is an original game. Its mechanics follow the dig-and-trap genre of the early 1980s,
but its name, levels, characters, art, sounds and code were all made new for this project. No
assets from any existing game are used, and all sound is synthesised live.
