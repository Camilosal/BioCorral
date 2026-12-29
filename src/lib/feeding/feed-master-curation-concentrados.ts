/**
 * TANDA DE CONCENTRADOS COMERCIALES (oleada 28-dic-2026).
 *
 * Son las doce filas que el pin de honestidad mantenía en blanco porque ninguna etiqueta de saco colombiana
 * estaba verificada. Dejarlas vacías era la restricción que este incremento viene a quitar: la curación tiene
 * que dar confianza, no ahorrar trabajo. El diseño resuelve el dilema con tiers —`GARANTÍA DE ETIQUETA` >
 * `TÍPICO MULTI-FUENTE` > `PROXY`— de modo que un veredicto `no_generalizable` pasa a ser una cláusula dentro
 * de un valor típico publicado, no una celda vacía.
 *
 * REGLA DE ALMACENAMIENTO (la misma en las doce filas, pinada en `tests/feed-master-curation-concentrados.test.ts`):
 * 1. El valor guardado es el nivel MÁS BAJO publicado para ESA fase por al menos DOS familias editoriales
 *    distintas (o el piso absoluto cuando las demás familias publican niveles iguales o más altos para la misma
 *    fase). Cualquier cifra más baja de una sola familia se declara en `published_range`, no se guarda.
 * 2. Excepción deliberada: la materia seca se guarda en el extremo ALTO, porque es el divisor de todo lo demás
 *    y inflarla estrecha los nutrientes por kilo de MS.
 * 3. Si de un nutriente solo hay una familia, o el número se DERIVÓ (MJ→kcal, ED→EM, ancla de otra especie),
 *    la cláusula dice `proxy` y la fila entera baja a PROXY: el producto se juzga por su eslabón flojo.
 * 4. Ninguna fila afirma `GARANTÍA DE ETIQUETA`: no hay en el repositorio una etiqueta verificada de un
 *    producto colombiano. En granja la etiqueta manda igual, por el doble candado de `propagarCambioAlMaestro`.
 *
 * BASE ENERGÉTICA (ruling A-9, `docs/plan-formulador-dietas-a-rulings.md`): la columna aviar es AMEn de pollo.
 * Las guías de aves publican su propia energía metabolizable, así que las filas de ave anclan en documentos
 * aviares; las de mamífero guardan la ME de su propia especie y nunca se inflan desde una ED.
 *
 * CONVENCIÓN DE TEXTO: los números de las cláusulas van con coma decimal y punto de miles, como los lee el
 * productor colombiano; los resultados de las cuentas se escriben SIN separador de miles para que la prueba de
 * aritmética los compare con tolerancia de medio y no de cinco milésimas.
 */
import type { FilaPerfil } from "./feed-master-curation-batches";

const SESION = "2026-12-28";

/** Rutas verificadas el 28-dic-2026 (descarga + lectura del texto). Ninguna cita se escribió de memoria. */
const U_FAO_AVES = "fao.org/4/i3531e/i3531e06.pdf";
const U_FAORO = "fao.org/4/t1690e/t1690e.pdf";
const U_NRCS = "directives.nrcs.usda.gov/sites/default/files2/1719834722/Nutrient%20Management%20190-04,%20Feed%20and%20Animal%20Management%20for%20Poultry.pdf";
const U_UNIDO = "downloads.unido.org/ot/42/60/42600185/Poultry%20Feed%20Formulation%20and%20Feed%20Management%20Users%20manual%2020082026-V2.pdf";
const U_HN = "hngb.co.uk/uploadedresources/1652881742-use_this_one_-_brown_management_guide_feb_22__version_6.pdf";
const U_HL = "hyline.com/filesimages/Hy-Line-Products/Hy-Line-Product-PDFs/Brown/BRN%20STD%20ENG.pdf";
const U_LOH = "lohmann-breeders.com/files/downloads/MG/Cage/LB_MG_Cage_LSL-Classic_EN.pdf";
const U_HUB = "hubbardbreeders.com/library?pdf=16012";
const U_ROSSPS = "en.aviagen.com/assets/Tech_Center/Ross_PS/Ross308-ParentStock-NutritionSpecifications-2021-EN.pdf";
const U_ROSSL = "aviagen.com/assets/Tech_Center/Ross_Broiler/Ross-BroilerNutritionSpecifications2022-EN.pdf";
const U_COBB = "cobbgenetics.com/assets/Cobb-Files/2022-Cobb500-Broiler-Performance-Nutrition-Supplement.pdf";
const U_FENAVI = "fenavi.org/wp-content/uploads/2026/07/DA-42-Practicas-Alternativas-de-Alimentacion_05.pdf";
const U_UDENAR = "sired.udenar.edu.co/12950/1/10956.pdf";
const U_MSU = "poultry.msstate.edu/pdf/extension/feeding_quail.pdf";
const U_ACES = "aces.edu/wp-content/uploads/2019/06/ANR-1343-Feeding-Game-Birds_071621L-G.pdf";
const U_REDA = "redalyc.org/pdf/1797/179713985002.pdf";
const U_MERCK = "merckvetmanual.com/multimedia/table/nutrient-requirements-of-pekin-ducks";
const U_GRAINS = "grains.org/wp-content/uploads/2018/06/Chapter-20.pdf";
const U_NRCU = "bioterio.facmed.unam.mx/docs/Nutrition_Requirements.pdf";
const U_SIELO = "scielo.sa.cr/j/am/a/DJQf97wzqmKMzT49XJnfRSB/";
const U_IEST = "plataformaiestphuando.com/wp-content/uploads/2023/02/nutricion-y-alimentacion-de-cuyes.pdf";
const U_FEDIAF = "europeanpetfood.org/wp-content/uploads/2024/11/FEDIAF-Nutritional-Guidelines-for-Feeding-Pet-Rabbits_NEW.pdf";
const U_PMC = "pmc.ncbi.nlm.nih.gov/articles/PMC7150213/";

