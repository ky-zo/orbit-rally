# Orbit Rally

**[Play in your browser](https://orbit-rally.vercel.app/)** · [Watch the trailer](https://www.kyzo.io/interactive#orbit-rally) · [Download the MP4](https://raw.githubusercontent.com/ky-zo/orbit-rally/main/media/orbit-rally.mp4)

[![Orbit Rally, a flyover of the racing planets](media/orbit-rally.gif)](https://orbit-rally.vercel.app/)

Six cars, three laps and ten tiny planets. Orbit Rally is an original top-down arcade racer built with TypeScript, Three.js and Web Audio. Enter your nickname, drag a planet to explore it, choose a car in **Garage**, then choose **Race!** for a single race or **Championship** for a five-round cup.

## iPhone

[Support](https://orbitrally.kyzo.io/support) · [Privacy](https://orbitrally.kyzo.io/privacy) · [Listing artwork](store/screenshots) · [Cloud builds](https://github.com/ky-zo/orbit-rally/actions/workflows/ios.yml)

The iOS 17+ app runs the bundled game in WebKit in landscape. Solo racing, Free Drive and championships work offline. Online rooms use the production multiplayer service. Nicknames and personal times stay on the phone. The iOS build uses generic online names, native sharing, optional checkpoint and boost haptics, and pauses local driving when interrupted.

On first launch, a skippable lesson on Practice Planet covers turning, swipe braking, drifting and checkpoints. To drift, touch the left half and drag left, or touch the right half and drag right. Keep your thumb down until the prompt turns blue, then lift for a boost. Replay it from **How to play**. After preparing the bundle, run `node tools/ios-startup.mjs` to check the lesson and offline startup.

After installing Xcode, XcodeGen and the Node dependencies, run `ios/prepare.sh` and open `ios/OrbitRally.xcodeproj`. Run the script again after editing the web game. A Debug build on an iPhone 17 Pro Max simulator can capture the listing with `tools/capture-ios.sh SIMULATOR_UDID`. Inspect the frames before running `node tools/store-art.mjs build/simulator-shots` with Chrome installed. The race timing varies with simulator speed.

### Release builds

GitHub Actions runs the tests and creates an unsigned Xcode archive on macOS for changes to the game or iOS app on main. The workflow run number N sets both the release version 1.0.N and the build number N. For example, run 3 produces 1.0.3 (3) and run 4 produces 1.0.4 (4). Start a fresh workflow run for a new version. Retrying a job retains the original number. The workflow checks both values in the archived app before publishing the artifact. The signing identity stays in the Mac keychain. The export uses the Orbit Rally App Store provisioning profile for `com.kyzo.orbitrally`.

From the repository root, use a successful run ID and its run number. Compare the ZIP checksum with the one in the archive step before signing.

```sh
gh run download "$RUN_ID" -n "OrbitRally-$RUN_NUMBER" -D "build/cloud-$RUN_NUMBER"
cd "build/cloud-$RUN_NUMBER"
shasum -a 256 OrbitRally.zip
ditto -x -k OrbitRally.zip .
xcodebuild -exportArchive -archivePath OrbitRally.xcarchive -exportPath export -exportOptionsPlist ../../ios/ExportOptions.plist
asc builds upload --app 6846683656 --ipa export/OrbitRally.ipa --wait
```

App Store text and screenshots live in `store/metadata` and `store/screenshots`. The public support site deploys separately from `store/site` with `npm ci` and `npm run deploy`.

## Run from source

Use Node.js 22.12 or newer. No API keys or cloud accounts are needed for local play.

```sh
git clone https://github.com/ky-zo/orbit-rally.git
cd orbit-rally
npm ci
npm run dev
```

Open the local address printed in the terminal. For a self-contained production build, run `npm run build` then `npm start`.

## Start playing

On macOS, double-click **Play Orbit Rally.command**. It opens the game in your browser. Leave the terminal open while racing. Press Control+C there to stop the server.

The packaged game includes the browser assets and multiplayer server. It needs Node.js 22.12 or newer and a WebGL 2 browser. From this folder, run the following command if you prefer a terminal.

```sh
node build/server.mjs
```

Open [Orbit Rally on this computer](http://127.0.0.1:5187/). No account or external asset download is required. The first tap, click or key press enables browser audio.

## Race with other people

1. To play on one computer, open the same link in two browser windows. Pick names in **Garage** so you can tell each other apart. Two windows of the same browser profile share one driver ID. Use separate browser profiles for separate rankings.
2. To play across devices on a trusted Wi-Fi network, run `npm run lan` on the host computer. All players, including the host, should open the same network address printed in the terminal. This server uses port 5188 by default.
3. Choose **Race!** on the same planet for matchmaking, or choose **Friends → Create room**. Share the five-character code or click the code to copy an invite. Guests can enter the code in **Friends**. The host starts a private race.
4. After finishing, choose **Race again** to rejoin your private group on the same code. The first returning driver hosts the rematch.

A public lobby waits up to nine seconds. Bots appear one by one, and a real player can replace a bot until the countdown starts. **Start race** fills open places immediately. If a player disconnects in a race, a computer takes the wheel. The game never pauses the other drivers.

For a pausable race, choose **Settings → Opponents → Bots only**. Both solo races and championships pause with **Esc**. The server normally runs these races too, so finishes can count for the leaderboards. If the server is unreachable when you join, public races and solo modes can run against bots locally. Private rooms require a live connection.

All racers need the same server. A localhost link works only on the machine running it. The Wi-Fi option binds to all IPv4 interfaces. To use a different port, append `-- --port 8080` to an npm start command. For an internet deployment, the host must serve the game at the site root and forward WebSocket upgrades for `/race-socket` to the same Node process.

## Championship

Select **Originals** or **Grand Prix**, then choose **Championship** or press **P**. Each series saves its own standings. Set a nickname, use the garage button to pick your car, and select a difficulty. Choose any of the ten tracks for each round, including repeats. The selected series supplies the default tracks and holds the save. You face the same five opponents for three laps per round. Your car and difficulty stay the same throughout the cup.

| Level | How the field drives |
| --- | --- |
| Rookie | Relaxed pace and room to learn the bends |
| Sport | Faster straights and earlier braking for corners |
| Pro (default) | Fast racing lines and drift boosts |
| Legend | Late braking, aggressive lines and frequent boosts |

The six places earn 15, 10, 7, 5, 3 and 1 points respectively. An unfinished race earns zero. Ties go to the most wins, then the most finishes, then the lowest combined time. After each race, the standings show the latest times, points earned and overall totals. They save in this browser. Use **Save & exit** and **Continue cup** to come back between races. Leaving mid-race restarts that round on your next attempt.

Set **Settings → Bot difficulty** for single races. In multiplayer, the first driver sets the difficulty for any bots filling empty places.

## Nicknames and times

The first time you visit, enter a nickname of up to 14 characters. This also applies to friend invites. To change it later, click your nickname below the logo, or edit it in the garage. **Top times** (**T**) shows the fastest lap and fastest three-lap race for each planet. Each board shows 20 drivers plus your own rank if you are outside that group. Completing all three laps in a server-run race qualifies you for both lists. The server calculates the times and keeps your best result in each category. Offline finishes contribute to personal bests on this device.

On the web, **Share race times** is on by default. The game stores a random ID locally for each new browser. Existing browsers keep their original ID. When sharing is on, the server associates results with this ID. Other players can see the nickname, car, difficulty and times on this server. The leaderboard never returns the ID to them.

Turn off **Settings → Share race times** to stop sharing new times. **Settings → Browser ID & rankings → Reset browser ID** gives you a fresh identity. Resetting the ID or clearing the site's storage leaves previous records on the server. Changing profile, device or site address creates a different ID. The ID is for casual play and does not authenticate users.

The host stores scores in `data/v2/records.json`. Set `ORBIT_DATA_DIR` to choose a different parent directory. The new course lengths have their own times. The original local personal bests stay in the previous browser save.

## Driving

| Action | Keyboard | Standard gamepad |
| --- | --- | --- |
| Steer | Left / Right or A / D | Left stick or D-pad |
| Accelerate | Up or W | Right trigger or A |
| Brake, then reverse | Down or S | Left trigger or B |
| Drift | Space | X or right bumper |
| Recover | R | Left bumper |
| Cycle cameras | C | Y |
| Race menu | Esc | Start |

Choose **Free Drive** (V) on any planet to explore alone without a time limit. You can drive over land and water and rejoin the track. A flying lap begins when you cross the start line. Free Drive best laps save on this device separately from public race times.

On every circuit, pass all nine checkpoints in order and cross the finish line going forward for a lap to count. Follow the yellow arrow and the marker on the minimap. Either fork counts. You can push a rival off the road or get pushed off yourself. Steer back onto the circuit or use **Recover** (R) to return to the course without skipping a checkpoint.

The Comet GT is available from the start. Finish a race or championship round for 100 XP, plus 50 for first, 30 for second or 15 for third. A timed Free Drive lap earns 25 XP. Checkpoint gates extend 4.5 metres beyond each road edge and must be crossed forward in sequence.

The Garage unlocks the Pocket RS at 100 XP, Dune Bug at 250, Bandit V8 at 450, Nova X at 700 and Slipstream at 1,000. XP is local to your device. Earlier saves keep the selected car and saved cup cars, with credit for one finish per track with a recorded race time and one lap per Free Drive record.

Steer into a corner while holding drift. Release when the meter turns blue to get a burst of speed. Keep off the shoulders and take the inside line. At a split, steer onto your chosen side before the divider. White arrows point to the shorter route. Gold arrows point to the longer one with a boost. **Recover** puts you near the center without advancing your lap.

On a touchscreen, automatic acceleration is enabled by default. In the iPhone app, tap or hold either half of the race screen to turn that way. Slide across the middle to change direction. Swipe down and hold to stop. The brake pedal can also reverse. Drag toward the edge on the same side to drift. Hold until the meter turns blue and lift for a boost. Disable **Auto-accelerate** in Settings for a separate gas pedal.

The menu supports **1** through **5** for Originals, **6** through **0** for Grand Prix, or the arrow keys to switch planets, **G** for the garage, **H** for help and **Enter** to race. **M** toggles sound. **F** toggles full screen when supported. Your car, paint, name, settings and fastest laps are saved in this browser.

## Sound

Adjust **My engine** in Settings or in the race menu (**Esc**). It starts at 40%. Set it to zero to silence just your car's engine. **Effects** controls the full effects mix, including the engine, rival cars, track ambience and tires. **Music** has its own volume. Each planet has a different arrangement.

## The planets

| Planet | Lap length | What to look for |
| --- | --- | --- |
| Sunshine GP | 707 m | Seaside hairpins, a Ferris wheel and a red suspension bridge |
| Turbo Heights | 788 m | Two steel bridges, a split around spinning turbines, and airborne gates |
| Mushroom Wilds | 715 m | A flower-lined bridge, a two-way trail past giant mushrooms and jungle jumps |
| Pinewood Rally | 715 m | A timber trestle, a stone tunnel and a splash through a stream |
| Lunar Drift | 711 m | Neon arches, a glass tunnel and a low-gravity launch |
| Singapore | 668 m | The Marina Bay skyline, a glowing observation wheel and 54 floodlight banks |
| Monza | 617 m | Rettifilo, Lesmo, Ascari, Parabolica and the old banking in the park |
| Melbourne | 598 m | Green and gold kerbs and the fast lakeside corners of Albert Park |
| Monaco | 733 m | The Fairmont hairpin, an 80 m tunnel beneath a terrace and a yacht harbour |
| Spa | 726 m | La Source, the climb through Eau Rouge and Raidillon and the Bus Stop chicane |

The Grand Prix courses adapt [Tomislav Bacinger’s circuit outlines](https://github.com/bacinger/f1-circuits) to the globe. The arcade versions widen sharp corners, simplify some chicanes and use stylized elevation. Distances are in game metres. The route preview and minimap unwrap the same road driven by the cars. The [MIT notice](public/third-party.txt) ships with the game.

**Steady** keeps the screen orientation independent of steering and follows the planet beneath you. Watch the yellow arrow on your car. The camera eases back for bridge crests and major jumps. **Close** moves in, **Full planet** keeps a constant wider view and **Chase** follows the direction of the road. Press **C** to cycle through the views. Under an overpass or a tunnel, the roof fades above your car. The yellow sections on the minimap show the upper decks.

**Auto** adapts resolution to frame time. **Ultra · 4K** raises the pixel budget to 3840 × 2160 and uses 4096-pixel shadow maps. **Performance** reduces resolution and shadow cost.

## Watch the flyover

Press **Film** below the logo or **Watch film** on the results screen to see the 32-second flight across the five planets of the selected series. A six-second flyover follows a race finish, with the full film at the end of a championship. Press **Esc**, **Enter** or **Space** to skip. Disable **Finish flyover** or **Extra motion** in Settings to skip autoplay.

The game renders the flight from its own 3D scenes. It needs no downloaded video. To export a standalone 60 fps MP4, install the development dependencies, Chrome with H.264 WebCodecs support and FFmpeg. Run `node tools/flyover.mjs` for 1080p or `node tools/flyover.mjs --4k` for 2160p. Append `--gp` for the Grand Prix film. Files go in `preview/`.

## Vercel hosting

The production project serves Vite assets and a Node WebSocket function in Singapore. Run `npm ci` followed by `vercel deploy --prod` from the linked project folder. The Vercel build uses `npm run build:cloud`. Standalone movie files and local saves are excluded. The game renders its own flyovers.

The hosted version uses a private Vercel Blob store for leaderboard snapshots (`BLOB_READ_WRITE_TOKEN`) and an Upstash Redis connection (`REDIS_URL`) for lobby discovery and relaying messages between instances. Supply these as production environment variables, never as Vite client settings. A single simulation handles each room. A player's connection has a five-minute limit, including waiting or pausing. Rejoin from the tracks menu after a long interruption. Championship progress saves between rounds.

The local Node build works without cloud credentials. Each host and browser origin keeps its own scores and identities.

## Development

From a fresh copy of the source, install dependencies and build the game.

```sh
npm ci
npm run build
npm start
```

- `npm run dev` starts Vite and the game server together. Use `npm run dev -- --port 5190` if the packaged server is already running.
- `npm test` checks the spherical circuits, scenery clearance, physics, clearance under bridges, camera stability, championship scoring, AI pace, leaderboard storage, complete heats, room lifecycle and rematches.
- `npm run test:browser` runs Chrome against the production build on a temporary port. It exercises the menus, mobile layouts, 4K rendering, live racing, invitation links, sound, bots and rematches. Screenshots go to `test-results/`. Set `BROWSER=chromium` to use a Playwright-installed Chromium build.
- `npm run test:browser -- championship` runs a full championship in Chrome, including a save and reload after the first round and a ranking check on each track.
- `npx tsx tools/bot-bench.ts 12` simulates 480 races and reports the times, collisions and slides for each field.
- `npm run art` regenerates the vector logo and car and planet thumbnails using the actual game models.
- `npm run format` formats the source and tests.

The server calculates the race at 60 steps per second and transmits 20 states per second. Between updates the client advances the field using the same bot drivers, collisions and physics. It replays recent controls, blends corrections and waits for server confirmation before recording any lap or finish. Prediction stops after 600 ms without updates. `src/shared` contains the track data, geometry, physics and lobby rules. `src/client/render` holds the meshes, shaders, cameras and effects. `src/server/index.ts` serves both the game and its WebSocket.

Fonts, models and sound are local. The logo uses Lilita One and the interface uses Nunito. The game includes license notices for these fonts, Three.js, @noble/hashes and ws in `dist/licenses/`.

## License

[MIT](LICENSE). The game is an independent project. Circuit data, fonts and bundled libraries retain their own [notices](public/licenses) and [attribution](public/third-party.txt).
