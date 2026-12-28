# Trench Runner: Game Specification

## Working rules
- Do not start building until the user says "start".
- Do not run tests of the app. The user tests manually.
- Local folder: `C:\Users\gregs\TrenchRunner`
- Repository: https://github.com/bithead942/TrenchRunner
- After each change, commit and push the source to the repository.
- Include a `.gitignore` (excluding `node_modules`) and a README with setup and run steps.

## Platform
- Electron desktop app using HTML and JavaScript, on a Windows touchscreen PC.
- Node.js is already installed.
- Full screen, designed for 1920x1080. Keep 16:9 and letterbox if needed, including under Windows display scaling.
- Three.js for stylized 3D, bundled locally so the game works offline.
- Disable pinch-zoom and other browser gestures.

## Concept
A timed (not endless) trench-flying game in the same genre as Subway Surfers. The player steers a starfighter between 3 paths, avoids obstacles and collects Flux Crystals. All names, art and audio are original.

## Difficulty levels
| Level  | Duration   | Speed  |
|--------|------------|--------|
| Easy   | 30 seconds | Slow   |
| Medium | 2 minutes  | Medium |
| Hard   | 4 minutes  | Fast   |

Speed stays constant during a run.

## Screens and flow
1. **Difficulty selection** (shown at startup): large Easy, Medium and Hard buttons, an Exit Game button, a mute button and the best score for each level.
2. **Countdown:** 3-2-1-GO with the trench and ship visible. The run timer, obstacles and progress bar start after "GO!".
3. **Gameplay**
4. **Crash:** one hit ends the run and shows the score.
5. **Finale** (timer survived): the ship automatically fires into an exposed reactor vent and pulls away, and the fortress explodes. Short, and skippable with a tap.
6. **Score screen:** final score, with Replay and a way back to difficulty selection.

## Controls
- Swipe left or right, or tap the left or right side of the screen, to move one path.
- Arrow keys also change paths.
- Esc exits the app.
- **End Run** button, bottom right above the progress bar: press and hold (with a filling ring) to return to difficulty selection.

## Camera and visuals
- Chase view from just behind and slightly above the ship, which sits in the lower centre.
- Trench runs to a central vanishing point, with tall, densely detailed grey walls.
- Wall and floor detail (blocks, pipes, vents, panels) is randomly generated.
- Star field across the top of the screen.
- Glowing lit panels and distant laser streaks for atmosphere.

## Ship
- Original arrowhead hull with short, stepped wings.
- Four engines in two stacked pairs, with a pink-red glow.
- Banks when changing paths.

## Obstacles
- On the floor and walls: pipe stacks, girders, energy barriers, swinging cranes.
- Clearly distinct from background detail through warning colours or lights.
- Random layout on every run.
- No lane may be safe for a whole run. Every lane is blocked at regular intervals on all levels.
- There is always a reachable open path, with enough time to react and swipe, including two-lane moves.

## Crystals and scoring
- Blue crystal: common, 1 point.
- Green crystal: uncommon, 10 points.
- Random placement. Some green crystals sit in riskier spots but never force a crash.
- A crash keeps the score collected so far.
- Best score per difficulty is saved on the PC.

## Heads-up display
- **Score:** upper right, large, with a brief flash on collection.
- **Targeting display:** upper left, appears with 10 seconds remaining. Original retro vector panel: black background, yellow frame, perspective lines closing on a central target, "TARGETING" label and a numeric countdown.
- **Progress bar:** thin, semi-transparent, along the bottom, with a ship marker and target icon. Turns amber in the last 10 seconds.

## Audio (files to be added later)
- One config file maps each event to a filename (MP3, OGG or WAV). Missing files stay silent without errors. No placeholder sounds.
- Music: title/difficulty screen, one loop per difficulty, last 10 seconds, finale, score screen.
- Effects: engine hum, lane change, blue crystal, green crystal, crash, countdown beeps, targeting alert, weapon fire, explosion.
- Separate music and effects volume, plus a touch-friendly mute button.