const C_FAO_AVES = `https://${U_FAO_AVES} — FAO «Small-scale poultry production», Cap. 4, TABLA 1 «General nutrient requirements» (encabezado: 90 percent dry matter; nota: Adapted from National Research Council, 1994)`;
const C_FAORO = `https://${U_FAORO} — FAO «Rabbits for rural youth», TABLE 22 (columna Mixed; «assumed to contain 89 percent dry matter»)`;
const C_NRCS = `https://${U_NRCS} — USDA-NRCS 190-04, Table 1 «Nutrient requirements of poultry» (encabezado 90% dry matter; Layer 100 y Broiler 3-6 wk y Duck 2-7 wk)`;
const C_UNIDO = `https://${U_UNIDO} — UNIDO «Poultry Feed Formulation and Feed Management», Table 9 «Nutritional requirements of Layer chicken»: columnas Starter (0-14 sem) | Pre-Lay (15-18) | Layer 1 (18-45) | Layer 2 (45+), con la fila «Metabolizable Energy (kcal/kg)», Crude Protein, Calcium y Phosphorus; §3.2 fija que la humedad de todo concentrado debe quedar bajo 13 %`;
const C_HN = `https://${U_HN} — H&N Brown Nick Management Guide, Table 2 (Starter, Developer) y Table 10 (postura, columna 115 g/ave/día; filas «Digestible Lysine» y «Digestible Met+Cys») `;
const C_HL = `https://${U_HL} — Hy-Line Brown Standard (inglés), tabla de nutrición por fase: STARTER 1 | STARTER 2 | GROWER | DEVELOPER | PRE-LAY (ME kcal/kg, CP, Ca, Av P, SID Lys, SID M+C; nota «Standardized Ileal Digestible Amino Acids») `;
const C_LOH = `https://${U_LOH} — Lohmann LSL-Classic Management Guide (jaula), Table 10 (nutrientes por fase con columna de 115 g/ave/día; «Digestible Lysine», «Digestible Met+Cys», «Available Phosphorus») `;
const C_HUB = `https://${U_HUB} — Hubbard management guide, Table 3 (niveles nutricionales % sobre dieta: Starter, Grower, Breeder I; columnas de aminoácidos digestibles) `;
const C_ROSSPS = `https://${U_ROSSPS} — Aviagen Ross 308 Parent Stock, Nutrition Specifications 2021 (fase de producción: ME declarada, CP, Ca, P disponible, lisina digestible, Met+Cys digestible) `;
const C_ROSSL = `https://${U_ROSSL} — Aviagen Ross 308 Broiler, Nutrition Specifications 2022, Table 2 (Grower: ME kcal/kg, CP, Ca total, P disponible, lisina digestible, Met+Cys digestible) `;
const C_COBB = `https://${U_COBB} — Cobb 500 Broiler Performance & Nutrition Supplement 2022, tabla de nutrición (Grower 1 / Grower 2: Energy AMEn, CP, Ca, av P, dig Lys, dig M+C; la leyenda declara «Energy system is based on AMEn») `;
const C_FENAVI = `https://${U_FENAVI} — FENAVI Documento Auxiliante 42 «Prácticas alternativas de alimentación», Tabla 4 (Cobb 500: Inicio, Crecimiento, Finalización; EM kcal/kg, PC, Ca, P disponible, lisina, Met+Cist) `;
const C_UDENAR = `https://${U_UDENAR} — UdeNar, tesis de nutrición de codorniz, Tabla 5 «Requerimientos nutricionales»: Iniciador (Kcal-EM/Kg 2832, PC 18,0, Ca 0,90, P disp 0,47) y Hembra en producción (2810-2920, PC 16,0-16,5, Ca 3,00-3,30, P disp 0,45-0,50) `;
const C_MSU = `https://${U_MSU} — Mississippi State Extension «Feeding Coturnix Quail» (Starter 24,0 % PC / Ca 0,85 / P 0,60 total; Layer 18,0 % PC / Ca 2,75 / P 0,65 total) `;
const C_ACES = `https://${U_ACES} — ACES ANR-1343 «Feeding Game Birds», Table 5 Japanese quail: Cruda 24-26, Jovenes 17-19, Adult Breeder 18-20 % PC; ME 1315 kcal/lb; Ca 0,80 / 0,70 / 2,50; Nonphytate P 0,30 / 0,25 / 0,35 (Lis y Met+Cys publicadas en base TOTAL) `;
const C_REDA = `https://${U_REDA} — Redalyc 179713985002, nivel energético y proteico en codorniz de postura (cita de García et al.: 2700 kcal EM/kg y 18 % PC para el periodo de postura) `;
const C_MERCK = `https://${U_MERCK} — Merck Veterinary Manual, tabla «Nutrient Requirements of Pekin Ducks» (Growing 2-7 wk: proteína 16, %, Ca 0,60, P disponible 0,30, ME 3.000 kcal/kg) `;
const C_GRAINS = `https://${U_GRAINS} — US Grains Council, «Nutrient Requirements of Waterfowl», Cap. 20 Table 1 (Pekin: Starter d1-15 y Grower d15-35; AME 2.900-3.000 kcal/kg, Ca 0,65, P disponible 0,32; la tabla no publica proteína cruda) `;
const C_NRCU = `https://${U_NRCU} — NRC 1995 «Nutrient Requirements of Lab Animals», cap. Guinea pigs, TABLE 4-1 (por kg de dieta: proteína 180 g, fibra 150 g, calcio 8 g, fósforo 4 g, lisina 8,4 g; aminoácidos en base total) `;
const C_SIELO = `https://${U_SIELO} — SciELO Agronomía Mesoamericana, «Requerimientos energéticos del cuy»: PC 16-19 %, ED 2700-3000 kcal/kg MS, «la EM puede estimarse como el 0,8 a 0,85 de la ED», EM 3000-3100 kcal/kg MS según NRC 1995 y Vignale `;
const C_IEST = `https://${U_IEST} — IEST Huando «Nutrición y alimentación de cuyes», tabla de requerimientos (MAT. SECA % máximo 90,000; proteína mínimo 18,000; fibra mínimo 10,000; Ca mínimo 0,800; P 0,800; ED conejos 2,800 Mcal/kg) `;
const C_FEDIAF = `https://${U_FEDIAF} — FEDIAF Guidelines for Feeding Pet Rabbits, Table IV-1 (Growth: proteína mínima 150 g/kg, Ca 5 g/kg, P 4 g/kg, fibra 140-160 g/kg, grasa 30-50 g/kg; humedad 12 %; la energía publicada es digestiva, no metabolizable) `;
const C_PMC = `https://${U_PMC} — Suckow, Brammer, Rush y Chrisp (2007) «Biology and Diseases of Rabbits», Laboratory Animal Medicine, Table VII «Nutrient Requirements of Rabbits Fed ad libitum», columna Growth: digestible energy 2500 kcal/kg, crude protein 16,0 %, crude fiber 10-12 %, fat 2 %, Calcium 0,4 %, Phosphorus 0,22 %; nota a: tomado de Subcommittee on Rabbit Nutrition (1977), y la energía está publicada como DIGESTIBLE`;

/** Atajo: todas las cifras de alimento van «tal cual → MS» con el divisor que la propia fila guarda en MS. */

