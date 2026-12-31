# جيو! و مبارزة و The floor و دفتر الحروف

Four Arabic party games played in one room, with a TV (or laptop) as the host screen. جيو!, مبارزة and دفتر الحروف use phones as controllers; The floor runs on one screen with no internet. The site opens on a main screen with a button per game:

- `/`: main screen (pick a game)
- `/jeo`: جيو! (phones join at `/jeo?room=CODE`)
- `/duel`: مبارزة (phones join at `/duel?room=CODE`)
- `/arena`: The floor (one screen, works offline; the host can use a second window)
- `/harf`: دفتر الحروف (phones join at `/harf?join`, no code)

Old links (`/duel.html`, `/?room=CODE`) redirect to the new paths.

## Development

React 18 + TypeScript, built with Vite. Hosted on Vercel (framework preset: Vite, build `npm run build`, output `dist`).

```
npm install
npm run dev          # local dev server
npm run build        # type-check and build to dist/
npm run build:file   # The floor alone as one file, saha/saha.html: open it with a double click, no server or internet
npm run build:test   # build where phones and TV talk over BroadcastChannel (for browser tests, no Supabase)
```

```
src/
  App.tsx                 path switch: menu / جيو! / مبارزة / The floor / دفتر الحروف (each a full page load)
  menu/                   main screen
  shared/                 realtime link (Supabase broadcast), answer matching, sounds, QR, hooks
  games/jeo/              data.js (question bank), copy.ts (all on-screen text, m/f forms),
                          host.ts (TV game logic), HostView.tsx, player.ts, PlayerView.tsx, jeo.css
  games/duel/             data.js (categories), icons.js (logo symbols), pics.tsx (pictures),
                          host.ts (TV game logic), HostView.tsx, player.ts, PlayerView.tsx, duel.css
  games/arena/            game.ts (rules, portal data, export/import), db.ts (IndexedDB), Portal.tsx, Play.tsx, remote.ts and Host.tsx (host screen), arena.css
  games/harf/             data.js (categories and letters), host.ts (game logic), HostView.tsx, player.ts, PlayerView.tsx, parts.tsx, harf.css
```

Each phone game's TV logic lives in plain TypeScript (`host.ts`): the TV holds the game state, phones send events, and the TV broadcasts the state. The React views only render it.

## جيو!

A trivia board: players join from their phones to vote, buzz in and answer.

- Open جيو! on the host screen. The lobby shows a room code and a QR code.
- Players scan the code, enter a name, choose لاعب or لاعبة, and vote for up to 3 of 12 topics.
- Start the game: the votes decide the 6 columns (popular topics can take 2), avoiding categories played recently on this screen. A short intro explains the rules and reveals today's categories.
- The host reads a clue (or turns on voice so the TV reads it and opens the buzzers when it finishes). Buzzing early locks that phone for 0.25 s.
- The first player to buzz types the answer within 20 s. Answers are checked with fuzzy matching (Levenshtein after normalizing Arabic spelling; numbers must match exactly), and the host can undo or override any mark.
- Two hidden wager tiles, and a final round with secret wagers and answers typed on phones.

Files: `src/games/jeo/data.js` is the question bank (12 topics, 5 categories each, 5 clues per category), final-round clues, and the category descriptions shown on hover. All on-screen text is in `copy.ts`, with masculine and feminine forms.

Buzzes travel over Supabase Realtime broadcast channels using the project's public key; no database tables are used. The TV can read clues aloud with the browser's built-in speech synthesis.

## مبارزة

A second game on the same site: a 1v1 picture duel, played in one room with the TV at `/duel` and two phones joining by room code.

- Before each match, the two players choose a theme (منوّع، من عنّا، رياضة، شاشة ونجوم، عالم وسفر، فن وثقافة، ماركات وأغراض، للصغار) and a starting difficulty on their phones. If they disagree, the TV draws one player's choice at random.
- The TV then offers 8 random categories from that theme; each player picks one (or a hidden random one). Best of 3 rounds: round 1 in player 1's category, round 2 in player 2's, a tie-breaker in a random one from the theme.
- Each player has a 30-second or 1-minute clock (set on the TV in the lobby). A right answer passes the turn; passing costs 3 seconds; whoever runs out loses the round. Pictures start at the chosen difficulty and get harder.
- If a picture is wrong or gives the answer away, the host taps صورة غلط: it's skipped with no penalty and never shown again on that TV.
- Answer by typing, in Arabic or English; the host can also mark صح or مرّر.
- Anyone else waits in line, predicts the winner for stars, and the winner stays to face the next challenger.
- **No-phone mode** (lobby toggle بدون تلفونات): players are added by name on the TV, choose theme, level and categories on the TV, and shout their answers. Two ways to judge:
  - المضيف بيعرف الجواب: the host presses Space for right; holding H shows the answer in a corner while held.
  - كشف وتأكيد: R reveals the answer and pauses the clock; Y or Space if it was right (turn passes), N if wrong (counts as a pass, −3 s).
  - Both: P pass, B wrong picture, Esc pause, Enter for start / next round / next match. Every key also has an on-screen button.

