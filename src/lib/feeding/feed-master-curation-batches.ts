/**
 * Tandas de curación del maestro de alimentos (el vehículo es `scripts/curar-maestro-alimentos.ts`).
 *
 * Por qué vive en `src/lib` y no en el script: las dos funciones que deciden cómo se fusiona la procedencia
 * (`fusionarVeredicto`, `extenderRango`) son contrato, no utilería de consola. Una tanda que reescribiera el
 * veredicto completo borraría las cláusulas de los campos que no se tocan — MS, proteína, calcio, lisina — y
 * eso es perder auditoría por conveniencia del script. Aquí queda la regla, con prueba propia.
 *
 * Convención de energía por familia (oleada 27-dic-2026):
 * - `EM: tabla (…)` = ensayo aviar de la MISMA forma que declara la fila.
 * - `EM: proxy (…)` = el número no viene de un ensayo aviar de esta forma. Dos motivos, escritos en la
 *   cláusula: base de otra especie (DE/MEn de cerdo o conejo) o forma distinta (ensayo en harina aplicado a
 *   la fila fresca). Lo segundo es legítimo porque la columna guarda kcal por kilo de **materia seca**: el
 *   ensayo publicado ya es por kilo de MS, así que secar o no secar no cambia el número, solo cambia cuántos
 *   kilos tal cual hay que dar.
 * - Toda fila `proxy` lleva `evidence_quality = 'PROXY'`, que es el marcador que ya existía en el catálogo
 *   (IG-007 y siete más) y el único que la interfaz puede mostrar sin cambiar contratos.
 * - Nunca se infla un número: si la fuente no declara si su cifra es base MS o base tal cual, se fija el
 *   extremo bajo del intervalo publicado y se dice por qué (moringa, leucaena).
 * - La base del número tiene que ser aviar. El ruling A-9 (`docs/plan-formulador-dietas-a-rulings.md`) declara
 *   la columna AMEn de gallo, y el LP lee esa columna como energía metabolizable para todas las especies. Un
 *   DE/MEn de cerdo o conejo no es un proxy legítimo acá: en la única matriz donde el catálogo tiene ambas
 *   cifras del mismo alimento (plátano deshidratado, IG-052) el DE de cerdo 15,1 excede al AMEn de ave 13,1 en
 *   un 15 %. Por eso **IG-061 (hojas de batata, solo MEn de cerdo 6,8 *) e IG-069 (nacedero, solo DE de cerdo
 *   7,6 * / DE de conejo 7,8)** quedaron fuera de la tanda y siguen sin energía. Las citas que se verificaron
 *   para ellas quedan en el histórico de este archivo para el día que aparezca un ensayo aviar.
 *
 * Los factores usados son los del catálogo: 1 MJ/kg MS = 238,846 kcal/kg MS. Las fichas de Feedipedia
 * marcan con `*` el promedio «obtenido por ecuación»; cuando el único dato disponible está estrellado se
 * escribe en la cláusula, no se omite.
 */

export interface FilaCurada {
  ig: string;
  nombre: string;
  /** kcal por kilo de materia seca, ya convertidas (MJ x 238,846, redondeado). */
  kcalKgDm: number;
  /** Va literal en `field_sources.energy`: host/ruta + celda citada + autor/año. */
  fuente: string;
  /** Cláusula «EM: …» completa. Reemplaza a la que hubiera, el resto del veredicto se conserva. */
  emClause: string;
  /** Frase de rango que se añade a `published_range`; no reemplaza lo publicado para otros campos. */
  rango: string;
  /** `TABLA PARCIAL` si es ensayo aviar de esta forma; `PROXY` si el número viene de otra base o forma. */
  calidad: string;
  /** Fecha de la sesión de curación, va en `composition_reviewed_at` (`AAAA-MM-DD`). */
  sesion: string;
}

const SESION = "2026-12-27";