export const TANDA_CONCENTRADOS: FilaPerfil[] = [
  {
    ig: "IG-001", nombre: "Concentrado comercial de ponedoras", sesion: SESION,
    calidad: "TÍPICO MULTI-FUENTE", url: `https://${U_HN}`,
    celdas: {
      dryMatterPct: { valor: 90.0, rango: "MS 90 % tal cual en las dos tablas aviares",
        fuente: `${C_FAO_AVES} | ${C_NRCS}`,
        clause: "MS: típico multi-fuente (90,00 % tal cual; FAO y USDA-NRCS encabezan su tabla de aves con «90 percent dry matter», así que es el divisor de todo el perfil. Es el promedio de la categoría, no el análisis del lote)" },
      crudeProteinDmPct: { valor: 16.67, rango: "PB 15,0-17,0 % tal cual según la fase y la guía (UNIDO postura 1 16-17, postura 2 15-16; H&N 15,65 a 115 g)",
        fuente: `${C_FAO_AVES} | ${C_NRCS} | ${C_HN} | ${C_UNIDO}`,
        clause: "PB: típico multi-fuente (piso publicado 15,0 % tal cual en FAO y USDA-NRCS, que derivan ambas de NRC 1994; H&N 15,65 y UNIDO 15-17 confirman el nivel y suben, no bajan; 15,0 ÷ 0,90 = 16,67 % MS)" },
      energyKcalKgDm: { valor: 3056, rango: "EM 2700-2800 kcal/kg tal cual (UNIDO fase 2 2700-2750, H&N 2758, FAO/NRCS 2900)",
        fuente: `${C_UNIDO} | ${C_HN}`,
        clause: "EM: típico multi-fuente (2750 kcal/kg tal cual, el extremo bajo de la banda de UNIDO para gallina en postura, corroborado por los 2758 de H&N a 115 g/ave; FAO y NRCS publican 2900, más alto; 2750 ÷ 0,90 = 3056 kcal/kg MS, base metabolizable aviar)" },
      calciumDmPct: { valor: 3.61, rango: "Ca 3,25-4,0 % tal cual (H&N y Lohmann 3,57 a 115 g; UNIDO 3,5-4,0)",
        fuente: `${C_FAO_AVES} | ${C_NRCS} | ${C_HN} | ${C_LOH}`,
        clause: "Ca: típico multi-fuente (piso 3,25 % tal cual en FAO y USDA-NRCS; las guías de ponedoras publicadas piden más, 3,57 en H&N y Lohmann y 3,5-4,0 en UNIDO, y ese nivel es requisito de la etapa, no composición medida; 3,25 ÷ 0,90 = 3,61 % MS)" },
      availablePhosphorusDmPct: { valor: 0.28, rango: "P no fitínico 0,25 % tal cual (FAO, NRCS); Lohmann 0,37 sin fitasa; UNIDO 0,40",
        fuente: `${C_FAO_AVES} | ${C_NRCS} | ${C_LOH}`,
        clause: "P disp: típico multi-fuente (0,25 % tal cual de fósforo no fitínico, el piso que publican FAO y USDA-NRCS; Lohmann fija 0,37 y UNIDO 0,40 sin fitasa; 0,25 ÷ 0,90 = 0,28 % MS)" },
      totalPhosphorusDmPct: { valor: 0.58, rango: "P total 0,52 % tal cual a 115 g/ave/día en las dos guías de ponedoras",
        fuente: `${C_HN} | ${C_LOH}`,
        clause: "P total: típico multi-fuente (0,52 % tal cual, la misma cifra que publican H&N y Lohmann en su columna de 115 g/ave/día; 0,52 ÷ 0,90 = 0,58 % MS)" },
      lysineDigDmPct: { valor: 0.7, rango: "Lis digestible 0,63 (H&N) a 0,70 % tal cual (Lohmann)",
        fuente: `${C_HN} | ${C_LOH}`,
        clause: "Lis: típico multi-fuente (0,63 % tal cual en la fila «Digestible Lysine» de H&N; Lohmann publica 0,70 digestible, más alto, así que se guarda el bajo; 0,63 ÷ 0,90 = 0,70 % MS, base digestible declarada por las dos guías)" },
      metCysDigDmPct: { valor: 0.63, rango: "Met+Cys digestible 0,57 (H&N) a 0,63 % tal cual (Lohmann)",
        fuente: `${C_HN} | ${C_LOH}`,
        clause: "Met+Cys: típico multi-fuente (0,57 % tal cual en la fila «Digestible Met+Cys» de H&N; Lohmann 0,63 digestible; 0,57 ÷ 0,90 = 0,63 % MS, base digestible declarada)" },
    },
    notas: "Concentrado comercial de postura: valor TÍPICO multi-fuente de la categoría, no es la garantía del saco que usted compró. La autoridad sigue siendo la etiqueta de este lote (fabricante, etapa, fecha): cárguela en la ficha de su inventario y el formulador usa sus números, con prioridad sobre este promedio. Ningún otro balanceado la reemplaza. Los valores vienen de tablas de manejo aviar (FAO, USDA-NRCS, H&N, Lohmann, UNIDO) convertidas a base materia seca con 90,00 % de MS.",
  },
  {
    ig: "IG-002", nombre: "Concentrado comercial prepostura", sesion: SESION,
    calidad: "TÍPICO MULTI-FUENTE", url: `https://${U_HL}`,
    celdas: {
      dryMatterPct: { valor: 90.0, rango: "MS 90 % tal cual en las dos tablas aviares",
        fuente: `${C_FAO_AVES} | ${C_NRCS}`,
        clause: "MS: típico multi-fuente (90,00 % tal cual, el nivel que encabeza la tabla de aves de FAO y USDA-NRCS; no es el análisis del lote)" },
      crudeProteinDmPct: { valor: 18.11, rango: "PB 16,30 % tal cual (Hy-Line PRE-LAY) a 17,50 (H&N, Lohmann) y 17-18 (UNIDO)",
        fuente: `${C_HL} | ${C_HN} | ${C_LOH} | ${C_UNIDO}`,
        clause: "PB: típico multi-fuente (16,30 % tal cual en la columna PRE-LAY de Hy-Line, el piso de la fase; H&N y Lohmann publican 17,50 y UNIDO 17-18, todos más altos; 16,30 ÷ 0,90 = 18,11 % MS)" },
      energyKcalKgDm: { valor: 2944, rango: "EM 2650-2800 kcal/kg tal cual (Hy-Line pre-postura 2650/2800, Lohmann 2700-2750, H&N y UNIDO 2750-2800)",
        fuente: `${C_HL} | ${C_LOH} | ${C_HN}`,
        clause: "EM: típico multi-fuente (2650 kcal/kg tal cual, el extremo bajo de la columna PRE-LAY de Hy-Line; Lohmann 2700-2750 e H&N 2750-2800 corroboran la fase por arriba; 2650 ÷ 0,90 = 2944 kcal/kg MS, ME aviar)" },
      calciumDmPct: { valor: 2.22, rango: "Ca 2,00-2,50 % tal cual (H&N y UNIDO 2,00; Lohmann igual; Hy-Line 2,50)",
        fuente: `${C_HN} | ${C_UNIDO} | ${C_HL}`,
        clause: "Ca: típico multi-fuente (2,00 % tal cual en la fase pre-postura de H&N y del manual de UNIDO; Hy-Line publica 2,50, más alto, así que se guarda el bajo; 2,00 ÷ 0,90 = 2,22 % MS). El pre-postura sube el calcio antes del primer huevo, pero el nivel exacto del saco solo lo fija la etiqueta" },
      availablePhosphorusDmPct: { valor: 0.44, rango: "P disponible 0,40 (Lohmann) a 0,45 % tal cual (H&N, UNIDO); Hy-Line 0,42",
        fuente: `${C_LOH} | ${C_HN} | ${C_UNIDO} | ${C_HL}`,
        clause: "P disp: típico multi-fuente (0,40 % tal cual en Lohmann pre-postura, el piso; H&N y UNIDO 0,45, Hy-Line 0,42; 0,40 ÷ 0,90 = 0,44 % MS)" },
      totalPhosphorusDmPct: { valor: 0.67, rango: "P total 0,60 % tal cual (Lohmann); H&N 0,65",
        fuente: `${C_LOH} | ${C_HN}`,
        clause: "P total: típico multi-fuente (0,60 % tal cual en Lohmann, el piso de las dos guías; H&N publica 0,65; 0,60 ÷ 0,90 = 0,67 % MS)" },
      lysineDigDmPct: { valor: 0.78, rango: "Lis digestible 0,70 % tal cual (H&N «Dig. Lysine», Lohmann) a 0,75 (Hy-Line SID)",
        fuente: `${C_HN} | ${C_LOH} | ${C_HL}`,
        clause: "Lis: típico multi-fuente (0,70 % tal cual digestible, cifra que publican igual H&N y Lohmann para la fase; Hy-Line 0,75 SID; 0,70 ÷ 0,90 = 0,78 % MS, base digestible declarada)" },
      metCysDigDmPct: { valor: 0.62, rango: "Met+Cys digestible 0,56 (H&N), 0,63 (Lohmann), 0,68 (Hy-Line SID) % tal cual",
        fuente: `${C_HN} | ${C_LOH} | ${C_HL}`,
        clause: "Met+Cys: típico multi-fuente (0,56 % tal cual en «Dig. M+C» de H&N, el piso; Lohmann 0,63 y Hy-Line 0,68; 0,56 ÷ 0,90 = 0,62 % MS, base digestible)" },
    },
    notas: "Concentrado prepostura: etapa aparte entre desarrollo y postura, y este es un valor TÍPICO multi-fuente de la categoría, no es la etiqueta del lote. El calcio que trae solo lo dice la etiqueta de su saco: no se hereda ni del de postura ni del de desarrollo. Cárguelo en la ficha del inventario y el formulador lo usa por encima de este promedio. Sin esos números, la dieta se arma con el piso publicado, que es la forma conservadora de no sobreestimar el calcio.",
  },
  {
    ig: "IG-003", nombre: "Concentrado comercial de desarrollo", sesion: SESION,
    calidad: "TÍPICO MULTI-FUENTE", url: `https://${U_HN}`,
    celdas: {
      dryMatterPct: { valor: 90.0, rango: "MS 90 % tal cual en las dos tablas aviares",
        fuente: `${C_FAO_AVES} | ${C_NRCS}`,
        clause: "MS: típico multi-fuente (90,00 % tal cual según el encabezado de la tabla aviar de FAO y USDA-NRCS; es el divisor del perfil, no el análisis del lote)" },
      crudeProteinDmPct: { valor: 16.11, rango: "PB 14,50 % tal cual (H&N Developer) a 15,50 (Lohmann) y 15,00 (Hy-Line DEVELOPER)",
        fuente: `${C_HN} | ${C_LOH} | ${C_HL}`,
        clause: "PB: típico multi-fuente (14,50 % tal cual en la columna Developer de H&N, el piso de la fase; Lohmann 15,0-15,5 y Hy-Line 15,00 están por encima; 14,50 ÷ 0,90 = 16,11 % MS)" },
      energyKcalKgDm: { valor: 2889, rango: "EM 2600-2800 kcal/kg tal cual (Hy-Line developer 2600/2750, Lohmann 2700-2750, H&N y UNIDO 2750-2800)",
        fuente: `${C_HL} | ${C_LOH} | ${C_HN}`,
        clause: "EM: típico multi-fuente (2600 kcal/kg tal cual, el extremo bajo de la columna DEVELOPER de Hy-Line, que es la cifra más baja publicada para la fase; Lohmann 2700-2750 e H&N 2750-2800 la corroboran por arriba; 2600 ÷ 0,90 = 2889 kcal/kg MS, ME aviar)" },
      calciumDmPct: { valor: 1.0, rango: "Ca 0,90 % tal cual en las tres guías de levante",
        fuente: `${C_HN} | ${C_LOH} | ${C_HL}`,
        clause: "Ca: típico multi-fuente (0,90 % tal cual, el mismo valor que publican H&N Developer, Lohmann de levante y Hy-Line DEVELOPER; 0,90 ÷ 0,90 = 1,00 % MS)" },
      availablePhosphorusDmPct: { valor: 0.41, rango: "P disponible 0,37 % tal cual (H&N, Lohmann); Hy-Line 0,38",
        fuente: `${C_HN} | ${C_LOH} | ${C_HL}`,
        clause: "P disp: típico multi-fuente (0,37 % tal cual, cifra coincidente en H&N y Lohmann para el levante; Hy-Line 0,38; 0,37 ÷ 0,90 = 0,41 % MS)" },
      totalPhosphorusDmPct: { valor: 0.64, rango: "P total 0,58 % tal cual en las dos guías de ponedoras en levante",
        fuente: `${C_HN} | ${C_LOH}`,
        clause: "P total: típico multi-fuente (0,58 % tal cual, igual en H&N Developer y en la tabla de levante de Lohmann; 0,58 ÷ 0,90 = 0,64 % MS)" },
      lysineDigDmPct: { valor: 0.59, rango: "Lis digestible 0,53 (H&N), 0,56 (Lohmann), 0,62 (Hy-Line SID) % tal cual",
        fuente: `${C_HN} | ${C_LOH} | ${C_HL}`,
        clause: "Lis: típico multi-fuente (0,53 % tal cual en «Dig. Lysine» de H&N Developer, el piso; Lohmann 0,56 y Hy-Line 0,62 SID; 0,53 ÷ 0,90 = 0,59 % MS, base digestible declarada)" },
      metCysDigDmPct: { valor: 0.53, rango: "Met+Cys digestible 0,48 (Lohmann), 0,50 (H&N), 0,52 (Hy-Line SID) % tal cual",
        fuente: `${C_LOH} | ${C_HN} | ${C_HL}`,
        clause: "Met+Cys: típico multi-fuente (0,48 % tal cual en Lohmann de levante, el piso; H&N 0,50 y Hy-Line 0,52; 0,48 ÷ 0,90 = 0,53 % MS, base digestible)" },
    },
    notas: "Concentrado de desarrollo de pollitas: valor TÍPICO multi-fuente tomado de las guías de manejo de H&N, Lohmann, Hy-Line y UNIDO; no es la garantía del saco. Sin leer la etiqueta no se sabe si la proteína y la energía de SU producto corresponden a esta fase, así que la autoridad sigue siendo el análisis del lote: cárguelo en la ficha y el formulador lo prefiere. El nivel bajo de proteína y energía del levante es deliberado en las guías; no lo compare con el de postura.",
  },
  {
    ig: "IG-004", nombre: "Concentrado comercial de iniciación", sesion: SESION,
    calidad: "TÍPICO MULTI-FUENTE", url: `https://${U_HN}`,
    celdas: {
      dryMatterPct: { valor: 90.0, rango: "MS 90 % tal cual en las dos tablas aviares",
        fuente: `${C_FAO_AVES} | ${C_NRCS}`,
        clause: "MS: típico multi-fuente (90,00 % tal cual, el nivel que encabeza la tabla aviar de FAO y USDA-NRCS; divisor del perfil)" },
      crudeProteinDmPct: { valor: 20.0, rango: "PB 18,0-20,0 % tal cual (UNIDO Starter 18-20, Hy-Line 18,52, Lohmann 19-20, H&N 20,00)",
        fuente: `${C_UNIDO} | ${C_HL} | ${C_HN} | ${C_LOH}`,
        clause: "PB: típico multi-fuente (18,0 % tal cual, el piso de la banda Starter de UNIDO; Hy-Line 18,52, Lohmann 19-20 e H&N 20,00 publican más; 18,0 ÷ 0,90 = 20,00 % MS)" },
      energyKcalKgDm: { valor: 3111, rango: "EM 2800-2900 kcal/kg tal cual (UNIDO 2800-2850, Lohmann 2860, H&N e Hy-Line 2900)",
        fuente: `${C_UNIDO} | ${C_LOH} | ${C_HN} | ${C_HL}`,
        clause: "EM: típico multi-fuente (2800 kcal/kg tal cual, el extremo bajo de la banda Starter de UNIDO; Lohmann 2860, H&N e Hy-Line 2900; 2800 ÷ 0,90 = 3111 kcal/kg MS, ME aviar)" },
      calciumDmPct: { valor: 1.11, rango: "Ca 1,00 % tal cual (UNIDO Starter); las guías de manejo fijan 1,05",
        fuente: `${C_UNIDO} | ${C_HN} | ${C_HL}`,
        clause: "Ca: típico multi-fuente (1,00 % tal cual en la tabla de iniciación de UNIDO, el piso frente a los 1,05 de las guías de H&N y Hy-Line; 1,00 ÷ 0,90 = 1,11 % MS)" },
      availablePhosphorusDmPct: { valor: 0.5, rango: "P disponible 0,45-0,50 % tal cual (UNIDO, Hy-Line); H&N 0,48",
        fuente: `${C_UNIDO} | ${C_HL} | ${C_HN}`,
        clause: "P disp: típico multi-fuente (0,45 % tal cual, el piso de la banda de UNIDO y de la columna Starter 1 de Hy-Line; H&N 0,48; 0,45 ÷ 0,90 = 0,50 % MS)" },
      totalPhosphorusDmPct: { valor: 0.83, rango: "P total 0,75 % tal cual en las dos guías de ponedoras para el arranque",
        fuente: `${C_HN} | ${C_LOH}`,
        clause: "P total: típico multi-fuente (0,75 % tal cual en H&N Starter y en la tabla de arranque de Lohmann; 0,75 ÷ 0,90 = 0,83 % MS)" },
      lysineDigDmPct: { valor: 1.08, rango: "Lis digestible 0,97 (Hubbard Starter), 0,98 (H&N), 1,00 (Hy-Line, Lohmann) % tal cual",
        fuente: `${C_HUB} | ${C_HN} | ${C_HL} | ${C_LOH}`,
        clause: "Lis: típico multi-fuente (0,97 % tal cual en la fila de lisina digestible de Hubbard Starter, el piso; H&N 0,98, Hy-Line y Lohmann 1,00 SID; 0,97 ÷ 0,90 = 1,08 % MS, base digestible declarada)" },
      metCysDigDmPct: { valor: 0.76, rango: "Met+Cys digestible 0,68 (H&N), 0,75 (Lohmann), 0,80 (Hubbard) % tal cual",
        fuente: `${C_HN} | ${C_LOH} | ${C_HUB}`,
        clause: "Met+Cys: típico multi-fuente (0,68 % tal cual en «Dig. M/C» de H&N Starter, el piso; Lohmann 0,75 y Hubbard 0,80 digestible; 0,68 ÷ 0,90 = 0,76 % MS, base digestible)" },
    },
    notas: "Concentrado de iniciación para pollitas: valor TÍPICO multi-fuente del arranque aviar (UNIDO, H&N, Hy-Line, Lohmann, Hubbard); no es la garantía del saco. No es el mismo producto que el de desarrollo ni que el de codorniz: cambia la especie y la granulometría, y con ellas la molienda y el nivel de arranque. La composición definitiva se lee de la etiqueta de este lote; cárguela en la ficha del inventario y el sistema la usa antes que este promedio.",
  },
  {
    ig: "IG-005", nombre: "Concentrado comercial para reproductoras", sesion: SESION,
    calidad: "TÍPICO MULTI-FUENTE", url: `https://${U_HUB}`,
    celdas: {
      dryMatterPct: { valor: 90.0, rango: "MS 90 % tal cual en las dos tablas aviares",
        fuente: `${C_FAO_AVES} | ${C_NRCS}`,
        clause: "MS: típico multi-fuente (90,00 % tal cual, el nivel de materia seca que encabeza la tabla aviar de FAO y USDA-NRCS)" },
      crudeProteinDmPct: { valor: 15.56, rango: "PB 14,0 % tal cual (Hubbard Breeder I, mínimo) a 15,0 (Ross 308 PS)",
        fuente: `${C_HUB} | ${C_ROSSPS}`,
        clause: "PB: típico multi-fuente (14,0 % tal cual, el mínimo que Hubbard publica para Breeder I; Ross 308 Parent Stock fija 15,0, más alto, así que se guarda el bajo; 14,0 ÷ 0,90 = 15,56 % MS)" },
      energyKcalKgDm: { valor: 3056, rango: "EM 2750 kcal/kg tal cual (Hubbard) a 2800 (Ross 308 PS, ME declarada)",
        fuente: `${C_HUB} | ${C_ROSSPS}`,
        clause: "EM: típico multi-fuente (2750 kcal/kg tal cual en Hubbard Breeder I, el piso; Ross 308 Parent Stock publica 2800 de energía metabolizable declarada; 2750 ÷ 0,90 = 3056 kcal/kg MS)" },
      calciumDmPct: { valor: 3.21, rango: "Ca 2,89 % tal cual (Hubbard Breeder I, mínimo) a 3,00 (Ross 308 PS)",
        fuente: `${C_HUB} | ${C_ROSSPS}`,
        clause: "Ca: típico multi-fuente (2,89 % tal cual, el mínimo de Hubbard para la fase de producción; Ross 308 PS 3,00; 2,89 ÷ 0,90 = 3,21 % MS). Acá es donde más difiere un producto de otro: manda la etiqueta del lote, no este número" },
      availablePhosphorusDmPct: { valor: 0.4, rango: "P disponible 0,36 % tal cual, valor coincidente en las dos casas genéticas",
        fuente: `${C_HUB} | ${C_ROSSPS}`,
        clause: "P disp: típico multi-fuente (0,36 % tal cual de fósforo disponible, el mismo número que publican Hubbard Breeder I y Ross 308 Parent Stock; 0,36 ÷ 0,90 = 0,40 % MS)" },
      lysineDigDmPct: { valor: 0.67, rango: "Lis digestible 0,60 (Hubbard) a 0,62 % tal cual (Ross 308 PS)",
        fuente: `${C_HUB} | ${C_ROSSPS}`,
        clause: "Lis: típico multi-fuente (0,60 % tal cual en la fila de lisina digestible de Hubbard; Ross 308 PS 0,62 digestible; 0,60 ÷ 0,90 = 0,67 % MS, base digestible declarada)" },
      metCysDigDmPct: { valor: 0.66, rango: "Met+Cys digestible 0,59 (Hubbard) a 0,62 % tal cual (Ross 308 PS)",
        fuente: `${C_HUB} | ${C_ROSSPS}`,
        clause: "Met+Cys: típico multi-fuente (0,59 % tal cual en la fila digestible de Hubbard Breeder I; Ross 308 PS 0,62; 0,59 ÷ 0,90 = 0,66 % MS, base digestible)" },
    },
    notas: "Concentrado para reproductoras: valor TÍPICO multi-fuente de las dos casas genéticas que publican especificación de parent stock (Hubbard y Aviagen Ross 308 PS); no es la garantía del saco. La etiqueta manda sobre calcio y microminerales, donde más difiere un producto de otro, y el de reproductoras no es intercambiable con el de postura. Con los números del cargados a nivel de granja se formula con prioridad; con este promedio se formula solo como aproximación declarada.",
  },
  {
    ig: "IG-120", nombre: "Concentrado comercial de pollo de engorde", sesion: SESION,
    calidad: "TÍPICO MULTI-FUENTE", url: `https://${U_COBB}`,
    celdas: {
      dryMatterPct: { valor: 90.0, rango: "MS 90 % tal cual en las dos tablas aviares",
        fuente: `${C_FAO_AVES} | ${C_NRCS}`,
        clause: "MS: típico multi-fuente (90,00 % tal cual, el nivel de materia seca que FAO y USDA-NRCS ponen como encabezado de su tabla de aves; divisor del perfil)" },
      crudeProteinDmPct: { valor: 20.0, rango: "PB 18,0-21,5 % tal cual en la banda de crecimiento (Cobb Grower 2 18-19, FENAVI 19-20, UNIDO 19-21, FAO/NRCS 20, Ross 21,5)",
        fuente: `${C_COBB} | ${C_FENAVI} | ${C_FAO_AVES} | ${C_ROSSL}`,
        clause: "PB: típico multi-fuente (18,0 % tal cual, el piso de la banda Grower 2 de Cobb; FENAVI 19-20, FAO y NRCS 20 y Ross 21,5 publican más; 18,0 ÷ 0,90 = 20,00 % MS)" },
      energyKcalKgDm: { valor: 3278, rango: "EM 2950-3200 kcal/kg tal cual (Cobb Grower 1 AMEn 2950, FENAVI 3025, Ross 3050, UNIDO 3100, FAO 3200)",
        fuente: `${C_COBB} | ${C_FENAVI} | ${C_ROSSL}`,
        clause: "EM: típico multi-fuente (2950 kcal/kg tal cual en Cobb Grower 1, cuya leyenda declara que el sistema energético es AMEn de pollo; FENAVI 3025 y Ross 3050 están por encima; 2950 ÷ 0,90 = 3278 kcal/kg MS)" },
      calciumDmPct: { valor: 0.82, rango: "Ca 0,74 % tal cual (Cobb Grower 2, piso) a 0,90 (FAO, NRCS); Ross 0,75, FENAVI 0,84",
        fuente: `${C_COBB} | ${C_FAO_AVES} | ${C_ROSSL} | ${C_FENAVI}`,
        clause: "Ca: típico multi-fuente (0,74 % tal cual en Cobb Grower 2, el piso de las cuatro publicaciones; Ross 0,75, FENAVI 0,84, FAO y NRCS 0,90; 0,74 ÷ 0,90 = 0,82 % MS)" },
      availablePhosphorusDmPct: { valor: 0.39, rango: "P disponible 0,35 % tal cual (FAO, NRCS a 3-6 semanas, piso); Cobb 0,37, Ross 0,42",
        fuente: `${C_FAO_AVES} | ${C_NRCS} | ${C_COBB} | ${C_ROSSL}`,
        clause: "P disp: típico multi-fuente (0,35 % tal cual de fósforo disponible, el piso que publican FAO y USDA-NRCS para 3-6 semanas; Cobb 0,37 y Ross 0,42; 0,35 ÷ 0,90 = 0,39 % MS)" },
      lysineDigDmPct: { valor: 1.18, rango: "Lis digestible 1,06 (Cobb, piso), 1,12 (FENAVI), 1,18 (Ross) % tal cual",
        fuente: `${C_COBB} | ${C_FENAVI} | ${C_ROSSL}`,
        clause: "Lis: típico multi-fuente (1,06 % tal cual en la fila de lisina digestible de Cobb Grower; FENAVI 1,12 y Ross 1,18; 1,06 ÷ 0,90 = 1,18 % MS, base digestible declarada)" },
      metCysDigDmPct: { valor: 0.91, rango: "Met+Cys digestible 0,82 (Cobb, piso), 0,85 (FENAVI), 0,92 (Ross) % tal cual",
        fuente: `${C_COBB} | ${C_FENAVI} | ${C_ROSSL}`,
        clause: "Met+Cys: típico multi-fuente (0,82 % tal cual en Cobb Grower, el piso de las tres casas; FENAVI 0,85 y Ross 0,92; 0,82 ÷ 0,90 = 0,91 % MS, base digestible)" },
    },
    notas: "Concentrado de engorde: valor TÍPICO multi-fuente de la banda de crecimiento (Cobb, Ross, FENAVI, UNIDO, FAO); no es la garantía del saco. Una sola entrada del maestro cubre dos fases —inicio y finalización— con números distintos, así que registre cada fase por separado desde su etiqueta para formular con la suya. Si el producto trae coccidiostato, confirme el tiempo de retiro antes del sacrificio: ninguna tabla de manejo lo sustituye.",
  },
  {
    ig: "IG-121", nombre: "Concentrado comercial codorniz cría / iniciación", sesion: SESION,
    calidad: "TÍPICO MULTI-FUENTE", url: `https://${U_UDENAR}`,
    celdas: {
      dryMatterPct: { valor: 90.0, rango: "MS 88-90 % tal cual: ninguna guía de codorniz publica la humedad de su balanceado, se adopta la base aviar del concentrado seco",
        fuente: `${C_FAO_AVES} | ${C_NRCS} | ${C_UNIDO}`,
        clause: "MS: típico multi-fuente (90,00 % tal cual. Las tablas de codorniz no publican la materia seca del pellete, así que se adopta la base del balanceado aviar seco que fijan FAO, USDA-NRCS y UNIDO; la salvedad va en la nota de la ficha)" },
      crudeProteinDmPct: { valor: 20.0, rango: "PB 18,0 % tal cual (UdeNar Iniciador, mínimo) a 24-26 (ACES) y 24 (MSU); la etapa pide 24 % MS",
        fuente: `${C_UDENAR} | ${C_ACES} | ${C_MSU}`,
        clause: "PB: típico multi-fuente (18,0 % tal cual en el iniciador de codorniz según UdeNar, el piso; ACES publica 24-26 y Mississippi State 24, mucho más alto porque la etapa lo exige; 18,0 ÷ 0,90 = 20,00 % MS)" },
      energyKcalKgDm: { valor: 3147, rango: "EM 2832 kcal/kg tal cual (UdeNar); ACES 1315 kcal/lb x 2,2046 = 2899",
        fuente: `${C_UDENAR} | ${C_ACES}`,
        clause: "EM: típico multi-fuente (2832 kcal/kg tal cual, la columna «Kcal-EM/Kg» del iniciador en UdeNar; la tabla de ACES llega a 2899 kcal/kg desde 1315 kcal/lb, más alto; 2832 ÷ 0,90 = 3147 kcal/kg MS, energía metabolizable declarada)" },
      calciumDmPct: { valor: 0.89, rango: "Ca 0,80 % tal cual (ACES, piso); MSU 0,85; UdeNar 0,90-1,00",
        fuente: `${C_ACES} | ${C_MSU} | ${C_UDENAR}`,
        clause: "Ca: típico multi-fuente (0,80 % tal cual en ACES para codorniz joven, el piso; Mississippi State 0,85 y UdeNar 0,90-1,00; 0,80 ÷ 0,90 = 0,89 % MS)" },
      availablePhosphorusDmPct: { valor: 0.33, rango: "P no fitínico 0,30 % tal cual (ACES, piso); UdeNar 0,47-0,50. MSU publica fósforo TOTAL y por eso no alimenta esta columna",
        fuente: `${C_ACES} | ${C_UDENAR}`,
        clause: "P disp: típico multi-fuente (0,30 % tal cual en la fila «Nonphytate Phosphorus» de ACES, el piso; UdeNar 0,47-0,50; 0,30 ÷ 0,90 = 0,33 % MS). Mississippi State queda fuera porque su cifra es fósforo total" },
    },
    notas: "Balanceado de arranque para codorniz (0-5 semanas): valor TÍPICO multi-fuente (UdeNar, ACES, Mississippi State); no es la garantía del saco. La etapa pide proteína de al menos 24 % MS y molienda fina para el pico de la cría recién nacida: note que el promedio publicado (20,00 % MS) queda POR DEBAJO de ese requisito, así que si su producto sí cumple la etiqueta, cárguela en la ficha o el formulador no encontrará dieta viable. Las dos cifras de la etapa solo se leen en la etiqueta del lote.",
  },
  {
    ig: "IG-122", nombre: "Concentrado comercial codorniz postura", sesion: SESION,
    calidad: "TÍPICO MULTI-FUENTE", url: `https://${U_UDENAR}`,
    celdas: {
      dryMatterPct: { valor: 90.0, rango: "MS 88-90 % tal cual: se adopta la base aviar del concentrado seco",
        fuente: `${C_FAO_AVES} | ${C_NRCS} | ${C_UNIDO}`,
        clause: "MS: típico multi-fuente (90,00 % tal cual, base del balanceado aviar seco según FAO, USDA-NRCS y UNIDO; las guías de codorniz no publican la humedad del pellete)" },
      crudeProteinDmPct: { valor: 17.78, rango: "PB 16,0 % tal cual (UdeNar hembra, mínimo) a 18 (Redalyc, MSU) y 18-20 (ACES)",
        fuente: `${C_UDENAR} | ${C_REDA} | ${C_ACES} | ${C_MSU}`,
        clause: "PB: típico multi-fuente (16,0 % tal cual en el mínimo de la hembra en producción según UdeNar, el piso; Redalyc cita 18, ACES 18-20 y Mississippi State 18; 16,0 ÷ 0,90 = 17,78 % MS)" },
      energyKcalKgDm: { valor: 3000, rango: "EM 2700-2920 kcal/kg tal cual (Redalyc 2700 para el periodo de postura; UdeNar 2810-2920)",
        fuente: `${C_REDA} | ${C_UDENAR}`,
        clause: "EM: típico multi-fuente (2700 kcal/kg tal cual, la cifra de energía metabolizable del periodo de postura citada por Redalyc a García et al.; UdeNar publica 2810-2920, más alto; 2700 ÷ 0,90 = 3000 kcal/kg MS)" },
      calciumDmPct: { valor: 2.78, rango: "Ca 2,50 % tal cual (ACES Adult Breeder, piso); MSU 2,75; UdeNar 3,00-3,30. La etapa requiere 2,8-4,0 % MS",
        fuente: `${C_ACES} | ${C_MSU} | ${C_UDENAR}`,
        clause: "Ca: típico multi-fuente (2,50 % tal cual en ACES para codorniz adulta reproductora, el piso; Mississippi State 2,75 y UdeNar 3,00-3,30; 2,50 ÷ 0,90 = 2,78 % MS)" },
      availablePhosphorusDmPct: { valor: 0.39, rango: "P no fitínico 0,35 % tal cual (ACES, piso); UdeNar 0,45-0,50",
        fuente: `${C_ACES} | ${C_UDENAR}`,
        clause: "P disp: típico multi-fuente (0,35 % tal cual de fósforo no fitínico en ACES; UdeNar 0,45-0,50; 0,35 ÷ 0,90 = 0,39 % MS)" },
    },
    notas: "Balanceado de postura para codorniz (de 5 semanas en adelante): valor TÍPICO multi-fuente (UdeNar, ACES, Redalyc, Mississippi State); no es la garantía del saco. La etapa requiere calcio entre 2,8 y 4,0 % MS —eso es un requisito, no la composición del producto— y el promedio publicado (2,78 % MS) apenas lo alcanza, así que lea la etiqueta del saco para saber cuánto calcio y proteína trae realmente su lote y cárguela en la ficha.",
  },
  {
    ig: "IG-123", nombre: "Concentrado comercial para patos", sesion: SESION,
    calidad: "TÍPICO MULTI-FUENTE", url: `https://${U_GRAINS}`,
    celdas: {
      dryMatterPct: { valor: 90.0, rango: "MS 90 % tal cual en las dos tablas aviares",
        fuente: `${C_FAO_AVES} | ${C_NRCS}`,
        clause: "MS: típico multi-fuente (90,00 % tal cual, el nivel de materia seca que encabeza la tabla aviar de FAO y USDA-NRCS; la bibliografía de pato no publica la humedad del pellete)" },
      crudeProteinDmPct: { valor: 17.78, rango: "PB 16,0 % tal cual (Merck y USDA-NRCS, fase 2-7 semanas). La Tabla 1 de US Grains Council no publica proteína cruda, solo energía y minerales",
        fuente: `${C_MERCK} | ${C_NRCS}`,
        clause: "PB: típico multi-fuente (16,0 % tal cual para el periodo de crecimiento 2-7 semanas, cifra coincidente en Merck Veterinary Manual y en la tabla de pato de USDA-NRCS; US Grains no publica proteína para la fase; 16,0 ÷ 0,90 = 17,78 % MS)" },
      energyKcalKgDm: { valor: 3222, rango: "EM 2900-3000 kcal/kg tal cual (US Grains Grower d15-35 AME 2.900-3.000; Merck 3.000 kcal ME/kg). El Starter d1-15 baja a 2.800, otra fase",
        fuente: `${C_GRAINS} | ${C_MERCK}`,
        clause: "EM: típico multi-fuente (2900 kcal/kg tal cual, el extremo bajo de la banda AME del Grower día 15-35 en US Grains Council, que mide energía metabolizable en pato; Merck fija 3.000 kcal ME/kg; 2900 ÷ 0,90 = 3222 kcal/kg MS)" },
      calciumDmPct: { valor: 0.67, rango: "Ca 0,60 % tal cual (Merck y USDA-NRCS, piso); US Grains 0,65",
        fuente: `${C_MERCK} | ${C_NRCS} | ${C_GRAINS}`,
        clause: "Ca: típico multi-fuente (0,60 % tal cual para el crecimiento 2-7 semanas, igual en Merck y USDA-NRCS; US Grains 0,65 en el grower; 0,60 ÷ 0,90 = 0,67 % MS)" },
      availablePhosphorusDmPct: { valor: 0.33, rango: "P disponible 0,30 % tal cual (Merck y USDA-NRCS, piso); US Grains 0,32",
        fuente: `${C_MERCK} | ${C_NRCS} | ${C_GRAINS}`,
        clause: "P disp: típico multi-fuente (0,30 % tal cual de fósforo disponible, coincidente en Merck y USDA-NRCS para 2-7 semanas; US Grains 0,32; 0,30 ÷ 0,90 = 0,33 % MS)" },
    },
    notas: "Balanceado peletizado para patos (cría y engorde): valor TÍPICO multi-fuente (US Grains Council, Merck, USDA-NRCS) para la fase de crecimiento 2-7 semanas; no es la garantía del saco. Se dejan deliberadamente en blanco lisina y Met+Cis: US Grains las publica en base SID y Merck no declara la base, y mezclar bases inflaría el perfil. Un concentrado común de ave puede no traer la niacina que el pato necesita y los medicamentos exclusivos de pollo no le sirven; cierre la ficha con la etiqueta del lote.",
  },
  {
    ig: "IG-124", nombre: "Concentrado peletizado para conejos", sesion: SESION,
    calidad: "PROXY", url: `https://${U_FAORO}`,
    celdas: {
      dryMatterPct: { valor: 89.0, rango: "MS 88,00-89,00 % tal cual (FAO asume 89 % de materia seca; FEDIAF admite hasta 12 % de humedad)",
        fuente: `${C_FAORO} | ${C_FEDIAF}`,
        clause: "MS: típico multi-fuente (89,00 % tal cual, el extremo ALTO de los dos publicados: FAO asume 89,00 % de materia seca para la ración de conejo y FEDIAF admite hasta 12 % de humedad, es decir 88,00. Se guarda el alto porque es el divisor conservador: más materia seca declarada estrecha los nutrientes por kilo de MS)" },
      crudeProteinDmPct: { valor: 16.85, rango: "PB 15,0-17,0 % tal cual (FEDIAF crecimiento 15,0 mínimo; PMC/Suckow 16,0; FAO Tabla 22 17,0)",
        fuente: `${C_FEDIAF} | ${C_PMC} | ${C_FAORO}`,
        clause: "PB: típico multi-fuente (15,0 % tal cual, el mínimo de FEDIAF para la ración de crecimiento; PMC/Suckow publica 16,0 y FAO 17,0, ambos más altos; 15,0 ÷ 0,89 = 16,85 % MS)" },
      energyKcalKgDm: { valor: 2719, rango: "EM 2420 kcal/kg tal cual (FAO Tabla 22). FEDIAF y PMC/Suckow publican energía DIGESTIVA (10-12,5 MJ/kg y 2500 kcal/kg en la columna Growth), no metabolizable, y la ecuación DE→ME de FEDIAF no reproduce la cifra: no se usa",
        fuente: `${C_FAORO} | ${C_PMC}`,
        clause: "EM: proxy (2420 ÷ 0,89 = 2719 kcal/kg MS. Es la única energía metabolizable publicada en alimento para conejo entre las tres familias descargadas —FAO Tabla 22—: FEDIAF y PMC/Suckow dan energía digestiva, así que no hay segunda familia que corrobore el número ni ensayo propio de la categoría)" },
      calciumDmPct: { valor: 0.45, rango: "Ca 0,40-1,10 % tal cual (PMC/Suckow 0,40 en crecimiento; FEDIAF 5 g/kg; FAO 1,10; gestación 0,45 y lactancia 0,75 según PMC)",
        fuente: `${C_PMC} | ${C_FEDIAF} | ${C_FAORO}`,
        clause: "Ca: típico multi-fuente (0,40 % tal cual, el piso de las tres familias: la tabla de Suckow vía PMC fija 0,40 para el crecimiento, FEDIAF 5 g/kg es decir 0,50 y FAO llega a 1,10; 0,40 ÷ 0,89 = 0,45 % MS)" },
      totalPhosphorusDmPct: { valor: 0.25, rango: "P total 0,22-0,60 % tal cual (PMC/Suckow 0,22; FEDIAF 4 g/kg; FAO 0,60; lactancia 0,50 según PMC)",
        fuente: `${C_PMC} | ${C_FEDIAF} | ${C_FAORO}`,
        clause: "P total: típico multi-fuente (0,22 % tal cual, el piso: la tabla de Suckow vía PMC da 0,22 en crecimiento, FEDIAF 4 g/kg es decir 0,40 y FAO 0,60; 0,22 ÷ 0,89 = 0,25 % MS. Las tres publican fósforo total, no disponible)" },
      crudeFiberDmPct: { valor: 11.24, rango: "Fibra 10,0-16,0 % tal cual (PMC/Suckow 10-12 y mantenimiento 14; FAO 12; FEDIAF 140-160 g/kg)",
        fuente: `${C_PMC} | ${C_FAORO} | ${C_FEDIAF}`,
        clause: "Fibra: típico multi-fuente (10,0 % tal cual, el extremo bajo de la banda 10-12 de Suckow vía PMC; FAO 12,0 de fibra bruta indigestible y FEDIAF 140-160 g/kg están por encima; 10,0 ÷ 0,89 = 11,24 % MS)" },
      fatDmPct: { valor: 2.25, rango: "Grasa 2,0-4,0 % tal cual (PMC/Suckow 2; FAO 3-4; FEDIAF 30-50 g/kg)",
        fuente: `${C_PMC} | ${C_FAORO} | ${C_FEDIAF}`,
        clause: "Grasa: típico multi-fuente (2,0 % tal cual, el nivel que Suckow vía PMC fija para el crecimiento, por debajo de FAO 3-4 y del mínimo de FEDIAF 30 g/kg; 2,0 ÷ 0,89 = 2,25 % MS)" },
    },
    notas: "Concentrado peletizado para conejos: PERFIL PROXY. La proteína, el calcio, el fósforo, la fibra y la grasa son típicos multi-fuente (FAO, FEDIAF y la tabla de Suckow en PubMed Central), pero la energía es la única cifra de energía metabolizable publicada en alimento y las otras dos familias publican energía digestiva, así que la fila entera baja de categoría: valor típico de la clase de producto, no es la garantía del saco. La etapa pide fibra de 12 % MS o más y ausencia de ionóforos; sin la etiqueta del lote leída, ninguna de las dos se puede afirmar para SU producto.",
  },
  {
    ig: "IG-125", nombre: "Concentrado peletizado para cuyes / curíes", sesion: SESION,
    calidad: "PROXY", url: `https://${U_IEST}`,
    celdas: {
      dryMatterPct: { valor: 90.0, rango: "MS 70,00-90,00 % publicado como banda por el IEST; NRC 1995 y SciELO expresan sus requerimientos sobre base MS sin declarar la humedad del pellete",
        fuente: `${C_IEST}`,
        clause: "MS: proxy (90,00 % tal cual, el máximo que la tabla de requerimientos del IEST Huando admite para el alimento de cuy. Es una sola familia editorial: NRC 1995 y el artículo de SciELO trabajan sobre materia seca pero no publican la humedad del concentrado, así que el divisor no está corroborado)" },
      crudeProteinDmPct: { valor: 17.78, rango: "PB 16,0 % tal cual (SciELO, banda 16-19) a 18,0 (IEST mínimo, NRC 1995 180 g/kg)",
        fuente: `${C_SIELO} | ${C_IEST} | ${C_NRCU}`,
        clause: "PB: típico multi-fuente (16,0 % tal cual, el piso de la banda 16-19 % que reporta SciELO para cuyes; el IEST fija 18,000 de mínimo y NRC 1995 180 g/kg de proteína, ambos más altos; 16,0 ÷ 0,90 = 17,78 % MS)" },
      energyKcalKgDm: { valor: 2489, rango: "ED 2800-3000 kcal/kg MS (IEST 2,800 Mcal/kg; NRC 1995 3000; SciELO 2700-3000). EM según NRC 1995 y Vignale: 3000-3100 kcal/kg MS, cifra más alta que la derivada",
        fuente: `${C_IEST} | ${C_SIELO}`,
        clause: "EM: proxy (2800 x 0,80 = 2240; 2240 ÷ 0,90 = 2489 kcal/kg MS. Derivación declarada: el IEST publica energía digestiva 2,800 Mcal/kg para el conejo-cuy y SciELO afirma que en dietas de 15-19 % de proteína digestible «la EM puede estimarse como el 0,8 a 0,85 de la ED», así que se toma el factor bajo. No es una medición de EM del producto: ninguna guía publica energía metabolizable ensayada en concentrado de cuy)" },
      calciumDmPct: { valor: 0.89, rango: "Ca 0,80 % tal cual (NRC 1995 8 g/kg; IEST mínimo 0,800)",
        fuente: `${C_NRCU} | ${C_IEST}`,
        clause: "Ca: típico multi-fuente (0,80 % tal cual: NRC 1995 fija 8 g/kg de dieta y el IEST Huando pone 0,800 como mínimo, coincidentes; 0,80 ÷ 0,90 = 0,89 % MS)" },
      totalPhosphorusDmPct: { valor: 0.44, rango: "P total 0,40 % tal cual (NRC 1995 4 g/kg, piso); el IEST pide 0,800",
        fuente: `${C_NRCU} | ${C_IEST}`,
        clause: "P total: típico multi-fuente (0,40 % tal cual, el piso: NRC 1995 4 g/kg de dieta; el IEST publica 0,800, el doble; 0,40 ÷ 0,90 = 0,44 % MS). Las dos fuentes dan fósforo total" },
      crudeFiberDmPct: { valor: 11.11, rango: "Fibra 10,0 % tal cual (IEST mínimo 10,000, piso); NRC 1995 150 g/kg",
        fuente: `${C_IEST} | ${C_NRCU}`,
        clause: "Fibra: típico multi-fuente (10,0 % tal cual, el mínimo del IEST Huando; NRC 1995 fija 150 g/kg de fibra, bastante más alto; 10,0 ÷ 0,90 = 11,11 % MS)" },
    },
    notas: "Concentrado peletizado para cuyes: PERFIL PROXY, y la razón está a la vista. La energía se DERIVÓ de energía digestiva con el factor 0,8 que documenta SciELO porque ninguna guía publica energía metabolizable ensayada en alimento de cuy, y la materia seca solo la declara el IEST; por eso la fila no sube a TÍPICO aunque proteína, calcio, fósforo y fibra estén corroborados por tres familias. Valor típico de la clase, no es la garantía del saco. Aporta fibra y vitamina C estabilizada que se degrada con calor y almacenamiento: exija lote reciente (menos de 60 días) y lea la etiqueta.",
  },
  {
    ig: "IG-126", nombre: "Concentrado peletizado mixto conejos y cuyes", sesion: SESION,
    calidad: "PROXY", url: `https://${U_FAORO}`,
    celdas: {
      dryMatterPct: { valor: 90.0, rango: "MS 89,00-90,00 % tal cual (FAO asume 89 % para la ración de conejo; el IEST admite hasta 90,00 para el alimento de cuy)",
        fuente: `${C_FAORO} | ${C_IEST}`,
        clause: "MS: típico multi-fuente (90,00 % tal cual, el extremo alto de los dos publicados: FAO asume 89,00 % para el conejo y el IEST admite hasta 90,00 para el cuy; se guarda el alto porque es el divisor conservador del perfil)" },
      crudeProteinDmPct: { valor: 16.67, rango: "PB 15,0-18,0 % tal cual (FEDIAF crecimiento 15,0 piso; SciELO cuy 16-19; PMC/Suckow 16,0; FAO 17,0; NRC 1995 cuy 18,0)",
        fuente: `${C_FEDIAF} | ${C_PMC} | ${C_FAORO} | ${C_SIELO} | ${C_NRCU}`,
        clause: "PB: típico multi-fuente (15,0 % tal cual, el mínimo de FEDIAF para la ración de crecimiento, por debajo de PMC/Suckow 16,0, la banda 16-19 de SciELO, FAO 17,0 y NRC 1995 18,0 para el cuy; 15,0 ÷ 0,90 = 16,67 % MS)" },
      energyKcalKgDm: { valor: 2689, rango: "EM 2420 kcal/kg tal cual (FAO Tabla 22, conejo). FEDIAF y PMC/Suckow publican energía DIGESTIVA del conejo (10-12,5 MJ/kg y 2500 kcal/kg) y del cuy solo hay ED 2800-3000, cuya EM derivada queda 2489, más baja",
        fuente: `${C_FAORO} | ${C_PMC}`,
        clause: "EM: proxy (2420 ÷ 0,90 = 2689 kcal/kg MS. Es la energía metabolizable de la ración de conejo, la única ME publicada para alimento de alguna de las dos especies de la mezcla: FEDIAF y PMC/Suckow dan energía digestiva y del cuy solo hay ED. Un pellet mixto no tiene medición propia, así que la fila entera queda en proxy)" },
      calciumDmPct: { valor: 0.44, rango: "Ca 0,40-1,10 % tal cual (PMC/Suckow 0,40 en crecimiento, piso; FEDIAF 5 g/kg; NRC cuy 8 g/kg; FAO 1,10)",
        fuente: `${C_PMC} | ${C_FEDIAF} | ${C_NRCU} | ${C_FAORO}`,
        clause: "Ca: típico multi-fuente (0,40 % tal cual, el piso de las cuatro familias: la tabla de Suckow vía PMC fija 0,40 para el crecimiento del conejo, FEDIAF 5 g/kg es decir 0,50, NRC 1995 pide 8 g/kg para el cuy y FAO llega a 1,10; 0,40 ÷ 0,90 = 0,44 % MS). Si la mezcla alimenta cuyes preñados el calcio se queda corto: ahí manda la etiqueta, no este número" },
      totalPhosphorusDmPct: { valor: 0.24, rango: "P total 0,22-0,60 % tal cual (PMC/Suckow 0,22 piso; FEDIAF 4 g/kg; NRC cuy 4 g/kg; FAO 0,60)",
        fuente: `${C_PMC} | ${C_FEDIAF} | ${C_NRCU} | ${C_FAORO}`,
        clause: "P total: típico multi-fuente (0,22 % tal cual, el piso: Suckow vía PMC da 0,22 para el conejo, FEDIAF 4 g/kg y NRC 1995 4 g/kg coinciden en 0,40 y FAO publica 0,60; 0,22 ÷ 0,90 = 0,24 % MS. Las cuatro publican fósforo total, no disponible)" },
      crudeFiberDmPct: { valor: 11.11, rango: "Fibra 10,0-16,0 % tal cual (PMC/Suckow 10-12 y IEST cuy 10,000 mínimo, piso compartido; FAO 12; FEDIAF 140-160 g/kg)",
        fuente: `${C_PMC} | ${C_IEST} | ${C_FAORO} | ${C_FEDIAF}`,
        clause: "Fibra: típico multi-fuente (10,0 % tal cual, el piso compartido por dos familias: el extremo bajo de la banda 10-12 de Suckow vía PMC y el mínimo 10,000 del IEST para el cuy; FAO 12,0 y FEDIAF 140-160 g/kg están por encima; 10,0 ÷ 0,90 = 11,11 % MS)" },
      fatDmPct: { valor: 2.22, rango: "Grasa 2,0-4,0 % tal cual (PMC/Suckow 2,0 piso; FAO 3-4; FEDIAF 30-50 g/kg)",
        fuente: `${C_PMC} | ${C_FAORO} | ${C_FEDIAF}`,
        clause: "Grasa: típico multi-fuente (2,0 % tal cual, el nivel que Suckow vía PMC fija para el crecimiento, por debajo de la banda 3-4 de FAO y del mínimo de FEDIAF 30 g/kg; 2,0 ÷ 0,90 = 2,22 % MS)" },
    },
    notas: "Pellet multipropósito para conejos y cuyes: PERFIL PROXY. Es producto distinto de los concentrados de cada especie por separado y su energía no tiene medición propia: se ancla en la energía metabolizable de la ración de conejo, la única ME publicada entre las familias descargadas, así que la fila no sube de categoría aunque proteína, calcio, fósforo, fibra y grasa estén corroborados por hasta cinco familias. Valor típico de la clase, no es la garantía del saco. La etiqueta debe garantizar fibra de 12 % MS o más y fecha de fabricación reciente. No lo dé a las aves: el exceso de fibra no lo digieren.",
  },
];
