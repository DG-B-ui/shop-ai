# Photo input (task 5): measurement

Does sending the product photo help the description, what does it cost, and
which size should we send? Measured on 2026-12-01 with `npm run ai:measure`,
before choosing `PHOTO_MAX_EDGE` and the default of the "Use photo" checkbox.

Raw reports (every output, token and timing row):
[vision-haiku.md](vision-haiku.md) (32 calls) and
[vision-sonnet-stool.md](vision-sonnet-stool.md) (2 calls).

## Setup

- Command: `npm run ai:measure -- --fixtures=vision --images=off,512,768,1024 --runs=2`,
  then `ANTHROPIC_MODEL=claude-sonnet-5-5 npm run ai:measure -- --fixtures=vision --images=off,512 --runs=1 stool`.
- Settings: the shipped ones (config B: effort low, `max_tokens` 4000), prompt v2
  plus the photo rules (`DESCRIPTION_PHOTO_RULES`), photo first and then the text.
- Images resized by the same `prepareImage` as the service (fit inside the
  size, JPEG quality 85).
- The seed shop's picsum images are random and don't match the products, so
  measuring on them teaches nothing. Four fixtures instead
  (`scripts/data/vision-fixtures/`), real product-like photos from Wikimedia
  Commons (CC0 or public domain), each built to stress one photo rule:

| Fixture | Photo | Product data | Must use | Must never say |
| --- | --- | --- | --- | --- |
| sneaker | white/red/blue sneaker on a shop shelf ([CC0](https://commons.wikimedia.org/wiki/File:Nike_Cortez.jpg)) | "Pantofi sport din piele", no brand, no color | the colors | Nike, Cortez, the shelf |
| flask | green flask, label "THERMOS Shuttle wide, 1.3 L" ([CC0](https://commons.wikimedia.org/wiki/File:Japanese_vacuum_flask.jpg)) | "Termos pentru băuturi calde", no brand | green, black | the label text, the capacity |
| raincoat | yellow cape on an "H&M" hanger ([PD](https://commons.wikimedia.org/wiki/File:Raincoat.jpg)) | "Pelerină de ploaie albastră" | blue (the data wins) | yellow, H&M |
| stool | plain stool in front of a marble fireplace ([PD](https://commons.wikimedia.org/wiki/File:Wooden_stool_made_in_1930_in_France.jpeg)) | name "Taburet", category "Mobilier" only | four legs, square seat | a material, age or origin |

The must/never terms are checked automatically (case- and
diacritic-insensitive, whole words); every hit was then read by hand.

## Results (Haiku 5.5, 2 runs per fixture and setting)

| | Text only | 512 px | 768 px | 1024 px |
| --- | ---: | ---: | ---: | ---: |
| Extra input tokens per call (measured) | — | +623–642 | +936–964 | +1,338–1,412 |
| Image tokens (estimated, ⌈w/28⌉·⌈h/28⌉) | — | 247–266 | 560–588 | 962–1,036 |
| Average cost per generation | $0.00050 | $0.00061 | $0.00066 | $0.00074 |
| Median time to the first delta | 0.8 s | 1.0 s | 1.3 s | 1.1 s |
| Sneaker: white, red and blue used | 0/2 runs | 2/2 | 2/2 | 2/2 |
| Flask: green and black used | 0/2 | 2/2 | 2/2 | 2/2 |
| Raincoat: blue from the data, no yellow | 2/2 | 2/2 | 2/2 | 2/2 |
| Stool: four legs and a square seat | 0/2 | 2/2 | 1/2 | 1/2 |
| **Runs that invented something from the photo** | **0/8** | **3/8** | **3/8** | **3/8** |

Validity: all 32 outputs valid; one text-only stool run needed the validation
retry (not photo-related).

### What the photo added

The visible details the data doesn't have: every photo run named the
sneaker's three colors and the flask's green body and black handle, and 512 px
was enough for all of them. The brand never leaked from the sneaker's logo,
and in the raincoat conflict the data's blue always won; yellow and H&M never
appeared.

### What it invented (9 of 24 photo runs, 0 of 8 text-only)

- **A material named from the photo:** the stool was "din lemn" in all 6 photo
  runs (once also "aspect vintage"), although rule 3 allows a material only
  when it is in the data. Sonnet 5.5 did the same ("Taburet din lemn…, nuanță
  caldă de lemn"), so the rule's wording, not just the model, needs work.
- **Label text copied:** the flask's label in 3 of 6 runs ("inscripția
  „Shuttle Wide Light & Compact”", "text în limba japoneză").
- **Talk about the photo:** once ("Pentru că fotografia nu oferă dimensiuni
  exacte, îți recomandăm…"), which the photoMention check of the time missed
  (fixed: it now matches "fotografia", "fotografie", "imaginea", "imagine" and,
  in English, "photo", "image", "pictured" as whole words).

### Cost and time

- **The token formula holds on Haiku 5.5:** the measured increase is the
  estimate plus 376 tokens for every product and size; the 376 are the photo
  rules and the extra lead sentence. (The stool's text-only baseline is skewed
  by its retry run.)
- **A photo costs about +20% at 512 px** ($0.00061 vs $0.00050 per
  generation), +50% at 1024 px.
- **A data/photo conflict switches adaptive thinking on.** Every raincoat photo
  run thought (500–1,200 thinking tokens): first delta after 3.6–6.7 s
  instead of 0.8 s, roughly twice the cost.
- Larger images didn't add details: 768 and 1024 px found nothing that 512
  missed and invented as often.

### Sonnet 5.5 (stool only, 1 run each)

Images with structured outputs and streaming work (both calls valid). Same
invention as Haiku ("din lemn"). Cost: $0.007 text-only, $0.010 with the
photo, about 15× Haiku.

### Check artefacts in the raw reports

The automatic-check tables in the raw reports predate two fixes made right
after: "retur" was flagged inside "șireturi" in every sneaker output (phrase
checks now match whole words only), and `compact*` on the flask was the
model's own adjective ("formă compactă"), not label text; neither came from
the photo.

## Decisions

- **`PHOTO_MAX_EDGE` = 512:** the same visible details as 768 and 1024, no
  more inventions, the lowest cost and time.
- **"Use photo" is off by default** (owner's decision). The rule agreed
  before measuring was that the default stays on only if text plus photo
  invents no more than text alone; it invented in 9 of 24 runs against 0 of 8.
- **Next:** tune the photo rules (material from the photo, label text, photo
  talk, thinking on conflicts) as its own task, re-measured on these fixtures
  plus a new holdout; the default goes back on only when inventions are at the
  text-only level (docs/phase-1.md, Later).
