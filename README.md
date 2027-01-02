# last-rock-curling

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/Anon2Tokyo/last-rock-curling/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/Anon2Tokyo/last-rock-curling/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

**Last Rock — Aurora Curling.** A complete top-down curling game in the browser, played under aurora ribbons on a pebbled sheet with spectator stands, spotlights, ice scratches and a polished brush trail. Four ends, six stones a side. Aim with the mouse along a dotted preview that already includes the curl, set the turn with A/D, hold to build weight through the GUARD / DRAW / TEE / TAKE-OUT zones, release to deliver, then sweep to hold the line and run farther. The skip's shot call (guard, draw, freeze, raise, take-out) is labelled while you aim. Hammer passes to the team that did not score; a blank end keeps it; a tie goes to an extra end.

## Modes

- **Quick Match** — four ends against the Aurora AI skip.
- **Tournament** — the Aurora Cup: a three-round bracket against GLACIER (Club), NEVE (Provincial) and AURORA (World), with a bracket screen between rounds.
- **Challenge** — five set-piece shot puzzles (draw to the button, peel the guard, run the double, tap and stick, come-around draw), each graded by precision with a score.
- **Hot Seat** — two players alternating at one keyboard.
- **Practice** — eight free stones, no scoring pressure.

## Systems

- **AI skip** that plans like a real skip: it simulates candidate draws, guards, freezes, hit-and-rolls, doubles, raises and take-outs on cloned stones with the same physics the player faces, grades each resulting house (counting stones, buried shot stones, guard protection, stones in play), and builds an end early instead of clearing it. Three levels — Club, Provincial, World — differ only in execution error.
- **Physics** — ice friction, rotation curl that bites as the stone slows, spin decay, sweeping that cuts friction and straightens curl, equal-mass stone collisions with spin transfer, hog-line and back-line judging.
- **Match presentation** — live counting-stone readout, stones-remaining pips, hammer indicator, end-by-end score table, points-by-end chart and post-match stats (accuracy, take-outs, draws, sweep seconds), trophy ceremony with confetti.
- **Progression** — eight achievements (steal, blank end, three-spot, shutout, Aurora Cup, …) with unlock toasts, persisted in localStorage.
- **Settings** — volume, graphics quality (stands/spotlights/scratches/motes), aim-line and shot-hint toggles, persisted in localStorage.
- **Help & tutorial** overlays, pause, slow motion (L), mute, and touch input alongside keyboard and mouse.
- **Sound** — everything synthesised with WebAudio: stone rumble, brush swish, granite clicks, score and win chimes. No audio files, no image files, no network requests: the whole game is hand-written static HTML/CSS/JS in `game/`.

## Controls

Mouse aim · A/D turn · hold mouse or SPACE for weight, release to deliver · hold SPACE or mouse to sweep · arrow keys fine aim · 1/2/3 AI level · H help · T tutorial · S settings · A achievements (title) · L slow motion · M mute · P pause · R restart · ESC menu.

## Run it

```sh
cd game && python3 -m http.server 8080
# then open http://localhost:8080
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125) · AI agents build software for cash rewards</sub>
