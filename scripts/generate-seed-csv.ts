import { writeFileSync } from "node:fs";
import { join } from "node:path";

// Generates scripts/data/seed-products.csv: 200 mock products of a small
// Romanian shop in Shopify CSV format (docs/PRD.md §10). Deterministic (fixed
// seed, hand-written templates), so the committed CSV can be checked against
// this script in src/server/services/importers/seed-products.test.ts.
//
// 5 categories × 20 base products × 2 qualifiers. A qualifier makes a different
// product (flavour, material, type, feature), never a size or colour: those are
// variants. Each qualifier brings its own fact, so the two descriptions differ.
//
// Regenerate from the repo root: npx tsx scripts/generate-seed-csv.ts

const SEED = 20261029;
const VARIANT_PRODUCTS = 30;
const EXTRA_IMAGE_PRODUCTS = 20;
// Per 200 products: 40% supplier English, 30% poor Romanian, 20% empty, 10% good Romanian.
const DESCRIPTION_MIX = { english: 80, poorRomanian: 60, empty: 40, goodRomanian: 20 };

const COLUMNS = [
  "Handle",
  "Title",
  "Body (HTML)",
  "Vendor",
  "Type",
  "Tags",
  "Published",
  "Option1 Name",
  "Option1 Value",
  "Variant SKU",
  "Variant Price",
  "Variant Inventory Qty",
  "Image Src",
  "Image Position",
] as const;

type Row = Partial<Record<(typeof COLUMNS)[number], string>>;
type DescriptionKind = keyof typeof DESCRIPTION_MIX;

// [Romanian qualifier, English qualifier, Romanian fact, English fact]
type Qualifier = [string, string, string, string];

type Option = { name: string; values: string[] };

type Base = {
  title: string;
  en: string;
  type: string;
  tags: string[];
  price: [number, number];
  // Facts shared by both products of the base: [Romanian, English].
  facts: [[string, string], [string, string]];
  quals: [Qualifier, Qualifier];
  option?: Option;
};

type Category = {
  skuPrefix: string;
  vendors: string[];
  useEn: string;
  useRo: string;
  bases: Base[];
};

const SIZES: Option = { name: "Mărime", values: ["S", "M", "L", "XL"] };

function base(
  title: string,
  en: string,
  type: string,
  tags: string[],
  price: [number, number],
  facts: Base["facts"],
  quals: Base["quals"],
  option?: Option,
): Base {
  return { title, en, type, tags, price, facts, quals, option };
}

