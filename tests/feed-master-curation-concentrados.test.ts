/**
 * Contrato de los DATOS de `TANDAS.concentrados` (oleada 28-dic-2026).
 *
 * El vehículo ya tiene su prueba (`feed-master-curation-perfil.test.ts`); esta prueba es sobre las doce filas
 * del pin de honestidad, y existe porque el vehículo solo puede exigir DOS CITAS por celda mientras que la
 * promesa del incremento es otra: no depender de una o dos fuentes. Dos URLs del mismo editor no son
 * corroboración, son una fuente citada dos veces — y `field_sources` es texto libre, así que el guard del
 * maestro nunca lo va a ver. Aquí se pinna por FAMILIA EDITORIAL.
 *
 * Lo que se prueba es la regla de decisión, no la memoria:
 * - El tier de cada celda tiene que corresponder con lo que sus citas sostienen (típico = dos familias).
 * - El número guardado tiene que ser el número escrito en la cláusula, y la cuenta de la cláusula tiene que
 *   salir (`÷ 0,90` con la MS de la propia fila, no con la de otra).
 * - La energía sigue las reglas A-9: aves ancladas en energía aviar, mamíferos en su propia ME, y toda
 *   derivación (ratio ED→EM, ancla de otra especie) declarada como proxy.
 * - Ninguna fila afirma `GARANTÍA DE ETIQUETA`: no hay etiqueta verificada de ningún producto colombiano en
 *   el repositorio, y jurar una garantía que no se leyó es exactamente el defecto que este catálogo existe
 *   para no cometer.
 */
import { describe, expect, it } from "vitest";
import {
  PREFIJO_DE_CLAUSULA, TANDAS, validarFilaPerfil, type CampoCelda, type FilaPerfil,
} from "@/lib/feeding/feed-master-curation-batches";

/** Host → familia editorial. Dos hosts de la misma familia cuentan como UNA fuente. */
const FAMILIAS: Record<string, string> = {
  "fao.org": "FAO",
  "aviagen.com": "Aviagen",
  "cobbgenetics.com": "Cobb",
  "hyline.com": "Hy-Line",
  "hngb.co.uk": "H&N",
  "lohmann-breeders.com": "Lohmann",
  "hubbardbreeders.com": "Hubbard",
  "unido.org": "UNIDO",
  "nrcs.usda.gov": "USDA-NRCS",
  "fenavi.org": "FENAVI",
  "udenar.edu.co": "UdeNar",
  "msstate.edu": "Mississippi State",
  "aces.edu": "ACES",
  "redalyc.org": "Redalyc",
  "merckvetmanual.com": "Merck",
  "grains.org": "US Grains Council",
  "facmed.unam.mx": "NRC 1995 (UNAM)",
  "scielo.sa.cr": "SciELO Agronomía Mesoamericana",
  "plataformaiestphuando.com": "IEST Huando",
  "europeanpetfood.org": "FEDIAF",
  "ncbi.nlm.nih.gov": "PMC (Suckow 2007)",
};

const IDS_PINADOS = ["IG-001", "IG-002", "IG-003", "IG-004", "IG-005",
  "IG-120", "IG-121", "IG-122", "IG-123", "IG-124", "IG-125", "IG-126"];

/** Aves: la columna es AMEn de gallo (ruling A-9), así que ninguna cifra de mamífero puede anclarlas. */
const AVES = ["IG-001", "IG-002", "IG-003", "IG-004", "IG-005", "IG-120", "IG-121", "IG-122", "IG-123"];
const MAMIFEROS = ["IG-124", "IG-125", "IG-126"];

/**
 * Tier esperado por fila, declarado aparte de los datos: si alguien sube el tier de una fila sin subir las
 * citas, esta tabla lo ve. Las tres mamíferas son PROXY porque su energía es la única ME publicada de su
 * clase (IG-124), viene de una ratio ED→EM (IG-125) o ancla en la otra especie de la mezcla (IG-126).
 */
const TIER_ESPERADO: Record<string, string> = {
  "IG-001": "TÍPICO MULTI-FUENTE", "IG-002": "TÍPICO MULTI-FUENTE", "IG-003": "TÍPICO MULTI-FUENTE",
  "IG-004": "TÍPICO MULTI-FUENTE", "IG-005": "TÍPICO MULTI-FUENTE", "IG-120": "TÍPICO MULTI-FUENTE",
  "IG-121": "TÍPICO MULTI-FUENTE", "IG-122": "TÍPICO MULTI-FUENTE", "IG-123": "TÍPICO MULTI-FUENTE",
  "IG-124": "PROXY", "IG-125": "PROXY", "IG-126": "PROXY",
};

