---
title: Reading the black box your coding agent already writes
description: Claude Code and Codex CLI log every run to a file. I built Agent Black Box to turn that file into cost, waste and findings you can replay, then checked it against 5,763 runs someone else had labelled. It is precise, not complete.
date: 2026-12-07
tags: [agents, python, duckdb, observability]
---

Everyone is shipping agents. Almost nobody can say what their agent actually did on a run, what it cost, or where it went wrong. Not after the fact, not cheaply, and not in a form anyone else can check.

The usual answer is an observability vendor: a new SDK in your hot path, a contract, and a dashboard you have to trust. But coding agents like Claude Code and Codex CLI already write a trace file for every run. I wanted to see how far that file alone could go.

That became [Agent Black Box](https://github.com/PujaSridhar/agent-blackbox): drop in one trace file, get structured analytics out. No SDK, no vendor, no model calls.

## What it shows you

Run `blackbox` in a project and it reads the latest run for that directory. Here is part of the report for one long Claude Code session:

```
AGENT BLACK BOX   1919 events from session.jsonl
  adapter claude_code · 384 tool calls · 14 failed · 6.7h active over 31.2h
  46min waiting on you · 2 calls you declined

COST  $319.28      rates as of 2026-11-10
  44.4% of spend was 1-hour cache writes  <- rebuilding a long cached prefix
                                             is where this run's money went
  at least $24.88 (7.8%) went to work that did not advance the task
    thrash $23.75, retry loop $1.13, error cluster $0.35

FINDINGS  50 total (7 high, 18 medium, 25 low)
  [HIGH] thrash  backend/physics.py written 9x in 70 tool calls   $5.06
```

Then `blackbox --verify` rebuilds every one of those 50 findings from its own stored copy of the run and checks they come out byte-identical.

Getting there took a handful of decisions that mattered more than the code around them.

## Decision 1: a graph, not a list

A trace file is a flat list of rows, and counting tool calls in file order is easy and mostly useless. A flat list can't answer two questions.

**Which result belongs to which call?** When the model issues several tool calls in one message, file order can't tell you which result answers which call. Every per-call duration built on that is wrong, and "the agent stalled here" becomes a coin flip. So each result is re-parented onto its own `tool_use` block, and the edge is causal rather than chronological.

**Whose cost is this?** A subagent's tokens are billed to the run, but they aren't the main thread's work. Mix them together and the expensive step looks cheap while the main thread looks bloated. Subagent events get their own branches and are costed separately.

Everything after that (cost, detectors, reports) reads the graph, never the raw file. If the graph is wrong, every number downstream is confidently wrong.

## Decision 2: price the cache tiers separately

Token totals hide where the money goes. Cache tiers are billed at different multiples of the input rate:

| tier | rate | why it matters |
|---|---|---|
| cache read | 0.1x input | nearly free |
| cache write, 5 min | 1.25x input | costs more than fresh input |
| cache write, 1 hour | 2.0x input | the most expensive tokens in the run |

In the session above, 44.4% of $319.28 went to 1-hour cache writes, a long cached prefix being rebuilt again and again. A flat token count never shows that.

Every finding also carries the cost of the model turns behind it. That $24.88 of waste is a floor on purpose: it counts the turns that made the bad calls, not the harder-to-attribute cost of carrying their results in context afterwards. I'd rather report a number I can defend than a bigger one I can't.

## Decision 3: no model decides anything

There are six detectors, and all of them are plain functions of the graph:

- `retry_loop`: the same call with identical input, again and again
- `thrash`: one file written many times in a short span
- `error_cluster`: failures grouped by the shape of the error
- `stall`: long gaps between a call and its result
- `contradiction`: a file that changed between two reads with no write in between, or was edited without being read
- `context_bloat`: a huge tool result, priced by every turn that carried it afterwards

The naive versions were easy to write. Running them on real traces is where the work was. On the first real set of traces they produced 249 findings, and 51 of them were wrong:

- 17 of 17 "blind edits" were files the agent had created itself. Writing a file counts as knowing what's in it.
- A "stale read" was the agent paging through one file at two different offsets.
- Seven unrelated shell failures collapsed into one cluster, because the first line of a failed shell result is a header, not the error.
- Four "stalls" were the agent waiting for a human to answer a question.
- Two "tool failures" were a human declining a call.

Each of those is now an exclusion in the detector, with the real case written into a regression test.

## Decision 4: every result can be replayed

An analysis of an agent run that can't itself be checked is just another opinion. So the parsed run goes into a **DuckDB** event store, and the detectors can re-derive every finding from that store with no trace file, no network and no model. The thresholds are stored with the run, so a changed default can't make a replay quietly disagree, and nothing in the output reads the clock, so two runs serialise to identical bytes.

A test enforces this, including one that patches out `socket` to prove the analysis can't open a connection. Across 37 real transcripts from two different agents, all 37 replay byte-identical.

A nice side effect: because the store is just DuckDB, it's also the query interface.

```sql
-- what did each branch cost?
select branch, sum(output_tokens) out, sum(cache_write_1h_tokens) writes_1h
from events group by 1;
```

## Decision 5: let a second agent test the design

All the vendor-specific parsing lives in one folder of adapters. That boundary was only a claim until a second format tested it. Adding OpenAI Codex CLI took one adapter file and no change to the graph, the cost engine or any detector.

It did teach me something, though. On the Codex traces, 84 of 84 "blind edits" had a `sed -n '1,200p' <file>` right before them. Codex reads files through the shell instead of a file tool, and a shell read is still a read. Counting it dropped contradiction findings across both sets of traces from 92 to 14.

## Is it right? Checking it against someone else's labels

A tool that says "this was wasted" should be checked against someone who looked without it. The paper *How Do AI Agents Waste Your Money?* (Zeng, Lu, Cai et al., 2026, [arXiv 2611.07238](https://arxiv.org/abs/2611.07238)) released 5,763 agent runs across six models and four benchmarks, with every wasted span marked by an LLM judge that read the whole run.

`blackbox bench` runs the same detectors over those runs. The detectors never see the labels. Then it asks two questions: of the turns Agent Black Box flags, how many did the judge also call waste? And how much of the judge's waste do the flags reach?

| | turns flagged | also judged waste | vs. random |
|---|---:|---:|---:|
| retry_loop | 1,027 | 89.5% | 1.37x |
| all waste detectors | 1,741 | 82.0% | 1.25x |

All 5,763 runs took 5.47 seconds on one CPU core, with no model calls.

What that means:

- **A flag is worth looking at.** Four in five flagged turns were waste by the judge's reading, against two in three for any turn picked at random.
- **It finds only a small share of the waste.** The flags reach 9% of the duplicate fetches and 5% of the detours. Most of the labelled waste is in the agent's prose (padding and restating things), and a detector that reads tool calls can't see prose. It's a precise tool, not a complete one.
- **Two detectors don't earn their place on this data.** `thrash` and `contradiction` score at or below random here, so on runs like these their findings are leads to read, not waste to count.
- **The judge is a model, not ground truth.** A flag the judge didn't mark counts against precision, even though the judge might be the one that's wrong.

One setting differs from the paper. The dataset counts a single repeat as a duplicate fetch, while the shipped `retry_loop` waits for two. The README shows both settings instead of tuning the tool to the test. The data is CC BY 4.0, and the [README has the three commands to reproduce it](https://github.com/PujaSridhar/agent-blackbox#scored-against-waste-someone-else-labelled).

## Stopping it while it happens

Reading a run after it ends finds the waste but doesn't save any of it. So `blackbox guard` runs the two detectors that find most of the waste, `retry_loop` and `thrash`, as a Claude Code hook on every tool call while the agent works. By default it warns on the 3rd identical call and blocks the 5th, and for edits it warns on the 5th write to a file in a burst and blocks the 8th.

Three rules keep it out of the way, because a guard that's wrong gets uninstalled:

- Editing any file resets a retry streak. Run tests, edit, run tests again is the loop working, not a retry.
- A streak is blocked once. If the agent makes the same call straight after, it goes through with a warning, because a guard that can trap an agent is worse than none.
- If anything goes wrong, it fails open and the call proceeds.

You can see what it would have done on a finished run before installing anything, with `blackbox guard replay`.

## Try it

Nothing to clone or configure. This reads the transcripts already on your machine, offline:

```bash
uvx --from agent-blackbox-cli blackbox scan
```

Or install it:

```bash
pip install agent-blackbox-cli
blackbox            # the latest run in this directory
blackbox ls         # recent sessions, newest first
blackbox diff before.jsonl after/   # did that prompt or model change help?
```

`scan` is the one I'd start with. It reads every run on the machine and shows what your agent gets wrong habitually, like the files it rewrites most.

## What it can't do yet

- It reads two agents, Claude Code and Codex CLI.
- Only Anthropic prices ship. Other models are counted but unpriced unless you pass your own rates with `--prices`.
- The guard works only in Claude Code, because that's the agent with the hook it installs into.
- Blind-edit detection is per trace, so a file read in an earlier session looks unread.

The code is MIT licensed on [GitHub](https://github.com/PujaSridhar/agent-blackbox), with 178 tests. If you run it on your own sessions and a finding looks wrong, I'd like to see it: every exclusion in it so far started as a false positive on a real trace.