const CATEGORIES: Category[] = [
  {
    skuPrefix: "CAS",
    vendors: ["Casa Verde", "Lut & Foc", "KitchenPro", "Nordic Home"],
    useEn: "your kitchen and home",
    useRo: "bucătăria și casa ta",
    bases: [
      base("Cană ceramică", "ceramic mug", "Căni", ["ceramică", "bucătărie", "cadou"], [29, 69],
        [["Se poate spăla în mașina de spălat vase", "Dishwasher safe"], ["Poate fi folosită la microunde", "Microwave safe"]],
        [
          ["cu capac din bambus", "with bamboo lid", "Capac din bambus care păstrează băutura caldă", "Bamboo lid keeps drinks warm"],
          ["cu model floral pictat manual", "hand-painted floral", "Model pictat manual, fiecare cană este unică", "Hand-painted design, each mug is unique"],
        ],
        { name: "Culoare", values: ["Alb", "Negru", "Verde salvie", "Albastru"] }),
      base("Tigaie", "frying pan", "Vase de gătit", ["gătit", "bucătărie"], [89, 249],
        [["Compatibilă cu toate plitele, inclusiv inducție", "Suitable for all hobs including induction"], ["Poate intra în cuptor până la 200°C", "Oven safe up to 200°C"]],
        [
          ["cu strat ceramic", "ceramic coated", "Strat ceramic fără PTFE", "PTFE-free ceramic coating"],
          ["din fontă", "cast iron", "Fontă pretratată care distribuie căldura uniform", "Pre-seasoned cast iron for even heat"],
        ],
        { name: "Diametru", values: ["20 cm", "24 cm", "28 cm"] }),
      base("Set cuțite", "knife set", "Ustensile", ["cuțite", "bucătărie"], [79, 399],
        [["Mânere ergonomice", "Ergonomic handles"], ["Se recomandă spălarea de mână", "Hand wash recommended"]],
        [
          ["cu suport magnetic", "with magnetic block", "Suport magnetic din lemn de nuc", "Walnut magnetic block"],
          ["ceramice", "ceramic", "Lame ceramice care nu ruginesc", "Rust-proof ceramic blades"],
        ]),
      base("Tocător", "cutting board", "Ustensile", ["lemn", "bucătărie"], [39, 149],
        [["Nu tocește lamele cuțitelor", "Gentle on knife edges"], ["Se curăță ușor", "Easy to clean"]],
        [
          ["din lemn de fag", "beech wood", "Lemn de fag tratat cu ulei alimentar", "Beech wood finished with food-safe oil"],
          ["din bambus cu canal", "bamboo with juice groove", "Canal pe margine pentru zeama din fructe și carne", "Juice groove around the edge"],
        ]),
      base("Lumânare parfumată", "scented candle", "Decorațiuni", ["lumânări", "decor", "cadou"], [35, 89],
        [["Ceară de soia", "Soy wax"], ["Arde până la 40 de ore", "Burns up to 40 hours"]],
        [
          ["cu lavandă", "lavender", "Parfum de lavandă cu efect relaxant", "Calming lavender scent"],
          ["cu scorțișoară și portocală", "cinnamon and orange", "Parfum cald de scorțișoară și portocală", "Warm cinnamon and orange scent"],
        ]),
      base("Pătură decorativă", "throw blanket", "Textile casă", ["textile", "living", "cadou"], [99, 299],
        [["Dimensiune 130 x 170 cm", "Size 130 x 170 cm"], ["Se spală la mașină la 30°C", "Machine washable at 30°C"]],
        [
          ["tricotată", "chunky knit", "Tricotaj gros, foarte călduros", "Chunky knit, very warm"],
          ["din fleece", "fleece", "Fleece moale care se usucă repede", "Soft fleece that dries quickly"],
        ],
        { name: "Culoare", values: ["Gri", "Bej", "Verde", "Bleumarin"] }),
      base("Recipient ermetic", "airtight food container", "Depozitare", ["depozitare", "bucătărie"], [25, 129],
        [["Fără BPA", "BPA free"], ["Garnitură din silicon", "Silicone seal"]],
        [
          ["din sticlă", "glass", "Sticlă borosilicată care poate intra la cuptor", "Oven-safe borosilicate glass"],
          ["pentru cereale cu dozator", "cereal dispenser", "Dozator care eliberează porții egale", "Dispenser releases even portions"],
        ],
        { name: "Capacitate", values: ["0,5 L", "1 L", "1,5 L"] }),
      base("Cutie pentru pâine", "bread box", "Depozitare", ["depozitare", "bucătărie"], [69, 189],
        [["Păstrează pâinea proaspătă mai mult timp", "Keeps bread fresh longer"], ["Orificii de ventilație", "Ventilation holes"]],
        [
          ["din bambus cu capac tocător", "bamboo with cutting board lid", "Capacul se folosește și ca tocător", "Lid doubles as a cutting board"],
          ["din metal retro", "retro metal", "Design retro din metal emailat", "Retro enamelled metal design"],
        ]),
      base("Râșniță de cafea", "coffee grinder", "Cafea și ceai", ["cafea", "bucătărie"], [79, 299],
        [["Fineța măcinării este reglabilă", "Adjustable grind size"], ["Se curăță ușor", "Easy to clean"]],
        [
          ["manuală cu mecanism ceramic", "manual with ceramic burr", "Mecanism de măcinare ceramic", "Ceramic burr mechanism"],
          ["electrică", "electric", "Motor de 150 W care macină în câteva secunde", "150 W motor grinds in seconds"],
        ]),
      base("Ceainic", "teapot", "Cafea și ceai", ["ceai", "bucătărie"], [59, 179],
        [["Capacitate 1 L", "Capacity 1 L"], ["Mâner comod", "Comfortable handle"]],
        [
          ["din fontă", "cast iron", "Fontă emailată la interior", "Enamelled cast iron interior"],
          ["din sticlă cu infuzor", "glass with infuser", "Infuzor detașabil din inox", "Removable stainless steel infuser"],
        ]),
      base("Set farfurii", "dinner plate set", "Veselă", ["veselă", "bucătărie"], [99, 299],
        [["Set de 6 bucăți", "Set of 6"], ["Se pot spăla în mașina de spălat vase", "Dishwasher safe"]],
        [
          ["din porțelan", "porcelain", "Porțelan rezistent la ciobire", "Chip-resistant porcelain"],
          ["din gresie cu margine glazurată", "stoneware with glazed rim", "Margine glazurată manual", "Hand-glazed rim"],
        ]),
      base("Pahare", "drinking glasses", "Veselă", ["pahare", "bucătărie"], [39, 129],
        [["Set de 4 bucăți", "Set of 4"], ["Se pot spăla în mașina de spălat vase", "Dishwasher safe"]],
        [
          ["din sticlă reciclată", "recycled glass", "Sticlă 100% reciclată", "100% recycled glass"],
          ["cu pereți dubli", "double-walled", "Pereții dubli păstrează temperatura băuturii", "Double walls keep drinks hot or cold"],
        ]),
      base("Prosop de bucătărie", "kitchen towel", "Textile casă", ["textile", "bucătărie"], [19, 59],
        [["Set de 2 bucăți", "Set of 2"], ["Dimensiune 50 x 70 cm", "Size 50 x 70 cm"]],
        [
          ["din in", "linen", "In natural care absoarbe rapid", "Natural linen, fast absorbing"],
          ["din bumbac waffle", "waffle cotton", "Țesătură waffle din bumbac", "Waffle-weave cotton"],
        ]),
      base("Organizator de sertar", "drawer organizer", "Depozitare", ["organizare", "bucătărie"], [29, 99],
        [["Se montează ușor", "Easy to install"], ["Se șterge cu o lavetă umedă", "Wipe clean"]],
        [
          ["din bambus extensibil", "expandable bamboo", "Se extinde pentru sertare de 33–53 cm", "Expands to fit 33–53 cm drawers"],
          ["pentru condimente", "spice drawer insert", "Trei trepte înclinate pentru borcănele", "Three angled tiers for spice jars"],
        ]),
      base("Covoraș de baie", "bath mat", "Baie", ["baie", "textile"], [39, 119],
        [["Bază antiderapantă", "Non-slip base"], ["Dimensiune 40 x 60 cm", "Size 40 x 60 cm"]],
        [
          ["din spumă cu memorie", "memory foam", "Spumă cu memorie, moale sub picior", "Soft memory foam underfoot"],
          ["din diatomit", "diatomite stone", "Piatră de diatomit care se usucă în câteva minute", "Diatomite stone dries in minutes"],
        ]),
      base("Dozator de săpun", "soap dispenser", "Baie", ["baie"], [29, 99],
        [["Capacitate 300 ml", "Capacity 300 ml"], ["Reîncărcabil", "Refillable"]],
        [
          ["automat cu senzor", "automatic sensor", "Senzor infraroșu, fără atingere", "Touch-free infrared sensor"],
          ["din ceramică", "ceramic", "Ceramică mată cu pompă din inox", "Matte ceramic with stainless steel pump"],
        ]),
      base("Coș de rufe", "laundry basket", "Depozitare", ["baie", "depozitare"], [49, 169],
        [["Sac interior detașabil", "Removable liner"], ["Mânere pentru transport", "Carry handles"]],
        [
          ["din răchită", "wicker", "Împletit manual din răchită", "Hand-woven wicker"],
          ["pliabil cu două compartimente", "foldable with two compartments", "Două compartimente pentru sortarea rufelor", "Two compartments to sort laundry"],
        ]),
      base("Ramă foto", "photo frame", "Decorațiuni", ["decor", "cadou"], [25, 89],
        [["Geam de protecție", "Glass front"], ["Se agață pe perete sau se așază pe masă", "Wall or table display"]],
        [
          ["din lemn de stejar", "oak wood", "Lemn de stejar masiv", "Solid oak"],
          ["multiplă pentru colaj", "multi-photo collage", "Spațiu pentru 6 fotografii", "Holds 6 photos"],
        ]),
      base("Vază", "vase", "Decorațiuni", ["decor", "flori"], [39, 149],
        [["Înălțime 25 cm", "Height 25 cm"], ["Etanșă", "Watertight"]],
        [
          ["din ceramică texturată", "textured ceramic", "Suprafață texturată lucrată manual", "Hand-textured surface"],
          ["din sticlă suflată", "hand-blown glass", "Sticlă suflată manual", "Hand-blown glass"],
        ]),
      base("Ceas de perete", "wall clock", "Decorațiuni", ["decor"], [59, 199],
        [["Diametru 30 cm", "Diameter 30 cm"], ["Funcționează cu o baterie AA", "Runs on 1 AA battery"]],
        [
          ["silențios", "silent", "Mecanism silențios, fără ticăit", "Silent non-ticking movement"],
          ["din lemn cu cifre romane", "wooden with Roman numerals", "Cadran din lemn cu cifre romane", "Wooden dial with Roman numerals"],
        ]),
    ],
  },
  {
    skuPrefix: "IMB",
    vendors: ["Atelier Nord", "Urban Fir", "Moda Carpați", "BasicWear"],
    useEn: "everyday wear and casual outings",
    useRo: "purtarea de zi cu zi",
    bases: [
      base("Tricou", "T-shirt", "Tricouri", ["bumbac", "vară", "unisex"], [49, 99],
        [["Croială regular", "Regular fit"], ["Guler rotund reiat", "Ribbed crew neck"]],
        [
          ["din bumbac organic", "organic cotton", "Bumbac organic certificat GOTS", "GOTS-certified organic cotton"],
          ["cu logo brodat", "with embroidered logo", "Logo brodat pe piept", "Embroidered chest logo"],
        ],
        SIZES),
      base("Hanorac", "hoodie", "Hanorace", ["toamnă", "unisex", "casual"], [129, 229],
        [["Interior pufos", "Brushed fleece inside"], ["Amestec de bumbac", "Cotton blend"]],
        [
          ["cu glugă și buzunar cangur", "pullover with kangaroo pocket", "Buzunar mare tip cangur", "Large kangaroo pocket"],
          ["cu fermoar", "zip-up", "Fermoar metalic pe toată lungimea", "Full-length metal zip"],
        ],
        SIZES),
      base("Rochie", "dress", "Rochii", ["damă"], [119, 259],
        [["Lungime midi", "Midi length"], ["Căptușită", "Lined"]],
        [
          ["de vară din in", "linen summer", "In ușor și respirabil", "Light breathable linen"],
          ["tricotată de seară", "knitted evening", "Tricot fin care nu se șifonează", "Fine knit that doesn't crease"],
        ],
        SIZES),
      base("Blugi", "jeans", "Pantaloni", ["denim", "casual"], [149, 289],
        [["Cinci buzunare", "Five pockets"], ["Închidere cu nasture și fermoar", "Button and zip fly"]],
        [
          ["slim fit", "slim fit", "Croială slim din denim elastic", "Slim cut in stretch denim"],
          ["mom fit cu talie înaltă", "high-waisted mom fit", "Talie înaltă, croială lejeră", "High waist, relaxed fit"],
        ],
        { name: "Mărime", values: ["28", "30", "32", "34"] }),
      base("Pulover", "sweater", "Pulovere", ["iarnă", "tricotaje"], [139, 329],
        [["Manșete reiate", "Ribbed cuffs"], ["Se spală doar de mână", "Hand wash only"]],
        [
          ["din lână merinos", "merino wool", "Lână merinos fină care nu înțeapă", "Fine merino that doesn't itch"],
          ["cu model norvegian", "Nordic pattern", "Model jacquard norvegian", "Nordic jacquard pattern"],
        ],
        SIZES),
      base("Șosete", "socks", "Accesorii", ["șosete", "accesorii"], [19, 59],
        [["Set de 3 perechi", "Set of 3 pairs"], ["Călcâi și vârf întărite", "Reinforced heel and toe"]],
        [
          ["din bambus", "bamboo", "Fibră de bambus antibacteriană", "Antibacterial bamboo fibre"],
          ["termice", "thermal", "Interior plușat pentru zilele reci", "Plush lining for cold days"],
        ],
        { name: "Mărime", values: ["36-38", "39-41", "42-44"] }),
      base("Fular", "scarf", "Accesorii", ["iarnă", "accesorii", "cadou"], [45, 179],
        [["Lungime 180 cm", "Length 180 cm"], ["Design unisex", "Unisex design"]],
        [
          ["din cașmir", "cashmere", "Cașmir 100%", "100% cashmere"],
          ["tricotat gros", "chunky knit", "Tricot gros lucrat manual", "Hand-knitted chunky knit"],
        ]),
      base("Geacă", "jacket", "Geci", ["outdoor"], [199, 449],
        [["Două buzunare cu fermoar", "Two zip pockets"], ["Se pliază compact", "Packs small"]],
        [
          ["impermeabilă cu glugă", "waterproof hooded", "Membrană impermeabilă și cusături sigilate", "Waterproof membrane, taped seams"],
          ["matlasată", "quilted", "Umplutură ușoară care păstrează căldura", "Light padding keeps you warm"],
        ],
        SIZES),
      base("Cămașă", "shirt", "Cămăși", ["casual", "birou"], [119, 249],
        [["Croială regular", "Regular fit"], ["Mâneci lungi", "Long sleeves"]],
        [
          ["din in", "linen", "In spălat cu aspect natural", "Washed linen, relaxed look"],
          ["Oxford", "Oxford cotton", "Bumbac Oxford cu guler cu nasturi", "Oxford cotton with button-down collar"],
        ],
        SIZES),
      base("Pantaloni", "trousers", "Pantaloni", ["casual"], [129, 249],
        [["Găici pentru curea", "Belt loops"], ["Se spală la mașină", "Machine washable"]],
        [
          ["chino", "chino", "Bumbac twill cu elastan", "Cotton twill with stretch"],
          ["cargo", "cargo", "Șase buzunare, inclusiv laterale", "Six pockets including side pockets"],
        ],
        SIZES),
      base("Fustă", "skirt", "Fuste", ["damă"], [89, 189],
        [["Talie comodă", "Comfortable waist"], ["Lungime midi", "Midi length"]],
        [
          ["plisată", "pleated", "Pliuri fixe care își păstrează forma", "Permanent pleats hold their shape"],
          ["din denim cu nasturi", "button-front denim", "Nasturi metalici pe față", "Metal buttons down the front"],
        ],
        SIZES),
      base("Pijama", "pyjamas", "Lenjerie și pijamale", ["casă", "confort"], [99, 199],
        [["Bluză și pantaloni", "Top and trousers"], ["Talie cu elastic", "Elastic waistband"]],
        [
          ["din bumbac flanelat", "flannel cotton", "Flanel moale pentru iarnă", "Soft flannel for winter"],
          ["din satin", "satin", "Satin fin și răcoros", "Smooth cool satin"],
        ],
        SIZES),
      base("Căciulă", "beanie", "Accesorii", ["iarnă", "accesorii"], [39, 99],
        [["Mărime universală", "One size"], ["Tricot reiat", "Ribbed knit"]],
        [
          ["din lână cu pompon", "wool with pom-pom", "Pompon detașabil din blană ecologică", "Detachable faux fur pom-pom"],
          ["cu căptușeală polar", "fleece lined", "Căptușeală polar pentru frig intens", "Fleece lining for extreme cold"],
        ]),
      base("Mănuși", "gloves", "Accesorii", ["iarnă", "accesorii"], [39, 149],
        [["Călduroase", "Warm"], ["Manșetă elastică", "Elastic cuff"]],
        [
          ["din piele", "leather", "Piele naturală, căptușite", "Lined genuine leather"],
          ["tricotate touchscreen", "knitted touchscreen", "Vârfuri compatibile cu ecranele tactile", "Touchscreen-compatible fingertips"],
        ],
        { name: "Mărime", values: ["S", "M", "L"] }),
      base("Curea", "belt", "Accesorii", ["accesorii"], [59, 149],
        [["Lățime 3,5 cm", "Width 3.5 cm"], ["Reglabilă", "Adjustable"]],
        [
          ["din piele", "leather", "Piele naturală cu cataramă metalică", "Genuine leather with metal buckle"],
          ["din pânză împletită", "woven canvas", "Pânză elastică împletită", "Stretch woven canvas"],
        ],
        { name: "Lungime", values: ["90 cm", "100 cm", "110 cm"] }),
      base("Vestă", "vest", "Geci", ["outdoor", "toamnă"], [149, 299],
        [["Buzunare cu fermoar", "Zip pockets"], ["Guler ridicat", "Stand collar"]],
        [
          ["din puf", "down", "Umplutură de puf foarte ușoară", "Very light down filling"],
          ["din fleece", "fleece", "Fleece călduros care se usucă repede", "Warm quick-drying fleece"],
        ],
        SIZES),
      base("Pantofi sport", "sneakers", "Încălțăminte", ["încălțăminte", "sport"], [199, 399],
        [["Branț detașabil", "Removable insole"], ["Talpă din cauciuc", "Rubber outsole"]],
        [
          ["din piele", "leather", "Fețe din piele naturală", "Genuine leather uppers"],
          ["de alergare", "running", "Talpă cu amortizare pentru alergare", "Cushioned running sole"],
        ],
        { name: "Mărime", values: ["38", "40", "42", "44"] }),
      base("Papuci de casă", "slippers", "Încălțăminte", ["casă", "confort"], [49, 119],
        [["Talpă antiderapantă", "Non-slip sole"], ["Se pot spăla", "Washable"]],
        [
          ["din lână", "felted wool", "Lână presată călduroasă", "Warm felted wool"],
          ["cu spumă cu memorie", "memory foam", "Branț din spumă cu memorie", "Memory foam insole"],
        ]),
      base("Rucsac", "backpack", "Genți", ["genți", "accesorii"], [129, 299],
        [["Bretele reglabile", "Adjustable straps"], ["Mai multe buzunare", "Multiple pockets"]],
        [
          ["pentru laptop", "laptop", "Compartiment căptușit pentru laptop de 15,6\"", "Padded 15.6\" laptop sleeve"],
          ["din pânză cerată", "waxed canvas", "Pânză cerată rezistentă la apă", "Water-resistant waxed canvas"],
        ]),
      base("Costum de baie", "swimsuit", "Costume de baie", ["vară", "plajă"], [99, 219],
        [["Se usucă rapid", "Quick drying"], ["Protecție UV 50+", "UV 50+ protection"]],
        [
          ["întreg", "one-piece", "Model întreg cu spatele decupat", "One-piece with open back"],
          ["sport", "sport", "Material rezistent la clor", "Chlorine-resistant fabric"],
        ],
        SIZES),
    ],
  },
  {
    skuPrefix: "COS",
    vendors: ["Natura Pură", "Bio Carpatica", "GlowLab", "Săpun & Co"],
    useEn: "your daily skincare routine",
    useRo: "rutina zilnică de îngrijire",
    bases: [
      base("Cremă hidratantă", "moisturizing cream", "Îngrijirea feței", ["față", "hidratare"], [39, 129],
        [["Borcan de 50 ml", "50 ml jar"], ["Testată dermatologic", "Dermatologically tested"]],
        [
          ["cu acid hialuronic", "with hyaluronic acid", "Acid hialuronic pentru hidratare intensă", "Hyaluronic acid for deep hydration"],
          ["de noapte cu retinol", "night cream with retinol", "Retinol care reînnoiește pielea peste noapte", "Retinol renews skin overnight"],
        ]),
      base("Săpun natural", "natural soap bar", "Săpunuri", ["săpun", "natural", "handmade"], [15, 35],
        [["Calup de 100 g", "100 g bar"], ["Făcut prin procedeu la rece", "Cold process"]],
        [
          ["cu cărbune activ", "activated charcoal", "Cărbune activ care curăță porii", "Activated charcoal cleans pores"],
          ["cu lapte de capră", "goat milk", "Lapte de capră pentru piele sensibilă", "Goat milk for sensitive skin"],
        ]),
      base("Șampon", "shampoo", "Îngrijirea părului", ["păr", "șampon"], [25, 79],
        [["Potrivit pentru utilizare zilnică", "Suitable for daily use"], ["Vegan", "Vegan"]],
        [
          ["fără sulfați", "sulfate free", "Formulă fără sulfați, blândă cu scalpul", "Sulfate free, gentle on the scalp"],
          ["anti-mătreață cu urzică", "anti-dandruff with nettle", "Extract de urzică împotriva mătreții", "Nettle extract fights dandruff"],
        ],
        { name: "Volum", values: ["250 ml", "500 ml", "1 L"] }),
      base("Ulei de corp", "body oil", "Îngrijirea corpului", ["corp", "uleiuri"], [39, 99],
        [["Flacon de 100 ml cu pompă", "100 ml pump bottle"], ["Se absoarbe rapid", "Absorbs quickly"]],
        [
          ["de argan", "argan", "Ulei de argan presat la rece", "Cold-pressed argan oil"],
          ["relaxant cu lavandă", "relaxing lavender", "Ulei esențial de lavandă, potrivit pentru masaj", "Lavender essential oil, great for massage"],
        ]),
      base("Balsam de buze", "lip balm", "Îngrijirea buzelor", ["buze", "natural"], [12, 29],
        [["Stick de 4,5 g", "4.5 g stick"], ["Ingrediente naturale", "Natural ingredients"]],
        [
          ["cu ceară de albine", "beeswax", "Ceară de albine de la apicultori locali", "Beeswax from local beekeepers"],
          ["nuanțator", "tinted", "Pigment discret de culoare", "Sheer tint of colour"],
        ]),
      base("Ser facial", "face serum", "Îngrijirea feței", ["față", "ser"], [59, 159],
        [["Flacon de 30 ml cu pipetă", "30 ml dropper bottle"], ["Pentru toate tipurile de ten", "For all skin types"]],
        [
          ["cu vitamina C", "vitamin C", "Vitamina C pentru un ten luminos", "Vitamin C for a brighter complexion"],
          ["cu niacinamidă", "niacinamide", "Niacinamidă 10% pentru pori dilatați", "10% niacinamide for enlarged pores"],
        ]),
      base("Gel de duș", "shower gel", "Îngrijirea corpului", ["corp", "duș"], [19, 49],
        [["pH echilibrat", "pH balanced"], ["Formulă biodegradabilă", "Biodegradable formula"]],
        [
          ["cu citrice", "citrus", "Parfum energizant de citrice", "Energising citrus scent"],
          ["pentru piele sensibilă", "for sensitive skin", "Fără parfum, potrivit pentru piele sensibilă", "Fragrance-free formula for sensitive skin"],
        ],
        { name: "Volum", values: ["250 ml", "500 ml", "1 L"] }),
      base("Cremă de mâini", "hand cream", "Îngrijirea corpului", ["mâini", "hidratare"], [15, 45],
        [["Tub de 75 ml", "75 ml tube"], ["Nu lasă urme grase", "Non-greasy"]],
        [
          ["cu uree", "urea", "Uree 10% pentru pielea foarte uscată", "10% urea for very dry skin"],
          ["cu gălbenele", "calendula", "Extract de gălbenele care calmează pielea", "Calendula extract soothes skin"],
        ]),
      base("Deodorant natural", "natural deodorant", "Îngrijirea corpului", ["corp", "natural"], [29, 59],
        [["Protecție 24 de ore", "24-hour protection"], ["Vegan", "Vegan"]],
        [
          ["stick cu bicarbonat", "stick with baking soda", "Bicarbonat care neutralizează mirosul", "Baking soda neutralises odour"],
          ["roll-on fără aluminiu", "aluminium-free roll-on", "Fără săruri de aluminiu", "No aluminium salts"],
        ]),
      base("Mască facială", "face mask", "Îngrijirea feței", ["față", "mască"], [25, 79],
        [["Tub de 75 ml", "75 ml tube"], ["Se folosește de 2–3 ori pe săptămână", "Use 2–3 times a week"]],
        [
          ["cu argilă", "clay", "Argilă care absoarbe excesul de sebum", "Clay absorbs excess oil"],
          ["de noapte hidratantă", "overnight hydrating", "Se lasă peste noapte, nu se clătește", "Leave on overnight, no rinsing"],
        ]),
      base("Apă micelară", "micellar water", "Îngrijirea feței", ["față", "demachiere"], [25, 59],
        [["Îndepărtează machiajul", "Removes make-up"], ["Nu necesită clătire", "No rinsing needed"]],
        [
          ["cu extract de trandafir", "rose extract", "Extract de trandafir care tonifiază", "Toning rose extract"],
          ["bifazică", "bi-phase", "Formulă bifazică pentru machiaj rezistent la apă", "Bi-phase formula for waterproof make-up"],
        ],
        { name: "Volum", values: ["200 ml", "400 ml"] }),
      base("Scrub de corp", "body scrub", "Îngrijirea corpului", ["corp", "exfoliere"], [35, 79],
        [["Borcan de 200 g", "200 g jar"], ["Se aplică pe pielea umedă", "Use on damp skin"]],
        [
          ["cu zahăr și cocos", "sugar and coconut", "Zahăr fin și ulei de cocos", "Fine sugar and coconut oil"],
          ["cu cafea", "coffee", "Cafea măcinată care tonifiază pielea", "Ground coffee tones the skin"],
        ]),
      base("Balsam de păr", "conditioner", "Îngrijirea părului", ["păr"], [29, 79],
        [["Descurcă ușor părul", "Easy detangling"], ["Fără siliconi", "Silicone free"]],
        [
          ["pentru bucle", "for curly hair", "Definește buclele fără să le îngreuneze", "Defines curls without weighing them down"],
          ["cu keratină", "with keratin", "Keratină pentru părul deteriorat", "Keratin for damaged hair"],
        ],
        { name: "Volum", values: ["250 ml", "500 ml"] }),
      base("Cremă de protecție solară", "sunscreen", "Protecție solară", ["vară", "protecție solară"], [49, 119],
        [["Rezistentă la apă", "Water resistant"], ["Protecție UVA și UVB", "UVA and UVB protection"]],
        [
          ["SPF 50 pentru față", "SPF 50 face", "Textură fluidă pentru față", "Light fluid texture for the face"],
          ["pentru copii", "kids", "Filtre minerale pentru pielea copiilor", "Mineral filters for children's skin"],
        ]),
      base("Ulei de barbă", "beard oil", "Bărbați", ["bărbați", "barbă"], [39, 89],
        [["Flacon de 30 ml cu pipetă", "30 ml dropper bottle"], ["Înmoaie barba", "Softens the beard"]],
        [
          ["cu cedru", "cedarwood", "Note lemnoase de cedru", "Woody cedarwood notes"],
          ["fără parfum", "unscented", "Fără parfum, pentru piele sensibilă", "Unscented for sensitive skin"],
        ]),
      base("Cremă de ochi", "eye cream", "Îngrijirea feței", ["față", "ochi"], [49, 139],
        [["Tub de 15 ml", "15 ml tube"], ["Testată oftalmologic", "Ophthalmologically tested"]],
        [
          ["cu cafeină", "caffeine", "Cafeină care reduce umflăturile", "Caffeine reduces puffiness"],
          ["cu peptide", "peptide", "Peptide pentru liniile fine", "Peptides for fine lines"],
        ]),
      base("Sare de baie", "bath salt", "Baie și relaxare", ["baie", "relaxare"], [25, 59],
        [["Pungă de 500 g", "500 g bag"], ["Efect relaxant", "Relaxing"]],
        [
          ["cu eucalipt", "eucalyptus", "Ulei de eucalipt care eliberează căile respiratorii", "Eucalyptus oil clears the airways"],
          ["de Himalaya cu petale de trandafir", "Himalayan with rose petals", "Sare de Himalaya amestecată cu petale de trandafir", "Himalayan salt mixed with rose petals"],
        ]),
      base("Lac de unghii", "nail polish", "Manichiură", ["unghii", "machiaj"], [19, 45],
        [["Flacon de 10 ml", "10 ml bottle"], ["Se usucă rapid", "Quick drying"]],
        [
          ["cu efect de gel", "gel effect", "Efect de gel fără lampă UV", "Gel effect without a UV lamp"],
          ["mat", "matte", "Finisaj mat catifelat", "Velvety matte finish"],
        ],
        { name: "Nuanță", values: ["Roșu", "Nude", "Bordo", "Roz"] }),
      base("Set pensule de machiaj", "make-up brush set", "Machiaj", ["machiaj", "accesorii"], [49, 149],
        [["Opt pensule", "Eight brushes"], ["Se curăță ușor", "Easy to clean"]],
        [
          ["din fibre sintetice vegane", "vegan synthetic", "Fibre sintetice moi, vegane", "Soft vegan synthetic bristles"],
          ["de călătorie cu etui", "travel set with case", "Etui compact pentru călătorii", "Compact travel case"],
        ]),
      base("Spumă de ras", "shaving foam", "Bărbați", ["bărbați", "ras"], [19, 45],
        [["Tub de 200 ml", "200 ml can"], ["Spumă bogată", "Rich lather"]],
        [
          ["cu aloe vera", "aloe vera", "Aloe vera care calmează pielea", "Aloe vera soothes the skin"],
          ["fără alcool", "alcohol free", "Fără alcool, potrivită pentru piele sensibilă", "Alcohol free for sensitive skin"],
        ]),
    ],
  },
  {
    skuPrefix: "GRD",
    vendors: ["Grădina Mea", "GreenLine", "Agro Verde", "Terra Garden"],
    useEn: "your garden, balcony and terrace",
    useRo: "grădină, balcon și terasă",
    bases: [
      base("Ghiveci", "plant pot", "Ghivece", ["ghivece", "plante", "decor"], [25, 119],
        [["Orificiu de drenaj", "Drainage hole"], ["Pentru interior și exterior", "Indoor and outdoor use"]],
        [
          ["din ceramică cu farfurie", "ceramic with saucer", "Farfurie inclusă pentru surplusul de apă", "Saucer catches excess water"],
          ["cu autoirigare", "self-watering", "Rezervor de apă pentru până la 2 săptămâni", "Water reservoir lasts up to 2 weeks"],
        ],
        { name: "Diametru", values: ["12 cm", "16 cm", "20 cm", "24 cm"] }),
      base("Furtun de grădină", "garden hose", "Irigații", ["irigații", "grădină"], [49, 199],
        [["Rezistent la UV", "UV resistant"], ["Conectori universali", "Universal connectors"]],
        [
          ["extensibil", "expandable", "Se lungește de 3 ori când se umple cu apă", "Expands 3x when filled"],
          ["spiralat", "coiled", "Se strânge singur după folosire", "Recoils by itself after use"],
        ],
        { name: "Lungime", values: ["10 m", "15 m", "25 m"] }),
      base("Semințe de roșii", "tomato seeds", "Semințe", ["semințe", "legume", "grădină"], [5, 15],
        [["Aproximativ 50 de semințe în plic", "About 50 seeds per packet"], ["Se seamănă din februarie până în aprilie", "Sow February to April"]],
        [
          ["cherry", "cherry", "Fructe mici și dulci, în ciorchine", "Small sweet fruit in clusters"],
          ["inimă de bou", "oxheart", "Fructe mari și cărnoase, bune pentru salată", "Large meaty fruit for salads"],
        ]),
      base("Semințe de flori", "flower seeds", "Semințe", ["semințe", "flori"], [5, 19],
        [["Plante anuale", "Annual plants"], ["Ușor de cultivat", "Easy to grow"]],
        [
          ["pentru albine", "bee-friendly mix", "Amestec de flori care atrag albinele", "Mix of flowers that attract bees"],
          ["de floarea-soarelui", "sunflower", "Floarea-soarelui crește până la 2 m", "Sunflowers grow up to 2 m tall"],
        ]),
      base("Foarfecă de grădină", "pruning shears", "Unelte", ["unelte", "tăiere"], [39, 179],
        [["Lame din oțel călit", "Hardened steel blades"], ["Sistem de blocare", "Safety lock"]],
        [
          ["bypass", "bypass", "Lame bypass pentru tăieturi curate", "Bypass blades for clean cuts"],
          ["pentru gard viu", "hedge", "Lame lungi pentru gard viu", "Long blades for hedges"],
        ]),
      base("Mănuși de grădină", "gardening gloves", "Unelte", ["mănuși", "protecție"], [15, 59],
        [["Dos respirabil", "Breathable back"], ["Manșetă elastică", "Elastic cuff"]],
        [
          ["din piele", "leather", "Piele rezistentă la spini", "Thorn-proof leather"],
          ["cu gheare", "with claws", "Gheare pentru săpat fără unelte", "Built-in claws for digging"],
        ],
        SIZES),
      base("Îngrășământ", "fertilizer", "Îngrășăminte", ["îngrășăminte", "plante"], [19, 129],
        [["Eliberare lentă", "Slow release"], ["Respectă doza de pe etichetă", "Follow the dosage on the label"]],
        [
          ["pentru roșii", "for tomatoes", "Bogat în potasiu pentru fructificare", "Rich in potassium for fruiting"],
          ["organic din bălegar", "organic manure", "Bălegar de cal compostat", "Composted horse manure"],
        ],
        { name: "Greutate", values: ["1 kg", "5 kg", "10 kg"] }),
      base("Lampă solară", "solar light", "Iluminat exterior", ["solar", "iluminat", "grădină"], [29, 149],
        [["Se aprinde automat la apus", "Switches on automatically at dusk"], ["Rezistentă la apă IP44", "IP44 waterproof"]],
        [
          ["cu senzor de mișcare", "with motion sensor", "Se aprinde la mișcare de la până la 5 m", "Lights up on motion within 5 m"],
          ["tip felinar", "lantern style", "Lumină caldă cu efect de flacără", "Warm flickering flame effect"],
        ]),
      base("Hrănitor pentru păsări", "bird feeder", "Decor grădină", ["păsări", "decor"], [35, 119],
        [["Rezistent la intemperii", "Weatherproof"], ["Se umple ușor", "Easy to refill"]],
        [
          ["din lemn tip căsuță", "wooden house", "Căsuță din lemn de pin netratat", "Untreated pine house"],
          ["pentru fereastră", "window mounted", "Se prinde de geam cu ventuze", "Attaches to glass with suction cups"],
        ]),
      base("Stropitoare", "watering can", "Irigații", ["irigații", "plante"], [29, 99],
        [["Duză detașabilă", "Removable rose"], ["Mâner comod", "Comfortable handle"]],
        [
          ["din metal galvanizat", "galvanised metal", "Metal galvanizat care nu ruginește", "Rust-proof galvanised metal"],
          ["pentru interior cu gât lung", "indoor long-spout", "Gât lung pentru plantele de apartament", "Long spout for houseplants"],
        ],
        { name: "Capacitate", values: ["1 L", "5 L", "10 L"] }),
      base("Sapă", "garden hoe", "Unelte", ["unelte", "grădină"], [39, 119],
        [["Coadă din lemn de frasin", "Ash wood handle"], ["Orificiu pentru agățat", "Hang hole"]],
        [
          ["forjată", "forged", "Cap din oțel forjat dintr-o bucată", "One-piece forged steel head"],
          ["de prășit", "weeding", "Lamă îngustă pentru prășit printre rânduri", "Narrow blade for weeding between rows"],
        ]),
      base("Compostor", "composter", "Compost", ["compost", "grădină"], [149, 399],
        [["Capac", "Lid"], ["Se golește ușor", "Easy to empty"]],
        [
          ["rotativ", "rotating", "Tambur rotativ pentru amestecare ușoară", "Tumbling drum for easy mixing"],
          ["din lemn", "wooden", "Lemn tratat cu aerisire naturală", "Treated wood with natural airflow"],
        ],
        { name: "Capacitate", values: ["160 L", "300 L"] }),
      base("Substrat", "potting soil", "Substraturi", ["plante", "substrat"], [15, 59],
        [["Îmbogățit cu nutrienți", "Enriched with nutrients"], ["Conținut redus de turbă", "Peat-reduced"]],
        [
          ["universal", "all-purpose", "Pentru majoritatea plantelor de interior și exterior", "For most indoor and outdoor plants"],
          ["pentru cactuși", "cactus", "Amestec cu nisip pentru drenaj rapid", "Sandy mix for fast drainage"],
        ],
        { name: "Volum", values: ["5 L", "20 L", "50 L"] }),
      base("Aspersor", "sprinkler", "Irigații", ["irigații", "gazon"], [29, 129],
        [["Rază reglabilă", "Adjustable range"], ["Se potrivește la furtunurile standard", "Fits standard hoses"]],
        [
          ["rotativ", "rotating", "Stropește în cerc până la 8 m", "Waters a circle up to 8 m"],
          ["oscilant", "oscillating", "Acoperă suprafețe dreptunghiulare", "Covers rectangular areas"],
        ]),
      base("Jardinieră", "planter box", "Ghivece", ["ghivece", "balcon"], [49, 199],
        [["Orificii de drenaj", "Drainage holes"], ["Pentru exterior", "Outdoor use"]],
        [
          ["din lemn de cedru", "cedar wood", "Lemn de cedru rezistent la putrezire", "Rot-resistant cedar"],
          ["de balcon cu suport", "balcony with brackets", "Suporturi pentru balustradă incluse", "Railing brackets included"],
        ]),
      base("Plasă de umbrire", "shade net", "Accesorii grădină", ["grădină", "umbră"], [49, 199],
        [["Stabilizată UV", "UV stabilised"], ["Margini întărite", "Reinforced edges"]],
        [
          ["pentru seră", "greenhouse", "Reduce lumina cu 50% în seră", "Cuts light by 50% in greenhouses"],
          ["pentru gard", "fence privacy", "Ascunde curtea de privirile din stradă", "Blocks the view from the street"],
        ]),
      base("Leagăn de grădină", "garden swing", "Mobilier grădină", ["mobilier", "grădină"], [299, 999],
        [["Sarcină maximă 120 kg", "Max load 120 kg"], ["Rezistent la intemperii", "Weatherproof"]],
        [
          ["tip cuib", "nest swing", "Scaun rotund tip cuib", "Round nest seat"],
          ["cu baldachin", "with canopy", "Baldachin care oferă umbră", "Canopy provides shade"],
        ]),
      base("Scaun pliant de grădină", "folding garden chair", "Mobilier grădină", ["mobilier", "terasă"], [79, 249],
        [["Se pliază complet", "Folds flat"], ["Sarcină maximă 110 kg", "Max load 110 kg"]],
        [
          ["din lemn de salcâm", "acacia wood", "Lemn de salcâm tratat cu ulei", "Oiled acacia wood"],
          ["din metal", "metal", "Cadru din metal vopsit electrostatic", "Powder-coated metal frame"],
        ]),
      base("Hamac", "hammock", "Mobilier grădină", ["relaxare", "outdoor"], [99, 299],
        [["Sarcină maximă 150 kg", "Max load 150 kg"], ["Include kit de prindere", "Hanging kit included"]],
        [
          ["din bumbac", "cotton", "Bumbac moale, țesut des", "Soft densely woven cotton"],
          ["din parașută", "parachute nylon", "Nailon ușor, ideal pentru drumeții", "Light nylon, great for hiking"],
        ]),
      base("Grătar", "barbecue grill", "Grătare", ["grătar", "vară"], [199, 899],
        [["Termometru încorporat", "Built-in thermometer"], ["Grilaj ușor de curățat", "Easy-clean grate"]],
        [
          ["pe cărbuni", "charcoal", "Grătar pe cărbuni cu capac", "Charcoal grill with lid"],
          ["portabil pe gaz", "portable gas", "Funcționează cu o butelie mică de gaz", "Runs on a small gas canister"],
        ]),
    ],
  },
  {
    skuPrefix: "ANI",
    vendors: ["PetVital", "Lăbuța", "HappyPaws", "Zoo Natura"],
    useEn: "your pet",
    useRo: "animalul tău de companie",
    bases: [
      base("Hrană uscată pentru câini", "dry dog food", "Hrană câini", ["câini", "hrană"], [49, 129],
        [["Hrană completă pentru câini adulți", "Complete food for adult dogs"], ["Fără coloranți artificiali", "No artificial colours"]],
        [
          ["cu miel și orez", "lamb and rice", "Mielul este prima sursă de proteine", "Lamb as the first protein source"],
          ["cu somon fără cereale", "grain-free salmon", "Somon, fără cereale", "Salmon, grain free"],
        ],
        { name: "Greutate", values: ["2 kg", "7 kg", "12 kg"] }),
      base("Hrană umedă pentru pisici", "wet cat food", "Hrană pisici", ["pisici", "hrană"], [5, 12],
        [["Plic de 85 g", "85 g pouch"], ["Fără zahăr adăugat", "No added sugar"]],
        [
          ["cu ton", "tuna", "Bucăți de ton în aspic", "Tuna chunks in jelly"],
          ["cu curcan light", "turkey light", "Conținut redus de grăsimi, potrivită pentru pisici sterilizate", "Lower fat, suitable for sterilised cats"],
        ]),
      base("Hrană uscată pentru pisici", "dry cat food", "Hrană pisici", ["pisici", "hrană"], [39, 119],
        [["Susține digestia sănătoasă", "Supports healthy digestion"], ["Hrană completă", "Complete food"]],
        [
          ["cu pui", "chicken", "Carne de pui dezosată", "Deboned chicken"],
          ["junior", "kitten", "Formulă cu DHA pentru pui de pisică", "DHA formula for kittens"],
        ],
        { name: "Greutate", values: ["1,5 kg", "4 kg", "10 kg"] }),
      base("Pat pentru câini", "dog bed", "Paturi și culcușuri", ["câini", "confort"], [89, 349],
        [["Husă detașabilă, lavabilă", "Removable washable cover"], ["Bază antiderapantă", "Non-slip base"]],
        [
          ["ortopedic", "orthopedic", "Spumă cu memorie pentru câinii în vârstă", "Memory foam for older dogs"],
          ["rotund pufos", "round fluffy", "Pluș lung în formă de gogoașă", "Long plush donut shape"],
        ],
        SIZES),
      base("Zgardă", "dog collar", "Zgărzi și lese", ["câini", "accesorii"], [25, 89],
        [["Lungime reglabilă", "Adjustable length"], ["Inel D rezistent pentru lesă", "Sturdy D-ring for the leash"]],
        [
          ["din piele", "leather", "Piele naturală cusută manual", "Hand-stitched genuine leather"],
          ["reflectorizantă", "reflective", "Bandă reflectorizantă pentru plimbările de seară", "Reflective strip for evening walks"],
        ],
        { name: "Mărime", values: ["S", "M", "L"] }),
      base("Lesă", "dog leash", "Zgărzi și lese", ["câini", "plimbare"], [35, 129],
        [["Mâner căptușit", "Padded handle"], ["Carabină metalică", "Metal clip"]],
        [
          ["extensibilă", "retractable", "Se extinde până la 5 m", "Extends up to 5 m"],
          ["din frânghie", "rope", "Frânghie împletită foarte rezistentă", "Strong braided rope"],
        ]),
      base("Ham pentru câini", "dog harness", "Zgărzi și lese", ["câini", "plimbare"], [59, 169],
        [["Piept căptușit", "Padded chest"], ["Curele reglabile", "Adjustable straps"]],
        [
          ["anti-tragere", "no-pull", "Prinderea frontală descurajează trasul", "Front clip discourages pulling"],
          ["pentru drumeții", "hiking", "Mâner pe spate și buzunare", "Back handle and pockets"],
        ],
        SIZES),
      base("Jucărie pentru pisici", "cat toy", "Jucării", ["pisici", "jucării"], [9, 49],
        [["Materiale sigure", "Safe materials"], ["Ușoară", "Lightweight"]],
        [
          ["cu catnip", "catnip", "Umplută cu catnip natural", "Filled with natural catnip"],
          ["tip undiță cu pene", "feather wand", "Pene naturale pe o undiță flexibilă", "Natural feathers on a flexible wand"],
        ]),
      base("Jucărie pentru câini", "dog toy", "Jucării", ["câini", "jucării"], [15, 69],
        [["Rezistentă", "Durable"], ["Se poate spăla în mașina de spălat vase", "Dishwasher safe"]],
        [
          ["din cauciuc natural", "natural rubber chew", "Cauciuc natural rezistent la mușcături", "Bite-resistant natural rubber"],
          ["interactivă cu recompense", "treat puzzle", "Se umple cu recompense", "Fill it with treats"],
        ]),
      base("Arbore de zgâriat", "cat scratching post", "Accesorii pisici", ["pisici", "zgâriere"], [69, 399],
        [["Frânghie din sisal natural", "Natural sisal rope"], ["Bază stabilă", "Stable base"]],
        [
          ["cu căsuță", "with condo", "Căsuță închisă pentru somn", "Enclosed condo for naps"],
          ["de colț", "corner", "Se montează în colțul camerei", "Fits into a room corner"],
        ]),
      base("Litieră", "cat litter box", "Accesorii pisici", ["pisici", "igienă"], [39, 249],
        [["Se curăță ușor", "Easy to clean"], ["Include lopățică", "Scoop included"]],
        [
          ["închisă cu filtru", "hooded with filter", "Capac cu filtru de carbon", "Hood with carbon filter"],
          ["autocurățătoare", "self-cleaning", "Separă automat deșeurile", "Separates waste automatically"],
        ]),
      base("Nisip pentru pisici", "cat litter", "Igienă pisici", ["pisici", "igienă"], [19, 79],
        [["Controlează mirosul", "Odour control"], ["Praf redus", "Low dust"]],
        [
          ["bentonitic aglomerant", "clumping bentonite", "Formează bulgări compacți", "Forms firm clumps"],
          ["din tofu", "tofu", "Biodegradabil, se poate arunca la toaletă", "Biodegradable and flushable"],
        ],
        { name: "Greutate", values: ["5 kg", "10 kg"] }),
      base("Bol pentru animale", "pet bowl", "Boluri", ["câini", "pisici", "boluri"], [15, 99],
        [["Bază din cauciuc", "Rubber base"], ["Se poate spăla în mașina de spălat vase", "Dishwasher safe"]],
        [
          ["din inox", "stainless steel", "Inox ușor de igienizat", "Easy-to-clean stainless steel"],
          ["cu labirint", "slow feeder", "Labirint care încetinește mâncatul", "Maze slows down eating"],
        ]),
      base("Fântână pentru animale", "pet water fountain", "Boluri", ["câini", "pisici", "apă"], [99, 249],
        [["Pompă silențioasă", "Quiet pump"], ["Capacitate 2 L", "Capacity 2 L"]],
        [
          ["din ceramică", "ceramic", "Ceramică, fără plastic în contact cu apa", "Ceramic, no plastic touching the water"],
          ["cu filtru triplu", "triple filter", "Filtru triplu cu cărbune activ", "Triple activated carbon filter"],
        ]),
      base("Recompense pentru câini", "dog treats", "Recompense", ["câini", "recompense"], [15, 49],
        [["Fără conservanți", "No preservatives"], ["Pungă cu fermoar", "Resealable bag"]],
        [
          ["din carne de rață uscată", "dried duck", "Carne de rață uscată, un singur ingredient", "Single-ingredient dried duck"],
          ["dentare", "dental", "Formă care curăță dinții", "Shaped to clean teeth"],
        ]),
      base("Cușcă de transport", "pet carrier", "Transport", ["transport", "câini", "pisici"], [99, 299],
        [["Bine ventilată", "Well ventilated"], ["Mâner de transport", "Carry handle"]],
        [
          ["din plastic rigid", "hard plastic", "Plastic rigid, acceptat în avion", "Hard plastic, airline approved"],
          ["tip geantă", "soft bag", "Pereți din plasă, se pliază", "Mesh walls, folds flat"],
        ],
        { name: "Mărime", values: ["S", "M", "L"] }),
      base("Șampon pentru câini", "dog shampoo", "Îngrijire animale", ["câini", "îngrijire"], [25, 59],
        [["Flacon de 250 ml", "250 ml bottle"], ["pH adaptat pentru câini", "pH balanced for dogs"]],
        [
          ["cu ovăz", "oatmeal", "Ovăz coloidal pentru pielea iritată", "Colloidal oatmeal for itchy skin"],
          ["antiparazitar", "flea and tick", "Ulei de neem împotriva puricilor", "Neem oil against fleas"],
        ]),
      base("Perie de îngrijire", "grooming brush", "Îngrijire animale", ["câini", "pisici", "îngrijire"], [19, 69],
        [["Mâner ergonomic", "Ergonomic handle"], ["Pentru câini și pisici", "For dogs and cats"]],
        [
          ["pentru năpârlire", "deshedding", "Îndepărtează părul mort din subpăr", "Removes loose undercoat"],
          ["autocurățătoare", "self-cleaning slicker", "Un buton eliberează părul adunat", "Button releases collected hair"],
        ]),
      base("Colivie", "bird cage", "Păsări", ["păsări"], [99, 399],
        [["Tavă detașabilă", "Removable tray"], ["Include stinghii și hrănitoare", "Perches and feeders included"]],
        [
          ["pentru papagali", "for parrots", "Bare groase pentru papagali", "Heavy bars for parrots"],
          ["pentru canari", "for canaries", "Bare dese și cădiță de baie", "Narrow bars with a bath"],
        ]),
      base("Acvariu", "aquarium", "Pești", ["pești", "acvaristică"], [149, 599],
        [["Sticlă securizată", "Tempered glass"], ["Include capac", "Lid included"]],
        [
          ["complet echipat", "complete kit", "Include filtru, încălzitor și lumină LED", "Includes filter, heater and LED light"],
          ["nano pentru creveți", "nano shrimp tank", "Volum mic, potrivit pentru creveți", "Small volume ideal for shrimp"],
        ]),
    ],
  },
];