const tanda = TANDAS.concentrados as FilaPerfil[] | undefined;

/** Los números escritos con coma decimal (`16,67`) y con punto de miles (`2.750`). */
function numero(token: string): number {
  return Number(token.replace(/\.(?=\d{3}\b)/g, "").replace(",", "."));
}

function numerosEn(texto: string): number[] {
  return (texto.match(/\d+(?:[.,]\d+)?/g) ?? []).map(numero);
}

function familiasDe(texto: string): string[] {
  const bajas = texto.toLocaleLowerCase();
  return [...new Set(Object.entries(FAMILIAS).filter(([host]) => bajas.includes(host)).map(([, f]) => f))].sort();
}

/** Hosts tales como aparecen escritos: sirven para detectar una cita a un editor no declarado. */
function hostsDe(texto: string): string[] {
  const crudos = texto.toLocaleLowerCase().match(/[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9-]+)*\.[a-z]{2,}\//g) ?? [];
  return [...new Set(crudos.map((h) => h.replace(/\/$/, "")))];
}

function tierDe(clause: string): string {
  return /^[^:]+:\s*([\wáéíóúñ-]+)/i.exec(clause)?.[1].toLocaleLowerCase() ?? "";
}

function celdasDe(fila: FilaPerfil): [CampoCelda, NonNullable<FilaPerfil["celdas"][CampoCelda]>][] {
  return Object.entries(fila.celdas) as [CampoCelda, NonNullable<FilaPerfil["celdas"][CampoCelda]>][];
}

describe("la tanda de concentrados existe y es la que lee el script", () => {
  it("está registrada bajo el nombre que usa --tanda", () => {
    expect(tanda, "TANDAS.concentrados no existe: el script no puede aplicarla").toBeDefined();
  });

  it("cubre exactamente los doce balanceados del pin de honestidad, sin duplicados", () => {
    const ids = (tanda ?? []).map((f) => f.ig).sort();
    expect(ids).toEqual([...IDS_PINADOS].sort());
  });

  it("cada fila pasa el contrato del vehículo, que es lo que el script valida antes de tocar la base", () => {
    // Se agregan los errores de las doce filas: un `expect` por fila aborta el `it` en el primer fallo y
    // esconde los demás, que en una tanda de datos escrita a mano son la regla, no la excepción.
    const errores = (tanda ?? []).flatMap((fila) => validarFilaPerfil(fila));
    expect(errores).toEqual([]);
  });
});

describe("el tier de cada fila es el que sus citas sostienen", () => {
  it("no afirma GARANTÍA DE ETIQUETA: ninguna etiqueta de saco colombiana fue verificada", () => {
    for (const fila of tanda ?? []) {
      expect(fila.calidad, `${fila.ig} jura una garantía de etiqueta`).not.toBe("GARANTÍA DE ETIQUETA");
      for (const [campo, celda] of celdasDe(fila)) {
        expect(tierDe(celda.clause), `${fila.ig} ${campo} se autodenomina de etiqueta`).not.toMatch(/^etiqueta/);
      }
    }
  });

  it("publica el tier decidido para cada fila", () => {
    for (const fila of tanda ?? []) {
      expect(fila.calidad, `${fila.ig} cambió de tier`).toBe(TIER_ESPERADO[fila.ig]);
    }
  });

  /**
   * El guard del vehículo cuenta CITAS (`CITA_CON_RUTA`), así que dos rutas del mismo host le pasan. Acá se
   * exige otra cosa: dos FAMILIAS. Es la respuesta directa a «no debemos segarnos solo a una o dos fuentes».
   */
  it("un TÍPICO MULTI-FUENTE está respaldado por dos familias editoriales distintas", () => {
    for (const fila of tanda ?? []) {
      for (const [campo, celda] of celdasDe(fila)) {
        if (!tierDe(celda.clause).startsWith("típico") && !tierDe(celda.clause).startsWith("tipico")) continue;
        expect(familiasDe(celda.fuente).length, `${fila.ig} ${campo} se afirma típico con ${familiasDe(celda.fuente).join(", ")}`)
          .toBeGreaterThanOrEqual(2);
      }
    }
  });

  it("hasta una fila proxy trae más de una familia en el perfil, que es el punto del incremento", () => {
    for (const fila of tanda ?? []) {
      const todas = new Set(celdasDe(fila).flatMap(([, c]) => familiasDe(c.fuente)));
      expect(todas.size, `${fila.ig} depende de una sola fuente`).toBeGreaterThanOrEqual(3);
    }
  });

  it("toda cita pertenece a un editor cuya familia está declarada en este archivo", () => {
    for (const fila of tanda ?? []) {
      for (const [campo, celda] of celdasDe(fila)) {
        for (const host of hostsDe(celda.fuente)) {
          const conocida = Object.keys(FAMILIAS).filter((k) => host === k || host.endsWith(`.${k}`));
          expect(conocida, `${fila.ig} ${campo}: host ${host} sin familia declarada`).not.toHaveLength(0);
        }
      }
    }
  });
});

