# Acceptance run: 50 products

- Date: 2026-12-02T14:00:26.222Z
- Model: claude-haiku-5-5
- Commit: `5588801-dirty`
- Settings: effort low, max_tokens 4000, text only, shop description language ro, sequential
- Command: `npm run ai:acceptance -- --yes`
- Price: $0.1 / $0.5 per MTok input / output (checked 2026-12-01)
- Path: `startDescriptionGeneration` (the service behind the stream route), quota limits raised for this process only; tokens, stop reason and error code from `generation_attempts`; checks from `description-checks.ts`.

## Outcome

| | Runs |
| --- | ---: |
| Succeeded | 50 |
| Failed | 0 |

### Stop reasons

| Stop reason | Runs |
| --- | ---: |
| end_turn | 50 |

## Tokens

| Tokens | Sum | Median | p95 |
| --- | ---: | ---: | ---: |
| Input | 122,054 | 2,455 | 2,489 |
| Output | 27,850 | 437 | 1,372 |
| Thinking (part of output) | 6,260 | 0 | 991 |

Medians and p95 are over every run (a failed run counts the tokens it used).

## Cost

- Total cost: $0.02613
- Per product: mean $0.00052, median $0.00046, p95 $0.00092

## Timing

| | Median | p95 |
| --- | ---: | ---: |
| Time to first delta | 1.3 s | 6.4 s |
| Total time | 3.2 s | 7.8 s |

Successful runs only. Measured in the script around the service: from the call to the first `delta` event and to `done` (including the database save).

## Adaptive thinking and retries

- Adaptive thinking switched on in 7 of 50 successful runs (thinking_tokens > 0).
  - Products: Pahare cu pereți dubli (1,196), Sare de baie cu eucalipt (744), Compostor rotativ (991), Gel de duș cu citrice (581), Semințe de flori pentru albine (866), Set cuțite cu suport magnetic (1,137), Cană ceramică cu capac din bambus (745)
  - Median time to first delta: 5.5 s with thinking, 1.2 s without
- Retried (api_calls > 1): 0

## Check flags

Outputs flagged per check (an output counts once per check, however many fields it flags). Heuristics: read the outputs before drawing conclusions.

| Check | Problem (task 6b) | Outputs | Products |
| --- | ---: | ---: | --- |
| bulletsRepeated | 8 | 26 | Vază din ceramică texturată, Sare de baie cu eucalipt, Leagăn de grădină cu baldachin, Suport laptop, Ulei de barbă cu cedru, Geacă impermeabilă cu glugă, Papuci de casă cu spumă cu memorie, Gel de duș cu citrice, Deodorant natural stick cu bicarbonat, Recompense pentru câini dentare, Zgardă reflectorizantă, Lumânare parfumată cu lavandă, Fular din cașmir, Litieră autocurățătoare, Ceainic din fontă, Semințe de roșii inimă de bou, Recompense pentru câini din carne de rață uscată, Coș de rufe din răchită, Lac de unghii mat, Balsam de păr cu keratină, Hrană uscată pentru pisici cu pui, Semințe de flori pentru albine, Cană ceramică cu model floral pictat manual, Apă micelară bifazică, Ghiveci cu autoirigare, Cană ceramică cu capac din bambus |
| nameRepeated | 9 | 8 | Cremă de mâini cu gălbenele, Lesă extensibilă, Sare de baie cu eucalipt, Geacă impermeabilă cu glugă, Cremă de ochi cu peptide, Lac de unghii mat, Apă micelară bifazică, Ghiveci cu autoirigare |
| addressForm | 5 | 6 | Pahare cu pereți dubli, Pantaloni chino, Papuci de casă cu spumă cu memorie, Mănuși tricotate touchscreen, Foarfecă de grădină bypass, Perie de îngrijire autocurățătoare |
| categoryInTitle | 6 | 6 | Compostor rotativ, Pantaloni chino, Recompense pentru câini dentare, Semințe de roșii inimă de bou, Recompense pentru câini din carne de rață uscată, Semințe de flori pentru albine |
| sourceMention | 2 | 2 | Deodorant natural stick cu bicarbonat, Zgardă reflectorizantă |

## Per product

