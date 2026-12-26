# The combat simulator

Plays fights in **Foundry's own client**, with this checkout's system: the real windows, cards, rolls, turns and durations. Somebody at the table answers every
window, presses the cards' buttons, and writes down what each step changed. Use it for what the battery (`tests/`) does not reach, and before trying
a change in a real game.

It opens no world and needs no login: the page keeps everything in memory, and closing it is the end of it. It reads the Foundry VTT installed on
your computer, and copies nothing of it here. It answers your computer alone.

## Running a fight

You need Python 3 and Foundry VTT 14 installed (not in its usual place: set `FOUNDRY_APP` to its `resources/app` folder).

```bash
python tools/simulator/server.py
```

Then open <http://localhost:8791/?fight=example>. Several, one after another: `?fight=example,another`. Once done the page shows the log, which is also written
to `logs/<fight>.txt`. Reload the page to play it again: there is nothing to restart after changing the system's code.

One fight many times, to see how much the dice decide: `?fight=example&runs=1-20`. Each has its own log (`logs/example-7.txt`), its number in `sim.run`, and as its
first line what the fight put in `sim.result`. A long fight between two characters of high Tier takes half an hour or more. `sim.pace = 0.5` waits less between
steps; several browser windows at once share the runs out, five or six on a computer with twelve cores. The logs are written as the fights go.

An assistant with a browser of its own starts the server through its launch configuration, opens the same address, and reads the log's file.

## Your characters

Settings tab, **Export**, and put the `.json` file in `characters/`. That folder and `logs/` are not committed: a character stays on your computer.
Two blank ones, Red and Blue, are always there.

## Writing a fight

A file in `fights/`. Those named `my-*.js` are not committed: use that for fights that need your own characters.

```js
export const characters = ["Goku", "Vegeta"];   // The first has the first turn.

export default async (sim, goku, vegeta) => {
  await sim.transform(goku, ["Super Saiyan 2", "Full Power"]);
  await sim.attack(goku, vegeta, "Kamehameha", { wager: "max", hits: true });
  await sim.turnOf(vegeta);
};
```

| Step | What it does |
|---|---|
| `sim.use(a, "power-up")` | Uses a Maneuver, by its name or id. A third argument is whom on. |
| `sim.attack(a, b, "Basic Attack", {...})` | Declares it and takes it to its end. `foundation: "energy"`, `profile: /Beam/`, `wager: 20` or `"max"`, `ticks: true` or `/some/`, `not: /but these/`, `choose: { awGranted: /Annihilation/ }` for its lists by their names, `hits: true` for the other to fail the defence on purpose. |
| `sim.transform(a, ["Form", "Evolved Stage"], { grade: 3 })` | Into those together. The Stress Test is passed, unless `luck: 0`. |
| `sim.charge(a, "Attack")` | The Energy Charge Maneuver on it. |
| `sim.next()`, `sim.turnOf(a)` | The next turn; turns passed until it is theirs, taking what their card offers. |
| `sim.offers()` | Takes what the last cards offer: Apply effects, Steadfast Checks. |
| `sim.life(a, 0.3)` | Puts them at 30% of their Life Points, by the table's hand. |
| `sim.why(a, /^strike$/)` | Where a number comes from, part by part. |
| `sim.note("...")`, `sim.step("name", async () => {...})` | A line in the log; anything else, with what it changed. |

How the table answers can be changed at any point of a fight:

- `sim.tick = false`: no effect ticked. `sim.never = /Karmic/`: all but those.
- `sim.luck = 1` (every die at its highest), `0` (its lowest), `[1, 0.5]` (the next two), `null` (as they fall).
- `sim.failing = b.name`: they fail their defences on purpose.
- `sim.answers.push({ title: /window's title/, do: async (app, element) => { sim.press(app, "yes"); return "yes"; } })`: one window answered your way
  (`keep: true`, every one of that title; a `do` that returns null leaves it to be answered as any other).

## Reading a log

`###` is a step, `WINDOW` one that opened with its answer after `=>`, `CARD` a chat card, `[press]` a card's button, `Δ` what the step changed on somebody.
`!!` is an error from the console, `FAILED` a step that could not be done, `WARN` something the system told the player.

## What it does not show

- **Who would win.** The table answers with what is offered first, not with what is wise.
- **The map.** None is drawn: characters stand side by side, so movement, reach and Areas of Effect are not tried.
- **Several players.** One person, the GM, plays everybody: what is sent from one client to another is not tried.
- Something odd in a log may be the table's doing. Look at the code and the rule before calling it an error.
