# Description measurement: prompt v2

- Date: 2026-11-30T09:02:54.998Z
- Model: `claude-haiku-5-5`
- Commit: `1a59fb6`
- Configs: B (effort low, 4000); 2 run(s) per product
- Products:
  - Cremă de mâini cu gălbenele (`024c332f-ac83-4dbe-9713-edde13e4ff48`, ro)
  - Colivie pentru papagali (`671228e1-0d69-4320-9e80-16188136f6fb`, ro)
  - Cană ceramică cu capac din bambus (`85767f8c-29d4-412d-9340-66c00eb28703`, ro)

## Tokens and timing

| Product | Config | Run | Input | Output | Thinking | TTFD | Total | Stop | Valid | Retry |
|---|---|---:|---:|---:|---:|---:|---:|---|---|---|
| Cremă de mâini cu gălbenele | B (effort low, 4000) | 1 | 2381 | 361 | 0 | 1.2 s | 3.1 s | end_turn | yes | no |
| Cremă de mâini cu gălbenele | B (effort low, 4000) | 2 | 2381 | 1382 | 1059 | 6.6 s | 8.0 s | end_turn | yes | no |
| Colivie pentru papagali | B (effort low, 4000) | 1 | 2441 | 296 | 0 | 1.2 s | 2.5 s | end_turn | yes | no |
| Colivie pentru papagali | B (effort low, 4000) | 2 | 2441 | 916 | 633 | 4.1 s | 5.1 s | end_turn | yes | no |
| Cană ceramică cu capac din bambus | B (effort low, 4000) | 1 | 2503 | 528 | 0 | 0.8 s | 3.2 s | end_turn | yes | no |
| Cană ceramică cu capac din bambus | B (effort low, 4000) | 2 | 2503 | 550 | 0 | 0.8 s | 3.4 s | end_turn | yes | no |

## Automatic checks

| Product | Config | Run | Flags (problem: check, field, match) |
|---|---|---:|---|
| Cremă de mâini cu gălbenele | B (effort low, 4000) | 1 | 9: nameRepeated, shortDescription, name in 4 fields |
| Cremă de mâini cu gălbenele | B (effort low, 4000) | 2 | 8: bulletsRepeated, longDescription, bullet "crema pentru maini cu galbenele" |
| Colivie pentru papagali | B (effort low, 4000) | 1 | none |
| Colivie pentru papagali | B (effort low, 4000) | 2 | none |
| Cană ceramică cu capac din bambus | B (effort low, 4000) | 1 | 2: sourceMention, longDescription, "conform descrierii"<br>8: bulletsRepeated, longDescription, bullet "poate fi folosita la microunde" |
| Cană ceramică cu capac din bambus | B (effort low, 4000) | 2 | 8: bulletsRepeated, longDescription, bullet "poate fi folosita la microunde" |

Outputs flagged per check (of 6): nameRepeated 1, bulletsRepeated 3, sourceMention 1.

## Cremă de mâini cu gălbenele

### B (effort low, 4000), run 1

```json
{
  "title": "Cremă de mâini cu gălbenele Natura Pură",
  "shortDescription": "Cremă de mâini cu gălbenele, de la marca Natura Pură, pentru hidratarea mâinilor.",
  "longDescription": "<p>Crema de mâini cu gălbenele de la Natura Pură este gândită pentru hidratarea mâinilor. Ai la dispoziție o formulă cu gălbenele, pe care o poți folosi oricând simți nevoia să îți îngrijești mâinile.</p><p>Datele disponibile despre produs sunt limitate, așa că nu îți putem spune mai multe despre compoziție sau textura cremei. Ce știm sigur este că produsul se adresează pielii mâinilor și are ca scop hidratarea acesteia.</p>",
  "bullets": [
    "Destinată hidratării mâinilor",
    "Conține gălbenele",
    "Marca Natura Pură"
  ],
  "metaDescription": "Cremă de mâini cu gălbenele de la Natura Pură, destinată hidratării mâinilor."
}
```

### B (effort low, 4000), run 2

```json
{
  "title": "Cremă de mâini cu gălbenele Natura Pură",
  "shortDescription": "Cremă pentru mâini cu gălbenele, destinată hidratării. Un produs din gama Natura Pură.",
  "longDescription": "<p>Crema pentru mâini cu gălbenele este destinată hidratării zilnice a mâinilor. Este un produs din gama Natura Pură, potrivit pentru cei care vor o cremă simplă pentru mâini.</p><p>Gălbenelele din formulă îi dau cremei numele și identitatea, iar utilizarea ei se adaptează rutinei tale de îngrijire.</p>",
  "bullets": [
    "Cremă pentru mâini cu gălbenele",
    "Destinată hidratării mâinilor",
    "Produs al mărcii Natura Pură"
  ],
  "metaDescription": "Cremă de mâini cu gălbenele de la Natura Pură, destinată hidratării mâinilor."
}
```


## Colivie pentru papagali

