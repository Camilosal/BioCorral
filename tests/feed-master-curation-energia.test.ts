/**
 * Contrato de la tanda de energía 27-dic-2026 (`src/lib/feeding/feed-master-curation-batches.ts`).
 *
 * Dos capas, y cada una se rompre de forma distinta:
 * - Las dos funciones de fusión son las que protegen la auditoría. Si alguien las «simplifica» reescribiendo
 *   el veredicto completo, la tanda borra las cláusulas de MS, proteína, calcio y lisina de las filas curadas
 *   en sesiones anteriores, y eso no se ve en la pantalla porque la ficha solo pinta lo que hay.
 * - Los datos de la tanda son citas. Aquí se pinna que el número escrito en la cláusula sea el número que se
 *   va a guardar y que ese número venga de la cifra que la propia cita menciona. Un typo en un factor de
 *   conversión entra al maestro con historia firmada y fecha de consulta, que es justo lo que la regla de
 *   procedencia existe para impedir.
 */
import { describe, expect, it } from "vitest";
import { CAMPOS_EDITABLES } from "@/lib/feeding/feed-master-fields";
import {
  extenderRango, fusionarVeredicto, TANDA_ENERGIA, type FilaCurada,
} from "@/lib/feeding/feed-master-curation-batches";

const tanda = TANDA_ENERGIA;
/** 1 MJ = 238,846 kcal (factor que usa el catálogo). El otro valor, 239,006, es kcal termales y desalinea ~1 unidad. */
const FACTOR_MJ_KCAL = 238.846;

describe("fusionarVeredicto", () => {
  const veredictoCurado = "MS: tabla (NRC 22, 87,1-89,6); PB: tabla; EM: no_generalizable (sin ensayo aviar); Ca: rango";

  it("cambia solo la cláusula EM y deja las demás en su orden", () => {
    expect(fusionarVeredicto(veredictoCurado, "EM: proxy (13,1 x 238,846 = 3129)")).toBe(
      "MS: tabla (NRC 22, 87,1-89,6); PB: tabla; EM: proxy (13,1 x 238,846 = 3129); Ca: rango",
    );
  });

  it("añade la cláusula al final cuando la fila no tenía EM y tolera la forma vieja", () => {
    expect(fusionarVeredicto("MS: tabla; PB: tabla", "EM: tabla")).toBe("MS: tabla; PB: tabla; EM: tabla");
    // `em :` sin espacio y en minúscula es la misma cláusula: reemplazarla, no duplicarla.
    expect(fusionarVeredicto("MS: tabla; em : viejo", "EM: nuevo")).toBe("MS: tabla; EM: nuevo");
  });

  it("no pierde el resto del veredicto cuando la fila no tenía nada", () => {
    expect(fusionarVeredicto(null, "EM: proxy")).toBe("EM: proxy");
    expect(fusionarVeredicto("   ", "EM: proxy")).toBe("EM: proxy");
  });

  it("relanzar la misma tanda no duplica la cláusula (es lo que hace al script idempotente)", () => {
    const una = fusionarVeredicto(veredictoCurado, "EM: proxy (x)");
    expect(fusionarVeredicto(una, "EM: proxy (x)")).toBe(una);
  });

  /**
   * El defecto que esta firma tenía antes: las cláusulas largas explican su base dentro del paréntesis y ahí
   * mismo usan `;` («EM: no_generalizable (ficha 683; solo DE de cerdo)»). Cortar por `;` sin mirar el
   * paréntesis dejaba la segunda mitad como cláusula huérfana —paréntesis colgando y una salvedad leyéndose
   * como afirmación—. Siete filas de la tanda quedaron así en CI; este pin es la que las devuelve.
   */
  it("reemplaza entera la cláusula cuyo paréntesis contiene `;`", () => {
    const real = "MS: tabla; EM: no_generalizable (feedipedia.org/node/683; solo DE growing pig 14,4); Ca: tabla";
    expect(fusionarVeredicto(real, "EM: proxy (13,1 x 238,846 = 3129)")).toBe(
      "MS: tabla; EM: proxy (13,1 x 238,846 = 3129); Ca: tabla",
    );
  });

  it("es idempotente también cuando la cláusula nueva lleva `;` dentro de su paréntesis", () => {
    const una = fusionarVeredicto("MS: tabla; EM: viejo (a; b)", "EM: proxy (5,6 x 238,846 = 1338; base de la hoja)");
    expect(una).toBe("MS: tabla; EM: proxy (5,6 x 238,846 = 1338; base de la hoja)");
    expect(fusionarVeredicto(una, "EM: proxy (5,6 x 238,846 = 1338; base de la hoja)")).toBe(una);
  });
});