`src/games/duel/data.js` holds the categories, items and difficulty levels. Flags come from flag-icons (MIT) and other pictures from Twemoji (CC BY 4.0); credits are shown in the lobby.

Logo categories (`kind: "icon"`) use brand symbols from Simple Icons (CC0), bundled in `src/games/duel/icons.js`; each was checked by eye to show no brand name. Character categories (`kind: "file"`) use pictures checked by eye and pinned to exact Wikipedia file names in `DUEL_FILES`. Other photo categories store only English Wikipedia article titles: for `kind: "item"` the TV looks up the article's Wikidata item and uses its Commons photo (P18) or map (P242). Photos are fetched at game time and remembered in the TV's browser storage; no photos are stored in this repo or on the site.

## The floor

A duelling game that runs on one screen with no server and no internet. The host enters everything.

- **Portal:** add players, categories, and each category's items. An item is text, a picture or a sound, plus its answer. Dropping files adds them in bulk, with the file name as the answer. Each item has a level (سهل, وسط, صعب, خبير): a duel goes through them in that order, at random within a level. Each player owns one square and brings one category.
- **Settings:** the إعدادات button holds the mode (teams by default, or solo), the clock, how the game ends, the turn colour (the duel background follows whoever is up), and export/import.
- **Floor:** a random player challenges a neighbour, and they duel in the neighbour's category. The winner takes all the loser's squares and holds the category that wasn't played. The last owner wins.
- **Teams:** instead of the floor, two teams. Each round draws a random category (all come up before any repeats), each team sends a player (everyone plays before anyone goes again), and the duel winner's team scores. By default the game runs until every category has been played and the higher score wins (a tie is a tie). It can also be first to 3, 5 or 7 points, but then never before every player has had a turn. The team that lost starts the next duel. If a category's items run out before a clock does, the duel is a draw and both teams score; a tied score at the target plays on until one team leads.
- **Duel:** each player has a 30, 45 or 60 second clock. Right (Space) stops the clock, shows the answer and passes the turn. Pass (P) takes 3 seconds off the clock at once, shows the answer, and the same player goes on. Esc pauses, Z undoes the last mark, and holding H peeks at the answer.
- **Host window:** شاشة المقدّم opens a second window on the same computer with the answers and every control, over postMessage, so it needs no internet. The main screen hides its duel buttons while it's open. The main screen always runs the game (`remote.ts`); the host window (`Host.tsx`) only shows what it's sent and sends commands back.
- **Storage:** players, categories, media and the game in progress stay in the browser's IndexedDB. تنزيل نسخة saves everything to one file and فتح ملف loads it, on any device.
- **Offline:** opening `/arena` once while online installs a service worker (`/sw.js`, generated in `vite.config.ts`) that keeps the site's files on the device. The portal shows ✓ جاهزة بدون إنترنت when that's done. The Alexandria font is bundled for the same reason.

## دفتر الحروف

A Scattergories-style game: one Arabic letter and five categories per round, with everyone writing on their own phone.

- Open `/harf` on the laptop or TV. Players scan the QR code and type a name. There is one game and no room code, so only one screen can run it at a time: a second one offers to join as a player or take over.
- The host picks the category types and the time (60 to 180 seconds). Each round takes its five categories from different types, and none repeats until all have been played.
- Answers reach the host screen as they're typed, so nothing is lost when time runs out. The round also ends once everyone taps خلصت.
- The host marks one category at a time: 10 points for an answer, 5 if marked مكرر, 0 if marked غلط or empty. Identical answers start as مكرر, and answers that don't seem to start with the letter get a warning; the host decides.
- Scores add up across rounds, and the host can go back and change a round's marks before starting the next one.

`src/games/harf/data.js` holds the categories and letters.