### B (effort low, 4000), run 1

```json
{
  "title": "Colivie pentru papagali Zoo Natura",
  "shortDescription": "Colivie pentru papagali de la Zoo Natura, cu bare groase. Un loc potrivit pentru animalul tău de companie.",
  "longDescription": "<p>Colivia pentru papagali de la Zoo Natura are bare groase, pe care păsările le pot strânge și pe care se pot sprijini.</p><p>Este o alegere pentru cei care au un papagal ca animal de companie și caută o colivie în care pasărea să aibă spațiu pentru a sta.</p>",
  "bullets": [
    "Bare groase, potrivite pentru papagali",
    "Destinată animalelor de companie",
    "Produs de la brandul Zoo Natura"
  ],
  "metaDescription": "Colivie pentru papagali Zoo Natura, cu bare groase, pentru animalul tău de companie."
}
```

### B (effort low, 4000), run 2

```json
{
  "title": "Colivie pentru papagali Zoo Natura",
  "shortDescription": "Colivia are bare groase, destinate papagalilor. Este pentru animalul tău de companie.",
  "longDescription": "<p>Colivia are bare groase, pensate pentru papagali. Este o opțiune pentru animalul tău de companie.</p><p>Produsul este de la brandul Zoo Natura. Din datele disponibile, accentul cade pe barele groase, care reprezintă principala caracteristică a coliviei.</p>",
  "bullets": [
    "Bare groase, destinate papagalilor",
    "Produs de la brandul Zoo Natura",
    "Pentru un papagal de companie"
  ],
  "metaDescription": "Colivie pentru papagali Zoo Natura, cu bare groase. Vezi descrierea și caracteristicile produsului."
}
```


## Cană ceramică cu capac din bambus

### B (effort low, 4000), run 1

```json
{
  "title": "Cană ceramică Nordic Home cu capac din bambus",
  "shortDescription": "Cană din ceramică cu capac din bambus, potrivită pentru bucătărie sau ca model de cadou. Are un design simplu, practic pentru zi de zi.",
  "longDescription": "<p>Cana ceramică cu capac din bambus de la Nordic Home îți oferă un loc practic pentru băutura preferată, acasă sau la birou. Corpul din ceramică și capacul din bambus formează un ansamblu sobru, care se potrivește ușor în bucătăria ta.</p><p>Capacul din bambus ajută la păstrarea băuturii calde, conform descrierii produsului. Cana poate fi spălată în mașina de spălat vase și poate fi folosită la microunde, ceea ce face utilizarea de zi cu zi mai simplă.</p><p>Datorită formei simple și a materialelor naturale, cana este și o idee de cadou pentru cei care apreciază obiectele utile și discrete. Ai astfel o piesă care se integrează ușor în rutina ta din bucătărie.</p>",
  "bullets": [
    "Capac din bambus care ajută la păstrarea băuturii calde",
    "Corp din ceramică",
    "Se poate spăla în mașina de spălat vase",
    "Poate fi folosită la microunde"
  ],
  "metaDescription": "Cană ceramică Nordic Home cu capac din bambus, practică pentru bucătărie. Se spală în mașina de spălat vase și se poate încălzi la microunde."
}
```

### B (effort low, 4000), run 2

```json
{
  "title": "Cană ceramică Nordic Home cu capac din bambus",
  "shortDescription": "Cană din ceramică cu capac din bambus, potrivită pentru băuturi calde în bucătărie sau ca un cadou practic.",
  "longDescription": "<p>Cana ceramică cu capac din bambus de la Nordic Home îți oferă un mod simplu de a savura ceaiul sau cafeaua acasă. Corpul din ceramică și capacul din bambus formează un ansamblu discret, care se potrivește ușor în bucătăria ta.</p><p>Capacul din bambus ajută la păstrarea băuturii calde, iar tu poți folosi cana atât pentru pauze scurte, cât și pentru momentele mai lungi de relaxare. Cana poate fi spălată în mașina de spălat vase și poate fi folosită la microunde, ceea ce o face practică pentru utilizarea zilnică.</p><p>Datorită aspectului sobru și a utilității, este și un cadou potrivit pentru cei care apreciază obiectele simple și funcționale din bucătărie.</p>",
  "bullets": [
    "Capac din bambus care ajută la păstrarea băuturii calde",
    "Corp din ceramică pentru uz zilnic",
    "Se poate spăla în mașina de spălat vase",
    "Poate fi folosită la microunde",
    "Potrivită ca cadou pentru bucătărie"
  ],
  "metaDescription": "Cană ceramică Nordic Home cu capac din bambus, pentru băuturi calde. Se spală în mașina de spălat vase și poate fi folosită la microunde."
}
```


## Before / after (v1 → v2)

Counts are outputs with the problem, of 2 runs per product, from reading the outputs (the automatic checks are a guide; see notes). v1: `prompt-v1.md`, `prompt-v1-holdout.md`. v2: this file and `prompt-v2-holdout.md` (final prompt). The first v2 draft is in `prompt-v2-round1.md`.

