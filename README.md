# RaceLab

Böngészőben futó, felülnézetes 2D autóverseny-szimuláció Vite, TypeScript és HTML Canvas alapokon. A játékos mellett hat, egyenként 100 autós AI-család futtatható: Q-learning, fix topológiájú neuroevolúció, Deep Q-Network, döntési fa, klasszikus genetikus algoritmus és NEAT. Együtt ez 601 autó. Az autók nem ütköznek egymással; kiesést kizárólag a pálya elhagyása okoz.

## Indítás

```bash
npm install
npm run dev
```

Production build ellenőrzése:

```bash
npm run build
```

## Irányítás

- `W` / `↑`: gáz
- `S` / `↓`: fék
- `A` / `←`: balra kormányzás
- `D` / `→`: jobbra kormányzás
- `Space`: autó visszaállítása a rajthoz
- `R`: új random pálya

Az autó nem tud hátrafelé menni: a fék nulláig lassít, de álló helyzetből nem indít tolatást. Ez a játékosra és az AI-autókra egyaránt érvényes.

Az autóvezérlés a `DriverController` interfészen keresztül működik. A `HumanDriverController` és az AI-controllerek ugyanazt a `DriverInput` típust adják át a közös fizikának, ezért az autó és a játékhurok nincs közvetlenül a billentyűzethez kötve.

## Közös AI-elimináció

Mind a hat AI-család ugyanazt a `src/ai/common/AgentElimination.ts` modult használja a tartósan túl lassú ágensek felismerésére. Az ellenőrzés alapértelmezetten csak 10 tickenként fut, és ágensenként hat számot tárol; nincs sebesség-history tömb. A `tooSlow` lezárás csak a grace period után, tartósan alacsony normalizált sebesség, elégtelen wrapped progress és elégtelen tényleges elmozdulás mellett történhet meg.

A Q-learning, DQN és NEAT türelmesebb, 220 lépéses indulási grace periodot és 500-as lassú limitet használ; a Neural, Decision Tree és Genetic család közös alapértéke 180/420. A küszöbök, ritkítás, mozgási távolság és a rendszer teljes ki-/bekapcsolása a `DEFAULT_AGENT_ELIMINATION_CONFIG` objektumban állítható, családonként pedig az `elimination` configgal felülírható. A `tooSlow` külön done reason, külön Selected Family számláló, Statistics survival érték és JSON/CSV exportmező.

## Q-learning

A Selected Family panelen, a Q-learning család kiválasztása után indítható, megállítható és nullázható a tanulás, illetve kézzel új epizód indítható. Az ágensek saját állapotot és akciót tartanak fenn, de egy közös, `Map`-alapú Q-táblát frissítenek.

Az állapot öt diszkretizált pályaszél-szenzorból, sebességkategóriából, pályairányhoz viszonyított szögből és menetirányból áll. Egy ágens epizódja pályaelhagyáskor, elakadáskor, a maximális lépésszám elérésekor vagy egy teljes kör után ér véget.

A tanulási paraméterek a `src/ai/q-learning/QLearningFamily.ts` fájlban található `DEFAULT_Q_LEARNING_CONFIG`, a jutalmazás pedig a `src/ai/common/AIReward.ts` fájlban található `DEFAULT_REWARD_CONFIG` objektumban hangolható.

## Neurális háló és neuroevolúció

Minden neurális ágens saját, TypeScriptben megírt `8–12–8–3` feed-forward hálóval rendelkezik. Az öt pályaszél-szenzor, a sebesség, a pályairányhoz viszonyított szög és a haladási irány alapján folyamatos gáz-, fék- és kormányértékeket számít.

Generációváltáskor a legjobb nyolc háló változatlan marad. A további utódok a populáció legjobb 25%-ából keresztezéssel és mutációval készülnek, hat háló pedig teljesen véletlen, hogy megmaradjon a genetikai változatosság.

A populáció és a háló paraméterei a `src/ai/neural/NeuralNetworkFamily.ts` fájl `DEFAULT_NEURAL_CONFIG` objektumában állíthatók. A családszínek központi helye a `src/config/colors.ts` fájl.

## Mentés és betöltés

A Training Storage panel mind a hat AI-család tanult állapotát, valamint a pálya seedjét és generálási beállításait egy közös, verziózott snapshotba menti. Támogatott műveletek:

- böngésző `localStorage` mentés és betöltés,
- JSON-fájl export és import,
- helyi mentés törlése.