/**
 * Parte el veredicto en cláusulas, cortando solo en los `;` que están fuera de paréntesis.
 *
 * Separar por `;` a secas —como hacía esta función— rompe los veredictos reales: una cláusula larga explica su
 * base dentro del paréntesis y ahí mismo usa `;` («EM: no_generalizable (ficha X; solo DE de cerdo)»). El corte
 * dejaba la segunda mitad convertida en cláusula huérfana, con el paréntesis colgando y citando como afirmación
 * independiente lo que era una salvedad. Medido en CI: 7 de las 13 filas de la tanda quedaron desbalanceadas.
 */
function dividirClausulas(texto: string): string[] {
  const partes: string[] = [];
  let actual = "";
  let profundidad = 0;
  for (const c of texto) {
    if (c === "(") profundidad++;
    else if (c === ")") profundidad = Math.max(0, profundidad - 1);
    if (c === ";" && profundidad === 0) {
      partes.push(actual);
      actual = "";
      continue;
    }
    actual += c;
  }
  partes.push(actual);
  return partes.map((p) => p.trim()).filter(Boolean);
}

/**
 * Reemplaza la cláusula `EM:` del veredicto y deja intactas las demás.
 *
 * El veredicto es una lista de cláusulas separadas por `;` en el estilo de la tanda D3 (`MS: …; PB: …; EM:
 * …; Ca: …`). Las cláusulas sí llevan `;` dentro de su paréntesis, así que el corte se hace con
 * `dividirClausulas`, no con `split`. Si la fila no tenía cláusula `EM:` se añade al final: es el caso de las
 * filas curadas antes de que el veredicto cubriera todos los campos.
 */
export function fusionarVeredicto(veredictoActual: string | null, nuevaClauseEm: string): string {
  const actual = (veredictoActual ?? "").trim();
  if (!actual) return nuevaClauseEm;
  const partes = dividirClausulas(actual);
  const i = partes.findIndex((p) => /^EM\s*:/i.test(p));
  if (i === -1) partes.push(nuevaClauseEm);
  else partes[i] = nuevaClauseEm;
  return partes.join("; ");
}

/**
 * Añade la frase de energía al rango publicado sin duplicarla. Idempotente: relanzar la misma tanda sobre la
 * misma fila devuelve el mismo `published_range`, que es lo que permite que el script la cuente como
 * «sin cambio» en vez de escribir historia falsa.
 */
export function extenderRango(rangoActual: string | null, frase: string): string {
  const actual = (rangoActual ?? "").trim();
  if (!frase.trim()) return actual;
  if (actual.includes(frase.trim())) return actual;
  return actual ? `${actual}; ${frase.trim()}` : frase.trim();
}