// mulberry32: tiny seeded PRNG, enough for reproducible mock data.
function createRandom(seed: number) {
  let state = seed;
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (min: number, max: number) => min + Math.floor(next() * (max - min + 1));
  const pick = <T>(items: readonly T[]): T => items[int(0, items.length - 1)];
  const shuffle = <T>(items: T[]): T[] => {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = int(0, i);
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };
  return { int, pick, shuffle };
}

type Random = ReturnType<typeof createRandom>;

function stripDiacritics(value: string): string {
  return value.normalize("NFD").replace(/[̀-ͯ]/g, "");
}

function slugify(value: string): string {
  return stripDiacritics(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function price(random: Random, [min, max]: [number, number]): string {
  return `${random.int(min, max)}${random.pick([".90", ".99", ".00"])}`;
}

type Item = {
  title: string;
  en: string;
  // The qualifier's own fact comes first, so every template that uses
  // facts[0] tells the two products of a base apart.
  factsRo: [string, string, string];
  factsEn: [string, string, string];
  base: Base;
  category: Category;
};

function englishDescription(random: Random, item: Item): string {
  const { en, category } = item;
  const [f1, f2, f3] = item.factsEn;
  const templates = [
    () =>
      `<p>High quality ${en} for ${category.useEn}.</p><ul><li>${f1}</li><li>${f2}</li><li>${f3}</li></ul>`,
    () =>
      `${capitalize(en)} made with premium materials. ${f1}. ${f2}. Perfect gift for family and friends.`,
    () => `"Premium" ${en} - ${f1.toLowerCase()}, ${f2.toLowerCase()} and ${f3.toLowerCase()}.`,
    () =>
      `${capitalize(en)}\n\nSpecifications:\n- ${f1}\n- ${f2}\n- ${f3}\n\nNote: colours may vary slightly due to screen settings and lighting.`,
    () =>
      `<p><strong>The ${en} you need.</strong> Designed for ${category.useEn}.</p><p>${f1}. ${f3}.</p><p>Package includes: 1 x ${en}</p>`,
  ];
  return random.pick(templates)();
}

function poorRomanianDescription(random: Random, item: Item): string {
  const title = item.title.toLowerCase();
  const [f1, f2, f3] = item.factsRo;
  const templates = [
    () => `Acest ${title} este de inalta calitate si va face viata dvs mai usoara. ${f1}. ${f2}.`,
    () =>
      `<p>Produs de calitate superioara!!! ${capitalize(title)} perfect pentru utilizare zilnica.</p><p>${f1}, ${f2}, ${f3}.</p>`,
    () =>
      `${capitalize(title)} - cel mai bun alegere pentru ${item.category.useRo}. Va multumim ca ati ales produsul nostru. ${f1}.`,
    () =>
      `Caracteristici:\n- ${f1}\n- ${f2}\n- ${f3}\nComanda acum si beneficiati de livrare rapida`,
    () =>
      `Noi prezenta ${title}. Este facut din materiale de buna calitate si este usor pentru utilizare. ${f1}.`,
  ];
  return stripDiacritics(random.pick(templates)());
}

function goodRomanianDescription(random: Random, item: Item): string {
  const { title, category } = item;
  const [f1, f2, f3] = item.factsRo;
  const templates = [
    () =>
      `<p>${title} este o alegere practică pentru ${category.useRo}.</p><ul><li>${f1}</li><li>${f2}</li><li>${f3}</li></ul>`,
    () =>
      `<p>${title} îmbină un design simplu cu utilitatea de zi cu zi.</p><p>${f1}. ${f2}. ${f3}.</p>`,
    () =>
      `<h3>Pe scurt</h3><p>${title}, gândit pentru ${category.useRo}.</p><ul><li>${f1}</li><li>${f3}</li></ul>`,
  ];
  return random.pick(templates)();
}

function description(random: Random, kind: DescriptionKind, item: Item): string {
  switch (kind) {
    case "english":
      return englishDescription(random, item);
    case "poorRomanian":
      return poorRomanianDescription(random, item);
    case "goodRomanian":
      return goodRomanianDescription(random, item);
    case "empty":
      return "";
  }
}

function escapeCsv(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

function imageUrl(handle: string, position: number): string {
  const key = position === 1 ? handle : `${handle}-${position}`;
  return `https://picsum.photos/seed/${key}/800/800`;
}

export function generateSeedCsv(): string {
  const random = createRandom(SEED);

  const items: Item[] = CATEGORIES.flatMap((category) =>
    category.bases.flatMap((base) =>
      base.quals.map(([ro, en, factRo, factEn]): Item => ({
        title: `${base.title} ${ro}`,
        en: `${base.en}, ${en}`,
        factsRo: [factRo, base.facts[0][0], base.facts[1][0]],
        factsEn: [factEn, base.facts[0][1], base.facts[1][1]],
        base,
        category,
      })),
    ),
  );

  const kinds = random.shuffle(
    (Object.entries(DESCRIPTION_MIX) as [DescriptionKind, number][]).flatMap(([kind, count]) =>
      Array<DescriptionKind>(count).fill(kind),
    ),
  );
  if (kinds.length !== items.length) {
    throw new Error(`Description mix has ${kinds.length} entries for ${items.length} products`);
  }

  const optionIndexes = items.flatMap((item, index) => (item.base.option ? [index] : []));
  if (optionIndexes.length < VARIANT_PRODUCTS) {
    throw new Error(`Only ${optionIndexes.length} products can have variants`);
  }
  const withVariants = new Set(random.shuffle(optionIndexes).slice(0, VARIANT_PRODUCTS));
  const withExtraImages = new Set(
    random.shuffle(items.map((_, index) => index)).slice(0, EXTRA_IMAGE_PRODUCTS),
  );

  const handles = new Set<string>();
  const rows: Row[] = [];

  items.forEach((item, index) => {
    const handle = slugify(item.title);
    if (handles.has(handle)) throw new Error(`Duplicate handle "${handle}"`);
    handles.add(handle);

    const sku = `${item.category.skuPrefix}-${String(index + 1).padStart(4, "0")}`;
    const basePrice = price(random, item.base.price);
    const main: Row = {
      Handle: handle,
      Title: item.title,
      "Body (HTML)": description(random, kinds[index], item),
      Vendor: random.pick(item.category.vendors),
      Type: item.base.type,
      Tags: item.base.tags.join(", "),
      Published: "TRUE",
      "Image Src": imageUrl(handle, 1),
      "Image Position": "1",
    };

    const option = item.base.option;
    if (option && withVariants.has(index)) {
      const count = random.int(2, Math.min(4, option.values.length));
      const start = random.int(0, option.values.length - count);
      const values = option.values.slice(start, start + count);
      // Larger sizes and volumes cost a bit more.
      const step = Math.max(5, Math.round(Number(basePrice) * 0.1));
      values.forEach((value, i) => {
        const variant: Row = {
          "Option1 Value": value,
          "Variant SKU": `${sku}-${slugify(value).toUpperCase()}`,
          "Variant Price": (Number(basePrice) + i * step).toFixed(2),
          "Variant Inventory Qty": String(random.int(0, 60)),
        };
        rows.push(
          i === 0
            ? { ...main, "Option1 Name": option.name, ...variant }
            : { Handle: handle, ...variant },
        );
      });
    } else {
      rows.push({
        ...main,
        "Option1 Name": "Title",
        "Option1 Value": "Default Title",
        "Variant SKU": sku,
        "Variant Price": basePrice,
        "Variant Inventory Qty": String(random.int(0, 60)),
      });
    }

    if (withExtraImages.has(index)) {
      const extra = random.int(1, 2);
      for (let position = 2; position <= extra + 1; position++) {
        rows.push({
          Handle: handle,
          "Image Src": imageUrl(handle, position),
          "Image Position": String(position),
        });
      }
    }
  });

  const lines = [
    COLUMNS.join(","),
    ...rows.map((row) => COLUMNS.map((column) => escapeCsv(row[column] ?? "")).join(",")),
  ];
  return `${lines.join("\n")}\n`;
}

if (process.argv[1]?.endsWith("generate-seed-csv.ts")) {
  const path = join(process.cwd(), "scripts", "data", "seed-products.csv");
  writeFileSync(path, generateSeedCsv());
  console.log(`Wrote ${path}`);
}
