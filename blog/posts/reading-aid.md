---
title: My reading aid kept putting a nine in the middle of "parking"
description: An offline phone pipeline that reads Indian-language signs aloud for blind and low-vision people. On 32 real Bengaluru sign photos it had never been tuned on, it finds 67% of the Kannada words. Here is what the other third taught me.
date: 2026-12-27
tags: [ocr, accessibility, kannada, onnx, indic-languages]
---

> *That living word awakened my soul, gave it light, hope, joy, set it free!*
> Helen Keller, The Story of My Life, 1903

On a lot of painted Kannada signs, the r in a cluster of consonants is written as a little mark after the letters instead of where you'd type it. That mark is called the arkavattu, and it looks just like the Kannada digit nine.

The text readers I tested can't tell the two apart, and from shape alone, neither could you. So a word like ಪಾರ್ಕಿಂಗ್ (parking) could come out looking like ಪಾಕಿ೯೦ಗ್: a nine where the r should be, and next to it a zero standing in for the ಂ (the anusvara, the little circle that makes the "n" sound, which looks exactly like the Kannada zero).

On a screen that's a typo. In a reading aid, the next step is a voice reading it out loud, digits and all, to someone who can't see the sign to check.

## What it is

I wanted to build something in physical AI that's actually useful to people in India. This is it: an [offline reading aid](https://github.com/PujaSridhar/reading-aid). Point a phone at a bus board, a medicine strip or a shop sign, and hear the words. No internet needed, and nothing leaves the phone.

Right now it's a pipeline that runs on a laptop CPU:

```
photo -> find text lines -> cut into words -> read words -> clean up -> speak
         PP-OCRv6          gap splitter      PARSeq, one   ಂ vs ೦,     eSpeak NG
         9.9 MB                              model per     ರ್ mark     about 10 MB
                                             language
```

It handles Kannada, Hindi, Marathi, Tamil, Telugu, Malayalam and Bengali. Kannada came first, and it's the only one I've tested properly on real photos, so that's what most of this post is about.

## Pretty fonts lie

The first week was all synthetic: Kannada words rendered in a handful of fonts, then tilted, blurred, shadowed and squashed into bad JPEGs to look like a street. On that test, three readers looked about the same on clean text, all above 90%.

Then I made it nastier: a glare spot, a nearly dark photo, or grey text on shiny silver foil like a medicine strip. That's where they split apart:

| Reader | Clean | Street | Glare, dark or foil |
|---|---:|---:|---:|
| PARSeq (IIT Jodhpur's IndicPhotoOCR) | 94% | 92% | 91% |
| EasyOCR | 94% | 71% | 25% |
| Tesseract | 95% | 70% | 11% |

Tesseract is trained on rendered fonts too, so its clean score flatters it. The last column is closer to real life, and real life isn't rendered in a font at all.

## Real signs, run once

So I needed real photos. There's a public set of 804 photos of Kannada signs on GitHub, with no labels. The main text on 86 of them, all Bengaluru shop, road and office signs, was labelled by hand, and the photos were split before touching any settings:

- 54 photos (151 words) to tune the pipeline on.
- 32 photos (72 words) locked away and run exactly once, after every setting was fixed.

That second number is the one I trust. On the held-out 32:

| Reader | Words found | Signs fully right |
|---|---:|---:|
| PARSeq | 67% | 47% |
| EasyOCR | 35% | 22% |
| Tesseract | 18% | 13% |

PARSeq scored 66% on the tuning photos and 67% on the held-out ones, which tells me I didn't tune my way into a number that only works on photos I'd already seen. It took about 2.4 seconds a photo on one shared cloud CPU thread, mostly spent finding the text.

67% isn't good enough to hand to anyone yet. What helped is that the misses fall into a few clear groups.

## The other third

Most often, the spaces go missing. ರಾಮ ವಸತಿ ಗೃಹ (a lodge's name, three words) came back as ರಾಮವಸತಿಗೃಹ. Every letter right, no gaps. PARSeq reads one word at a time, so the pipeline cuts each line into words first, and on tight shop fonts that cut misses.

Next most often, the text finder splits a word in half and the halves get read separately, so part of it comes out twice.

Then fancy fonts and conjuncts. ಬ್ರೈಡಲ್ (bridal) lost its opening b and became ರೈಡಲ್. Shop signs love stylised lettering, and stacked consonants are where the readers struggle most.

Last, signs that fill the whole photo: the text finder can miss the text entirely. Adding a border and trying again when nothing is found fixed most of these.

And the arkavattu from the top of this post. That one is now a clean-up rule: a nine right after a consonant becomes ರ್ in its proper place, and a zero right after a letter becomes ಂ.

## Six more languages, mostly on paper

The other six languages are only tested on synthetic images, apart from three real Delhi Metro signs for Hindi. Three photos can't rank anything, but they showed the next big problem: most signs in India are bilingual, and readers built only for Indian scripts turn the English half into nonsense. EasyOCR, which loads English alongside Hindi, read both halves. So the next fix is checking which script each word is in and sending it to the right reader.

On the hard synthetic test, PARSeq is the only reader that holds up in every language, from 93% for Tamil down to 80% for Telugu, which makes mistakes even on clean text. Hindi had one surprise: IIT Jodhpur's own Hindi checkpoint scored 75%, and their Marathi checkpoint, which reads the same Devanagari script, scored 90%. So Hindi uses the Marathi model now.

The voice side is eSpeak NG, which has offline voices for all seven languages. The phonemes look right on spot checks, apart from one Bengali word that came out with a "sh" where an "s" should be. Nobody has properly listened to any of them yet, and each language needs a native speaker to do that.

## What it isn't yet

It isn't on a phone. Every PARSeq model is 95 MB, and the Kannada one shrank to 28 MB as int8 for about one point of accuracy, so the next step is training small readers per language on the Rutgers cluster, aiming for under 10 MB and under 50 ms a word. After that comes an Android app with one big button that works with TalkBack, and then the test that matters: blind users, real signs, and whether it actually reads them the right words.

## Try it

The code, every benchmark and the full results are on [GitHub](https://github.com/PujaSridhar/reading-aid). The sign photos aren't copied into the repo (their owner hasn't attached a licence), so a script fetches them.

```bash
git clone https://github.com/PujaSridhar/reading-aid && cd reading-aid
./setup_models.sh kn        # then export the variables it prints
python pipeline/read_aloud.py photo.jpg --lang kn --wav_dir out/
```

If you read Kannada, Tamil, Telugu, Malayalam, Bengali, Marathi or Hindi and want to tell me how bad the voice sounds, I'd love to hear it.

What's the one sign you'd want read to you first?

**P.S.** Kannada has its own beautiful set of digits. I just didn't expect two of them to spend this project pretending to be letters.
