---
title: My agent waste detector was wrong one time in five. Fixing that was the project.
description: I built Agent Black Box to find wasted work in Claude Code and Codex CLI traces. Its first version flagged 249 problems and 51 of them were wrong. Here is what each mistake taught me, and how it scored against 5,763 runs someone else labelled.
date: 2026-12-07
tags: [agents, python, duckdb, observability]
---

> *Beware of little expenses; a small leak will sink a great ship.*
> Benjamin Franklin, 1758

The finding I led my README with was wrong.

My tool had caught a coding agent reading `game.py`, then reading it again and getting different contents, with no write in between. A stale read: the agent was working from a version of the file that no longer existed. It was exactly the kind of thing I'd built the tool to catch.

But look at the actual calls. The agent read the file at `offset=95`, then at `offset=164`. It was paging through it. Two different parts of an unchanged file, and my tool had reported it as tampering. The file was fine. The agent was just scrolling.

That bug turned out to be the whole project in miniature. This post is about the tool, but mostly it's about the 51 times it was wrong, and what fixing them taught me.

## What it is

Last month I built [Graveyard Shift](https://github.com/PujaSridhar/Graveyard-Shift) to notice when an agent dies. This time I wanted to know what it was wasting while it was still alive.

Claude Code and Codex CLI write down everything they do in a trace file. Nobody reads it, because it's thousands of lines of JSON, so the waste just sits there. [Agent Black Box](https://github.com/PujaSridhar/agent-blackbox) reads it for you: a flight recorder for coding agents. It tells you what the run did, what it cost, and where it wasted work. No SDK, no vendor, no model calls. Here's part of a report on one long Claude Code session:

```
AGENT BLACK BOX   1919 events from session.jsonl
  adapter claude_code · 384 tool calls · 14 failed · 6.7h active over 31.2h

COST  $319.28      rates as of 2026-11-10
  44.4% of spend was 1-hour cache writes  <- rebuilding a long cached prefix
                                             is where this run's money went
  at least $24.88 (7.8%) went to work that did not advance the task
    thrash $23.75, retry loop $1.13, error cluster $0.35

FINDINGS  50 total (7 high, 18 medium, 25 low)
  [HIGH] thrash  backend/physics.py written 9x in 70 tool calls   $5.06
```

That last line is a finding: the agent rewrote one file nine times in a short burst, and those turns cost $5.06. Six detectors produce findings like it, for retry loops, file thrash, clusters of the same error, stalls, contradictory reads, and huge tool results that sit in context.

## Writing the detectors was easy. Being right was the work.

The first version of each detector was a simple rule: repeated identical calls are a retry loop, a file edited without being read is a blind edit, a long gap between a call and its result is a stall. On the first real set of traces they produced 249 findings.

51 of them turned out to be wrong. Every one of them was a reasonable rule meeting something real agents actually do:

- **17 of 17 "blind edits" were files the agent had created itself.** It wrote the file, then edited it without reading it. That's not blind. Writing a file counts as knowing what's in it.
- **The stale read** was the paging through `game.py` above. Reads now compare the same *region* of a file, not just the same path.
- **Seven unrelated shell failures collapsed into one "error cluster"**, all grouped under `Exit code <n>`. The first line of a failed shell result is a header, not the error, so the tool now looks past it.
- **Four "stalls" were the agent waiting for a person to answer a question.** Waiting politely for a human isn't stalling.
- **Two "tool failures" were a person declining a call.** That's a no, not a crash.
- **Files were reported as thrashed for three edits spread over six hours.** That's not thrash, that's a normal day. Thrash now means a burst, inside a sliding window.

The current detectors produce 198 findings on the same traces, and the 51 that disappeared were all wrong. Each fix has a regression test with the real case written into it, so the README's table of detectors has a column for what each one *deliberately doesn't* fire on. Every entry in that column started as one of these mistakes.

If I could tell my past self one thing about this project, it would be this: you don't learn what a rule gets wrong by thinking harder about the rule. You learn it by running it on real traces and reading every result.

## The second agent made the same point

Adding OpenAI Codex CLI support was meant to test the design: all the vendor-specific parsing lives behind one adapter, and the graph, cost engine and detectors shouldn't have to change. They didn't. Codex took one adapter file.

But it immediately produced the same kind of mistake. On the Codex traces, 84 of 84 "blind edits" had a `sed -n '1,200p' <file>` right before them. Codex reads files through the shell instead of a file tool, like a sysadmin, and a shell read is still a read. Counting it dropped contradiction findings across both sets of traces from 92 to 14.

## Why I didn't just ask a model

The obvious way to build this is to hand the trace to an LLM and ask what went wrong. I went the other way on purpose, for three reasons.

**A finding should be checkable.** The parsed run goes into a DuckDB event store, and `blackbox --verify` re-derives every finding from that store with no trace file, no network and no model, then checks the output is byte-identical. A test patches out `socket` to prove the analysis can't open a connection. Across 37 real transcripts from two different agents, all 37 replay byte-identical. An analysis nobody else can re-run is just another opinion.

**The numbers have to come from structure, not reading.** A trace is a flat list of rows, and a flat list gets basic things wrong. When the model makes several tool calls in one message, file order can't tell you which result belongs to which call, so every per-call timing built on it is wrong. Subagent tokens are billed to the run but aren't the main thread's work. So the tool builds a graph first: each result is attached to its own call, and subagents get their own branches and their own costs. Everything else reads the graph.

**Cost hides in the cache tiers.** A cache read costs a tenth of fresh input. A one-hour cache write costs twice as much as fresh input. In the session above, 44.4% of the bill was one-hour cache writes, a long prefix being rebuilt again and again, and no flat token count shows that.

## How right is it now?

After fixing my own mistakes, I needed someone else to grade it. The paper *How Do AI Agents Waste Your Money?* (Zeng, Lu, Cai et al., 2026, [arXiv 2611.07238](https://arxiv.org/abs/2611.07238)) released 5,763 agent runs across six models and four benchmarks, with every wasted span marked by an LLM judge that read the whole run.

`blackbox bench` runs the same detectors over those runs without ever seeing the labels, then asks two questions: of the turns it flags, how many did the judge also call waste? And how much of the judge's waste do the flags reach?

| | turns flagged | also judged waste | vs. a random turn |
|---|---:|---:|---:|
| retry loops | 1,027 | 89.5% | 1.37x |
| all waste detectors | 1,741 | 82.0% | 1.25x |

All 5,763 runs took 5.47 seconds on one CPU core.

So a flag is worth looking at: four in five flagged turns were waste by the judge's reading, against two in three for any turn picked at random.

But it finds only a small share of the waste. The flags reach 9% of the duplicate fetches and 5% of the detours. Most of the labelled waste is in what the agent *wrote*, padding and restating things, and a tool that reads tool calls can't see prose. Two of my detectors, thrash and contradiction, also score at or below random on this data, so on runs like these their findings are leads to read, not waste to count.

It's a precise tool, not a complete one. I'd rather ship that and say so than claim more than I can defend. The data is CC BY 4.0, and the [README has the three commands to reproduce the numbers](https://github.com/PujaSridhar/agent-blackbox#scored-against-waste-someone-else-labelled).

## Stopping waste while it happens

Everything above reads a run after it ends. That finds the waste but saves none of it, so `blackbox guard` runs the two detectors that find most of the waste, retry loops and thrash, as a Claude Code hook on every tool call. By default it warns on the 3rd identical call and blocks the 5th.

The guard got the same treatment as the detectors, because a guard that's wrong gets uninstalled. Editing any file resets a retry streak, since running tests, editing and running them again is the loop working. A streak is blocked only once, because a guard that can trap an agent is worse than none. And if anything goes wrong, it fails open and the call goes through. You can replay any finished run through it with `blackbox guard replay` to see where it would have spoken before you install it.

## Try it

This reads the transcripts already on your machine, offline, with nothing to install permanently:

```bash
uvx --from agent-blackbox-cli blackbox scan
```

`scan` reads every run and shows what your agent gets wrong habitually, like the files it rewrites most. To keep it around:

```bash
pip install agent-blackbox-cli
blackbox                            # the latest run in this directory
blackbox diff before.jsonl after/   # did that prompt or model change help?
```

It reads Claude Code and Codex CLI, ships Anthropic prices only (you can pass your own rates with `--prices`), and the live guard works only in Claude Code. It's MIT licensed on [GitHub](https://github.com/PujaSridhar/agent-blackbox).

## One thing I'd love from you

Every rule in this tool got better because a real trace proved it wrong. If you run it on your own sessions and a finding looks wrong to you, I'd really like to see it. That's how the next fix will start.

And while you're at it: what's the longest loop you've watched an agent get stuck in?

**P.S.** It checks 5,763 runs without calling a single model. Turns out the cheapest way to find wasted tokens is to not spend any.