A Q-learning snapshot tartalmazza a teljes Q-táblát, az epsilont, az epizódszámot és a konfigurációt. A neurális, DQN, Decision Tree, Genetic és NEAT snapshotok a saját populációjukat vagy hálóállapotukat, rekordjaikat, generáció-/epizódszámukat és konfigurációjukat mentik. A NEAT mentése a specieseket és a globális innovation trackert is tartalmazza. A DQN replay buffer mentése konfigurálható. Betöltés után a családok megállított állapotban jelennek meg, és újraindítva folytathatók; a korábbi, NEAT nélküli mentések is kompatibilisek.

## Deep Q-Network

A DQN család 100 külön autót, egy közös `8–32–32–9` online hálót, egy target hálót és egy körkörös replay buffert használ. Az ágensek normalizált szenzorvektorokból epsilon-greedy módon választják ki ugyanazt a kilenc akciót, amelyet a Q-learning család is használ.

A replay bufferből vett batch-eket a saját TypeScript backpropagation tanítja. A target háló alapértelmezetten minden 500. tréninglépés után kapja meg az online háló súlyait. A paraméterek a `src/ai/dqn/DQNConfig.ts` fájl `DEFAULT_DQN_CONFIG` objektumában állíthatók.

A DQN snapshot mindig tartalmazza az online és target hálót, az epsilont, epizódot és tréninglépésszámot. A replay buffer mentése opcionális; a `serializeReplayBuffer` konfigurációval kapcsolható be, mert egy teljes, 50 000 elemű buffer jelentősen növelheti a localStorage/JSON méretét.

## Kamera

- egérgörgő: zoom a kurzor körül,
- jobb vagy középső egérgomb húzása: szabad kamera,
- `I` / `J` / `K` / `L`: kamera mozgatása,
- `F`: free/follow mód váltása,
- `C`: kamera visszaállítása a játékosra,
- `+` / `-`: zoom.

A Camera Controls panelen a játékos, illetve mind a hat AI-család aktuális legjobb autója követhető. A zoom tartománya `0.25×–3.0×`.

## HUD-panelek

A játékos-, tárolás-, pálya-, kamera-, súgó-, statisztika-, AI Families- és Selected Family panel a fejlécénél fogva mozgatható, a `–` gombbal pedig összecsukható. A bal felső `PANELS` hamburger menüben minden panel külön kapcsolható. A láthatóság, a pozíció és az összecsukott állapot automatikusan localStorage-ba kerül. Alapértelmezetten a Player Status, Camera Controls, Formula Track, AI Families és Selected Family panel látható.

Az AI Families panel a hat megvalósított család összefoglalója és választófelülete. A kijelölt sorhoz tartozó teljes Core, Training/Learning, Species, Network/Tree/Evolution és Genome információ, valamint a családspecifikus vezérlés a dinamikus Selected Family panelen jelenik meg. Nincsenek külön lebegő családspecifikus technikai panelek, és nincs külön Advanced Details blokk.

Az AI Families és Selected Family adatai 250 ms-os UI-snapshotból frissülnek. A rendszer csak megváltozott markup esetén írja újra a DOM-ot, családváltás és vezérlőgomb használata után pedig azonnali frissítést kér. A számmezők tabuláris számjegyeket használnak, ezért kevésbé ugrálnak.

A Camera Controls panel `RESET UI LAYOUT` gombja az elrendezést és a panel-láthatóságot is visszaállítja. A görgethető panelek vékony, sötét témájú scrollbarja Firefoxban és Chromium/WebKit böngészőkben is egységes.

A családszínek központilag a `src/config/colors.ts` fájl `FAMILY_COLORS` objektumában módosíthatók.

## Decision Tree

A döntési fa család minden ágense saját, legfeljebb 5 szint mély szabályfával rendelkezik. A belső csomópontok a nyolc normalizált szenzorfeature valamelyikét hasonlítják egy küszöbértékhez, a levelek pedig a közös kilenc vezetési akció egyikét adják vissza.

Generációváltáskor a legjobb nyolc fa változatlan marad. A többi fa a top 25%-ból kiválasztott szülők részfa-keresztezésével, küszöb-, feature-, akció- és részfa-mutációval készül; nyolc fa teljesen véletlenül generálódik. Minden módosítás után kötelező mélységkorlát-vágás fut.

