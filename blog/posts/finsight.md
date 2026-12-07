---
title: I gave my model an example number. It started reporting it as revenue.
description: FinSight fine-tunes Mistral-7B to read a company's earnings press release and return four figures as JSON in about a second. It beat prompting and retrieval on held-out releases. Then I ran it on two days of real filings and it told me a REIT made $1,234,000,000.
date: 2026-12-14
tags: [llm, fine-tuning, qlora, mistral, vllm, finance]
---

> *On two occasions I have been asked, "Pray, Mr. Babbage, if you put into the machine wrong figures, will the right answers come out?"*
> Charles Babbage, 1864

According to my model, Seven Hills Realty Trust made $1,234,000,000 in revenue last quarter. Its net income was $1,234. Diluted earnings per share: $1.234.

I laughed when I saw it. Then I realised I knew exactly where that number came from, because I put it there.

My instruction to the model explained units with an example: a table "in millions" showing 1,234 means 1234000000. The model read that sentence on every single release it ever saw. So on the day it met a release where it couldn't find a figure, it reached for the one number it was sure about.

It did this 22 times in 516 releases. Getting rid of it took 588 more training examples, but first, the model.

## What it is

When a US company reports a quarter, it files a press release with the SEC, and everyone who trades on earnings races to pull out the same few numbers. [FinSight](https://github.com/PujaSridhar/finsight) is Mistral-7B-Instruct, fine-tuned with QLoRA, that reads the release and hands back this:

```json
{"period_end": "2024-09-28", "revenue": 94930000000, "net_income": 14736000000, "eps_diluted": 0.97}
```

Four fields sounds easy until you open a few releases. They print the year-ago quarter and the year-to-date total right next to this quarter. The headline EPS is usually the adjusted one, and the GAAP figure is further down. Tables are in millions, or thousands, or plain dollars, and losses are in brackets. Every company lays it out differently, so a template parser breaks on the next company.

## It started as something else

The first version of this repo is from April. It was a notebook called "Phase 1" that built a general financial Q&A dataset: answer questions about filings, summarise an earnings release, that kind of thing. Then it sat there.

When I came back to it in November, I didn't want a model that existed because I happened to have one. The trained model had to be the reason the thing works. So I set the Q&A framing aside (it survives as an optional warm-up stage) and picked a job where a small fine-tuned model has a real case: something narrow and repetitive, where speed matters and a fast wrong number is worse than none.

## Free labels, if you wait a few weeks

The part that made this possible: you don't have to label anything by hand.

Weeks after the press release, the company files the same quarter in its 10-Q, in machine-readable XBRL, and the SEC publishes it. So every release comes with an answer key from the company itself. I keep an example only if those exact figures are printed in the text the model reads, and I split train and test by company, so the test score measures reading layouts the model has never seen.

That gave 984 training releases and 100 held-out test releases.

## Is fine-tuning even worth it?

That was the actual question, and I wanted it answered with numbers. Same instruction for every system, same 100 releases from companies never seen in training, all on one A100:

| | All 4 fields right | Prompt tokens |
|---|---:|---:|
| Base Mistral-7B-Instruct | 14% | 2,752 |
| Base + 2 retrieved examples (RAG) | 68% | 8,277 |
| FinSight | 94% | 2,752 |
| FinSight v2 (more on this below) | 97% | about 2,760 |

With 100 test releases each number carries about ±5 points of noise, so 94 against 97 is a tie, and 14 against 68 against 94 is not.

The base model's mistakes were mostly funny. It usually found the right number and then read it at the wrong scale: 138 of its 191 wrong fields were millions read as dollars, or the other way round. Showing it two worked examples (that's the RAG row) fixed the scale completely, but tripled the prompt and still got about one release in three wrong.

The fine-tuned model learned the scale and the format, and kept one specific bad habit: picking the year-to-date column in releases that print both. My first training run, one pass on a free T4, made that mistake 22 times. Three passes on an A100 brought it down to 6.