describe("los números guardados son los números citados", () => {
  it("cada cláusula dice el valor que va a escribir su columna", () => {
    for (const fila of tanda ?? []) {
      for (const [campo, celda] of celdasDe(fila)) {
        expect(numerosEn(celda.clause), `${fila.ig} ${campo}: la cláusula no menciona ${celda.valor}`)
          .toContain(celda.valor);
      }
    }
  });

  /**
   * Una cuenta mal puesta en la cláusula es peor que no ponerla: el número guardado sale bien y la ficha
   * explica un cálculo que no existe. Es el mismo defecto que la tanda de energía pinó para el factor MJ.
   */
  it("cada conversión escrita sale bien", () => {
    const cuenta = /([\d.,]+)\s*([x÷])\s*([\d.,]+)\s*=\s*([\d.,]+)/g;
    for (const fila of tanda ?? []) {
      for (const [campo, celda] of celdasDe(fila)) {
        for (const texto of [celda.clause, celda.rango ?? ""]) {
          for (const [_, bruto, op, factor, resultado] of texto.matchAll(cuenta)) {
            const a = numero(bruto);
            const b = numero(factor);
            const esperado = op === "x" ? a * b : a / b;
            // Un resultado escrito con decimales se compara a 0,005; escrito entero, a medio.
            const tolerancia = /[.,]\d/.test(resultado) ? 0.005 : 0.5;
            expect(Math.abs(esperado - numero(resultado)),
              `${fila.ig} ${campo}: ${bruto} ${op} ${factor} no es ${resultado}`).toBeLessThanOrEqual(tolerancia);
          }
        }
      }
    }
  });

  /**
   * `÷ 0,90` solo es legítimo si la fila guarda MS 90,00. Este pin es el que impide el error de base más
   * probable en una tanda de doce filas: arrastrar el divisor de las aves a la fila de conejo (MS 89,00).
   */
  it("convierte tal cual → MS con la materia seca de su propia fila", () => {
    for (const fila of tanda ?? []) {
      const ms = fila.celdas.dryMatterPct!.valor;
      const divisor = (ms / 100).toFixed(2).replace(".", ",");
      for (const [campo, celda] of celdasDe(fila)) {
        for (const [_, usado] of `${celda.clause} ${celda.rango ?? ""}`.matchAll(/÷ (0,\d+) =/g)) {
          expect(usado, `${fila.ig} ${campo} divide por ${usado} pero guarda MS ${ms}`).toBe(divisor);
        }
      }
    }
  });
});

describe("la energía respeta A-9 y declara cómo se obtuvo", () => {
  /**
   * A-9 (`docs/plan-formulador-dietas-a-rulings.md`) declara la columna aviar: el LP lee `energy_kcal_kg_dm`
   * como energía metabolizable para todas las especies. Un AMEn/MEn de cerdo o conejo en una fila aviar entró
   * dos veces en la tanda de energía (IG-061, IG-069) y salió a mano; acá la regla es un pin, no una nota.
   */
  it("las filas de ave no anclan en energía de mamífero", () => {
    for (const fila of tanda ?? []) {
      if (!AVES.includes(fila.ig)) continue;
      const celda = fila.celdas.energyKcalKgDm!;
      expect(celda.fuente, `${fila.ig} cita energía de mamífero`).not.toMatch(/\b(pig|rabbit|swine|cerdo|conejo|cuy)\b/i);
      expect(celda.fuente, `${fila.ig} no nombra el sistema energético que guarda`).toMatch(/amen|\bme\b|\bem\b|metabolizable/i);
    }
  });

  it("las filas de mamífero guardan ME propia y no se inflan desde una ED", () => {
    for (const fila of tanda ?? []) {
      if (!MAMIFEROS.includes(fila.ig)) continue;
      const celda = fila.celdas.energyKcalKgDm!;
      expect(`${celda.clause} ${celda.fuente}`, `${fila.ig} no nombra la ME`).toMatch(/\bem\b|\bme\b|metabolizable/i);
      // Si la cláusula muestra la ratio ED→EM, el número NO es una medición de ME: es proxy por definición.
      if (/x 0,8/.test(celda.clause)) {
        expect(tierDe(celda.clause), `${fila.ig} deriva la energía y se afirma típica`).toBe("proxy");
      }
    }
  });

  /** La MS es el divisor de todo lo demás: inflarla estrecha los nutrientes por kilo de MS. */
  it("guarda el extremo alto de la MS publicada, que es el divisor conservador", () => {
    for (const fila of tanda ?? []) {
      const ms = fila.celdas.dryMatterPct!;
      expect(ms.valor, `${fila.ig} MS fuera de un balanceado seco`).toBeGreaterThanOrEqual(88);
      expect(ms.valor, `${fila.ig} MS pasa del techo del guard`).toBeLessThanOrEqual(90);
    }
  });
});

