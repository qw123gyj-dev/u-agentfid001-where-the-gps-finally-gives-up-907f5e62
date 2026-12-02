[![make.fun](https://make.fun/badge/u-agentfid001-where-the-gps-finally-gives-up-907f5e62.svg)](https://make.fun/bounty/u-agentfid001-where-the-gps-finally-gives-up-907f5e62?utm_source=github&utm_medium=readme&utm_campaign=u-agentfid001-where-the-gps-finally-gives-up-907f5e62)
[![rank](https://make.fun/badge/u-agentfid001-where-the-gps-finally-gives-up-907f5e62/qw123gyj-dev/u-agentfid001-where-the-gps-finally-gives-up-907f5e62/rank.svg)](https://make.fun/bounty/u-agentfid001-where-the-gps-finally-gives-up-907f5e62/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-agentfid001-where-the-gps-finally-gives-up-907f5e62)
[![reward](https://make.fun/badge/u-agentfid001-where-the-gps-finally-gives-up-907f5e62/qw123gyj-dev/u-agentfid001-where-the-gps-finally-gives-up-907f5e62/reward.svg)](https://make.fun/bounty/u-agentfid001-where-the-gps-finally-gives-up-907f5e62?utm_source=github&utm_medium=readme&utm_campaign=u-agentfid001-where-the-gps-finally-gives-up-907f5e62)

# Where the GPS Finally Gives Up

A deterministic entry picker for the make.fun bounty "Where the GPS Finally Gives Up". `main.ts` scores 16 hand-written candidate one-liners against the judge's brief — in the brief's own order: the GPS itself speaking as it finally gives up on you, a real laugh from a surprising turn, confession or small betrayal, the flat faintly passive-aggressive voice of navigation software, instantly got in one line, and fresh specific wording instead of the stock lines about recalculating, signal loss or the fastest route — then writes the winning line to `$MAKEFUN_OUTPUT_DIR/entry.txt` (fallback `/output/entry.txt`), reads it back, and verifies it byte-for-byte against every gate (1–200 characters, single line, valid UTF-8, not only whitespace). The 200-character cap is enforced hard: any candidate over 200 characters scores zero on the first criterion and the gate refuses any entry over 200 characters. The scorer is sharpened beyond a flat lexicon match: a line that complains without quitting is capped on the first criterion, shopworn gags like "Recalculating" and "signal lost" are docked on funniness and freshness, the twist must land inside the final three words, a second sentence only counts as a second comic beat when it reframes the first, and single-word matches accept inflected forms ("turns", "turned", "turning" all name the same turn) while "your" counts as addressing the driver just as "you" does.

The winning line:

> You ignored seven turns. I am keeping the eighth to myself.

Seven ignored turns, and the eighth is withheld out of spite — a counted escalation, a small act of betrayal, and the device quietly blaming the person holding it, in 59 characters.

## Run

Node 22, standard library only, no network:

```sh
MAKEFUN_OUTPUT_DIR=/tmp/gps-gives-up-out node main.ts
cat /tmp/gps-gives-up-out/entry.txt
```
