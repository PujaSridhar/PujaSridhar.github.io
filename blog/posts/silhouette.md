---
title: I wrote 21 rules for getting dressed. The most useful one says "tuck it in".
description: Silhouette is a styling engine with no machine learning in it. A solver builds outfits from a real wardrobe, scores them against rules written as data, and explains every score with the numbers behind it. It found a shoe shortage, a top that makes you look shorter than you are, and a bias in its own weights.
date: 2026-12-20
tags: [python, constraint-solving, or-tools, styling]
---

> *For the apparel oft proclaims the man.*
> Polonius, Hamlet, Act 1, Scene 3

Same cream blouse. Same cream high-rise wide-leg trousers. Same white sneakers. Two outfits:

```
untucked   score +0.58   break 52%   lift -0.019
tucked     score +1.64   break 40%   lift +0.105
```

Untucked, the outfit has a negative lift. In plain words: my code thinks that blouse, worn loose over high-rise trousers, makes the wearer look a little shorter than they actually are. It doesn't just waste the high rise, it works against it.

Tuck it in, change nothing else, and the score almost triples. No shopping involved.

That one comparison is the best thing [Silhouette](https://github.com/PujaSridhar/silhouette) has produced so far, and it came out of a project with no model in it at all.

## A solver, not a recommender

Most wardrobe apps are a catalogue plus a search for things that look similar. They can tell you what looks like what. They can't tell you why an outfit works on you, because nothing in them knows about proportion.

So I tried the other way round. Silhouette describes every garment with explicit fields (rise, length, volume, how structured it is, colour), describes one body as a set of landmarks, and builds outfits by brute force. Every top with every bottom with every pair of shoes, plus optional outer layers and drapes like a dupatta. Then 21 rules, written in YAML, decide which outfits are allowed and how good each one is.

There's no language model writing the explanations either. Every line it prints comes from a rule that fired, with the numbers that made it fire.

## Measuring an illusion

Most styling advice is about where the eye thinks your legs start. A high-rise trouser doesn't change your legs. It moves the visual break (the line where the top meets the bottom) up your body, and the eye reads everything below that line as leg.

So I made that a number:

```
lift = apparent_leg_ratio - true_leg_ratio (barefoot)
```

`true_leg_ratio` is anatomy and fixed. `apparent_leg_ratio` is where the break sits, measured down to the floor, over total height including any heel. The difference is the illusion, as a fraction of your own height.

A tucked blouse puts the break at the trouser's high waistband, 40% of the way down. Untucked, the blouse hem covers the waistband and the eye takes the lower line, at 52%. The rise is still there. Nobody can see it.

## Thirty garments, before any GPU

Before spending a single GPU hour on photos, I wanted to know one thing: does the reasoning produce outfits a stylist would actually use? So phase 0 is thirty hand-annotated garments, the rules, an exact solver, and nothing learned.

It found ten problems in its own design. These are my favourites.

The first version rejected the go-to outfit. It said the best-loved weekend outfit in the test wardrobe (ivory ribbed crop, black super-high wide-leg trousers, white sneakers) wasn't allowed on a weekend at all. The trousers scored 0.60 on formality and the weekend ceiling was 0.52, so: rejected. But being underdressed is a failure and being overdressed is a choice, so formality can't be a band with two hard walls. The floor is a hard rule now. The ceiling is a small penalty.

It also ran out of shoes. Two different parts of the engine found the same problem without being built to agree. The shopping analysis said a second dressy heel would unlock the most new outfits. The week planner, asked to dress five days without wearing anything more than twice, came back and named the black block heel as the reason it couldn't. One shoe in thirty garments was dressy enough for office, dinner and a wedding, so all three were queuing for it.

Then it asked for a bodysuit. When I asked which single purchase would help most, the top answer wasn't the blazer I expected. It was a fitted bodysuit. The reason, worked out from which rules changed: a bodysuit can't come untucked. It permanently removes the negative-lift problem from the top of this post. Nobody wrote that rule. It fell out of the combinations.

Weddings turned out to be rare. Of 1,548 possible outfits, 729 work for campus and 12 work for a wedding function. A model trained on random samples would see almost no wedding outfits. The solver finds all twelve every time.

And it likes dressing up too much. That go-to weekend outfit scores +1.74 and ranks 75th of 499 weekend options, so top 15% but not first. The engine's own favourite keeps the crop top and the whole idea (high break, close top, volume below), then adds a block heel and a structured blazer. For a Saturday. Each of those has its own rule giving it a bonus, and nothing in the rule set knows that effort has a cost. I left that one unfixed on purpose, because the right weights should come from real ratings, not from me guessing twice.

## Nobody has graded it yet

The weights were set by judgement, and right now there are zero ratings from a real stylist.

What exists is the machinery to use them when they come. A Rate tab in the app hides the engine's score while you rate (seeing it would bias you), and every eighth outfit comes back again so it can measure how consistent a rater is with themselves. A weight fitter only writes new weights if they beat the hand-set ones on outfits it hasn't seen.

I couldn't test that with random labels (the engine would look broken) or labels from the engine itself (it would look perfect). So I made a fake rater with two deliberate opinions and checked the fitter could find them from ratings alone. It moved the "overdressed" penalty from 0.50 to 1.17 (the fake rater's truth was 1.60) and the heel bonus from 0.35 to 0.09 (truth: 0.05).

## What it can't do yet

Volume and structure are judged by eye, by one person, so the balance rules are calibrated to one eye. The landmarks come from one hand-measured body and haven't been tried on a second. There are no photos yet: the next step is measuring a garment's volume from a photo instead of guessing it, and the bar for that is tight, because nudging every volume by 0.05 already changes which rules fire on about 11% of outfits.

## Try it

It's all on [GitHub](https://github.com/PujaSridhar/silhouette), MIT licensed. The demo runs the tuck comparison, the shopping analysis and the week plan:

```bash
git clone https://github.com/PujaSridhar/silhouette && cd silhouette
python -m venv .venv && .venv/bin/pip install -e '.[solver,dev]'
make demo
```

The rules are plain YAML in `rules/core.yaml`, so if you think one of them is wrong, you can say exactly which line.

What's a styling rule you follow without knowing why it works?

**P.S.** Three days of constraint programming, and its headline advice is the one every mum on earth gives for free. At least mine comes with a number.