A Selected Family panel Decision Tree nézetének `VIEW BEST TREE` gombja olvasható, behúzott szabályszövegként jeleníti meg a legjobb fát. A populáció és evolúció paraméterei a `src/ai/decision-tree/DecisionTreeConfig.ts` fájl `DEFAULT_DECISION_TREE_CONFIG` objektumában hangolhatók.

A teljes populáció, a legjobb fa, generáció, rekord és konfiguráció a többi családdal együtt menthető localStorage-ba vagy JSON-ba. A kamera követési céljai között a legjobb Decision Tree autó is kiválasztható.

## Genetic Algorithm

A klasszikus genetikus család nem használ neurális hálót. Minden ágens 16 közvetlen, `[-1,1]` tartományú vezetési génnel rendelkezik: többek között gáz-, fék- és kormánybias, falelkerülési súlyok, célsebesség, pályairány-korrekció, agresszivitás és óvatosság.

A `GeneticController` a normalizált szenzorvektorból és ezekből a génekből közvetlenül számít `DriverInput` értéket. Generációváltáskor nyolc elit változatlan marad, a szülőket ötelemű tournament selection választja, az utódok uniform crossoverrel és génenkénti mutációval készülnek, nyolc genom pedig teljesen véletlen.

A Selected Family panel Genetic nézetének `VIEW BEST GENOME` gombja névvel és pontos értékkel jeleníti meg a legjobb 16 gént. A paraméterek a `src/ai/genetic/GeneticConfig.ts` fájl `DEFAULT_GENETIC_CONFIG` objektumában hangolhatók.

A teljes populáció és a legjobb genom localStorage/JSON mentés része, betöltés után folytatható. A kamera a legjobb genetikus autót is követheti. A narancssárga családszínek a közös `FAMILY_COLORS` objektumban állíthatók.

## NEAT

A NEAT (NeuroEvolution of Augmenting Topologies) család minden ágense saját, változó topológiájú feed-forward genomot használ. A kezdő háló 8 input-, 1 bias- és 3 output node-ból áll; a node- és connection-gének topológiája add-node és add-connection mutációval fejlődik, miközben a súlyok külön is mutálódnak. A globális innovation tracker biztosítja, hogy az azonos strukturális változások azonos innovation numbert kapjanak.

A kompatibilitási távolság alapján képzett speciesek fitness sharinget használnak. Generációváltáskor megmaradnak a globális elitek és a speciesek bajnokai, a top túlélőkből innovation-alapú crossover és mutáció készít utódokat, a populáció egy része pedig új kezdeti genom. A hálóméretet a node- és connection-korlátok fogják meg.

Minden NEAT ágens explicit lezárási okot tárol (`offTrack`, `stuck`, `maxAgentSteps`, `lapComplete`, `familyTimeout`, `manualNextGeneration`, `invalidOutput` vagy `invalidState`). A család csak akkor vált automatikusan generációt, ha minden ágens befejezte a futását, vagy a pályahosszal skálázott generációs timeout lejárt. A stuck érzékelés az előrehaladást, a tényleges elmozdulást és a normalizált sebességet együtt vizsgálja. Az alap egyéni és családi limit 6000 lépés, a minimum dinamikus limit pedig `track.length × 0.75`.

A Selected Family panelen követhetők a species-, genom-, evolúciós és Generation End adatok, beleértve az előző generáció lezárási okát és okonkénti ágensszámát. A `VIEW BEST NEAT GENOME` gomb szövegesen megmutatja az összes node-ot és connectiont súllyal, enabled állapottal és innovation numberrel. A paraméterek a `src/ai/neat/NEATConfig.ts`, a lime családszínek a `src/config/colors.ts` fájlban állíthatók.

## Formula pályagenerátor

A seedelt `FormulaTrackGenerator` 16 absztrakt motorsport-archetípusból készít technikás, zárt pályákat. A választható stíluscsoportok: random, high-speed, technical, balanced, street, training és endurance. Külön állítható a hossz, a komplexitás, valamint a sikánok, hajtűkanyarok, esses kombinációk és a korábbi pályákhoz való hasonlóság kerülése. Az archetípusok nem másolnak valós versenypályát.

A `TrackValidator` ellenőrzi a világhatárokat, pályahosszt, a célegyenes hosszát, a rajt/cél erős kanyartól való távolságát, az önmetszést és a veszélyesen közeli, nem szomszédos szakaszokat. Sikertelen próbálkozások után stabil balanced fallback készül. A checkpointok 100 pixelenként, a centerline-ra merőlegesen generálódnak.