### Tuned products (C1 Cremă de mâini cu gălbenele, C2 Colivie pentru papagali, C3 Cană ceramică cu capac din bambus)

| # | Problem | C1 v1 → v2 | C2 v1 → v2 | C3 v1 → v2 | Status |
|---|---|---|---|---|---|
| 1 | Price / SKU in the text | 1 → 0 | 2 → 0 | 1 → 0 | fixed |
| 2 | Talk about the data / category as data | 2 → 1 | 2 → 1 | 2 → 1 | reduced: now "datele disponibile sunt limitate…", "conform descrierii produsului" |
| 3 | Shop voice / filler | 2 → 1 | 2 → 1 | 1 → 0 | reduced: "nu îți putem spune", a "Vezi descrierea…" meta |
| 4 | Invented usage / care instructions | 2 → 0 | 0 (2 mild) → 0 | 1 (1 mild) → 0 | instructions fixed; mild unsupported claims remain ("ansamblu sobru", "le pot strânge") |
| 5 | tu vs dumneavoastră | 0 → 0 | 1 → 0 | 0 → 0 | fixed (always "tu") |
| 6 | Category / separator in the title | 2 → 0 | 2 → 0 | 2 → 0 | fixed |
| 7 | Grammar slips | 2 → 0 | 0 → 1 | 0 → 2 | changed: articles fixed; "datorită formei … și a materialelor" (2), invented word "pensate" (1) |
| 8 | Bullets repeated as a list / features section | 2 → 0 | 2 → 0 | 2 → 0 | fixed; one bullet's wording reused in prose in 3/6 (few facts) |
| 9 | Product name in 4+ fields | 2 → 1 | 2 → 1 | 2 → 0 | reduced |

### Holdout (B Pat pentru câini rotund pufos, S Sare de baie cu eucalipt, F Hrană uscată pentru pisici junior; never used while tuning)

| # | Problem | B v1 → v2 | S v1 → v2 | F v1 → v2 | Status |
|---|---|---|---|---|---|
| 1 | Price / SKU in the text | 1 → 0 | 0 → 0 | 2 → 0 (v1: price in the title) | fixed |
| 2 | Talk about the data / category as data | 2 → 0 | 2 → 1 | 2 → 1 | reduced: "datele produsului sunt limitate", "conform caracteristicilor produsului" |
| 3 | Shop voice / filler | 1 → 0 | 2 → 1 | 2 → 0 | reduced: "nu putem detalia" (same sentence as row 2) |
| 4 | Invented usage / care instructions | 1 → 0 | 2 → 0 | 2 → 0 | instructions fixed; mild: "Folosește-o când…", "direct din bol" |
| 5 | tu vs dumneavoastră | 0 → 0 | 0 → 0 | 1 → 0 | fixed; the 2 v2 automatic flags ("proprietăți", "aflați") are false positives, fixed in the checker afterwards |
| 6 | Category / price / separator in the title | 0 → 0 | 2 → 0 | 2 → 0 | fixed |
| 7 | Grammar slips | 1 → 0 | 0 → 0 | 1 → 1 | invented word "pensată" (1) |
| 8 | Bullets repeated as a list / features section | 2 → 0 | 2 → 0 | 2 → 0 | fixed; "susține o digestie sănătoasă" reused in prose (2/2, a 3-fact product) |
| 9 | Product name in 4+ fields | 2 → 0 | 2 → 2 | 2 → 0 | reduced; the bath salt keeps the name in the short description |

### Tokens and time to first delta (means; Haiku 5.5, effort low, max_tokens 4000)

| Set | Input v1 → v2 | Output v1 → v2 | Runs with thinking v1 → v2 | TTFD median v1 → v2 | Cost per call v1 → v2 |
|---|---|---|---|---|---|
| Tuned (6 runs) | 1,360 → 2,442 | 650 → 672 (434 without the 2 thinking runs) | 0 → 2 (633, 1,059 tokens) | 1.05 s → 1.2 s (4.1 s and 6.6 s when thinking) | $0.00046 → $0.00058 |
| Holdout (6 runs) | 1,339 → 2,420 | 707 → 417 | 0 → 0 | 1.1 s → 1.15 s | $0.00049 → $0.00045 |

Cost at $0.10 / $0.50 per million input / output tokens. The longer system prompt adds ~1,080 input tokens per call; shorter outputs offset it.

Notes:
- With very little data (C1, C2, S) the model sometimes explains that data is missing, even though the prompt now forbids it in both rounds. Next step if it matters for the demo: a shorter length target when data is sparse, or a Phase 2 eval that scores it.
- Adaptive thinking switched on in 2 of 6 tuned runs (never on the holdout), adding 3–5 s before the first delta. Worth watching in the Phase 2 evals.
- The prompt examples avoid every measured and holdout product (`description.test.ts`).
