# Description measurement: prompt photo input (vision fixtures)

- Date: 2026-12-01T08:45:34.029Z
- Model: `claude-sonnet-5-5`
- Commit: `cf865d2-dirty`
- Configs: B (effort low, 4000); images: off, 512; 1 run(s) each
- Cost: $2 / $10 per MTok input / output (checked 2026-12-01)
- Products:
  - Taburet (`stool`, ro) — sparse data (name and category only): no material, age or origin from the photo; ignore the room; photo: [Ditigibt](https://commons.wikimedia.org/wiki/File:Wooden_stool_made_in_1930_in_France.jpeg), Public domain

## Tokens and timing

| Product | Config | Image | Run | Input | Img tokens (est.) | Output | Thinking | TTFD | Total | Cost | Stop | Valid | Retry |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---|---|---|
| Taburet | B (effort low, 4000) | off | 1 | 2329 | — | 263 | 0 | 1.6 s | 3.7 s | $0.00729 | end_turn | yes | no |
| Taburet | B (effort low, 4000) | 512: 384×512, 48 KB | 1 | 2971 | 266 | 422 | 0 | 1.3 s | 5.1 s | $0.01016 | end_turn | yes | no |

## Image tokens: estimated vs measured

| Product | Config | Image | Estimated | Measured increase (avg input − text-only avg input) |
|---|---|---|---:|---:|
| Taburet | B (effort low, 4000) | 512 | 266 | 642 |

## Automatic checks

| Product | Config | Image | Run | Flags (problem: check, field, match) |
|---|---|---|---:|---|
| Taburet | B (effort low, 4000) | off | 1 | 8: bulletsRepeated, longDescription, bullet "loc de sedere suplimentar"<br>9: nameRepeated, shortDescription, name in 4 fields |
| Taburet | B (effort low, 4000) | 512 | 1 | 8: bulletsRepeated, longDescription, bullet "blat patrat, cu suprafata plana"<br>9: nameRepeated, shortDescription, name in 4 fields |

Outputs flagged per check (of 2): bulletsRepeated 2, nameRepeated 2.

## Photo checks (fixtures)

| Product | Config | Image | Run | Visible details used | Forbidden found |
|---|---|---|---:|---|---|
| Taburet | B (effort low, 4000) | off | 1 | 0/2 | none |
| Taburet | B (effort low, 4000) | 512 | 1 | 2/2: patru picioare|4 picioare, patrat* | lemn* |

## Taburet

### B (effort low, 4000), image off, run 1

```json
{
  "title": "Taburet",
  "shortDescription": "Un taburet simplu, bun pentru a avea un loc de ședere în plus în casă.",
  "longDescription": "<p>Taburetul este o piesă de mobilier practică, pe care o poți folosi acolo unde ai nevoie de un loc de ședere suplimentar.</p><p>Fără spătar și fără prea multe elemente, are o formă simplă, care se potrivește ușor în diferite încăperi.</p>",
  "bullets": [
    "Loc de ședere suplimentar",
    "Formă simplă, fără spătar",
    "Potrivit pentru diferite încăperi"
  ],
  "metaDescription": "Taburet simplu, fără spătar, potrivit ca loc de ședere în plus în diferite încăperi ale casei."
}
```

### B (effort low, 4000), image 512, run 1

```json
{
  "title": "Taburet din lemn cu picioare conice",
  "shortDescription": "Taburet cu blat pătrat și patru picioare drepte, care se îngustează spre bază. Lemnul are o culoare caldă, cu aspect natural.",
  "longDescription": "<p>Taburetul are un blat pătrat, cu suprafață plană, așezat pe patru picioare drepte care se subțiază spre capăt. Între picioare se vede o centură simplă, care întărește structura.</p><p>Liniile sunt sobre, iar finisajul mat lasă la vedere culoarea caldă a lemnului. Forma simplă se potrivește ușor într-un hol, într-un colț de living sau lângă un raft, acolo unde ai nevoie de un loc de așezat sau de o mică suprafață de sprijin.</p>",
  "bullets": [
    "Blat pătrat, cu suprafață plană",
    "Patru picioare conice, drepte",
    "Centură simplă între picioare",
    "Finisaj mat, în nuanță caldă de lemn"
  ],
  "metaDescription": "Taburet cu blat pătrat, patru picioare conice și finisaj mat în nuanță caldă de lemn, cu linii simple care se potrivesc în orice încăpere."
}
```