| Product | Source chars | Status | Stop | Input | Output | Thinking | Calls | TTFD | Total | Cost | Flags |
| --- | ---: | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Cremă de mâini cu gălbenele | 0 | ok | end_turn | 2,381 | 442 | 0 | 1 | 1.2 s | 3.2 s | $0.00046 | nameRepeated |
| Lesă extensibilă | 0 | ok | end_turn | 2,371 | 417 | 0 | 1 | 0.8 s | 2.8 s | $0.00045 | nameRepeated |
| Vază din ceramică texturată | 0 | ok | end_turn | 2,372 | 360 | 0 | 1 | 0.8 s | 2.7 s | $0.00042 | bulletsRepeated |
| Pahare cu pereți dubli | 0 | ok | end_turn | 2,373 | 1,451 | 1,196 | 1 | 6.4 s | 7.1 s | $0.00096 | addressForm |
| Sare de baie cu eucalipt | 0 | ok | end_turn | 2,376 | 1,120 | 744 | 1 | 5.3 s | 7.0 s | $0.00080 | bulletsRepeated, nameRepeated |
| Organizator de sertar pentru condimente | 0 | ok | end_turn | 2,376 | 538 | 0 | 1 | 1.4 s | 4.1 s | $0.00051 | — |
| Compostor rotativ | 0 | ok | end_turn | 2,366 | 1,372 | 991 | 1 | 6.5 s | 8.2 s | $0.00092 | categoryInTitle |
| Leagăn de grădină cu baldachin | 0 | ok | end_turn | 2,379 | 411 | 0 | 1 | 0.8 s | 2.8 s | $0.00044 | bulletsRepeated |
| Pantaloni chino | 0 | ok | end_turn | 2,365 | 390 | 0 | 1 | 1.4 s | 3.6 s | $0.00043 | addressForm, categoryInTitle |
| Ham pentru câini pentru drumeții | 0 | ok | end_turn | 2,379 | 403 | 0 | 1 | 0.9 s | 2.7 s | $0.00044 | — |
| Suport laptop | 16 | ok | end_turn | 2,375 | 336 | 0 | 1 | 1.0 s | 2.4 s | $0.00041 | bulletsRepeated |
| Scrub de corp cu cafea | 92 | ok | end_turn | 2,429 | 541 | 0 | 1 | 0.7 s | 3.4 s | $0.00051 | — |
| Ulei de barbă cu cedru | 99 | ok | end_turn | 2,431 | 402 | 0 | 1 | 1.4 s | 3.2 s | $0.00044 | bulletsRepeated |
| Geacă impermeabilă cu glugă | 104 | ok | end_turn | 2,425 | 517 | 0 | 1 | 0.9 s | 3.4 s | $0.00050 | bulletsRepeated, nameRepeated |
| Îngrășământ pentru roșii | 117 | ok | end_turn | 2,435 | 437 | 0 | 1 | 1.0 s | 2.9 s | $0.00046 | — |
| Papuci de casă cu spumă cu memorie | 127 | ok | end_turn | 2,451 | 423 | 0 | 1 | 1.3 s | 3.4 s | $0.00046 | addressForm, bulletsRepeated |
| Gel de duș cu citrice | 129 | ok | end_turn | 2,441 | 935 | 581 | 1 | 4.4 s | 6.0 s | $0.00071 | bulletsRepeated |
| Deodorant natural stick cu bicarbonat | 131 | ok | end_turn | 2,459 | 417 | 0 | 1 | 0.8 s | 2.5 s | $0.00045 | sourceMention, bulletsRepeated |
| Mănuși tricotate touchscreen | 134 | ok | end_turn | 2,441 | 537 | 0 | 1 | 1.3 s | 4.1 s | $0.00051 | addressForm |
| Șosete termice | 137 | ok | end_turn | 2,434 | 328 | 0 | 1 | 1.3 s | 2.8 s | $0.00041 | — |
| Recompense pentru câini dentare | 138 | ok | end_turn | 2,437 | 387 | 0 | 1 | 1.3 s | 3.2 s | $0.00044 | categoryInTitle, bulletsRepeated |
| Stropitoare pentru interior cu gât lung | 141 | ok | end_turn | 2,434 | 435 | 0 | 1 | 1.5 s | 3.7 s | $0.00046 | — |
| Zgardă reflectorizantă | 143 | ok | end_turn | 2,436 | 396 | 0 | 1 | 0.8 s | 2.6 s | $0.00044 | sourceMention, bulletsRepeated |
| Lumânare parfumată cu lavandă | 144 | ok | end_turn | 2,460 | 388 | 0 | 1 | 1.6 s | 3.2 s | $0.00044 | bulletsRepeated |
| Set cuțite ceramice | 146 | ok | end_turn | 2,455 | 410 | 0 | 1 | 1.5 s | 3.5 s | $0.00045 | — |
| Fular din cașmir | 148 | ok | end_turn | 2,455 | 497 | 0 | 1 | 0.7 s | 3.0 s | $0.00049 | bulletsRepeated |
| Perie de îngrijire pentru năpârlire | 152 | ok | end_turn | 2,468 | 413 | 0 | 1 | 1.3 s | 3.5 s | $0.00045 | — |
| Litieră autocurățătoare | 155 | ok | end_turn | 2,453 | 436 | 0 | 1 | 1.4 s | 3.5 s | $0.00046 | bulletsRepeated |
| Ceainic din fontă | 158 | ok | end_turn | 2,461 | 353 | 0 | 1 | 0.7 s | 2.1 s | $0.00042 | bulletsRepeated |
| Foarfecă de grădină bypass | 159 | ok | end_turn | 2,458 | 521 | 0 | 1 | 0.8 s | 3.7 s | $0.00051 | addressForm |
| Semințe de roșii inimă de bou | 161 | ok | end_turn | 2,454 | 425 | 0 | 1 | 0.7 s | 2.9 s | $0.00046 | categoryInTitle, bulletsRepeated |
| Hrănitor pentru păsări din lemn tip căsuță | 163 | ok | end_turn | 2,465 | 496 | 0 | 1 | 0.7 s | 3.1 s | $0.00049 | — |
| Cremă de ochi cu peptide | 165 | ok | end_turn | 2,461 | 535 | 0 | 1 | 1.5 s | 4.5 s | $0.00051 | nameRepeated |
| Fular tricotat gros | 167 | ok | end_turn | 2,472 | 526 | 0 | 1 | 5.3 s | 7.9 s | $0.00051 | — |
| Săpun natural cu lapte de capră | 169 | ok | end_turn | 2,469 | 478 | 0 | 1 | 1.5 s | 3.6 s | $0.00049 | — |
| Cutie pentru pâine din metal retro | 174 | ok | end_turn | 2,466 | 535 | 0 | 1 | 0.7 s | 3.6 s | $0.00051 | — |
| Recompense pentru câini din carne de rață uscată | 176 | ok | end_turn | 2,457 | 397 | 0 | 1 | 1.5 s | 3.2 s | $0.00044 | categoryInTitle, bulletsRepeated |
| Hrană uscată pentru pisici junior | 178 | ok | end_turn | 2,457 | 443 | 0 | 1 | 1.3 s | 3.7 s | $0.00047 | — |
| Coș de rufe din răchită | 181 | ok | end_turn | 2,464 | 455 | 0 | 1 | 0.8 s | 3.0 s | $0.00047 | bulletsRepeated |
| Hrană umedă pentru pisici cu ton | 184 | ok | end_turn | 2,486 | 344 | 0 | 1 | 1.2 s | 2.6 s | $0.00042 | — |
| Lac de unghii mat | 187 | ok | end_turn | 2,460 | 342 | 0 | 1 | 1.5 s | 3.0 s | $0.00042 | bulletsRepeated, nameRepeated |
| Perie de îngrijire autocurățătoare | 189 | ok | end_turn | 2,488 | 395 | 0 | 1 | 0.9 s | 2.5 s | $0.00045 | addressForm |
| Balsam de păr cu keratină | 192 | ok | end_turn | 2,480 | 451 | 0 | 1 | 1.4 s | 3.6 s | $0.00047 | bulletsRepeated |
| Hrană uscată pentru pisici cu pui | 194 | ok | end_turn | 2,483 | 380 | 0 | 1 | 0.8 s | 2.5 s | $0.00044 | bulletsRepeated |
| Semințe de flori pentru albine | 196 | ok | end_turn | 2,473 | 1,236 | 866 | 1 | 5.5 s | 6.6 s | $0.00087 | categoryInTitle, bulletsRepeated |
| Cană ceramică cu model floral pictat manual | 205 | ok | end_turn | 2,494 | 521 | 0 | 1 | 1.4 s | 4.1 s | $0.00051 | bulletsRepeated |
| Set cuțite cu suport magnetic | 215 | ok | end_turn | 2,478 | 1,544 | 1,137 | 1 | 6.4 s | 7.8 s | $0.00102 | — |
| Apă micelară bifazică | 223 | ok | end_turn | 2,479 | 493 | 0 | 1 | 0.8 s | 3.1 s | $0.00049 | bulletsRepeated, nameRepeated |
| Ghiveci cu autoirigare | 229 | ok | end_turn | 2,489 | 546 | 0 | 1 | 0.7 s | 3.1 s | $0.00052 | bulletsRepeated, nameRepeated |
| Cană ceramică cu capac din bambus | 243 | ok | end_turn | 2,503 | 1,295 | 745 | 1 | 5.2 s | 7.5 s | $0.00090 | bulletsRepeated |