describe("extenderRango", () => {
  it("añade la frase separada por punto y coma", () => {
    expect(extenderRango("GE 15,8 MJ/kg MS", "AMEn pollo 12,7-13,5")).toBe("GE 15,8 MJ/kg MS; AMEn pollo 12,7-13,5");
    expect(extenderRango(null, "AMEn pollo 12,7-13,5")).toBe("AMEn pollo 12,7-13,5");
  });

  it("no repite una frase ya publicada y no inventa un rango vacío", () => {
    const una = extenderRango("AMEn 5,6 MJ/kg MS", "DE cerdo 11,0");
    expect(extenderRango(una, "DE cerdo 11,0")).toBe(una);
    expect(extenderRango("MS 90,5 %", "  ")).toBe("MS 90,5 %");
    expect(extenderRango(null, "")).toBe("");
  });
});

describe("la tanda de energía se sostiene sola", () => {
  /**
   * Fija el tamaño: añadir fila exige cita nueva, y eso se hace explicando la cita, no en silencio. Son 13, no 15:
   * IG-061 (hojas de batata) e IG-069 (nacedero) salieron de la tanda porque su única cifra publicada era energía
   * de cerdo, prohibida por A-9. El test de abajo es el que impide que vuelvan a entrar así.
   */
  it("cubre las 13 filas de familia zootécnica con ig y nombre", () => {
    expect(tanda).toHaveLength(13);
    const ids = tanda.map((f) => f.ig);
    expect(new Set(ids).size).toBe(ids.length);
    for (const fila of tanda) {
      expect(fila.ig, `${fila.ig} no es un id del maestro`).toMatch(/^IG-\d{3}$/);
      expect(fila.nombre.trim().length).toBeGreaterThan(3);
    }
  });

  /**
   * A-9 (`docs/plan-formulador-dietas-a-rulings.md`) declara la columna AMEn de gallo, y el LP lee esa
   * columna como energía metabolizable para todas las especies. Este pin es el que faltaba cuando la tanda salió
   * con dos filas ancladas en DE/MEn de cerdo (IG-061, IG-069): se retiraron a mano, y acá queda la regla para
   * que la próxima tanda no pueda repetir el error en silencio.
   *
   * Custodia la CIFRA ANCLA —lo que se guarda en `energy_kcal_kg_dm`— no la prosa: mencionar el DE de cerdo en el
   * veredicto para explicar por qué se prefirió el valor aviar es exactamente lo que hay que poder escribir.
   */
  it("ancla la energía en una cifra aviar, nunca en energía de mamífero (A-9)", () => {
    const aviar = /AMEn? (broiler|cockerel)|AMEn values|metabolizable energy \(ME\) for poultry/i;
    const mamifero = /\b(pig|rabbit|swine|cerdo|conejo)\b/i;
    for (const fila of tanda) {
      expect(fila.fuente, `${fila.ig} no cita una medición de energía aviar`).toMatch(aviar);
      expect(fila.fuente, `${fila.ig} ancla en una cifra de mamífero`).not.toMatch(mamifero);
      // Y la cláusula lo dice: si el número no es de esta forma, la calidad tiene que ser PROXY (test de arriba).
      expect(fila.emClause, `${fila.ig} no explica su base`).toMatch(/^EM: (tabla|proxy) \(/);
    }
  });

  /**
   * Mismo tipo de guard que A-9, pero de forma y no de fuente: una cláusula con un paréntesis sin cerrar se
   * traga el resto del veredicto al fusionarse (a IG-067 le faltaba el suyo). El número stored queda bien y en
   * la pantalla se ve un texto corrido, que es justo el defecto que no se nota hasta que alguien lo mide.
   */
  it("escribe paréntesis balanceados en cada cláusula y en cada rango", () => {
    for (const fila of tanda) {
      for (const [campo, texto] of [["emClause", fila.emClause], ["rango", fila.rango]] as const) {
        const delta = (texto.match(/\(/g) ?? []).length - (texto.match(/\)/g) ?? []).length;
        expect(delta, `${fila.ig} deja ${delta} paréntesis sin cerrar en ${campo}`).toBe(0);
      }
    }
  });

  /**
   * IG-001..005 e IG-120..126 son los balanceados comerciales del pin de honestidad (spec §7.4). No van en
   * esta tanda porque necesitan un perfil completo, no una celda: los cura `TANDAS.concentrados`
   * (`src/lib/feeding/feed-master-curation-concentrados.ts`), cuyo contrato propio es
   * `tests/feed-master-curation-concentrados.test.ts`. Si un día se añadiera uno acá, escribiría la energía con
   * una sola cita y rebajaría el tier que aquella tanda ya dejó publicado.
   */
  it("no toca los concentrados comerciales pinados", () => {
    const pinados = ["IG-001", "IG-002", "IG-003", "IG-004", "IG-005",
      "IG-120", "IG-121", "IG-122", "IG-123", "IG-124", "IG-125", "IG-126"];
    for (const fila of tanda) {
      expect(pinados, `${fila.ig} es un balanceado del pin de honestidad`).not.toContain(fila.ig);
    }
  });

  it("escribe en la cláusula el mismo número que va a guardar, convertido desde la cifra citada", () => {
    for (const fila of tanda) {
      expect(fila.emClause, `${fila.ig} no declara la cifra en el veredicto`).toContain(String(fila.kcalKgDm));
      const cuentas = [...fila.emClause.matchAll(/(\d+,\d+) x 238,846 = (\d+) kcal\/kg MS/g)];
      if (cuentas.length === 0) continue; // las dos moringas citan kcal directo de la tabla, sin conversión
      for (const [_, mj, resultado] of cuentas) {
        expect(Math.round(Number(mj.replace(",", ".")) * FACTOR_MJ_KCAL), `${fila.ig} mal convertido`).toBe(Number(resultado));
        // La cifra de la cuenta tiene que estar en la cita: si la fuente dice 14,4 y la cláusula opera 13,1, la
        // procedencia está mintiendo, que es el defecto que esta tanda no puede permitirse.
        expect(fila.fuente.replace(/,/g, "."), `${fila.ig} cita una cifra que no está en la fuente`)
          .toContain(mj.replace(",", "."));
      }
    }
  });

  it("declara proxy solo cuando la cláusula lo dice y la calidad lo marca", () => {
    for (const fila of tanda) {
      const esProxy = fila.emClause.startsWith("EM: proxy");
      expect(["PROXY", "TABLA PARCIAL"], `${fila.ig} calidad fuera de la convención`).toContain(fila.calidad);
      expect(fila.calidad === "PROXY", `${fila.ig}: calidad y cláusula no coinciden`).toBe(esProxy);
    }
  });

  it("cada fila cita una fuente con ruta, un rango publicado y una fecha de sesión", () => {
    for (const fila of tanda) {
      expect(fila.fuente, `${fila.ig} sin fuente`).toMatch(/[a-z0-9-]+\.[a-z]{2,}\//i);
      expect(fila.rango.trim().length, `${fila.ig} sin rango publicado`).toBeGreaterThan(10);
      expect(fila.sesion, `${fila.ig} fecha fuera de AAAA-MM-DD`).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it("mantiene un valor biológico dentro del techo del guard (9000) y del rango de un forraje", () => {
    for (const fila of tanda) {
      expect(Number.isInteger(fila.kcalKgDm), `${fila.ig} no es entero`).toBe(true);
      expect(fila.kcalKgDm, `${fila.ig} energía implanteable como forraje`).toBeGreaterThan(600);
      expect(fila.kcalKgDm, `${fila.ig} supera el techo del guard`).toBeLessThan(4500);
    }
  });

  it("fija el mismo valor a los miembros de una familia, que es la regla del sprint", () => {
    const valor = (ig: string) => tanda.find((f) => f.ig === ig)?.kcalKgDm;
    // Musa (platano/banano): ancla aviar medida en fruto deshidratado, no el DE de cerdo, que es más alto.
    expect(["IG-052", "IG-053", "IG-098", "IG-099"].map(valor)).toEqual([3129, 3129, 3129, 3129]);
    // Morus: la ficha publicada es de M. alba y se aplica a M. nigra por género, declarado en la cláusula.
    expect(["IG-056", "IG-057"].map(valor)).toEqual([1338, 1338]);
    expect(valor("IG-058")).toBeLessThan(1000); // alfalfa: no compite como fuente de energía, y así se deja
  });

  it("las cláusulas reemplazan el «no_generalizable» que hacía la fila inutilizable", () => {
    // Es el punto del sprint: mientras el veredicto dijera que no se podía afirmar energía, la ficha la
    // mostraba como hueco y la fila no entraba al LP.
    for (const fila of tanda) {
      const fusionado = fusionarVeredicto("MS: tabla; PB: tabla; EM: no_generalizable (sin dato); Ca: tabla", fila.emClause);
      expect(fusionado, `${fila.ig} sigue negando la energía`).not.toContain("no_generalizable");
      expect(fusionado).toContain("MS: tabla");
      expect(fusionado).toContain("Ca: tabla");
    }
  });
});

describe("lo que la tanda escribe es curable desde la pantalla", () => {
  /**
   * El guard ignora una clave que no esté en `CAMPOS_EDITABLES`: si la tanda pidiera escribir una columna
   * fuera de la whitelist, el script contaría la celda como cambiada y el maestro quedaría igual — dato
   * curado que nunca llegó a ningún lado, con historia firmada saying it did.
   */
  it("todas las celdas que toca la tanda son editables por el guard", () => {
    const editables = new Set<string>(CAMPOS_EDITABLES);
    for (const campo of ["energyKcalKgDm", "publishedRange", "fieldVerdict", "fieldSources",
      "compositionReviewedAt", "evidenceQuality"]) {
      expect([...editables], `el guard no acepta ${campo}`).toContain(campo);
    }
  });

  it("la fila curada se ve como la entrega el catálogo", () => {
    const muestra: FilaCurada = tanda[0];
    expect(typeof muestra.kcalKgDm).toBe("number");
    expect(muestra.emClause.startsWith("EM: ")).toBe(true);
  });
});