A Formula Track HUD-panel Track Summary, Track Actions, Seed Controls, Advanced Track Details, Generation Settings és Debug Overlays szekciókra tagolódik. Új seed kérhető, ugyanaz a seed regenerálható, tetszőleges seed adható meg, illetve kifejezetten eltérő pálya generálható. A Debug Overlays alatt külön kapcsolható a centerline, checkpointok, layout-node-ok, szegmens- és kanyartípusok, apexpontok és validáció. Minden overlay alapértéke kikapcsolt. A Camera panel `FIT TRACK` gombja a teljes pályát a nézetbe illeszti.

Az alap pályanézet csak az aszfaltot, a pályahatárt, a sárga szaggatott középvonalat és a rajt/cél területet rajzolja. A korábbi curb pontok, színes szektorvonalak, féktáv-táblák és áttetsző runoff oválisok eltávolításra kerültek.

A generátor alapértékei a `src/track/TrackLayoutTypes.ts` fájl `DEFAULT_FORMULA_TRACK_CONFIG` objektumában állíthatók. A training snapshot a `trackSeed` értéket is tárolja, ezért betöltéskor ugyanaz a pálya újragenerálható.

## Családvezérlés és statisztika

Az alsó action bar kizárólag globális műveleteket tartalmaz: innen resetelhető a játékos, generálható új pálya, együtt indítható, állítható le, nullázható vagy léptethető mind a hat AI-család, és itt állítható az AI-k megjelenítési szűrője is. A kiválasztott család Start, Stop, Reset és Next műveletei a Selected Family panelre kerültek. A szűrés csak a rajzolást érinti, a háttérben minden elindított ágens tovább tanul. Elérhető a Best only, Top 10, Top 25, All agents, Selected family és Hide AI nézet.

A Statistics panel családonként és összesítve mutatja a tanulási görbéket, score-okat, haladást, köröket, túlélést és futási teljesítményt. Az adatok JSON- vagy CSV-fájlba exportálhatók. A pályán opcionálisan megjeleníthető a legutóbbi 1200 crashpont, de a `SHOW ON TRACK` alapértéke kikapcsolt. A lista törölhető anélkül, hogy a már törölt események a következő mintavételnél visszajelennének. A grafikonok csak új statisztikai snapshotnál és látható, nyitott panel esetén rajzolódnak újra. A `?` ikonok az egyes mutatók angol nyelvű magyarázatát jelenítik meg.

A crashpont- és track-debug beállításokat verziózott `racelab.ui-settings` localStorage rekord tárolja. A 2-es verziónál régebbi beállítások migrációja minden overlayt és a crashpont-megjelenítést biztonságosan kikapcsolja.

### Többpályás statisztika

Minden pályagenerálás új `trackRunId` mérési futást indít akkor is, ha a seed változatlan. A statisztikai session saját `sessionId` értéket kap; a Clear Statistics új sessiont és új aktuális track-runt kezd. A snapshot külön tárolja a pillanatnyi, aktuális track-run, session- és globális rekordot, továbbá a pályahossz ezredrészével osztott normalizált score-okat.

A Statistics panel Scope választója két egyértelmű nézetet kínál: Current track és All tracks. A Track-by-track matrix családonként hasonlítja össze a rank, normalizált score, best progress vagy completed laps értékeket; nem készül külön Track Run lista. Legalább két pályánál megjelenik a consistency és az `averageNormalizedScore × consistencyScore` képlettel számolt generalization score. Az aggregáció csak új snapshot, scope-, metric-, matrix- vagy családszűrő-váltáskor számolódik újra.

A fő Metric választóban nincs too-slow rate vagy tooSlowCount; a nyers tooSlowCount továbbra is látható a Survival / crashes részben, és része a JSON/CSV exportnak. Az export ezen felül tartalmazza a session- és track-run azonosítókat, pályametaadatokat, elkülönített rekordokat, normalizált score-okat, completion rate-eket és eltelt időket.

A normalizált score nem külön fő Metric opció; továbbra is a többpályás összesítés, generalizáció és mátrix háttérmutatója. A Learning Curves grafikon egérgörgővel zoomolható, bal gombos húzással panorámázható, dupla kattintással vagy a `RESET ZOOM` gombbal állítható vissza.
