---
title: Before my agents explain a revenue drop, they check whether it happened
description: Causal Crew answers "why did this number move?" with a crew of investigators, each in its own database, and a judge written in plain Python. Before any of that, it checks whether the number can be trusted, and it stops if it can't.
date: 2026-12-20
tags: [agents, llm, analytics, duckdb, sql]
---

> *It is a capital mistake to theorize before one has data. Insensibly one begins to twist facts to suit theories, instead of theories to suit facts.*
> Sherlock Holmes, in Arthur Conan Doyle's "A Scandal in Bohemia", 1891

The shortest run of Causal Crew takes one second and finds nothing.

I give it a copy of the orders where 3 September was loaded twice. It counts the rows, sees that day is 73% above normal with 1,433 duplicate order ids, and stops. No investigation, no theory, just: don't trust this number yet, and here's the day that's wrong.

That's the whole idea in one run: check the data before anyone starts theorising.

## What it is

[Causal Crew](https://github.com/PujaSridhar/CausalCrew) is for the moment someone asks "revenue dropped 14% in two weeks, why?". Two very different things can be true.

The number is wrong. A day got loaded twice, a feed stopped, cents became dollars. The business is fine and the dashboard is lying.

Or the number is right, and finding out why means following several leads at once: a region, a channel, a price change. By hand that takes days, and whoever does it tends to settle on the first story that sounds right.

So it works in a fixed order. Check the number first, and stop if it fails. If it passes, a planner lists the leads, every lead gets its own investigator with its own private DuckDB database, and a judge compares what they found. The judge is plain Python. The LLM (Gemini, run through RocketRide) suggests leads and picks which way to drill down, and it never writes a number or a verdict.

## I wrote the answer first

To know whether it was right, I needed data where I already knew the cause. So the demo data is 637,296 synthetic orders with one story planted in them.

On 27 August 2026, the shipping fee in the West region went from $4.99 to $8.99. West orders fell 34% over the next two weeks. Inside the West, new customers fell 58% and returning ones 14%.

Then I planted a decoy. An email campaign ended on 25 August, and email revenue dropped 17%. It sits right there in the dates, looking guilty. But in the same two weeks last year, email dropped 14.9%. It's just what September does.

A script checks that the planted story actually holds in the generated data before any demo runs. I tried eight random seeds and kept seed 77, because its headline drop (14.4%) was closest to the 15% I'd written the story around.

## Run A: a day loaded twice

This is the one from the top. The health check runs six checks, and two of them fail on the same day: the row count for 3 September is 73% above the trailing 28-day median (|z| = 28.7), and 1,433 order ids appear twice. The run stops there.

Stopping on a doubled day is the easy half. Not stopping on real business news is the hard half.

A real drop is also unusual. In the clean data, the worst day is 4 September, 16% down with |z| = 6.2, and a plain z-score rule flags it. That would mean the tool refuses to investigate the exact thing you asked it about. So a day only fails when it's statistically odd and also more than 25% off the trailing median. A doubled or missing day always is. A bad week of sales isn't.

## Run B: the real investigation

On the clean data, revenue went from $2,686,671 to $2,299,950, down 14.4%. When I reran it for this post, three leads came out of the planner:

| Lead | Where it ended up | Share of the drop | Verdict |
|---|---|---:|---|
| West | West, new customers | 58.9% | Supported, and linked to the fee note on the same day |
| Email | Email | 16.4% | Rejected: last year's same weeks dropped 87% as much |
| New customers | West, new customers | 58.9% | Merged into West |

That last row is the judge doing its most useful job. The "new customers" lead looks like its own discovery, but 94% of the orders it lost are West orders. Reported separately, you'd get two causes that together explain more than all of the drop. So when more than half of a lead's lost orders sit inside a stronger finding, it gets merged into that finding.

The other checks are just as plain. Noise is a bootstrap that resamples days, not orders. Seasonality compares against the same weeks last year. Consistency asks whether the sub-segments holding 80% of the revenue move the same way as the total, which is the guard against Simpson's paradox. A finding is supported only if all of those pass and it explains at least 30% of the drop.

## Where the LLM is allowed

I kept the LLM at the edges, and every place it's allowed came with a rule:

- It can add leads, but it can't remove them. The biggest movers in the data are always leads, so a misleading changelog note can't steer the whole investigation.
- It chooses which sub-segment to drill into, but only among the ones that are actually over-represented in the drop (at least 1.25 times their share of revenue). Otherwise an investigator would always wander into the biggest bucket.
- If it explains a choice with a number that isn't in the evidence, the explanation is withheld.
- It doesn't do dates. Asked for "the last two weeks", it once returned 15-day windows, which quietly shifted every number after it. Now dates are arithmetic in code.

If RocketRide is down, the planner calls Gemini directly, and if that fails too, it matches keywords in the changelog. I reran both demos for this post with no API keys at all, so every LLM step fell back to its rule, and it still landed on West, new customers, in 2.5 seconds.

## From memory to muscle memory

The first time the full crew answered the question through the LLM, it took 65 seconds and 8 LLM decisions to get to West, new customers.

Paying that again every time someone asks the same question would be silly. So the learned path gets saved and turned into a Rote Play, a small packaged program that replays the same drill-down with 0 LLM calls. The replay step takes 1.3 seconds, re-measures every number in SQL, reruns the judge, and says whether today's data still supports the saved answer.

## What it can't do

It does attribution, not causation. "Supported" means the evidence is consistent and large, and it doesn't rule out something the data never recorded.

The data is one synthetic orders table and the only metric is revenue. Connecting a real warehouse or uploading a CSV is the next step.

And Gemini's free tier allows 20 requests per model per day, which kept live runs rare.

## Try it

You need [uv](https://docs.astral.sh/uv/) for the setup step. No API keys are needed for the demos.

```bash
git clone https://github.com/PujaSridhar/CausalCrew && cd CausalCrew
make setup     # venv and dependencies
make data      # 637k orders, a broken copy, and a check that the planted story holds
make demo-a    # broken data: stops at the health check
make demo-b    # clean data: the full investigation
```

How long does a number at your work get explained before anyone checks whether it's real?

**P.S.** Each investigator was meant to get its own forked Hotdata database. Signup wanted a credit card at the event, so they got a DuckDB file each instead, and the code has a little interface waiting for the upgrade.