Speed went the same way. On the T4 in 4-bit, one release took about 30 seconds. On the A100 in 4-bit it took 4.1. Served properly with vLLM (FP8 weights plus the LoRA adapter), it takes 1.00 s at the median and 1.05 s at p95, and it scored the same 94% on a 50-release check.

## Leaving the test set

A test set is the past. So I took every earnings release filed on 28 and 29 October 2026, 516 of them, none in the dataset, and had the model answer each one. Every answer was written down before I checked anything, and scored later against the figures each company filed in its 10-Q.

One honest note on "live": I ran these two days after the fact, as a replay. The watcher that polls the SEC as filings arrive is built and tested against recorded feeds, but it hasn't run against the live SEC site yet.

On releases whose filed figures actually appear in the release text, which is what the test set measures, it got all four right 90% of the time (n=240). Close to the 94% on the test set, so the test set wasn't lying.

On everything scored, it was 59%. Part of that gap isn't the model: for 148 releases the 10-Q figure isn't printed in the release at all, so the answer key and the release disagree before the model even starts. But part of it was. The year-ago quarter, which caught it twice in the test set, caught it 23 times here.

And then there was 1234.

## Where the 1234s came from

22 of the 516 answers contained the example number, mostly as a revenue of 1,234,000,000. Nearly all were banks, insurers, REITs and utilities. Those companies have no single "total revenue" line, so there was nothing to read.

The cause was my own dataset rule. I kept a release only if all four figures could be labelled, which quietly meant the model had never once seen a correct `null`. The instruction said "use null for anything the release does not state", but a sentence in a prompt loses to a thousand examples where the answer was always a number. When the number wasn't there, it copied the only one in sight.

The obvious fix is to take 1234 out of the instruction. I tested that, and the model stopped writing 1234 and picked some other number from the release instead. Same bug, better disguise.

So the fix went into the data. v2 adds 588 releases from 129 financial companies that report no total revenue, labelled `revenue: null`, split by company like everything else. On 97 bank releases from companies it had never seen:

| | First model | v2 |
|---|---:|---:|
| Revenue correctly left null | 0 of 97 | 97 of 97 |
| All 4 fields right | 0% | 95% |

Then I replayed the same two October days with v2. The 1234s went from 22 to zero, and every one of the 43 scored bank releases got its revenue left null.

v2 also picked up a new habit: on 42 other releases it answered `null` for a revenue the 10-Q does have. In 37 of those, the figure isn't in the text the model reads, so an honest "I don't know" replaced a wrong number. In the other 5 the figure was right there and v2 should have found it. Those are new mistakes I made by fixing the old one.

Seven Hills, the REIT from the top of this post, is still wrong under v2, by the way. It now says revenue is null, which beats $1.234 billion, but its real figures aren't in the part of the release the model reads at all.

## What it still can't do

It reads a 6,000-character cut of each release (the opening plus the income statement), because that's what fit when training on a free 16 GB T4. A figure that only shows up later in the release is out of view.

It does four fields. The ones traders actually watch most, adjusted EPS and guidance, aren't in XBRL, so there's no free answer key for them. Labelling those is the next problem.

And it's a research prototype. There's no market data in it, and nothing it says is advice.

## Try it

Everything is in the [repo](https://github.com/PujaSridhar/finsight): building the dataset from EDGAR on a laptop, QLoRA training on a T4 (there's a Colab notebook for each step), the comparison against base and RAG, the vLLM serving script, and the full logs of both October replays, so you can check every number above.

```bash
git clone https://github.com/PujaSridhar/finsight && cd finsight
export SEC_USER_AGENT="Your Name your.email@example.com"   # the SEC asks every client for this
pip install -r requirements-dev.txt
python -m finsight.earnings --companies 5 --out data/earnings_check
```

That last line builds a small labelled dataset from five companies in about two minutes, no GPU needed.

What's the strangest number you've seen a model pull out of thin air?

**P.S.** Seven Hills' actual revenue for the quarter was $8.3 million. My model was only off by about $1.23 billion.