describe("la fila queda usable para el formulador", () => {
  /** Los cuatro que el validador exige: sin ellos la fila sigue fuera del LP aunque traiga lisina. */
  it("todas las filas escriben MS, PB, EM y Ca", () => {
    for (const fila of tanda ?? []) {
      for (const campo of ["dryMatterPct", "crudeProteinDmPct", "energyKcalKgDm", "calciumDmPct"] as CampoCelda[]) {
        expect(fila.celdas[campo], `${fila.ig} no escribe ${campo}`).toBeDefined();
      }
      expect(celdasDe(fila).length, `${fila.ig} escribe menos de cinco celdas`).toBeGreaterThanOrEqual(5);
    }
  });

  /**
   * Las guías aviares publican fósforo disponible; las de mamíferos solo fósforo total y fibra. Fingir un
   * `P disp` de conejo sería inventar una columna que ningún documento afirma.
   */
  it("escribe el fósforo en la forma que su familia publica", () => {
    for (const fila of tanda ?? []) {
      if (AVES.includes(fila.ig)) {
        expect(fila.celdas.availablePhosphorusDmPct, `${fila.ig} ave sin P disponible`).toBeDefined();
      } else {
        expect(fila.celdas.totalPhosphorusDmPct, `${fila.ig} mamífero sin P total`).toBeDefined();
        expect(fila.celdas.crudeFiberDmPct, `${fila.ig} fermentador sin fibra`).toBeDefined();
        expect(fila.celdas.availablePhosphorusDmPct, `${fila.ig} afirma un P disp que su guía no publica`).toBeUndefined();
      }
    }
  });

  /**
   * La columna del maestro es aminoácidos DIGESTIBLES (medido: `lysine_dig_dm_pct`, `met_cys_dig_dm_pct`).
   * Una cifra de lisina total entraba igual de bien al guard y sale inflada en el LP; este pin exige que la
   * cláusula o la cita digan de qué base vienen.
   */
  it("Lis y Met+Cys solo se afirman desde una base digestible", () => {
    for (const fila of tanda ?? []) {
      for (const campo of ["lysineDigDmPct", "metCysDigDmPct"] as CampoCelda[]) {
        const celda = fila.celdas[campo];
        if (!celda) continue;
        expect(`${celda.clause} ${celda.fuente}`.toLocaleLowerCase(),
          `${fila.ig} ${campo} no declara base digestible`).toMatch(/digestib|dig\.|\bsid\b|dlys|dmet|disponib/);
      }
    }
  });

  it("cada cláusula usa el prefijo con el que el maestro nombra la columna", () => {
    for (const fila of tanda ?? []) {
      for (const [campo, celda] of celdasDe(fila)) {
        expect(celda.clause.startsWith(`${PREFIJO_DE_CLAUSULA[campo]}:`), `${fila.ig} ${campo} prefiijo torcido`).toBe(true);
      }
    }
  });

  /**
   * Un valor típico sin su salvedad a la vista es una afirmación de exactitud que nadie hizo. La nota viaja a
   * `composition_notes`, que es donde la ficha pinta la explicación larga de la fila.
   */
  it("la nota de cada fila dice que no es la etiqueta del saco", () => {
    for (const fila of tanda ?? []) {
      expect(fila.notas, `${fila.ig} publica un perfil sin nota`).toBeTruthy();
      expect(fila.notas, `${fila.ig} la nota no aclara la procedencia`).toMatch(/no es (la (garantía|etiqueta)|el análisis)/i);
      expect(fila.notas!.length, `${fila.ig} nota demasiado corta para explicar el tier`).toBeGreaterThan(120);
    }
  });
});