const energia: FilaCurada[] = [
  {
    ig: "IG-039", nombre: "Batata / camote raíz fresca", kcalKgDm: 3463,
    fuente: "feedipedia.org/node/12680, poultry nutritive values: AMEn cockerel | MJ/kg DM | 14.5 | 0.1 | 14.3 | 14.8 | 15",
    emClause: "EM: proxy (14,5 x 238,846 = 3463 kcal/kg MS; es el AMEn de gallo medido en batata DESHIDRATADA (n=15, rango 14,3-14,8) aplicado a la fila fresca. La columna guarda kcal por kilo de materia seca y la ficha publica por kilo de MS, asi que la forma no altera el numero; lo que cambia es cuanto tal cual hay que dar, y eso lo hace el %MS de esta fila. El gemelo deshidratado (IG-040) ya tenia este mismo valor)",
    rango: "AMEn gallo 14,3-14,8 MJ/kg MS (n=15) ensayado en batata deshidratada",
    calidad: "PROXY", sesion: SESION,
  },
  {
    ig: "IG-052", nombre: "Plátano verde fresco", kcalKgDm: 3129,
    fuente: "feedipedia.org/node/683, Plantain banana fruits, dehydrated: AMEn broiler | MJ/kg DM | 13.1 | | 12.7 | 13.5 | 2",
    emClause: "EM: proxy (13,1 x 238,846 = 3129 kcal/kg MS; AMEn de pollo medido en platano deshidratado (n=2) aplicado a la fruta verde por base MS. Es deliberadamente bajo: la misma ficha da DE de cerdo 14,4 MJ/kg MS (12,8-14,4, n=2) para fruto inmaduro fresco y 15,1 para el deshidratado, y ahi se puede comparar directo - en ESA matriz el DE de cerdo excede al AMEn de ave en un 15 %. Toda la familia Musa del catalogo queda en 3129 por esa razon)",
    rango: "AMEn pollo 12,7-13,5 MJ/kg MS (n=2) en platano deshidratado; DE cerdo 12,8-14,4 (n=2) en fruto inmaduro fresco",
    calidad: "PROXY", sesion: SESION,
  },
  {
    ig: "IG-053", nombre: "Plátano verde pelado", kcalKgDm: 3129,
    fuente: "feedipedia.org/node/683, Plantain banana fruits, dehydrated: AMEn broiler | MJ/kg DM | 13.1 | | 12.7 | 13.5 | 2",
    emClause: "EM: proxy (13,1 x 238,846 = 3129 kcal/kg MS; mismo ancla de la familia Musa que IG-052: AMEn de pollo del platano deshidratado (n=2). La pulpa verde pelada publica DE de cerdo 15,3 MJ/kg MS y MEn de cerdo 15,0, o sea un numero mas alto que el que se fija aqui; se mantiene el valor aviar medido y no el de cerdo)",
    rango: "DE cerdo 15,3 y MEn cerdo 15,0 MJ/kg MS en fruto inmaduro sin cascara; AMEn pollo 12,7-13,5 (n=2) en platano deshidratado",
    calidad: "PROXY", sesion: SESION,
  },
  {
    ig: "IG-098", nombre: "Banano maduro entero", kcalKgDm: 3129,
    fuente: "feedipedia.org/node/683, Plantain banana fruits, dehydrated: AMEn broiler | MJ/kg DM | 13.1 | | 12.7 | 13.5 | 2",
    emClause: "EM: proxy (13,1 x 238,846 = 3129 kcal/kg MS; ancla de la familia Musa, ensayada en platano deshidratado. La ficha de banano maduro entero solo publica DE de cerdo 14,2 MJ/kg MS (12,4-14,2, n=2) y MEn de cerdo 13,8, ambos con energia de cerdo: se toma el valor aviar de la familia, que queda por debajo)",
    rango: "DE cerdo 12,4-14,2 MJ/kg MS (n=2) y MEn cerdo 13,8 en banano maduro entero; AMEn pollo 12,7-13,5 (n=2) en platano deshidratado",
    calidad: "PROXY", sesion: SESION,
  },
  {
    ig: "IG-099", nombre: "Banano maduro sin cáscara", kcalKgDm: 3129,
    fuente: "feedipedia.org/node/683, Plantain banana fruits, dehydrated: AMEn broiler | MJ/kg DM | 13.1 | | 12.7 | 13.5 | 2",
    emClause: "EM: proxy (13,1 x 238,846 = 3129 kcal/kg MS; ancla de la familia Musa. La pulpa madura sin cascara publica DE de cerdo 15,2 MJ/kg MS por ecuacion, 23 % mas alta que el numero fijado: en esa familia el DE de cerdo y el AMEn de ave difieren bastante y se prefiere el aviar. Ojo: esta fila sigue sin calcio publicado, o sea no entra al LP aunque ya tenga energia)",
    rango: "DE cerdo 15,2 MJ/kg MS (sin cascara, maduro, por ecuacion); AMEn pollo 12,7-13,5 (n=2) en platano deshidratado",
    calidad: "PROXY", sesion: SESION,
  },
  {
    ig: "IG-054", nombre: "Moringa hojas frescas", kcalKgDm: 2205,
    fuente: "alice.cnptia.embrapa.br/handle/doc/794778 (Moringa oleifera, hoja: 'The AME and AMEn values of moringa leaf meal ranged from 2557 to 2868 Kcal/kg and 2205 to 2479 Kcal/kg', metodo Matterson en pollos)",
    emClause: "EM: proxy (2205 kcal/kg MS = extremo bajo del AMEn publicado para harina de hoja de moringa, intervalo 2205-2479. La tabla del articulo no declara si la cifra es base MS o base tal cual; con MS 89,6 % la diferencia seria +12 %, y en vez de inflar el numero se fija el bajo. El ensayo es de hoja deshidratada y esta fila es fresca, trasladado por base MS)",
    rango: "AMEn 2205-2479 kcal/kg y AME 2557-2868 kcal/kg en harina de hoja de moringa; GE 15,82 MJ/kg MS (=3779) declarada si en base MS",
    calidad: "PROXY", sesion: SESION,
  },
  {
    ig: "IG-055", nombre: "Moringa hojas deshidratadas", kcalKgDm: 2205,
    fuente: "alice.cnptia.embrapa.br/handle/doc/794778 (Moringa oleifera, hoja: 'The AME and AMEn values of moringa leaf meal ranged from 2557 to 2868 Kcal/kg and 2205 to 2479 Kcal/kg', metodo Matterson en pollos)",
    emClause: "EM: proxy (2205 kcal/kg MS; el ensayo es de harina de hoja, o sea de esta misma forma, pero se marca proxy porque la tabla no declara la base del numero y no se quiere afirmar un valor inflado. Si fuera base tal cual, el equivalente en MS seria 2461: el intervalo publicado 2205-2479 cubre las dos lecturas)",
    rango: "AMEn 2205-2479 kcal/kg en harina de hoja de moringa (n de aves: pollos de cuello desnudo en crecimiento)",
    calidad: "PROXY", sesion: SESION,
  },
  {
    ig: "IG-056", nombre: "Morera blanca hojas frescas", kcalKgDm: 1338,
    fuente: "feedipedia.org/node/123, White mulberry leaf meal (MS 90,5 %, n=7): AMEn broiler | MJ/kg DM | 5.6 * y AMEn cockerel 5.7 * (asterisco = promedio obtenido por ecuacion)",
    emClause: "EM: proxy (5,6 x 238,846 = 1338 kcal/kg MS; AMEn de pollo de la hoja de morera deshidratada, valor medio por ecuacion en la ficha. Hay ensayos medidos reportados mas altos (7,52 MJ/kg MS en pollos y 7,62 en gallinas), pero no los verifique en la fuente primaria y por eso quedan solo en el rango, no en la celda. Aplicado a la hoja fresca por base MS)",
    rango: "AMEn pollo 5,6 MJ/kg MS por ecuacion; ensayos medidos citados en la literatura 7,52-7,62 MJ/kg MS; DE cerdo 11,0 * y MEn conejo 9,2 *",
    calidad: "PROXY", sesion: SESION,
  },
  {
    ig: "IG-057", nombre: "Morera negra follaje fresco", kcalKgDm: 1338,
    fuente: "feedipedia.org/node/123, White mulberry leaf meal: AMEn broiler | MJ/kg DM | 5.6 * (aplicado a Morus nigra por genero: no hay ficha propia de morera negra)",
    emClause: "EM: proxy (5,6 x 238,846 = 1338 kcal/kg MS; valor de la hoja deshidratada de Morus alba trasladado a morera negra por genero y por base MS. Es la regla de esta tanda: cuando la ficha publicada es del grupo y no del elemento especifico, se dice en la clause y la calidad queda PROXY)",
    rango: "AMEn pollo 5,6 MJ/kg MS (Morus alba, por ecuacion); sin ficha propria de Morus nigra",
    calidad: "PROXY", sesion: SESION,
  },
  {
    ig: "IG-058", nombre: "Alfalfa parte aérea fresca", kcalKgDm: 908,
    fuente: "feedipedia.org/node/275, Alfalfa, dehydrated: AMEn cockerel | MJ/kg DM | 3.8 | | | | 1",
    emClause: "EM: proxy (3,8 x 238,846 = 908 kcal/kg MS; AMEn medido de pollito en alfalfa deshidratada (n=1), llevado a la parte aerea fresca por base MS. Es bajo y asi se deja: la misma ficha da para la alfalfa fresca DE de cerdo 8,7 MJ/kg MS por ecuacion, y comparar ambas bases en la familia Musa mostro que la energia de cerdo excede a la de ave. Con este numero la alfalfa no compite como fuente de energia, que es lo que dicen los ensayos)",
    rango: "AMEn cockerel 3,8 MJ/kg MS (n=1) en alfalfa deshidratada; parte aerea fresca solo publica ME rumiantes 8,3-11,5 y DE cerdo 8,7 *",
    calidad: "PROXY", sesion: SESION,
  },
  {
    ig: "IG-060", nombre: "Follaje de yuca tratado", kcalKgDm: 1863,
    fuente: "feedipedia.org/node/528, Cassava leaves and foliage (subtabla MS 89,6 %, n=18): AMEn broiler | MJ/kg DM | 7.8 | | | | 1",
    emClause: "EM: tabla (7,8 x 238,846 = 1863 kcal/kg MS; AMEn de pollo de la harina de hoja de yuca, y esta fila es follaje deshidratado tratado - misma forma, asi que no es proxy. Un solo ensayo (n=1) y otras citas llegan a 2826 kcal/kg sin declarar base: por eso la calidad es TABLA PARCIAL y no TABLA)",
    rango: "AMEn broiler 7,8 MJ/kg MS (n=1) en harina de hoja de yuca; ME citada 2826 kcal/kg sin base declarada; DE cerdo 12,5 * y MEn cerdo 11,6 * (n=3)",
    calidad: "TABLA PARCIAL", sesion: SESION,
  },
  {
    ig: "IG-064", nombre: "Azolla fresca", kcalKgDm: 1051,
    fuente: "feedipedia.org/node/565, Azolla (subtabla deshidratada, MS 91,9 %): AMEn broiler | MJ/kg DM | 4.4 | | | | 1",
    emClause: "EM: proxy (4,4 x 238,846 = 1051 kcal/kg MS; AMEn de pollo medido en harina de azolla (n=1), aplicado a la fila fresca por base MS. La misma ficha da DE de cerdo 10,4 MJ/kg MS para la azolla fresca, casi el doble: la cifra aviar es la unica medida del genero y es la que se usa. Es energia baja, coherente con que la azolla aporta proteina y minerales antes que energia)",
    rango: "AMEn broiler 4,4 MJ/kg MS (n=1) en azolla deshidratada; DE cerdo 10,4 MJ/kg MS (n=1) en fresca; GE 16,4-17,0 * MJ/kg MS",
    calidad: "PROXY", sesion: SESION,
  },
  {
    ig: "IG-067", nombre: "Leucaena follaje fresco", kcalKgDm: 676,
    fuente: "cipav.org.co/TAP/TAP/TAP42/4_2_1.pdf y lrrd.org/lrrd15/8/muta158.htm (D'Mello y Thomas, 1978: 'The N-corrected metabolizable energy (ME) for poultry was 2.83 + 0.74 MJ/kg DM')",
    emClause: "EM: proxy (2,83 x 238,846 = 676 kcal/kg MS; AMEn medido en pollos jovenes con hoja de leucaena, desviacion +/- 0,74 MJ. Se fija el promedio medido y no las cifras altas que circulan (2.820 kcal/kg en Thamaga 2021) porque esas vienen de ecuaciones de digestibilidad (Fonnesbeck/Khalil), no de un ensayo de balance. Valor bajo y realista: la mimosina castiga la energia utilizable de esta hoja)",
    rango: "AMEn pollo 2,83 +/- 0,74 MJ/kg MS medido (526-852 en el intervalo de la desviacion); otras citas 2,2 MJ/kg MS; 2,82 Mcal/kg estimado por ecuacion, no medido",
    calidad: "PROXY", sesion: SESION,
  },
];

export const TANDAS: Record<string, FilaCurada[]> = { energia };
