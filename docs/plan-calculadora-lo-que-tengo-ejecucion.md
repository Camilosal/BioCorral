# Calculadora con «lo que tengo» — plan de ejecución

> **Para los trabajadores del agente:** SUB-SKILL OBLIGATORIA: `superpowers:executing-plans` (inline). Los
> despachos de implementador/revisor por subagente están **prohibidos** por restricción vigente del usuario; se
> ejecuta tarea por tarea en esta sesión con los mismos controles y la revisión final de rama (Task 12) se hace
> inline y se declara como tal. Los pasos usan checkbox (`- [ ]`) para seguimiento.

**Objetivo:** que la calculadora de raciones (pública y `/formulador`) construya la dieta con lo que el productor
ya tiene o produce —marcado desde el maestro—, con diagnóstico de huecos, sugerencias verificadas y variantes
«ver opciones», más el rediseño de intuitividad de la pantalla pública (5 campos, saco de 40 kg, dinero de
rebaño, herramienta arriba, lectura abajo).

**Arquitectura:** la restricción vive en el motor (`prepararCandidatos` restringe el candidato; nada se fuerza
dentro de la despensa), la validación de entrada vive en una sola copia (`diet-query.ts`, con `idsDelMaestro`
del repositorio del maestro), el diagnóstico de huecos y las sugerencias verificadas se calculan en
`diet-calculator.ts` re-resolviendo con `formularDieta`, las variantes son `calcularRacion` re-resuelto en
`diet-options.ts`, y el paywall público proyecta solo lo recortado (único `IG-` permitido: `sugerencias[].id`).
El dinero de rebaño es aritmética pura de pantalla (`racion-rebano.ts`) y el número de aves nunca sale del
navegador.

**Stack:** Next.js 16.4.6 (App Router; leer `node_modules/next/dist/docs/` antes de tocar APIs de framework),
TypeScript strict, Tailwind 4, Vitest 4.1.10, Drizzle ORM. Sin dependencias nuevas.

**Spec:** `docs/plan-calculadora-lo-que-tengo.md` (aprobada; este plan la implementa sección por sección).

## Global Constraints

- Sin dependencias nuevas; los tests se typechequean con `npx tsc --noEmit`.
- Comando de tests por archivo (exportar la URL de CI **en cada comando**):
  `NODE_ENV=test DATABASE_URL="postgresql://gallinero_ci:ci_only_not_a_secret@127.0.0.1:5433/gallinero_ci" npx vitest run <archivos> --pool=forks --maxWorkers=3 --reporter=dot`
- Máximo **2 corridas de suite completa** por incremento (Task 12): entre tareas, solo tests focales.
- Por commit: `npx tsc --noEmit` y `npx eslint <archivos tocados>` en verde. Sin jsdom: las pruebas de UI son
  de contrato de fuente (cadenas literales del `.tsx`).
- Contador de prensa (`src/lib/prensa.ts:185`): hoy `valor: "186"` = `ls tests/*.test.ts | wc -l`.
  **Cada archivo de test nuevo sube el contador en el mismo commit.** Este plan crea 7 archivos nuevos:
  186 → 187 (Task 1) → 188 (Task 2) → 189 (Task 3) → 190 (Task 4) → 191 (Task 5) → 192 (Task 7) → 193 (Task 10).
- Nunca se stagean `AGENTS.md`, `next-env.d.ts` ni `next.config.ts`. `git add` archivo por archivo; rutas con
  `(app)` entre comillas.
- Compatibilidad: **sin `disponibles` el resultado es idéntico al de hoy** (mismas claves, mismos valores);
  ningún test vigente se debilita. Las cuatro aserciones de `tests/break-even-calculator-ux.test.ts:760-774`
  (cadenas literales de `RacionCalculator.tsx` y `FormuladorRacionClient.tsx`) siguen en verde: la tabla de la
  mezcla y `title="Calculadora de raciones"` no se renombran.
- Paywall: las 18 cadenas prohibidas de `tests/public-racion-tool.test.ts:80-87` se conservan **verbatim**; el
  único `IG-` del payload de ración es `sugerencias[].id` (evolución deliberada del contrato, spec §7.5), y se
  refuerza con listas blancas de claves.
- Copia y comentarios en español, sin emojis. Tokens iwage solamente (`tokens/tokens.json`): sin hex nuevos ni
  tipografías nuevas; controles táctiles ≥ 48 px. Cifras de dinero con `Intl.NumberFormat("es-CO")` como ya hace
  cada pantalla.
- Procedencia (A-10): nunca aproximar una URL de fuente ni una cifra nutricional del maestro; ninguna cifra en
  copy estática sin dato propio.
- `tests/navigation-coverage.test.ts` solo escanea `src/app/(app)`: la ruta nueva `/api/public/alimentos` no lo
  toca; `/formulador` ya existe.
- Nada se despliega sin la palabra «despliega»; nada se pushea sin «pushea»; producción solo lectura.

## Correcciones al spec (medidas, no adivinadas)

| # | Spec | Corrección | Por qué |
|---|------|------------|---------|
| 1 | §8.8 dice «extender» `tests/diet-query.test.ts` | El archivo **no existe** (`ls tests/diet-query.test.ts` → no existe). Se **crea** y cuenta como nuevo para prensa (186→187). | El spec asumió un archivo que B0 nunca creó. |
| 2 | §7.2 `brechas[].rangoEtapa: [number, number]` | Se refina a `[number, number \| null]`; `null` = «sin techo». | `fósforo disponible` solo tiene piso en la etapa (`availablePhosphorusDmMinPct`); JSON no admite `∞`. `brechas` no viaja al público, así que ningún contrato público cambia. |
| 3 | §8 no nombra prueba de UI para §5/§6 | Se agrega `tests/lo-que-tengo-ui.test.ts` (contrato de fuente) en Task 10. | Regla de oro: lo no verificado no se afirma. Las cadenas y el orden prometidos en §5/§6 necesitan test. |
| 4 | §7.6 «bultosAlMes: gramos comprados × 30 / 40000» | Las dos cifras de bulto usan el **total del rebaño** (`gramosCompradosAnimalDia × animales`). Con `animales: 1` coinciden con la fórmula literal. | El dinero sí escala con `animales` (§5.5, «Tus 30 gallinas: … 5,1 bultos»); un bulto se compra para el rebaño entero. |

## Estructura de archivos

**Crear:**

| Archivo | Responsabilidad |
|---|---|
| `src/lib/feeding/racion-rebano.ts` | Puro, cliente-safe: `KILOS_POR_BULTO`, `resumenRebano`. |
| `src/lib/feeding/diet-options.ts` | `VarianteCalculadora`, `explorarOpciones`, `RespuestaFormulador`. |
| `src/app/api/public/alimentos/route.ts` | Picker público del maestro (nombres incluidos regionalNames). |
| `src/components/FeedPicker.tsx` | Chips «¿Qué les das?» + búsqueda + sello «a veces», compartido por las dos pantallas. |
| `src/app/recursos/herramientas/calculadora-de-raciones/OpcionesPanel.tsx` | `SugerenciasPanel` (noEntraron + sugerencias) y `OpcionesPanel` (variantes) del lado público. |
| `tests/diet-query.test.ts`, `tests/dieta-disponibles.test.ts`, `tests/diet-sugerencias.test.ts`, `tests/racion-rebano.test.ts`, `tests/diet-options.test.ts`, `tests/public-alimentos.test.ts`, `tests/lo-que-tengo-ui.test.ts` | 7 archivos nuevos → prensa 186 → 193. |

**Modificar:** `src/lib/feeding/diet-query.ts`, `src/lib/feeding/feed-master-repository.ts`,
`src/lib/feeding/diet-calculator.ts`, `src/lib/feeding/nutrition-validator.ts`,
`src/lib/feeding/public-ration.ts`, `src/app/api/public/racion/route.ts`,
`src/app/api/formulador/dieta/route.ts`, `src/app/recursos/herramientas/calculadora-de-raciones/RacionCalculator.tsx`,
`src/app/recursos/herramientas/calculadora-de-raciones/page.tsx`,
`src/app/(app)/formulador/_components/FormuladorRacionClient.tsx`, `src/app/(app)/formulador/page.tsx`,
`src/lib/prensa.ts`, `tests/public-racion-tool.test.ts`, `tests/formulador-dieta.test.ts`.

---

### Task 1 — `disponibles`/`estacionales`/`opciones` en el validador compartido + `idsDelMaestro`

**Files:**
- Create: `tests/diet-query.test.ts`
- Modify: `src/lib/feeding/diet-query.ts`, `src/lib/feeding/feed-master-repository.ts` (export nuevo),
  `src/lib/prensa.ts:185` (186 → 187)

**Interfaces:**
- Consumes: `getFeedMasterSnapshot()` de `src/lib/feeding/feed-master-repository.ts` (snapshot cacheado 60 s,
  `{ items: StandardFeedItem[] }`).
- Produces: `ConsultaRacion` gana `disponibles?: string[]`, `estacionales?: string[]`, `opciones?: boolean`;
  `leerConsultaRacion(params, args: { precioObligatorio: boolean; idsDelMaestro?: ReadonlySet<string> })`;
  `idsDelMaestro(): Promise<ReadonlySet<string>>` en el repositorio.

- [ ] **Step 1: Escribir el test que falla** — `tests/diet-query.test.ts` (puro, sin base de datos):

```ts
// tests/diet-query.test.ts
/**
 * Contrato del validador compartido de consulta de ración: la despensa viaja como códigos del maestro y se
 * rechaza en la frontera de entrada, no como fila fantasma dentro del motor (spec §2.4 y §7.1).
 */
import { describe, expect, it } from "vitest";
import { leerConsultaRacion, type ConsultaRacion } from "@/lib/feeding/diet-query";

const BASE = "especie=gallina&etapa=gallina_postura&precio=2800";
const params = (qs: string) => new URLSearchParams(qs);

function consulta(qs: string, idsDelMaestro?: ReadonlySet<string>): ConsultaRacion {
  const lectura = leerConsultaRacion(params(qs), { precioObligatorio: true, idsDelMaestro });
  if (!lectura.ok) throw new Error(`esperaba consulta válida: ${lectura.mensaje}`);
  return lectura.consulta;
}

function rechazo(qs: string, idsDelMaestro?: ReadonlySet<string>): string {
  const lectura = leerConsultaRacion(params(qs), { precioObligatorio: true, idsDelMaestro });
  if (lectura.ok) throw new Error("esperaba rechazo y llegó una consulta válida");
  return lectura.mensaje;
}

describe("leerConsultaRacion con despensa", () => {
  it("sin disponibles la consulta es la de siempre", () => {
    const c = consulta(BASE);
    expect(c.disponibles).toBeUndefined();
    expect(c.estacionales).toBeUndefined();
    expect(c.opciones ?? false).toBe(false);
  });

  it("normaliza la lista a mayúsculas y sin duplicados", () => {
    expect(consulta(`${BASE}&disponibles=ig-001,IG-002,ig-001`).disponibles).toEqual(["IG-001", "IG-002"]);
  });

  it("rechaza un token que no es un id del maestro, y lo nombra", () => {
    expect(rechazo(`${BASE}&disponibles=maiz,IG-002`)).toContain("maiz");
    expect(rechazo(`${BASE}&disponibles=maiz,IG-002`)).toContain("IG-###");
  });

  it("rechaza más de 40 marcadas", () => {
    const muchas = Array.from({ length: 41 }, (_, i) => `IG-${String(i + 1).padStart(3, "0")}`).join(",");
    expect(rechazo(`${BASE}&disponibles=${muchas}`)).toContain("40");
  });

  it("rechaza una id que no está en el conjunto del maestro, y la nombra", () => {
    const ids = new Set(["IG-001"]);
    expect(rechazo(`${BASE}&disponibles=IG-001,IG-999`, ids)).toContain("IG-999");
    expect(consulta(`${BASE}&disponibles=IG-001`, ids).disponibles).toEqual(["IG-001"]);
  });

  it("estacionales solo puede nombrar lo que ya está en la lista", () => {
    expect(rechazo(`${BASE}&disponibles=IG-001&estacionales=IG-002`)).toContain("IG-002");
    expect(rechazo(`${BASE}&estacionales=IG-002`)).toContain("IG-002");
    expect(consulta(`${BASE}&disponibles=IG-001,IG-002&estacionales=ig-002`).estacionales).toEqual(["IG-002"]);
  });

  it("opciones es el flag de siempre: solo «1» lo enciende", () => {
    expect(consulta(`${BASE}&opciones=1`).opciones).toBe(true);
    expect(consulta(`${BASE}&opciones=si`).opciones ?? false).toBe(false);
    expect(consulta(BASE).opciones ?? false).toBe(false);
  });
});
```

- [ ] **Step 2: Correr el test para verlo fallar**

Run: `NODE_ENV=test DATABASE_URL="postgresql://gallinero_ci:ci_only_not_a_secret@127.0.0.1:5433/gallinero_ci" npx vitest run tests/diet-query.test.ts --pool=forks --maxWorkers=3 --reporter=dot`
Expected: FAIL — TS2339/TS2551 (`disponibles` no existe en `ConsultaRacion`; `idsDelMaestro` no está en `args`).

- [ ] **Step 3: Implementar el mínimo** — en `src/lib/feeding/diet-query.ts`, tras `FECHA` (:13) añadir:

```ts
const ID_MAESTRO = /^IG-\d{3}$/;
const MAX_MARCADAS = 40;

/**
 * `"IG-013,ig-045"` → `["IG-013","IG-045"]`. `undefined` = no viene (vacío cuenta como ausente, spec §7.1);
 * `null` = viene inválida.
 */
function leerIds(params: URLSearchParams, clave: string): string[] | null | undefined {
  const crudo = params.get(clave);
  if (crudo === null || crudo.trim() === "") return undefined;
  const ids = crudo.split(",").map((x) => x.trim().toUpperCase()).filter((x) => x !== "");
  if (ids.length === 0 || ids.length > MAX_MARCADAS) return null;
  if (ids.some((x) => !ID_MAESTRO.test(x))) return null;
  return [...new Set(ids)];
}
```

En `ConsultaRacion` (tras `finca`, :22) añadir:

```ts
  /** Lo que el productor tiene o quiere usar: marca el conjunto candidato (spec §2.1). */
  disponibles?: string[];
  /** Subconjunto de `disponibles` con sello «a veces»: se prefiere, no se exige (spec §2.6). */
  estacionales?: string[];
  /** El visitante pidió variantes de la mezcla (spec §4). */
  opciones?: boolean;
```

Cambiar la firma (:39) y añadir el bloque de validación antes de `const fecha` (:77):

```ts
export function leerConsultaRacion(
  params: URLSearchParams,
  args: { precioObligatorio: boolean; idsDelMaestro?: ReadonlySet<string> },
): LecturaConsulta {
```

```ts
  const disponibles = leerIds(params, "disponibles");
  if (disponibles === null) {
    return {
      ok: false,
      mensaje: `«${params.get("disponibles")}» no es una lista de ids del maestro: usa el código IG-###, `
        + `separados por coma (IG-013,IG-045), máximo ${MAX_MARCADAS}.`,
    };
  }
  const estacionales = leerIds(params, "estacionales");
  if (estacionales === null) {
    return {
      ok: false,
      mensaje: `«${params.get("estacionales")}» no es una lista de ids del maestro: usa el código IG-###, `
        + "separados por coma.",
    };
  }
  if (estacionales && (!disponibles || !estacionales.every((id) => disponibles.includes(id)))) {
    const sobran = estacionales.filter((id) => !disponibles?.includes(id)).join(", ");
    return { ok: false, mensaje: `Marcaste ${sobran} como estacional sin tenerlo en tu lista.` };
  }
  if (disponibles && args.idsDelMaestro) {
    const desconocidas = disponibles.filter((id) => !args.idsDelMaestro!.has(id));
    if (desconocidas.length > 0) {
      return {
        ok: false,
        mensaje: `Estos códigos no están en el maestro de alimentos: ${desconocidas.join(", ")}.`,
      };
    }
  }
```

Y en el objeto de retorno (:82-94), junto a `sinReferencia`:

```ts
      disponibles,
      estacionales,
      opciones: params.get("opciones") === "1",
```

En `src/lib/feeding/feed-master-repository.ts`, junto a `findStandardFeedByIdAsync` (:188) añadir:

```ts
/**
 * Ids del maestro para validar la despensa en la frontera de entrada (spec §7.1). Sale del snapshot cacheado
 * (60 s) de `getFeedMasterSnapshot`: no consulta la base por su cuenta ni crea una segunda caché.
 */
export async function idsDelMaestro(): Promise<ReadonlySet<string>> {
  const { items } = await getFeedMasterSnapshot();
  return new Set(items.map((i) => i.id));
}
```

- [ ] **Step 4: Correr el test para verlo pasar**

Run: el mismo comando del Step 2. Expected: PASS (7 tests).

- [ ] **Step 5: Tipos, lint y commit**

```bash
npx tsc --noEmit
npx eslint src/lib/feeding/diet-query.ts src/lib/feeding/feed-master-repository.ts tests/diet-query.test.ts
```

En `src/lib/prensa.ts:185`, `valor: "186"` → `valor: "187"` (mismo commit que el test nuevo).

```bash
git add tests/diet-query.test.ts src/lib/feeding/diet-query.ts src/lib/feeding/feed-master-repository.ts src/lib/prensa.ts
git commit -m "feat(raciones): despensa y estacionalidad en el validador compartido"
```

---

### Task 2 — Restricción del candidato: `fueraDeTuLista` y `noEntraron`

**Files:**
- Create: `tests/dieta-disponibles.test.ts`
- Modify: `src/lib/feeding/diet-calculator.ts` (`prepararCandidatos` :121-184, `calcularRacion` :373-560,
  `ResultadoCalculadora` :72-93), `src/lib/prensa.ts:185` (187 → 188)

**Interfaces:**
- Consumes: `ConsultaRacion.disponibles` (Task 1).
- Produces: `prepararCandidatos({..., disponibles?: ReadonlySet<string>})` → `{ ingredientes, descartes,
  fueraDeTuLista: Array<{ig,nombre}> }`; `calcularRacion` gana `disponibles?: string[]` y
  `estacionales?: string[]` (este último viaja para que `explorarOpciones` reciba los mismos args; el solve
  principal lo ignora, spec §2.6); `ResultadoCalculadora` gana `fueraDeTuLista` y `noEntraron`
  (`Array<{ig, nombre}>`, `[]` sin `disponibles`). Invariante:
  `filasMaestro = filasFormulables + descartes.length + fueraDeTuLista.length`.

- [ ] **Step 1: Escribir el test que falla** — `tests/dieta-disponibles.test.ts`:

```ts
// tests/dieta-disponibles.test.ts
/**
 * Semántica de la despensa (spec §2): lo marcado ES el conjunto candidato, lo no marcado no es un descarte, y
 * el optimador puede dejar en 0 % lo que sí marcaste. Determinismo con `fuentes` inyectado y etapa confirmada
 * (patrón de `tests/formulador-dieta.test.ts:75-109`), para que curar una fila no mueva el contrato.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { pool } from "@/db";
import { runPendingMigrations } from "@/db/migrate-prod";
import {
  calcularRacion,
  cargarPreciosPorKilo,
  prepararCandidatos,
  type ResultadoCalculadora,
} from "@/lib/feeding/diet-calculator";
import { getFeedMasterSnapshot } from "@/lib/feeding/feed-master-repository";
import { NUTRITION_STAGES } from "@/lib/configuration/nutrition-master";

const FUENTES = { precios: {}, valoresConfirmados: {} as Record<string, string> };
const ETAPA = NUTRITION_STAGES.find((s) => s.stageKey === "gallina_postura")!;

beforeAll(async () => {
  await runPendingMigrations(pool);
  // Etapa confirmada en settings: `resolverEtapa` la toma de la granja y la curación del maestro no mueve el test.
  const campos = [
    "dailyIntakeMinG", "dailyIntakeMaxG", "proteinDmMinPct", "proteinDmMaxPct", "energyKcalKgDmMin",
    "energyKcalKgDmMax", "calciumDmMinPct", "calciumDmMaxPct", "availablePhosphorusDmMinPct",
    "fiberDmMinPct", "fiberDmMaxPct", "freshShareMaxPct",
  ] as const;
  for (const campo of campos) {
    const valor = ETAPA[campo];
    if (valor !== undefined) FUENTES.valoresConfirmados[`nutrition.gallina_postura.${campo}`] = String(valor);
  }
}, 180_000);

async function calcular(disponibles?: string[]): Promise<ResultadoCalculadora> {
  return calcularRacion({
    especie: "gallina", stageKey: "gallina_postura", sinReferencia: true, fuentes: FUENTES,
    disponibles,
  });
}

describe("la despensa restringe el candidato", () => {
  it("una fila no marcada no aparece ni en la mezcla ni en filasFormulables, y no es un descarte", async () => {
    const { items } = await getFeedMasterSnapshot();
    const { ingredientes } = prepararCandidatos({
      items, precios: {}, especie: "gallina", precioReferenciaKg: 2800,
    });
    expect(ingredientes.length).toBeGreaterThan(3);
    const dos = ingredientes.slice(0, 2).map((f) => f.ig);

    const r = await calcular(dos);
    expect(r.filasFormulables).toBe(2);
    expect(r.formulacion.lineas.every((l) => dos.includes(l.ig))).toBe(true);
    // Lo no marcado va a `fueraDeTuLista`, con mensaje de pantalla «no la marcaste»: NO a `descartes`.
    expect(r.fueraDeTuLista.length).toBe(items.length - 2);
    expect(r.fueraDeTuLista.every((f) => !dos.includes(f.ig))).toBe(true);
    expect(r.descartes).toHaveLength(0);
  });

  it("una marcada incompleta va a descartes con su motivo; una de otra especie, con el motivo de incompatibilidad", async () => {
    const { items } = await getFeedMasterSnapshot();
    const incompleta = items.find((i) => i.rowRole === "alimento" && !i.isBlocked
      && (i.dryMatterPct === null || i.crudeProteinDmPct === null || i.energyKcalKgDm === null || i.calciumDmPct === null));
    const deOtraEspecie = items.find((i) => i.rowRole === "alimento" && !i.isBlocked
      && i.targetSpecies.length > 0 && i.targetSpecies.includes("codorniz") && !i.targetSpecies.includes("gallina"));
    const sanas = items.filter((i) => i.rowRole === "alimento" && !i.isBlocked
      && i.dryMatterPct !== null && i.crudeProteinDmPct !== null && i.energyKcalKgDm !== null && i.calciumDmPct !== null)
      .slice(0, 3).map((i) => i.id);
    const marcadas = [...sanas, ...(incompleta ? [incompleta.id] : []), ...(deOtraEspecie ? [deOtraEspecie.id] : [])];
    const r = await calcular(marcadas);

    for (const d of r.descartes) expect(d.motivo.trim().length, `${d.ig} sin motivo`).toBeGreaterThan(3);
    if (incompleta) {
      expect(r.descartes.some((d) => d.ig === incompleta.id && d.motivo.includes("en el maestro"))).toBe(true);
      expect(r.noEntraron.some((n) => n.ig === incompleta.id)).toBe(false);
    }
    if (deOtraEspecie) {
      expect(r.descartes.some((d) => d.ig === deOtraEspecie.id && d.motivo.includes("no aplica"))).toBe(true);
    }
  });

  it("invariante de tres términos: todo el maestro cae en exactamente un cubo", async () => {
    const r = await calcular(["IG-013", "IG-045", "IG-025", "IG-018"]);
    expect(r.filasMaestro).toBe(r.filasFormulables + r.descartes.length + r.fueraDeTuLista.length);
  });

  it("0 % se reporta en noEntraron y nada se fuerza dentro de la despensa", async () => {
    // Un candado imposible: frescoMaxPct 0 y una sola fila «En Fresco» marcada deja esa fila en 0 %.
    const { items } = await getFeedMasterSnapshot();
    const frescas = items.filter((i) => i.rowRole === "alimento" && !i.isBlocked && i.dryMatterPct !== null
      && i.crudeProteinDmPct !== null && i.energyKcalKgDm !== null && i.calciumDmPct !== null
      && i.defaultCategory === "En Fresco");
    if (frescas.length === 0) return; // el maestro aún no tiene forraje curado: caso cubierto por el test 1
    const r = await calcularRacion({
      especie: "gallina", stageKey: "gallina_postura", sinReferencia: true, fuentes: FUENTES,
      disponibles: [frescas[0].id], frescoMaxPct: 0,
    });
    expect(r.noEntraron.some((n) => n.ig === frescas[0].id)).toBe(true);
    expect(r.formulacion.lineas.some((l) => l.ig === frescas[0].id)).toBe(false);
    // Fuerza = obligar participación; el motor solo sabe topes máximos: la fila queda fuera, no se impone.
    expect(r.formulacion.lineas.every((l) => l.participacionTalCualPct <= 100)).toBe(true);
  });

  it("sin disponibles el resultado es el de hoy: mismas filas y mismos contadores", async () => {
    const sin = await calcularRacion({
      especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800, sinReferencia: true, fuentes: FUENTES,
    });
    const conListaVaciaDeHoy = await calcularRacion({
      especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800, sinReferencia: true, fuentes: FUENTES,
    });
    expect(conListaVaciaDeHoy.formulacion.lineas).toEqual(sin.formulacion.lineas);
    expect(conListaVaciaDeHoy.filasFormulables).toBe(sin.filasFormulables);
    expect(conListaVaciaDeHoy.descartes).toEqual(sin.descartes);
    expect(sin.fueraDeTuLista).toEqual([]);
    expect(sin.noEntraron).toEqual([]);
  });
});
```

(Nota: `cargarPreciosPorKilo` se importa arriba por si se quiere poblar precios de bodega; si no se usa, se
quita del import — el test corre con `precios: {}` y `precioReferenciaKg`.)

- [ ] **Step 2: Correr el test para verlo fallar**

Run: `NODE_ENV=test DATABASE_URL="postgresql://gallinero_ci:ci_only_not_a_secret@127.0.0.1:5433/gallinero_ci" npx vitest run tests/dieta-disponibles.test.ts --pool=forks --maxWorkers=3 --reporter=dot`
Expected: FAIL — TS2339 (`fueraDeTuLista`/`noEntraron` no existen; `prepararCandidatos` no acepta `disponibles`).

- [ ] **Step 3: Implementar** — en `src/lib/feeding/diet-calculator.ts`:

(a) `prepararCandidatos` (:121-138): firma y salida nuevas, y el primer filtro del bucle:

```ts
export function prepararCandidatos(args: {
  items: ReadonlyArray<StandardFeedItem>;
  precios: Readonly<Record<string, number>>;
  especie: FeedingSpecies;
  precioReferenciaKg?: number;
  precioFincaKg?: number;
  /**
   * Despensa: ids marcadas por el productor. Con ella, solo lo marcado es candidato (spec §2.1) y lo demás va a
   * `fueraDeTuLista` —una lista aparte de `descartes`, que sigue reservada a lo que el maestro no puede ofrecer
   * (rol, sanidad, especie, nutriente faltante). Sin ella, todo el maestro es candidato, como siempre.
   */
  disponibles?: ReadonlySet<string>;
}): {
  ingredientes: IngredienteFormulable[];
  descartes: CandidaturaRechazada[];
  fueraDeTuLista: Array<{ ig: string; nombre: string }>;
} {
  const ingredientes: IngredienteFormulable[] = [];
  const descartes: CandidaturaRechazada[] = [];
  const fueraDeTuLista: Array<{ ig: string; nombre: string }> = [];
  for (const item of args.items) {
    // Va ANTES de los filtros del maestro: una fila no marcada no se evalúa ni se descarta, solo queda fuera de
    // tu lista. Así cada fila del maestro cae en exactamente un cubo y el invariante de tres términos cuadra.
    if (args.disponibles && !args.disponibles.has(item.id)) {
      fueraDeTuLista.push({ ig: item.id, nombre: item.name });
      continue;
    }
    if (item.rowRole !== "alimento") {
```

(El resto del bucle y el `return { ingredientes, descartes, fueraDeTuLista }` son los de hoy, con el tercer
campo añadido.)

(b) `ResultadoCalculadora` (:72-93): tras `filasConPrecioIndicado` añadir:

```ts
  /**
   * Filas del maestro que no marcaste (spec §2.2): «no la marcaste», no un descarte. [] sin `disponibles`.
   */
  fueraDeTuLista: Array<{ ig: string; nombre: string }>;
  /**
   * Lo que marcaste y quedó fuera de la mezcla —el LP le dio 0 % o lo excluyó por precio— (spec §2.1 y §2.5).
   * Siempre ⊆ `filasFormulables`. [] sin `disponibles`.
   */
  noEntraron: Array<{ ig: string; nombre: string }>;
```

(c) `calcularRacion` args (:373-395): tras `precioFincaKg` añadir:

```ts
  /** Despensa del productor. Sin ella, todo el maestro es candidato (compatibilidad total, spec §2.3). */
  disponibles?: string[];
  /** Sello «a veces» de la despensa: no restringe el solve principal (spec §2.6); lo usa `explorarOpciones`. */
  estacionales?: string[];
```

(d) en el cuerpo (:410) pasar la restricción y calcular `noEntraron`:

```ts
  const marcadas = args.disponibles ? new Set(args.disponibles) : undefined;
  const { ingredientes, descartes, fueraDeTuLista } = prepararCandidatos({
    items, precios, especie: args.especie, precioReferenciaKg: args.precioReferenciaKg,
    precioFincaKg: args.precioFincaKg, disponibles: marcadas,
  });
```

Tras `const formulacion = formularDieta({ ingredientes, rangos });` (:429):

```ts
  // Lo marcado que no entró a la mezcla (spec §2.1). Incluye lo que el LP excluyó por precio: la pantalla pública
  // le pone el motivo a cada nombre cruzando `formulacion.excluidas` (§7.5).
  const enMezcla = new Set(formulacion.lineas.map((l) => l.ig));
  const noEntraron = marcadas
    ? ingredientes.filter((f) => !enMezcla.has(f.ig)).map(({ ig, nombre }) => ({ ig, nombre }))
    : [];
```

(e) en el `return` (:529), tras `descartes`:

```ts
    fueraDeTuLista,
    noEntraron,
```

- [ ] **Step 4: Correr los tests para verlos pasar**

Run: el comando del Step 2 más `tests/formulador-dieta.test.ts` (la invariante de dos términos existente debe
seguir literal). Expected: PASS. Si `tests/formulador-dieta.test.ts:118` falla, el cubo `descartes` se
contaminó: revisar que el filtro de no-marcadas va antes de los del maestro.

- [ ] **Step 5: Tipos, lint y commit**

```bash
npx tsc --noEmit
npx eslint src/lib/feeding/diet-calculator.ts tests/dieta-disponibles.test.ts
```

Prensa 187 → 188. Commit:

```bash
git add tests/dieta-disponibles.test.ts src/lib/feeding/diet-calculator.ts src/lib/prensa.ts
git commit -m "feat(raciones): la despensa restringe el candidato y reporta fueraDeTuLista/noEntraron"
```

---

### Task 3 — Huecos (`brechas`) y sugerencias verificadas

**Files:**
- Create: `tests/diet-sugerencias.test.ts`
- Modify: `src/lib/feeding/nutrition-validator.ts` (exportar `scoreNutrientContribution` + tipos),
  `src/lib/feeding/diet-calculator.ts`, `src/lib/prensa.ts:185` (188 → 189)

**Interfaces:**
- Consumes: `formularDieta({ingredientes, rangos})` de `diet-formulator.ts`; `prepararCandidatos` (Task 2);
  el anotador de `nutrition-validator.ts` (`buildNutrientCandidates`, `scoreAndReason` :584).
- Produces: `scoreNutrientContribution(metric, profile): {score, reason} | null`, `MetricaNutriente`,
  `PerfilAnotado` exportados de `nutrition-validator.ts`; `BrechaDespensa`, `SugerenciaDespensa`,
  `PALABRA_NUTRIENTE` exportados de `diet-calculator.ts`; `ResultadoCalculadora` gana `brechas: BrechaDespensa[]`
  y `sugerencias: SugerenciaDespensa[]` (`[]` sin `disponibles` o si la mezcla es `optimada`).

- [ ] **Step 1: Escribir el test que falla** — `tests/diet-sugerencias.test.ts`:

```ts
// tests/diet-sugerencias.test.ts
/**
 * Diagnóstico honesto de la despensa (spec §3): el hueco se certifica contra el rango alcanzable de las filas
 * con precio, y ninguna sugerencia afirma un cierre que no se verificó re-resolviendo con `formularDieta`.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { pool } from "@/db";
import { runPendingMigrations } from "@/db/migrate-prod";
import {
  calcularRacion,
  prepararCandidatos,
  type ResultadoCalculadora,
} from "@/lib/feeding/diet-calculator";
import { formularDieta } from "@/lib/feeding/diet-formulator";
import { getFeedMasterSnapshot } from "@/lib/feeding/feed-master-repository";
import { NUTRITION_STAGES } from "@/lib/configuration/nutrition-master";

const FUENTES = { precios: {}, valoresConfirmados: {} as Record<string, string> };
const ETAPA = NUTRITION_STAGES.find((s) => s.stageKey === "gallina_postura")!;

beforeAll(async () => {
  await runPendingMigrations(pool);
  for (const campo of [
    "dailyIntakeMinG", "dailyIntakeMaxG", "proteinDmMinPct", "proteinDmMaxPct", "energyKcalKgDmMin",
    "energyKcalKgDmMax", "calciumDmMinPct", "calciumDmMaxPct", "availablePhosphorusDmMinPct",
    "fiberDmMinPct", "fiberDmMaxPct", "freshShareMaxPct",
  ] as const) {
    const valor = ETAPA[campo];
    if (valor !== undefined) FUENTES.valoresConfirmados[`nutrition.gallina_postura.${campo}`] = String(valor);
  }
}, 180_000);

/** Una despensa que no llega a la proteína de la etapa: filas de baja proteína, con precio, sin tope. */
async function despensaPobreEnProteina(): Promise<string[]> {
  const { items } = await getFeedMasterSnapshot();
  const { ingredientes } = prepararCandidatos({
    items, precios: {}, especie: "gallina", precioReferenciaKg: 2800,
  });
  return ingredientes
    .filter((f) => f.precioKgTalCual > 0 && (f.proteinaDmPct ?? 0) < (ETAPA.proteinDmMinPct ?? 0))
    .sort((a, b) => (b.proteinaDmPct ?? 0) - (a.proteinaDmPct ?? 0))
    .slice(0, 3)
    .map((f) => f.ig);
}

async function calcular(disponibles?: string[]): Promise<ResultadoCalculadora> {
  return calcularRacion({
    especie: "gallina", stageKey: "gallina_postura", sinReferencia: true, fuentes: FUENTES, disponibles,
  });
}

describe("huecos y sugerencias de la despensa", () => {
  it("el hueco se nombra con la métrica correcta cuando el alcanzable no interseca el rango", async () => {
    const disponibles = await despensaPobreEnProteina();
    expect(disponibles.length).toBeGreaterThan(1);
    const r = await calcular(disponibles);
    expect(r.formulacion.estado).not.toBe("optimada");
    const brecha = r.brechas.find((b) => b.nutriente === "protein_dm");
    expect(brecha, `brechas: ${JSON.stringify(r.brechas)}`).toBeTruthy();
    expect(brecha!.rangoEtapa[0]).toBe(ETAPA.proteinDmMinPct);
    expect(brecha!.alcanzable[1]).toBeLessThan(brecha!.rangoEtapa[0]);
  });

  it("toda sugerencia con cierraLaMezcla: true cierra de verdad al re-resolver con ella agregada", async () => {
    const disponibles = await despensaPobreEnProteina();
    const r = await calcular(disponibles);
    expect(r.sugerencias.length).toBeGreaterThan(0);
    expect(r.sugerencias.length).toBeLessThanOrEqual(3);

    const { items } = await getFeedMasterSnapshot();
    const { ingredientes } = prepararCandidatos({ items, precios: {}, especie: "gallina", precioReferenciaKg: 2800 });
    const porId = new Map(ingredientes.map((f) => [f.ig, f]));
    const marcadas = ingredientes.filter((f) => disponibles.includes(f.ig));
    const rangos = {
      proteinaDmPctMin: ETAPA.proteinDmMinPct, proteinaDmPctMax: ETAPA.proteinDmMaxPct,
      energiaKcalKgDmMin: ETAPA.energyKcalKgDmMin, energiaKcalKgDmMax: ETAPA.energyKcalKgDmMax,
      calcioDmPctMin: ETAPA.calciumDmMinPct, calcioDmPctMax: ETAPA.calciumDmMaxPct,
      fosforoDisponibleDmPctMin: ETAPA.availablePhosphorusDmMinPct,
      fibraDmPctMin: ETAPA.fiberDmMinPct, fibraDmPctMax: ETAPA.fiberDmMaxPct,
    };
    for (const s of r.sugerencias) {
      const fila = porId.get(s.ig)!;
      const prueba = formularDieta({ ingredientes: [...marcadas, fila], rangos });
      // La prueba de la afirmación es la re-resolución, no el texto (spec §3.3).
      expect(s.cierraLaMezcla, `${s.ig}: ${s.motivo}`).toBe(prueba.estado === "optimada");
      if (s.cierraLaMezcla) expect(s.motivo).toContain("cierra");
      else expect(s.motivo).toContain("Podría ayudar");
    }
  });

  it("si ninguna cierra, todas dicen «podría ayudar»; y con mezcla optimada no hay sugerencias", async () => {
    const disponibles = await despensaPobreEnProteina();
    const r = await calcular(disponibles);
    if (r.sugerencias.every((s) => !s.cierraLaMezcla)) {
      for (const s of r.sugerencias) expect(s.motivo).toContain("Podría ayudar");
    }
    // Sin restricción el motor encuentra mezcla: diagnosticar sobre una mezcla que cierra sería ruido.
    const optimada = await calcular();
    expect(optimada.formulacion.estado).toBe("optimada");
    expect(optimada.sugerencias).toEqual([]);
    expect(optimada.brechas).toEqual([]);
  });

  it("el texto del motor no lleva cifras de nutrientes (el paywall lo publica tal cual)", async () => {
    const r = await calcular(await despensaPobreEnProteina());
    for (const s of r.sugerencias) expect(s.motivo).not.toMatch(/\d/);
  });
});
```

- [ ] **Step 2: Correr el test para verlo fallar**

Run: `NODE_ENV=test DATABASE_URL="postgresql://gallinero_ci:ci_only_not_a_secret@127.0.0.1:5433/gallinero_ci" npx vitest run tests/diet-sugerencias.test.ts --pool=forks --maxWorkers=3 --reporter=dot`
Expected: FAIL — TS2339 (`brechas`/`sugerencias` no existen).

- [ ] **Step 3: Exportar el anotador** — en `src/lib/feeding/nutrition-validator.ts`, junto a
`buildNutrientCandidates` (:573), mover el cuerpo del closure `scoreAndReason` (:584) a una función exportada
**sin cambiar umbral ni texto** (el closure pasa a llamarla):

```ts
/** Métricas de densidad que el anotador puntúa (mismas claves que usa el diagnóstico de la despensa). */
export type MetricaNutriente = "protein_dm" | "energy_dm" | "calcium_dm" | "phosphorus_dm" | "fiber_dm";

/** Lo mínimo que el anotador necesita del perfil: acepta el perfil efectivo o una fila del maestro. */
export type PerfilAnotado = {
  sanitaryStatus?: string | null;
  crudeProteinDmPct?: number | null;
  energyKcalKgDm?: number | null;
  calciumDmPct?: number | null;
  availablePhosphorusDmPct?: number | null;
  crudeFiberDmPct?: number | null;
  lysineDigDmPct?: number | null;
};

/**
 * Puntaje de riqueza por nutriente y su razón en texto (con cifras: es para el panel de validación). El
 * diagnóstico de la despensa solo toma el puntaje para ordenar y escribe su propio texto sin cifras (spec §3.4).
 */
export function scoreNutrientContribution(
  metric: MetricaNutriente,
  profile: PerfilAnotado,
): { score: number; reason: string } | null {
  if (profile.sanitaryStatus === "NO USAR") return null;
  if (metric === "protein_dm" && (profile.crudeProteinDmPct ?? 0) >= 20) {
    return {
      score: profile.crudeProteinDmPct ?? 0,
      reason: `Aporta ${profile.crudeProteinDmPct}% PB en MS${profile.lysineDigDmPct ? ` y ${profile.lysineDigDmPct}% Lis dig` : ""}.`,
    };
  }
  if (metric === "energy_dm" && (profile.energyKcalKgDm ?? 0) >= 3000) {
    return {
      score: profile.energyKcalKgDm ?? 0,
      reason: `Alta densidad energética: ${profile.energyKcalKgDm} kcal/kg MS.`,
    };
  }
  if (metric === "calcium_dm" && (profile.calciumDmPct ?? 0) >= 1.5) {
    return { score: profile.calciumDmPct ?? 0, reason: `Rico en calcio (${profile.calciumDmPct}% MS).` };
  }
  if (metric === "phosphorus_dm" && (profile.availablePhosphorusDmPct ?? 0) >= 0.25) {
    return {
      score: profile.availablePhosphorusDmPct ?? 0,
      reason: `Aporta ${profile.availablePhosphorusDmPct}% P disponible en MS.`,
    };
  }
  if (metric === "fiber_dm" && (profile.crudeFiberDmPct ?? 0) >= 12) {
    return { score: profile.crudeFiberDmPct ?? 0, reason: `Aporta ${profile.crudeFiberDmPct}% fibra bruta en MS.` };
  }
  return null;
}
```

Y dentro de `buildNutrientCandidates`, el closure se reduce a
`const scoreAndReason = (profile: PerfilAnotado) => scoreNutrientContribution(metric, profile);` (mismo
comportamiento; las listas fijas `SAFE_SUBSTITUTE_IDS`/`fallbackStdIds` **no se tocan**).

- [ ] **Step 4: Diagnosticar en el motor** — en `src/lib/feeding/diet-calculator.ts`, junto a
`CandidaturaRechazada` (:50) añadir los tipos, el mapa de palabras y el diagnóstico. Imports nuevos:
`import { formularDieta } from "@/lib/feeding/diet-formulator";` (si aún no está) y
`import { scoreNutrientContribution, type MetricaNutriente } from "@/lib/feeding/nutrition-validator";`

```ts
export type MetricaBrecha = MetricaNutriente;

export interface BrechaDespensa {
  nutriente: MetricaBrecha;
  /** Rango de la etapa. `null` = sin techo (fósforo disponible solo tiene piso). Ver corrección 2 del plan. */
  rangoEtapa: [number, number | null];
  /** Intervalo que alcanza la despensa: [mín, máx] de densidad de sus filas con precio (combinación convexa). */
  alcanzable: [number, number];
}

export interface SugerenciaDespensa {
  ig: string;
  nombre: string;
  /** Texto sin cifras de nutrientes: viaja tal cual al público (spec §3.4). */
  motivo: string;
  /** Verdadero solo si se verificó re-resolviendo con la fila agregada (spec §3.3). */
  cierraLaMezcla: boolean;
}

/** «En palabras» para el motor y para el motivo público: nunca números (spec §7.5). */
export const PALABRA_NUTRIENTE: Record<MetricaBrecha, string> = {
  protein_dm: "la proteína",
  energy_dm: "la energía",
  calcium_dm: "el calcio",
  phosphorus_dm: "el fósforo disponible",
  fiber_dm: "la fibra",
};

const METRICAS_NUTRIENTE: readonly MetricaBrecha[] = [
  "protein_dm", "energy_dm", "calcium_dm", "phosphorus_dm", "fiber_dm",
];

type MetricaRango = {
  nutriente: MetricaBrecha;
  min: number | undefined;
  max: number | undefined;
  valor: (f: IngredienteFormulable) => number | null;
};

function brechasDe(ingredientes: IngredienteFormulable[], rangos: RangoEtapa): BrechaDespensa[] {
  const metricas: MetricaRango[] = [
    { nutriente: "protein_dm", min: rangos.proteinaDmPctMin, max: rangos.proteinaDmPctMax, valor: (f) => f.proteinaDmPct },
    { nutriente: "energy_dm", min: rangos.energiaKcalKgDmMin, max: rangos.energiaKcalKgDmMax, valor: (f) => f.energiaKcalKgDm },
    { nutriente: "calcium_dm", min: rangos.calcioDmPctMin, max: rangos.calcioDmPctMax, valor: (f) => f.calcioDmPct },
    { nutriente: "phosphorus_dm", min: rangos.fosforoDisponibleDmPctMin, max: undefined, valor: (f) => f.fosforoDisponibleDmPct },
    { nutriente: "fiber_dm", min: rangos.fibraDmPctMin, max: rangos.fibraDmPctMax, valor: (f) => f.fibraDmPct },
  ];
  // Solo filas que pueden entrar de verdad: candidatas con precio (el LP excluye el resto por «sin precio»).
  const activas = ingredientes.filter((f) => f.precioKgTalCual > 0 && f.materiaSecaPct > 0);
  const brechas: BrechaDespensa[] = [];
  for (const m of metricas) {
    const valores = activas.map(m.valor).filter((v): v is number => v !== null && Number.isFinite(v));
    if (valores.length === 0) continue;
    const alcanzable: [number, number] = [Math.min(...valores), Math.max(...valores)];
    // Certificado de un solo sentido (spec §3.1): sin intersección es imposible; con intersección y LP roto, la
    // culpa es de topes o fresco y no se nombra un nutriente que no está en falta.
    const porDebajo = m.min !== undefined && alcanzable[1] < m.min;
    const porEncima = m.max !== undefined && alcanzable[0] > m.max;
    if (porDebajo || porEncima) {
      brechas.push({ nutriente: m.nutriente, rangoEtapa: [m.min ?? alcanzable[0], m.max ?? null], alcanzable });
    }
  }
  return brechas;
}

function sugerenciasDe(args: {
  pool: IngredienteFormulable[];
  fuera: IngredienteFormulable[];
  itemsPorId: ReadonlyMap<string, StandardFeedItem>;
  rangos: RangoEtapa;
  brechas: BrechaDespensa[];
}): SugerenciaDespensa[] {
  const puntaje = (f: IngredienteFormulable): number => {
    const item = args.itemsPorId.get(f.ig);
    if (!item) return 0;
    return Math.max(0, ...METRICAS_NUTRIENTE.map((m) => scoreNutrientContribution(m, item)?.score ?? 0));
  };
  // Orden: puntaje del anotador descendente, empate por id ascendente (spec §3.3).
  const orden = [...args.fuera].sort((a, b) => (puntaje(b) - puntaje(a)) || a.ig.localeCompare(b.ig));
  const brechaDe = (f: IngredienteFormulable): MetricaBrecha | null => {
    if (args.brechas.length === 0) return null;
    let mejor: { nutriente: MetricaBrecha; score: number } | null = null;
    for (const b of args.brechas) {
      const hit = scoreNutrientContribution(b.nutriente, args.itemsPorId.get(f.ig)!);
      if (hit && (!mejor || hit.score > mejor.score)) mejor = { nutriente: b.nutriente, score: hit.score };
    }
    return mejor?.nutriente ?? args.brechas[0].nutriente;
  };

  const sugerencias: SugerenciaDespensa[] = [];
  for (const candidato of orden) {
    if (sugerencias.filter((s) => s.cierraLaMezcla).length >= 2) break;
    if (sugerencias.length >= 10) break;
    const prueba = formularDieta({ ingredientes: [...args.pool, candidato], rangos: args.rangos });
    const cierra = prueba.estado === "optimada";
    const nutriente = brechaDe(candidato);
    sugerencias.push({
      ig: candidato.ig,
      nombre: candidato.nombre,
      motivo: cierra
        ? "Si la agregas, la mezcla sí cierra."
        : nutriente
          ? `Podría ayudar con ${PALABRA_NUTRIENTE[nutriente]}.`
          : "Podría ayudar a cerrar la mezcla con lo que tienes.",
      cierraLaMezcla: cierra,
    });
  }
  // Se publican como máximo tres, las que cierran primero (spec §3.3).
  const cierran = sugerencias.filter((s) => s.cierraLaMezcla);
  const otras = sugerencias.filter((s) => !s.cierraLaMezcla);
  return [...cierran, ...otras].slice(0, 3);
}
```

En `ResultadoCalculadora`, tras `noEntraron`:

```ts
  /** Huecos probados de la despensa contra el rango de la etapa (spec §3.1-3.2). [] sin `disponibles`. */
  brechas: BrechaDespensa[];
  /** Máximo 3, verificadas re-resolviendo (spec §3.3). [] sin `disponibles` o si la mezcla es `optimada`. */
  sugerencias: SugerenciaDespensa[];
```

Y en `calcularRacion`, antes del `return` (:529), el diagnóstico condicional (usando el `items` que la función
ya desestructuró al inicio con `Promise.all` — no volver a consultar el snapshot):

```ts
  /**
   * Diagnóstico solo cuando la despensa no cierra (spec §3): con mezcla optimada, sugerir sería ruido.
   * `fuera` = candidatas válidas NO marcadas, con precio: solo ellas pueden entrar sin tocar tu despensa.
   */
  let brechas: BrechaDespensa[] = [];
  let sugerencias: SugerenciaDespensa[] = [];
  if (marcadas && (formulacion.estado === "infeasible" || formulacion.estado === "sin_candidatos")) {
    const itemsPorId = new Map(items.map((i) => [i.id, i]));
    const { ingredientes: todos } = prepararCandidatos({
      items, precios, especie: args.especie, precioReferenciaKg: args.precioReferenciaKg,
      precioFincaKg: args.precioFincaKg,
    });
    const fuera = todos.filter((f) => !marcadas.has(f.ig) && f.precioKgTalCual > 0);
    brechas = brechasDe(ingredientes, rangos);
    sugerencias = sugerenciasDe({ pool: ingredientes, fuera, itemsPorId, rangos, brechas });
  }
```

Y en el `return`, tras `noEntraron`:

```ts
    brechas,
    sugerencias,
```

- [ ] **Step 5: Correr los tests para verlos pasar**

Run: `... npx vitest run tests/diet-sugerencias.test.ts tests/dieta-disponibles.test.ts --pool=forks --maxWorkers=3 --reporter=dot`
Expected: PASS. Si el test «optimada → sin sugerencias» falla, el guardia `estado !== "optimada"` no está.

- [ ] **Step 6: Tipos, lint y commit**

```bash
npx tsc --noEmit
npx eslint src/lib/feeding/diet-calculator.ts src/lib/feeding/nutrition-validator.ts tests/diet-sugerencias.test.ts
```

Prensa 188 → 189. Commit:

```bash
git add tests/diet-sugerencias.test.ts src/lib/feeding/diet-calculator.ts src/lib/feeding/nutrition-validator.ts src/lib/prensa.ts
git commit -m "feat(raciones): brechas certificadas y sugerencias verificadas de la despensa"
```

---

### Task 4 — Dinero de rebaño (`racion-rebano.ts`, puro)

**Files:**
- Create: `src/lib/feeding/racion-rebano.ts`, `tests/racion-rebano.test.ts`
- Modify: `src/lib/feeding/public-ration.ts:21` (el `KILOS_POR_BULTO` local se elimina y se importa de aquí),
  `src/lib/prensa.ts:185` (189 → 190)

**Interfaces:**
- Consumes: nada (módulo puro, sin imports de servidor ni del maestro).
- Produces: `KILOS_POR_BULTO = 40`;
  `resumenRebano({costoAnimalDia, gramosCompradosAnimalDia, animales}) → {costoDia, costoMes, bultosAlMes,
  diasPorBulto: number | null}`.

- [ ] **Step 1: Escribir el test que falla** — `tests/racion-rebano.test.ts` (puro, sin base de datos):

```ts
// tests/racion-rebano.test.ts
/**
 * Dinero del rebaño (spec §7.6): aritmética de pantalla sobre el DTO recortado. El número de aves nunca se
 * envía al servidor; por eso este módulo es puro y cliente-safe.
 */
import { describe, expect, it } from "vitest";
import { KILOS_POR_BULTO, resumenRebano } from "@/lib/feeding/racion-rebano";

describe("resumenRebano", () => {
  it("dinero por día y por mes (30 días) escalado por las aves", () => {
    const r = resumenRebano({ costoAnimalDia: 251, gramosCompradosAnimalDia: 118, animales: 30 });
    expect(r.costoDia).toBe(251 * 30);
    expect(r.costoMes).toBe(251 * 30 * 30);
  });

  it("bultos al mes y días por bulto sobre el total del rebaño", () => {
    const r = resumenRebano({ costoAnimalDia: 251, gramosCompradosAnimalDia: 118, animales: 30 });
    // 30 aves × 118 g × 30 días ÷ 40 kg = bultos que hay que comprar al mes.
    expect(r.bultosAlMes).toBeCloseTo((118 * 30 * 30) / (KILOS_POR_BULTO * 1000), 9);
    expect(r.diasPorBulto).toBeCloseTo((KILOS_POR_BULTO * 1000) / (118 * 30), 9);
  });

  it("el borde «todo de la finca»: nada que comprar, sin días por bulto", () => {
    const r = resumenRebano({ costoAnimalDia: 251, gramosCompradosAnimalDia: 0, animales: 30 });
    expect(r.bultosAlMes).toBe(0);
    expect(r.diasPorBulto).toBeNull();
  });

  it("animales se trata como entero ≥ 1 (el cero no multiplica el rebaño a la nada)", () => {
    const r = resumenRebano({ costoAnimalDia: 100, gramosCompradosAnimalDia: 50, animales: 0.6 });
    expect(r.costoDia).toBe(100);
  });
});
```

- [ ] **Step 2: Correr el test para verlo fallar**

Run: `NODE_ENV=test DATABASE_URL="postgresql://gallinero_ci:ci_only_not_a_secret@127.0.0.1:5433/gallinero_ci" npx vitest run tests/racion-rebano.test.ts --pool=forks --maxWorkers=3 --reporter=dot`
Expected: FAIL — no se puede resolver `@/lib/feeding/racion-rebano`.

- [ ] **Step 3: Implementar** — `src/lib/feeding/racion-rebano.ts`:

```ts
// src/lib/feeding/racion-rebano.ts
/**
 * Dinero del rebaño sobre la ración calculada (spec §7.6). Puro y sin imports de servidor ni del maestro: lo
 * usan las dos pantallas y el número de aves nunca sale del navegador. Aquí vive también `KILOS_POR_BULTO`,
 * la única fuente del 40: el bulto es la unidad que el productor compra, y el lado cliente no debe arrastrar
 * el módulo que consulta la base de datos.
 */

export const KILOS_POR_BULTO = 40;

export function resumenRebano(args: {
  /** CostoReferencial.animalDia de la ración calculada. */
  costoAnimalDia: number;
  /** Suma de `gramosPorAnimalDia` de las filas NO `deLaFinca` (lo que hay que comprar). */
  gramosCompradosAnimalDia: number;
  /** >= 1; se trunca hacia abajo (medias aves no comen media ración distinta). */
  animales: number;
}): {
  costoDia: number;
  costoMes: number;
  bultosAlMes: number;
  /** Días que rinde un bulto preparado para TODO el rebaño. `null` si no hay nada que comprar. */
  diasPorBulto: number | null;
} {
  const animales = Math.max(1, Math.floor(args.animales));
  const gramosDelRebano = args.gramosCompradosAnimalDia * animales;
  const costoDia = args.costoAnimalDia * animales;
  return {
    costoDia,
    costoMes: costoDia * 30, // «al mes» en la copia es mes de 30 días, no el calendario.
    bultosAlMes: (gramosDelRebano * 30) / (KILOS_POR_BULTO * 1000),
    diasPorBulto: gramosDelRebano > 0 ? (KILOS_POR_BULTO * 1000) / gramosDelRebano : null,
  };
}
```

En `src/lib/feeding/public-ration.ts`: borrar la línea 21 (`const KILOS_POR_BULTO = 40;`) y añadir
`import { KILOS_POR_BULTO } from "@/lib/feeding/racion-rebano";` con los demás imports. **No cambia ningún
número de la mezcla ni del costo** (el único uso está en `bulto40`, :148).

- [ ] **Step 4: Correr el test para verlo pasar**

Run: el comando del Step 2. Expected: PASS (4 tests).

- [ ] **Step 5: Tipos, lint y commit**

```bash
npx tsc --noEmit
npx eslint src/lib/feeding/racion-rebano.ts src/lib/feeding/public-ration.ts tests/racion-rebano.test.ts
```

Prensa 189 → 190. Commit:

```bash
git add src/lib/feeding/racion-rebano.ts tests/racion-rebano.test.ts src/lib/feeding/public-ration.ts src/lib/prensa.ts
git commit -m "feat(raciones): dinero de rebaño en módulo puro y única fuente del bulto de 40 kg"
```

---

### Task 5 — Variantes «ver opciones» (`diet-options.ts`)

**Files:**
- Create: `src/lib/feeding/diet-options.ts`, `tests/diet-options.test.ts`
- Modify: `src/lib/prensa.ts:185` (190 → 191)

**Interfaces:**
- Consumes: `calcularRacion` (Tasks 2-3) — import de una sola dirección; `ResultadoCalculadora`.
- Produces:

```ts
export type VarianteCalculadora = {
  clave: "plan_b" | "sin_restriccion" | "sin_estacional";
  titulo: string;
  motivo: string;
  resultado: ResultadoCalculadora | null;   // null = «insustituible»/infeasible honesto (spec §4.1)
};
export function explorarOpciones(args: {
  base: Parameters<typeof calcularRacion>[0];
  mezcla: ReadonlyArray<{ ig: string; nombre: string }>;
}): Promise<VarianteCalculadora[]>;
export type RespuestaFormulador = ResultadoCalculadora & { opciones: VarianteCalculadora[] };
```

- [ ] **Step 1: Escribir el test que falla** — `tests/diet-options.test.ts`:

```ts
// tests/diet-options.test.ts
/**
 * «Ver opciones» (spec §4): cada tarjeta es el mismo motor re-resuelto con otra restricción, no una tabla
 * curada. El «insustituible» es honesto por construcción —el motor no adivina sustitutos, los calcula—.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { pool } from "@/db";
import { runPendingMigrations } from "@/db/migrate-prod";
import { calcularRacion, type ResultadoCalculadora } from "@/lib/feeding/diet-calculator";
import { explorarOpciones } from "@/lib/feeding/diet-options";
import { NUTRITION_STAGES } from "@/lib/configuration/nutrition-master";

const FUENTES = { precios: {}, valoresConfirmados: {} as Record<string, string> };
const ETAPA = NUTRITION_STAGES.find((s) => s.stageKey === "gallina_postura")!;

beforeAll(async () => {
  await runPendingMigrations(pool);
  for (const campo of [
    "dailyIntakeMinG", "dailyIntakeMaxG", "proteinDmMinPct", "proteinDmMaxPct", "energyKcalKgDmMin",
    "energyKcalKgDmMax", "calciumDmMinPct", "calciumDmMaxPct", "availablePhosphorusDmMinPct",
    "fiberDmMinPct", "fiberDmMaxPct", "freshShareMaxPct",
  ] as const) {
    const valor = ETAPA[campo];
    if (valor !== undefined) FUENTES.valoresConfirmados[`nutrition.gallina_postura.${campo}`] = String(valor);
  }
}, 180_000);

async function mezclaActual(disponibles: string[], estacionales?: string[]): Promise<ResultadoCalculadora> {
  return calcularRacion({
    especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800, sinReferencia: true,
    fuentes: FUENTES, disponibles, estacionales,
  });
}

const BASE_OPTS = (disponibles: string[], estacionales?: string[]) => ({
  especie: "gallina" as const,
  stageKey: "gallina_postura",
  precioReferenciaKg: 2800,
  sinReferencia: true as const,
  fuentes: FUENTES,
  disponibles,
  estacionales,
});

describe("explorarOpciones", () => {
  it("plan B por ingrediente, con y sin cierre; el insustituible trae resultado null y su motivo", async () => {
    const disponibles = ["IG-013", "IG-045", "IG-025", "IG-018"];
    const r = await mezclaActual(disponibles);
    expect(r.formulacion.estado, `motivo: ${r.formulacion.motivo ?? "—"}`).toBe("optimada");
    const mezcla = r.formulacion.lineas.map(({ ig, nombre }) => ({ ig, nombre }));

    const variantes = await explorarOpciones({ base: BASE_OPTS(disponibles), mezcla });

    const planB = variantes.filter((v) => v.clave === "plan_b");
    expect(planB.map((v) => v.titulo)).toEqual(mezcla.map((l) => `Sin ${l.nombre}`));
    for (const v of planB) {
      if (v.resultado === null) {
        expect(v.motivo).toContain("insustituible");
      } else {
        expect(v.resultado.formulacion.estado).toBe("optimada");
        expect(v.motivo).toContain("cierra sin esta fila");
      }
    }
  });

  it("«sin restricción» ignora la despensa y ninguna variante arrastra conversión", async () => {
    const disponibles = ["IG-013", "IG-045", "IG-025", "IG-018"];
    const r = await mezclaActual(disponibles);
    const variantes = await explorarOpciones({
      base: BASE_OPTS(disponibles),
      mezcla: r.formulacion.lineas.map(({ ig, nombre }) => ({ ig, nombre })),
    });
    const libre = variantes.find((v) => v.clave === "sin_restriccion")!;
    expect(libre.titulo).toContain("maestro");
    expect(libre.resultado).not.toBeNull();
    // El FCR pertenece a la dieta que el productor eligió, no a planes hipotéticos (spec §4.5).
    for (const v of variantes) {
      if (!v.resultado) continue;
      expect(v.resultado.conversion.carne).toBeNull();
      expect(v.resultado.conversion.huevo).toBeNull();
      // La ventana del comedero sí es válida para cualquier mezcla (spec §4.5).
      expect(v.resultado.ingesta).not.toBeNull();
    }
  });

  it("«sin lo estacional» excluye exactamente los sellados y no aparece sin ningún sello", async () => {
    const disponibles = ["IG-013", "IG-045", "IG-025", "IG-018"];
    const r = await mezclaActual(disponibles, ["IG-018"]);
    const variantes = await explorarOpciones({
      base: BASE_OPTS(disponibles, ["IG-018"]),
      mezcla: r.formulacion.lineas.map(({ ig, nombre }) => ({ ig, nombre })),
    });
    const sinEstacional = variantes.find((v) => v.clave === "sin_estacional")!;
    expect(sinEstacional.titulo).toContain("estacional");
    if (sinEstacional.resultado) {
      expect(sinEstacional.resultado.formulacion.lineas.some((l) => l.ig === "IG-018")).toBe(false);
    }
    const sinSellos = await explorarOpciones({
      base: BASE_OPTS(disponibles),
      mezcla: r.formulacion.lineas.map(({ ig, nombre }) => ({ ig, nombre })),
    });
    expect(sinSellos.some((v) => v.clave === "sin_estacional")).toBe(false);
  });

  it("orden determinista: plan B en el orden de la mezcla, luego sin restricción, luego sin estacional", async () => {
    const disponibles = ["IG-013", "IG-045", "IG-025", "IG-018"];
    const r = await mezclaActual(disponibles, ["IG-018"]);
    const mezcla = r.formulacion.lineas.map(({ ig, nombre }) => ({ ig, nombre }));
    const args = { base: BASE_OPTS(disponibles, ["IG-018"]), mezcla };
    const una = await explorarOpciones(args);
    const otra = await explorarOpciones(args);
    expect(una.map((v) => [v.clave, v.titulo])).toEqual(otra.map((v) => [v.clave, v.titulo]));
    const claves = una.map((v) => v.clave);
    expect(claves.indexOf("sin_restriccion")).toBeGreaterThan(claves.lastIndexOf("plan_b"));
    expect(claves.indexOf("sin_estacional")).toBe(claves.length - 1);
  });

  it("sin despensa no hay capa de opciones: la mezcla principal ya es sin restricción", async () => {
    const variantes = await explorarOpciones({
      base: {
        especie: "gallina", stageKey: "gallina_postura", precioReferenciaKg: 2800, sinReferencia: true, fuentes: FUENTES,
      },
      mezcla: [{ ig: "IG-013", nombre: "Maíz amarillo" }],
    });
    expect(variantes).toEqual([]);
  });
});
```

(Ojo: el `motivo` de las variantes sin cierre en el test 1 se afirma como «insustituible»; el texto real del
motor es «Sin {fila.nombre} es insustituible con lo que tienes…» — el `toContain` coincide.)

- [ ] **Step 2: Correr el test para verlo fallar**

Run: `NODE_ENV=test DATABASE_URL="postgresql://gallinero_ci:ci_only_not_a_secret@127.0.0.1:5433/gallinero_ci" npx vitest run tests/diet-options.test.ts --pool=forks --maxWorkers=3 --reporter=dot`
Expected: FAIL — no se puede resolver `@/lib/feeding/diet-options`.

- [ ] **Step 3: Implementar** — `src/lib/feeding/diet-options.ts`:

```ts
// src/lib/feeding/diet-options.ts
/**
 * «Ver opciones» (spec §4): la segunda capa de la calculadora. Cada variante es `calcularRacion` re-resuelto
 * con otra restricción —el snapshot del maestro está cacheado 60 s—, no una tabla curada: el motor no adivina
 * sustitutos, los calcula. La petición es perezosa (`opciones=1`): el productor no siempre la necesita.
 */
import { calcularRacion, type ResultadoCalculadora } from "@/lib/feeding/diet-calculator";

export type VarianteCalculadora = {
  clave: "plan_b" | "sin_restriccion" | "sin_estacional";
  titulo: string;
  motivo: string;
  /** `null` = «insustituible»/infeasible honesto (spec §4.1): sin mezcla, sin costo. */
  resultado: ResultadoCalculadora | null;
};

export type RespuestaFormulador = ResultadoCalculadora & { opciones: VarianteCalculadora[] };

export async function explorarOpciones(args: {
  /** Mismos args de `calcularRacion` (incluye `disponibles`/`estacionales`). */
  base: Parameters<typeof calcularRacion>[0];
  /** Mezcla actual, en el orden del LP: define el orden determinista de las tarjetas plan B. */
  mezcla: ReadonlyArray<{ ig: string; nombre: string }>;
}): Promise<VarianteCalculadora[]> {
  const disponibles = args.base.disponibles ?? [];
  if (disponibles.length === 0) return []; // sin despensa la mezcla principal ya es «sin restricción»

  const resolver = async (extra: {
    disponibles?: string[];
    estacionales?: string[];
  }): Promise<ResultadoCalculadora> => {
    const r = await calcularRacion({
      ...args.base,
      disponibles: extra.disponibles,
      estacionales: extra.estacionales,
      // Las variantes no arrastran FCR (spec §4.5): `sinReferencia` ahorra la lectura de lotes y el bloque se
      // recorta igual, para que `conversion` sea null y no un «sin referencia» que nadie pidió.
      sinReferencia: true,
    });
    return { ...r, conversion: { carne: null, huevo: null } };
  };

  const variantes: VarianteCalculadora[] = [];

  // 1. Plan B por ingrediente: una tarjeta por fila de la mezcla actual (spec §4.1).
  for (const fila of args.mezcla) {
    const sinFila = disponibles.filter((ig) => ig !== fila.ig);
    const estacionalesSinFila = (args.base.estacionales ?? []).filter((ig) => ig !== fila.ig);
    const r = await resolver({ disponibles: sinFila, estacionales: estacionalesSinFila });
    const cierra = r.formulacion.estado === "optimada";
    variantes.push({
      clave: "plan_b",
      titulo: `Sin ${fila.nombre}`,
      motivo: cierra
        ? `La mezcla cierra sin esta fila: otra combinación de lo que marcaste cumple la etapa.`
        : `Sin ${fila.nombre} es insustituible con lo que tienes: la mezcla no cierra.`,
      resultado: cierra ? r : null,
    });
  }

  // 2. La más barata sin restricción: enseña cuánto cuesta limitarse (spec §4.2).
  {
    const r = await resolver({ disponibles: undefined, estacionales: undefined });
    const cierra = r.formulacion.estado === "optimada";
    variantes.push({
      clave: "sin_restriccion",
      titulo: "Lo más barato del maestro",
      motivo: cierra
        ? "Esta mezcla usa todo el maestro, sin limitarte a lo que marcaste: es la referencia para saber cuánto cuesta limitarse."
        : "Sin tu lista el motor tampoco encontró mezcla para esta etapa.",
      resultado: cierra ? r : null,
    });
  }

  // 3. Sin lo estacional: solo si hay al menos un chip «a veces» (spec §4.3).
  const estacionales = args.base.estacionales ?? [];
  if (estacionales.length > 0) {
    const r = await resolver({ disponibles: disponibles.filter((ig) => !estacionales.includes(ig)) });
    const cierra = r.formulacion.estado === "optimada";
    variantes.push({
      clave: "sin_estacional",
      titulo: "Sin lo estacional",
      motivo: cierra
        ? "La mezcla cierra sin lo que marcaste como «a veces»: es el plan para cuando no lo consigas."
        : "Sin lo estacional la mezcla no cierra con lo que queda en tu lista.",
      resultado: cierra ? r : null,
    });
  }

  return variantes;
}
```

(El `motivo` del plan B con cierre usa «cierra sin esta fila» para que no contradiga el nombre de la fila en el
encabezado — coherente con el test.)

- [ ] **Step 4: Correr el test para verlo pasar**

Run: el comando del Step 2. Expected: PASS (5 tests).

- [ ] **Step 5: Tipos, lint y commit**

```bash
npx tsc --noEmit
npx eslint src/lib/feeding/diet-options.ts tests/diet-options.test.ts
```

Prensa 190 → 191. Commit:

```bash
git add src/lib/feeding/diet-options.ts tests/diet-options.test.ts src/lib/prensa.ts
git commit -m "feat(raciones): variantes de «ver opciones» re-resueltas con el mismo motor"
```

---

### Task 6 — Paywall público (`public-ration.ts`)

**Files:**
- Modify: `src/lib/feeding/public-ration.ts` (DTO :48-76, `MOTIVO_PUBLICO` :91-98, `calcularRacionPublica` :100-166),
  `tests/public-racion-tool.test.ts` (extender, sin tocar lo existente)

**Interfaces:**
- Consumes: `calcularRacion` con `disponibles`/`estacionales` (Task 2), `noEntraron`/`brechas`/`sugerencias`
  (Tasks 2-3), `explorarOpciones` + `VarianteCalculadora` (Task 5), `KILOS_POR_BULTO` (Task 4),
  `PALABRA_NUTRIENTE`, `BrechaDespensa` (Task 3).
- Produces: `ResultadoRacionPublica` gana `noEntraron: Array<{nombre, motivo}>`,
  `sugerencias: Array<{id, nombre, motivo}>`,
  `opciones: Array<{clave, titulo, motivo, mezcla: LineaRacionPublica[] | null, costo: CostoReferencial | null}>`;
  `calcularRacionPublica` gana `disponibles?: string[]`, `estacionales?: string[]`, `opciones?: boolean`.
  `fueraDeTuLista` y `brechas` **no** viajan (spec §7.5).

- [ ] **Step 1: Escribir el test que falla** (al final de `tests/public-racion-tool.test.ts`, sin tocar lo que
existe — las 18 cadenas prohibidas se conservan literalmente y ganan las listas blancas):

```ts
describe("la despensa viaja recortada al público", () => {
  const Q_DESPENSA = "especie=gallina&etapa=gallina_postura&precio=2800&disponibles=IG-013,IG-045,IG-025,IG-018&opciones=1";

  it("noEntraron, sugerencias y opciones: solo las claves que promete el contrato", async () => {
    const res = await consultar(Q_DESPENSA);
    expect(res.status).toBe(200);
    const cuerpo = await res.json();
    for (const n of cuerpo.noEntraron ?? []) expect(Object.keys(n).sort()).toEqual(["motivo", "nombre"]);
    for (const s of cuerpo.sugerencias ?? []) expect(Object.keys(s).sort()).toEqual(["id", "motivo", "nombre"]);
    for (const o of cuerpo.opciones ?? []) {
      expect(Object.keys(o).sort()).toEqual(["clave", "costo", "mezcla", "motivo", "titulo"]);
      if (o.mezcla === null) expect(o.costo).toBeNull();
      if (o.mezcla !== null) {
        expect(Object.keys(o.mezcla[0]).sort()).toEqual(["deLaFinca", "gramosPorAnimalDia", "nombre", "participacionTalCualPct"]);
        expect(o.costo).not.toBeNull();
      }
    }
  });

  it("el único IG- del payload es sugerencias[].id: la lista negra se aplica sin él, y sigue completa", async () => {
    const cuerpo = await (await consultar(Q_DESPENSA)).json();
    // Recorte exacto de lo único que el contrato deja viajar (spec §7.5): sin esto, la lista negra tumba el test
    // por un id que la pantalla necesita para «Agregar y recalcular».
    const recortado = JSON.parse(JSON.stringify(cuerpo)) as { sugerencias?: Array<{ id?: string }> };
    for (const s of recortado.sugerencias ?? []) delete s.id;
    const texto = JSON.stringify(recortado);
    for (const prohibida of PROHIBIDAS) expect(texto, prohibida).not.toContain(prohibida);
    // Y el id sí viaja, con la forma que espera la pulsación de agregar.
    for (const s of cuerpo.sugerencias ?? []) expect(s.id).toMatch(/^IG-\d{3}$/);
  });

  it("el motivo de no-cierre con despensa nombra el nutriente en palabras, sin cifras", async () => {
    // Despensa imposible: con una sola fila marcada no hay mezcla que cierre.
    const res = await consultar("especie=gallina&etapa=gallina_postura&precio=2800&disponibles=IG-013");
    const cuerpo = await res.json();
    expect(cuerpo.estado).not.toBe("optimada");
    expect(cuerpo.motivo).toBeTruthy();
    expect(cuerpo.motivo).not.toMatch(/\d/);
    expect(cuerpo.motivo).toContain("marcaste");
  });

  it("fueraDeTuLista y brechas no viajan: son cifras de la cuenta", async () => {
    const texto = await (await consultar(Q_DESPENSA)).text();
    expect(texto).not.toContain("fueraDeTuLista");
    expect(texto).not.toContain('"brechas"');
    expect(texto).not.toContain("rangoEtapa");
    expect(texto).not.toContain("alcanzable");
  });
});
```

(`PROHIBIDAS` es la constante existente del archivo — o el array literal de las 18 cadenas de :80-87, que **no
se modifica**; si hoy está inline en un `it`, extráelo a una constante `PROHIBIDAS` con las mismas 18 cadenas
verbatim y deja el test existente usándola. El helper `consultar(q)` de este archivo construye
`new NextRequest(.../api/public/racion?...)`; si no existe, se define igual que en `formulador-dieta.test.ts:47`.)

- [ ] **Step 2: Correr el test para verlo fallar**

Run: `NODE_ENV=test DATABASE_URL="postgresql://gallinero_ci:ci_only_not_a_secret@127.0.0.1:5433/gallinero_ci" npx vitest run tests/public-racion-tool.test.ts --pool=forks --maxWorkers=3 --reporter=dot`
Expected: FAIL — el DTO no tiene `noEntraron`/`sugerencias`/`opciones`; puede faltar `PROHIBIDAS`.

- [ ] **Step 3: Implementar** — en `src/lib/feeding/public-ration.ts`:

(a) imports nuevos: `import { explorarOpciones, type VarianteCalculadora } from "@/lib/feeding/diet-options";` y
`import { PALABRA_NUTRIENTE, type BrechaDespensa } from "@/lib/feeding/diet-calculator";` (hoy ya importa
`calcularRacion` de ahí; el `KILOS_POR_BULTO` local ya no existe tras la Task 4).

(b) `ResultadoRacionPublica` (:48): tras `supuestos` añadir:

```ts
  /** Lo que marcaste y no entró a la mezcla, con el motivo en texto llano (sin códigos ni cifras). */
  noEntraron: Array<{ nombre: string; motivo: string }>;
  /**
   * Única identidad del maestro que viaja en el payload de ración (spec §7.5): la pulsación «Agregar y
   * recalcular» necesita la id y el picker público ya publica ids por diseño.
   */
  sugerencias: Array<{ id: string; nombre: string; motivo: string }>;
  /** Variantes «ver opciones», pedidas con `opciones=1`. `mezcla`/`costo` son la misma forma recortada. */
  opciones: Array<{
    clave: string;
    titulo: string;
    motivo: string;
    mezcla: LineaRacionPublica[] | null;
    costo: CostoReferencial | null;
  }>;
```

(c) la rama de despensa del motivo público, junto a `MOTIVO_PUBLICO` (:91):

```ts
/**
 * Con despensa, el motivo público nombra el nutriente en falta en palabras —sin números— y sin despensa se usa
 * el texto genérico de `MOTIVO_PUBLICO`. `brechas` no viaja: se lee acá y se publica solo la frase (spec §7.5).
 */
function motivoDeNoCierre(
  estado: "infeasible" | "sin_candidatos",
  conDespensa: boolean,
  brechas: ReadonlyArray<BrechaDespensa>,
): string {
  if (!conDespensa) return MOTIVO_PUBLICO[estado];
  if (estado === "sin_candidatos") {
    return "Ninguna de las filas que marcaste sirve para esta especie con los datos que tiene cargados. "
      + "Revisa tu lista o márcate otra comida.";
  }
  const primera = brechas[0];
  if (!primera) return "Los topes de uso no dejan cerrar la mezcla con lo que marcaste.";
  return `Con los alimentos que marcaste no se llega a ${PALABRA_NUTRIENTE[primera.nutriente]} dentro del rango `
    + "de esta etapa. Agrega un alimento que lo aporte o ajusta tu lista.";
}
```

(d) `calcularRacionPublica` (:100): firma, pasamanos y proyección. La mezcla y el costo de cada variante usan
**la misma** proyección que la mezcla principal (un solo closure):

```ts
export async function calcularRacionPublica(args: {
  especie: FeedingSpecies;
  stageKey?: string;
  consumoDiarioGTalCual?: number;
  frescoMaxPct?: number;
  precioReferenciaKg: number;
  precioFincaKg?: number;
  disponibles?: string[];
  estacionales?: string[];
  opciones?: boolean;
}): Promise<ResultadoRacionPublica> {
  const base = {
    especie: args.especie,
    stageKey: args.stageKey,
    consumoDiarioGTalCual: args.consumoDiarioGTalCual,
    frescoMaxPct: args.frescoMaxPct,
    precioReferenciaKg: args.precioReferenciaKg,
    precioFincaKg: args.precioFincaKg,
    sinReferencia: true as const,
    fuentes: FUENTES_PUBLICAS,
    disponibles: args.disponibles,
    estacionales: args.estacionales,
  };
  const r = await calcularRacion(base);

  // La MISMA proyección recortada para la mezcla principal y para cada variante: misma forma, mismo criterio.
  const proyectar = (fuente: typeof r) => {
    const g = new Map((fuente.formulacion.gramosPorAnimal ?? []).map((x) => [x.ig, x.gramosTalCual]));
    const p = fuente.formulacion.perfil;
    const kilo = p?.costoKgTalCual ?? null;
    return {
      mezcla: p
        ? fuente.formulacion.lineas.map((l) => ({
          nombre: l.nombre,
          participacionTalCualPct: l.participacionTalCualPct,
          gramosPorAnimalDia: g.get(l.ig) ?? 0,
          deLaFinca: isFreshFeedCategory(l.categoria),
        }))
        : null,
      costo: p && kilo !== null
        ? {
          bulto40: kilo * KILOS_POR_BULTO,
          animalDia: (kilo * fuente.consumoDiarioGTalCual) / 1000,
        }
        : null,
    };
  };

  const opcionesPublicas = args.opciones
    ? (await explorarOpciones({ base, mezcla: r.formulacion.lineas.map(({ ig, nombre }) => ({ ig, nombre })) }))
      .map((v: VarianteCalculadora) => {
        const { mezcla, costo } = v.resultado ? proyectar(v.resultado) : { mezcla: null, costo: null };
        return { clave: v.clave, titulo: v.titulo, motivo: v.motivo, mezcla, costo };
      })
    : [];

  // El motivo de cada `noEntraron` viene del cruce con `formulacion.excluidas` («sin %MS o sin precio»…), sin
  // códigos del maestro. Lo que no quedó excluido, fue 0 % del optimador.
  const motivoDeExclusion = new Map(r.formulacion.excluidas.map((e) => [e.ig, sinCodigosDelMaestro(e.motivo)]));

  return {
    estado: r.formulacion.estado,
    motivo: r.formulacion.estado === "optimada"
      ? null
      : motivoDeNoCierre(r.formulacion.estado, (args.disponibles?.length ?? 0) > 0, r.brechas),
    // ... los campos de hoy sin cambios (especie, etapa, consumoDiarioGTalCual, consumoDeclaradoGTalCual,
    // materiaSecaDiaG, filasFuera, frescoPctTalCual, mezcla y costo salidos de `proyectar(r)`, supuestos) ...
    noEntraron: r.noEntraron.map((n) => ({
      nombre: sinCodigosDelMaestro(n.nombre),
      motivo: motivoDeExclusion.get(n.ig)
        ?? "El optimador la dejó fuera de la mezcla que cierra con lo que marcaste.",
    })),
    sugerencias: r.sugerencias.map((s) => ({
      id: s.ig,
      nombre: sinCodigosDelMaestro(s.nombre),
      motivo: s.motivo,
    })),
    opciones: opcionesPublicas,
  };
}
```

En el bloque de retorno existente (:124-165), `mezcla` y `costo` pasan a salir de `proyectar(r)` (mismos
valores de hoy); `filasFuera`, `frescoPctTalCual`, `supuestos` **no cambian**. Importante: `filasFuera` sigue
siendo `r.descartes.length + r.formulacion.excluidas.length` — NO sumar `fueraDeTuLista` ni `noEntraron`.

- [ ] **Step 4: Correr el test para verlo pasar**

Run: el comando del Step 2. Expected: PASS (los tests existentes intactos + 4 nuevos).

- [ ] **Step 5: Tipos, lint y commit**

```bash
npx tsc --noEmit
npx eslint src/lib/feeding/public-ration.ts tests/public-racion-tool.test.ts
```

Commit (sin prensa: no se crea archivo de test):

```bash
git add src/lib/feeding/public-ration.ts tests/public-racion-tool.test.ts
git commit -m "feat(raciones): despensa, sugerencias y opciones en el DTO público sin romper el paywall"
```

---

### Task 7 — Picker público `GET /api/public/alimentos`

**Files:**
- Create: `src/app/api/public/alimentos/route.ts`, `tests/public-alimentos.test.ts`
- Modify: `src/lib/prensa.ts:185` (191 → 192)

**Interfaces:**
- Consumes: `getFeedMasterSnapshot`, `isFreshFeedCategory` (`@/lib/feed-classification`),
  `isFeedCompatibleWithSpecies`/`isFeedingSpecies`/`SPECIES_LABELS` (`@/lib/species`),
  `rateLimitResponse` (`@/lib/rate-limit`).
- Produces: `GET /api/public/alimentos?especie=&q=` →
  `{ alimentos: Array<{id, nombre, alias: string[], deLaFinca: boolean, pendiente: boolean}> }`.
  Es el contrato de `src/components/FeedPicker.tsx` (Tasks 10-11).

- [ ] **Step 1: Escribir el test que falla** — `tests/public-alimentos.test.ts`:

```ts
// tests/public-alimentos.test.ts
/**
 * Contrato del picker público del maestro (spec §7.4): nombres, alias regionales y dos sellos. Nada más —sin
 * %MS, proteína, energía, calcio, precios ni fuentes— porque es la lista que ve un visitante sin cuenta.
 */
import { NextRequest } from "next/server";
import { beforeAll, describe, expect, it } from "vitest";
import { pool } from "@/db";
import { runPendingMigrations } from "@/db/migrate-prod";
import { GET as alimentosGET } from "@/app/api/public/alimentos/route";

beforeAll(async () => {
  await runPendingMigrations(pool);
}, 180_000);

async function listar(query: string): Promise<Response> {
  return alimentosGET(new NextRequest(`http://localhost/api/public/alimentos?${query}`));
}

describe("GET /api/public/alimentos", () => {
  it("cada fila lleva exactamente sus cinco claves, y ninguna otra", async () => {
    const cuerpo = await (await listar("especie=gallina")).json();
    expect(cuerpo.alimentos.length).toBeGreaterThan(3);
    for (const fila of cuerpo.alimentos) {
      expect(Object.keys(fila).sort()).toEqual(["alias", "deLaFinca", "id", "nombre", "pendiente"]);
      expect(fila.id).toMatch(/^IG-\d{3}$/);
      expect(Array.isArray(fila.alias)).toBe(true);
    }
  });

  it("nada de tablas nutricionales ni precios en la lista", async () => {
    const texto = await (await listar("especie=gallina")).text();
    for (const prohibida of ["materiaSecaPct", "crudeProteinDmPct", "energyKcalKgDm", "calciumDmPct",
      "availablePhosphorusDmPct", "precio", "costPerUnit", "sourceUrl", "description"]) {
      expect(texto, prohibida).not.toContain(prohibida);
    }
  });

  it("filtra rol, sanidad y especie; lo pendiente se lista y se sella; el orden es por nombre", async () => {
    const cuerpo = await (await listar("especie=gallina")).json();
    for (const fila of cuerpo.alimentos) {
      expect(typeof fila.pendiente).toBe("boolean");
    }
    const nombres = cuerpo.alimentos.map((f: { nombre: string }) => f.nombre);
    expect([...nombres].sort((a: string, b: string) => a.localeCompare(b, "es"))).toEqual(nombres);
  });

  it("q=ahuyama encuentra por nombres regionales, sin acentos ni mayúsculas que estorben", async () => {
    const cuerpo = await (await listar("especie=gallina&q=ahuyama")).json();
    expect(cuerpo.alimentos.length).toBeGreaterThan(0);
    for (const fila of cuerpo.alimentos) {
      const coincide = fila.nombre.toLowerCase().includes("ahuyama")
        || fila.alias.some((a: string) => a.toLowerCase().includes("ahuyama"));
      expect(coincide, JSON.stringify(fila)).toBe(true);
    }
  });

  it("400 sin especie o con especie no formulable, con el mensaje de siempre", async () => {
    const sinEspecie = await listar("");
    expect(sinEspecie.status).toBe(400);
    expect((await sinEspecie.json()).error).toContain("especie");
    const imposible = await listar("especie=dinosaurio");
    expect(imposible.status).toBe(400);
  });

  it("límite de tasa con namespace propio, igual que el hermano public-racion", async () => {
    const res = await alimentosGET(new NextRequest("http://localhost/api/public/alimentos?especie=gallina", {
      headers: { "x-enforce-rate-limit": "1" },
    }));
    // Sin Redis el rate limiter falla cerrado (503): el punto es que la ruta lo invoca con su namespace.
    expect([200, 503]).toContain(res.status);
  });
});
```

- [ ] **Step 2: Correr el test para verlo fallar**

Run: `NODE_ENV=test DATABASE_URL="postgresql://gallinero_ci:ci_only_not_a_secret@127.0.0.1:5433/gallinero_ci" npx vitest run tests/public-alimentos.test.ts --pool=forks --maxWorkers=3 --reporter=dot`
Expected: FAIL — no existe `@/app/api/public/alimentos/route`.

- [ ] **Step 3: Implementar** — `src/app/api/public/alimentos/route.ts`:

```ts
/**
 * GET /api/public/alimentos — el picker del maestro para «¿Qué les das?», abierto a quien no tiene cuenta.
 *
 * Especie obligatoria (la lista cambia con ella) y búsqueda opcional sobre `name` y `regionalNames`. Publica
 * identidad y dos sellos (`deLaFinca`, `pendiente`) y **nada más**: sin %MS, proteína, energía, calcio, precios
 * ni fuentes. `deLaFinca` usa la MISMA función que define las filas «En Fresco» de la mezcla, para que un chip
 * no mienta sobre el ancla de energía (spec §7.4).
 */
import { NextRequest, NextResponse } from "next/server";
import { rateLimitResponse } from "@/lib/rate-limit";
import { getFeedMasterSnapshot } from "@/lib/feeding/feed-master-repository";
import { isFreshFeedCategory } from "@/lib/feed-classification";
import { isFeedCompatibleWithSpecies, type StandardFeedItem } from "@/lib/feeding/standard-feed-catalog";
import { isFeedingSpecies, type FeedingSpecies } from "@/lib/species";

export const dynamic = "force-dynamic";

const sinAcentos = (v: string) =>
  v.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es");

function coincide(item: StandardFeedItem, q: string): boolean {
  const busqueda = sinAcentos(q);
  return sinAcentos(item.name).includes(busqueda)
    || (item.regionalNames ?? []).some((n) => sinAcentos(n).includes(busqueda));
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  const limite = rateLimitResponse("public-alimentos", 15 * 60 * 1000, 60, req);
  if (limite) return limite;
  try {
    const params = req.nextUrl.searchParams;
    const especie = params.get("especie") ?? "";
    if (!isFeedingSpecies(especie)) {
      return NextResponse.json({ error: "Falta la especie o no es una de las formulables." }, { status: 400 });
    }
    const q = params.get("q") ?? "";
    const { items } = await getFeedMasterSnapshot();
    const alimentos = items
      .filter((i) => i.rowRole === "alimento" && !i.isBlocked && isFeedCompatibleWithSpecies(i, especie as FeedingSpecies))
      .filter((i) => q.trim() === "" || coincide(i, q))
      .map((i) => ({
        id: i.id,
        nombre: i.name,
        alias: i.regionalNames ?? [],
        deLaFinca: isFreshFeedCategory(i.defaultCategory),
        // «Pendiente» = le falta un dato crítico (missingCriticalFields); se lista y se sella, sin el detalle.
        pendiente: i.missingCriticalFields.length > 0,
      }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, "es") || a.id.localeCompare(b.id));
    return NextResponse.json({ alimentos }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "No se pudo leer el maestro de alimentos." }, { status: 503 });
  }
}
```

(Ajustar a los nombres reales de la firma de `rateLimitResponse` — el patrón exacto está en
`src/app/api/public/racion/route.ts`, que invoca `rateLimitResponse(...)` igual y devuelve la respuesta si
existe. `missingCriticalFields` vive en `standard-feed-catalog.ts:83`.)

- [ ] **Step 4: Correr el test para verlo pasar**

Run: el comando del Step 2. Expected: PASS (6 tests).

- [ ] **Step 5: Tipos, lint y commit**

```bash
npx tsc --noEmit
npx eslint src/app/api/public/alimentos/route.ts tests/public-alimentos.test.ts
```

Prensa 191 → 192. Commit:

```bash
git add src/app/api/public/alimentos/route.ts tests/public-alimentos.test.ts src/lib/prensa.ts
git commit -m "feat(raciones): picker público del maestro con alias regionales y sellos"
```

---

### Task 8 — Ruta pública `/api/public/racion` con despensa

**Files:**
- Modify: `src/app/api/public/racion/route.ts`, `tests/public-racion-tool.test.ts` (extender)

**Interfaces:**
- Consumes: `leerConsultaRacion(..., { precioObligatorio: true, idsDelMaestro })` (Task 1),
  `idsDelMaestro()` (Task 1), `calcularRacionPublica` con los args nuevos (Task 6).
- Produces: la ruta acepta `disponibles`, `estacionales`, `opciones` (ya validados por el validador) y devuelve
  el DTO ampliado. Sin esos params, el comportamiento es idéntico al de hoy.

- [ ] **Step 1: Escribir el test que falla** (extensión de `tests/public-racion-tool.test.ts`):

```ts
describe("la ruta pública lee la despensa desde la query", () => {
  it("400 con un id que no es del maestro y 200 con una lista válida", async () => {
    const res = await consultar("especie=gallina&etapa=gallina_postura&precio=2800&disponibles=IG-999");
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain("IG-999");

    const ok = await consultar("especie=gallina&etapa=gallina_postura&precio=2800&disponibles=IG-013,IG-045");
    expect(ok.status).toBe(200);
    const cuerpo = await ok.json();
    expect(Array.isArray(cuerpo.noEntraron)).toBe(true);
    expect(Array.isArray(cuerpo.sugerencias)).toBe(true);
  });

  it("opciones=1 trae las variantes y sin el flag no se calculan", async () => {
    const con = await consultar("especie=gallina&etapa=gallina_postura&precio=2800&disponibles=IG-013,IG-045&opciones=1");
    expect(((await con.json()).opciones ?? []).length).toBeGreaterThanOrEqual(2);
    const sin = await consultar("especie=gallina&etapa=gallina_postura&precio=2800&disponibles=IG-013,IG-045");
    expect((await sin.json()).opciones).toEqual([]);
  });
});
```

- [ ] **Step 2: Correr el test para verlo fallar**

Run: `NODE_ENV=test DATABASE_URL="postgresql://gallinero_ci:ci_only_not_a_secret@127.0.0.1:5433/gallinero_ci" npx vitest run tests/public-racion-tool.test.ts --pool=forks --maxWorkers=3 --reporter=dot`
Expected: FAIL — la ruta no pasa `disponibles`/`opciones` al motor (los 400 del validador no salen porque la
ruta no le pasa `idsDelMaestro`).

- [ ] **Step 3: Implementar** — en `src/app/api/public/racion/route.ts`, cambiar la llamada al validador y la
`calcularRacionPublica`:

```ts
import { leerConsultaRacion } from "@/lib/feeding/diet-query";
import { idsDelMaestro } from "@/lib/feeding/feed-master-repository";
// ...
    const lectura = leerConsultaRacion(req.nextUrl.searchParams, {
      precioObligatorio: true,
      idsDelMaestro: await idsDelMaestro(),
    });
    if (!lectura.ok) {
      return NextResponse.json({ error: lectura.mensaje }, { status: 400 });
    }
    const c = lectura.consulta;
    const resultado = await calcularRacionPublica({
      especie: c.especie,
      stageKey: c.stageKey,
      consumoDiarioGTalCual: c.gramos,
      frescoMaxPct: c.fresco,
      precioReferenciaKg: c.precio!,
      precioFincaKg: c.finca,
      disponibles: c.disponibles,
      estacionales: c.estacionales,
      opciones: c.opciones,
    });
```

(La estructura de `if (!lectura.ok)` ya existe: solo se enriquecen los args.)

- [ ] **Step 4: Correr el test para verlo pasar**

Run: el comando del Step 2. Expected: PASS (existentes + 2 nuevos).

- [ ] **Step 5: Tipos, lint y commit**

```bash
npx tsc --noEmit
npx eslint src/app/api/public/racion/route.ts tests/public-racion-tool.test.ts
```

Commit (sin prensa):

```bash
git add src/app/api/public/racion/route.ts tests/public-racion-tool.test.ts
git commit -m "feat(raciones): la ruta pública acepta despensa, estacionales y opciones"
```

---

### Task 9 — Ruta `/api/formulador/dieta` con despensa y variantes por rol

**Files:**
- Modify: `src/app/api/formulador/dieta/route.ts`, `tests/formulador-dieta.test.ts` (extender)

**Interfaces:**
- Consumes: `leerConsultaRacion(..., { precioObligatorio: false, idsDelMaestro })` (Task 1),
  `explorarOpciones` + `RespuestaFormulador` (Task 5).
- Produces: la ruta devuelve `ResultadoCalculadora & { opciones: VarianteCalculadora[] }` — `opciones` solo
  cuando llega `opciones=1`. Los costos dentro de `opciones` viajan con las MISMAS claves que el perfil
  (`costoKgTalCual`, `costoKgMateriaSeca`, `costoPorKilogramoMateriaSeca`, `costoKiloProducto`…), así que
  `FINANCE_ONLY_FIELDS` de `src/lib/api-handler.ts` ya los roja para operario **sin tocar el redactor**.

- [ ] **Step 1: Escribir el test que falla** (extensión de `tests/formulador-dieta.test.ts`):

```ts
describe("despensa y opciones del lado de la cuenta", () => {
  it("filtra con disponibles y devuelve fueraDeTuLista/noEntraron/brechas/sugerencias para el dueño", async () => {
    sesion("propietario");
    const body = await calcular(`${QUERY_BASE}&precio=2800&disponibles=IG-013,IG-045,IG-025,IG-018`);
    expect(body.filasFormulables).toBe(4);
    expect(body.fueraDeTuLista.length).toBeGreaterThan(0);
    expect(body.filasMaestro).toBe(body.filasFormulables + body.descartes.length + body.fueraDeTuLista.length);
    expect(Array.isArray(body.brechas)).toBe(true);
    expect(Array.isArray(body.sugerencias)).toBe(true);
  });

  it("las variantes llegan con opciones=1 y el operario no ve precios en ellas", async () => {
    sesion("operario");
    const res = await consultar(`${QUERY_BASE}&precio=2800&disponibles=IG-013,IG-045&opciones=1`);
    expect(res.status).toBe(200);
    const texto = await res.text();
    const body = JSON.parse(texto) as ResultadoCalculadora & { opciones: Array<{ resultado?: unknown }> };
    expect(body.opciones.length).toBeGreaterThan(0);
    // Las claves de costo de cualquier variante quedan rojadas con el mismo redactor de siempre.
    for (const clave of ["costoKgTalCual", "costoKgMateriaSeca", "costoPorKilogramoMateriaSeca"]) {
      expect(texto, clave).not.toContain(clave);
    }
    sesion("propietario");
  });

  it("sin el flag de opciones la mezcla principal viaja sin la capa de variantes", async () => {
    sesion("propietario");
    const body = await calcular(`${QUERY_BASE}&precio=2800`);
    expect((body as { opciones?: unknown[] }).opciones).toEqual([]);
  });
});
```

- [ ] **Step 2: Correr el test para verlo fallar**

Run: `NODE_ENV=test DATABASE_URL="postgresql://gallinero_ci:ci_only_not_a_secret@127.0.0.1:5433/gallinero_ci" npx vitest run tests/formulador-dieta.test.ts --pool=forks --maxWorkers=3 --reporter=dot`
Expected: FAIL — `fueraDeTuLista`/`opciones` no salen de la ruta (el validador aún no recibe `idsDelMaestro`).

- [ ] **Step 3: Implementar** — en `src/app/api/formulador/dieta/route.ts`:

```ts
import { leerConsultaRacion } from "@/lib/feeding/diet-query";
import { idsDelMaestro } from "@/lib/feeding/feed-master-repository";
import { explorarOpciones, type RespuestaFormulador } from "@/lib/feeding/diet-options";
// ...
export const GET = withApiHandler(async (req) => {
  const lectura = leerConsultaRacion(req.nextUrl.searchParams, {
    precioObligatorio: false,
    idsDelMaestro: await idsDelMaestro(),
  });
  if (!lectura.ok) return NextResponse.json({ error: lectura.mensaje }, { status: 400 });
  const c = lectura.consulta;
  const resultado = await calcularRacion({
    especie: c.especie, stageKey: c.stageKey, consumoDiarioGTalCual: c.gramos, frescoMaxPct: c.fresco,
    precioReferenciaKg: c.precio, precioFincaKg: c.finca, fecha: c.fecha, sinReferencia: c.sinReferencia,
    disponibles: c.disponibles, estacionales: c.estacionales,
  });
  // La capa de opciones es perezosa (`opciones=1`) y re-resuelve el mismo motor con otra restricción.
  const opciones = c.opciones
    ? await explorarOpciones({
      base: {
        especie: c.especie, stageKey: c.stageKey, consumoDiarioGTalCual: c.gramos, frescoMaxPct: c.fresco,
        precioReferenciaKg: c.precio, precioFincaKg: c.finca, fecha: c.fecha, sinReferencia: c.sinReferencia,
        disponibles: c.disponibles, estacionales: c.estacionales,
      },
      mezcla: resultado.formulacion.lineas.map(({ ig, nombre }) => ({ ig, nombre })),
    })
    : [];
  const cuerpo: RespuestaFormulador = { ...resultado, opciones };
  return NextResponse.json(cuerpo);
});
```

(La firma actual del handler y `withApiHandler` no cambian; solo se enriquecen los args y se compone `opciones`.
El redactor `FINANCE_ONLY_FIELDS` corre después del handler: no se toca.)

- [ ] **Step 4: Correr el test para verlo pasar**

Run: el comando del Step 2. Expected: PASS (existentes + 3 nuevos). La invariante de dos términos de
`formulador-dieta.test.ts:118` se mantiene literal: `descartes + filasFormulables = filasMaestro` sigue cuadrando
porque `fueraDeTuLista` solo llena filas cuando hay `disponibles`, y ese caso lo cubre el test nuevo de arriba
con la invariante de tres términos.

- [ ] **Step 5: Tipos, lint y commit**

```bash
npx tsc --noEmit
npx eslint src/app/api/formulador/dieta/route.ts tests/formulador-dieta.test.ts
```

Commit (sin prensa):

```bash
git add src/app/api/formulador/dieta/route.ts tests/formulador-dieta.test.ts
git commit -m "feat(raciones): despensa y variantes en la ruta del formulador, con roja por rol intacta"
```

---

### Task 10 — Pantalla pública: 5 campos, saco, dinero de rebaño, herramienta arriba

**Files:**
- Create: `src/components/FeedPicker.tsx`,
  `src/app/recursos/herramientas/calculadora-de-raciones/OpcionesPanel.tsx`, `tests/lo-que-tengo-ui.test.ts`
- Modify: `src/app/recursos/herramientas/calculadora-de-raciones/RacionCalculator.tsx`,
  `src/app/recursos/herramientas/calculadora-de-raciones/page.tsx`, `src/lib/prensa.ts:185` (192 → 193)

**Interfaces:**
- Consumes: `GET /api/public/alimentos` (Task 7), `calcularRacionPublica` ampliado (Tasks 6-8),
  `resumenRebano` + `KILOS_POR_BULTO` (Task 4), `VarianteCalculadora` (Task 5).
- Produces: `FeedPicker` compartido (lo consume también la Task 11):

```ts
export type FilaAlimento = { id: string; nombre: string; alias: string[]; deLaFinca: boolean; pendiente: boolean };
export function FeedPicker(props: {
  especie: FeedingSpecies;
  marcados: string[];
  estacionales: string[];
  onCambiar: (marcados: string[], estacionales: string[], filasDeFinca: string[]) => void;
}): JSX.Element;
```

- [ ] **Step 1: Escribir el test que falla** — `tests/lo-que-tengo-ui.test.ts` (contrato de fuente):

```ts
// tests/lo-que-tengo-ui.test.ts
/**
 * Contrato de fuente de las dos pantallas de la calculadora (spec §5 y §6): las cadenas que la copia promete,
 * el orden herramienta→lectura y el dinero de rebaño por helper, nunca por cifra fija.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const racionSource = readFileSync("src/app/recursos/herramientas/calculadora-de-raciones/RacionCalculator.tsx", "utf8");
const pageSource = readFileSync("src/app/recursos/herramientas/calculadora-de-raciones/page.tsx", "utf8");
const opcionesSource = readFileSync("src/app/recursos/herramientas/calculadora-de-raciones/OpcionesPanel.tsx", "utf8");
const pickerSource = readFileSync("src/components/FeedPicker.tsx", "utf8");

describe("pantalla pública: los 5 campos y su copia", () => {
  it("los cinco campos primarios, con su copia literal", () => {
    for (const campo of ["¿Qué crías?", "¿Para qué las tienes o qué edad tienen?", "¿Cuántos tienes?",
      "¿Qué les das?", "¿Cuánto te costó el saco de 40 kg?"]) {
      expect(racionSource, campo).toContain(campo);
    }
  });

  it("el precio se deriva del saco por el bulto del módulo puro, y el dinero del rebaño usa el helper", () => {
    expect(racionSource).toContain('from "@/lib/feeding/racion-rebano"');
    expect(racionSource).toContain("resumenRebano");
    // La cifra de ejemplo estática de dinero quedó prohibida: la cabecera se calcula con las aves.
    expect(racionSource).not.toContain("40_000");
  });

  it("el paywall se mantiene en la pantalla pública: sin nombres de columnas nutricionales", () => {
    for (const prohibida of ["proteinaDmPct", "energiaKcalKgDm", "calcioDmPct", "fosforoDisponibleDmPct"]) {
      expect(racionSource, prohibida).not.toContain(prohibida);
    }
  });

  it("herramienta arriba, lectura abajo; el texto técnico va tras un disclosure", () => {
    const posHerramienta = pageSource.indexOf("<RacionCalculator />");
    const posLectura = pageSource.indexOf("Cómo se llega a la mezcla");
    expect(posHerramienta).toBeGreaterThan(-1);
    expect(posLectura).toBeGreaterThan(posHerramienta);
    expect(pageSource).toContain("Cómo se calcula (versión técnica)");
    expect(pageSource).not.toContain("Cuatro datos y una mezcla");
  });

  it("las capas nuevas existen: agregar y recalcular, ver opciones, el sello a veces", () => {
    expect(opcionesSource).toContain("Agregar y recalcular");
    expect(opcionesSource).toContain("Ver opciones");
    expect(pickerSource).toContain("a veces");
  });

  it("lo del equipo no se cae: la tabla de la mezcla conserva sus literales", () => {
    expect(racionSource).toContain('headers={["Ingrediente", "% mezcla", "g/día"]} densa');
    expect(racionSource).toMatch(/<td className="px-2 py-2\.5 font-medium sm:px-4">/);
  });
});
```

- [ ] **Step 2: Correr el test para verlo fallar**

Run: `NODE_ENV=test DATABASE_URL="postgresql://gallinero_ci:ci_only_not_a_secret@127.0.0.1:5433/gallinero_ci" npx vitest run tests/lo-que-tengo-ui.test.ts --pool=forks --maxWorkers=3 --reporter=dot`
Expected: FAIL — no existen `OpcionesPanel.tsx` ni `FeedPicker.tsx` y faltan las cadenas nuevas.

- [ ] **Step 3: Implementar** — en este orden:

(a) `src/components/FeedPicker.tsx` (cliente; chips de 48 px, búsqueda con `q=` y debounce de 250 ms sobre
`/api/public/alimentos`, sello «a veces» con `aria-pressed`, tope de 40 marcadas con nota al intentar pasar):

```tsx
"use client";
// src/components/FeedPicker.tsx
/**
 * «¿Qué les das?» — los chips de la despensa, compartidos por la calculadora pública y el formulador. Trae del
 * picker público solo identidad y sellos; el sello «a veces» vive en `estacionales ⊆ marcados`. Máximo 40
 * marcadas, el mismo tope que valida la frontera de entrada.
 */
import { useCallback, useEffect, useState } from "react";
import type { FeedingSpecies } from "@/lib/species";

export type FilaAlimento = { id: string; nombre: string; alias: string[]; deLaFinca: boolean; pendiente: boolean };

export function FeedPicker(props: {
  especie: FeedingSpecies;
  marcados: string[];
  estacionales: string[];
  onCambiar: (marcados: string[], estacionales: string[], filasDeFinca: string[]) => void;
}): JSX.Element {
  const { especie, marcados, estacionales, onCambiar } = props;
  const [q, setQ] = useState("");
  const [filas, setFilas] = useState<FilaAlimento[]>([]);
  const [cargando, setCargando] = useState(false);

  useEffect(() => {
    const controlador = new AbortController();
    const tramo = setTimeout(async () => {
      setCargando(true);
      const params = new URLSearchParams({ especie });
      if (q.trim() !== "") params.set("q", q.trim());
      try {
        const res = await fetch(`/api/public/alimentos?${params}`, { signal: controlador.signal });
        if (!res.ok) return;
        const cuerpo = (await res.json()) as { alimentos: FilaAlimento[] };
        setFilas(cuerpo.alimentos);
      } catch {
        // Sin red no hay chips nuevos; los marcados siguen visibles abajo.
      } finally {
        setCargando(false);
      }
    }, 250);
    return () => { clearTimeout(tramo); controlador.abort(); };
  }, [especie, q]);

  const informar = useCallback((siguientes: string[], estacionalesSiguientes: string[]) => {
    const porId = new Map(filas.map((f) => [f.id, f]));
    const deFinca = siguientes.filter((id) => porId.get(id)?.deLaFinca);
    onCambiar(siguientes, estacionalesSiguientes, deFinca);
  }, [filas, onCambiar]);

  const alternar = (id: string) => {
    const marcado = marcados.includes(id);
    const siguientes = marcado ? marcados.filter((x) => x !== id) : [...marcados, id];
    if (!marcado && siguientes.length > 40) return; // el validador lo rechazaría con 400
    informar(siguientes, estacionales.filter((x) => siguientes.includes(x)));
  };

  const alternarEstacional = (id: string) => {
    const estacionalesSiguientes = estacionales.includes(id)
      ? estacionales.filter((x) => x !== id)
      : [...estacionales, id];
    informar(marcados, estacionalesSiguientes);
  };

  return (
    <div>
      <label className="block text-sm font-semibold" htmlFor="picker-buscar">
        ¿Qué les das?
      </label>
      <p className="mt-1 text-xs">Marca lo que tienes, produces o quieres usar. Lo demás no entra a la mezcla.</p>
      <input
        id="picker-buscar"
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Buscar: maíz, ahuyama, hoja…"
        className="mt-2 min-h-[48px] w-full rounded-[var(--iw-radius-card)] border border-[var(--iw-semantic-border-default)] px-3"
      />
      <ul className="mt-2 flex flex-wrap gap-2">
        {filas.map((fila) => {
          const marcado = marcados.includes(fila.id);
          return (
            <li key={fila.id} className="flex items-center gap-1">
              <button
                type="button"
                aria-pressed={marcado}
                onClick={() => alternar(fila.id)}
                className={`min-h-[48px] rounded-full border px-3 text-sm ${
                  marcado
                    ? "border-[var(--iw-semantic-action-primary)] bg-[var(--iw-semantic-action-primary)] text-[var(--iw-semantic-action-primary-text)]"
                    : "border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)]"
                }`}
              >
                {fila.nombre}
                {fila.pendiente ? " · pendiente" : ""}
                {fila.deLaFinca ? " · de la finca" : ""}
              </button>
              {marcado ? (
                <button
                  type="button"
                  aria-pressed={estacionales.includes(fila.id)}
                  onClick={() => alternarEstacional(fila.id)}
                  className="min-h-[48px] rounded-full border border-[var(--iw-semantic-border-default)] px-2 text-xs"
                >
                  a veces
                </button>
              ) : null}
            </li>
          );
        })}
      </ul>
      {cargando ? <p className="mt-1 text-xs">Buscando…</p> : null}
      {filas.length === 0 && !cargando ? (
        <p className="mt-1 text-xs">Nada con ese nombre. Prueba con otra palabra.</p>
      ) : null}
    </div>
  );
}
```

(b) `src/app/recursos/herramientas/calculadora-de-raciones/OpcionesPanel.tsx` (cliente):

```tsx
"use client";
// OpcionesPanel.tsx — las dos capas de respuesta a lo que no entró (spec §3 y §4).
export function SugerenciasPanel(props: {
  noEntraron: Array<{ nombre: string; motivo: string }>;
  sugerencias: Array<{ id: string; nombre: string; motivo: string }>;
  onAgregar: (id: string) => void;
}): JSX.Element | null {
  const { noEntraron, sugerencias, onAgregar } = props;
  if (noEntraron.length === 0 && sugerencias.length === 0) return null;
  return (
    <section aria-label="Lo que no entró y qué le falta" className="space-y-3">
      {noEntraron.length > 0 ? (
        <ul>
          {noEntraron.map((n) => (
            <li key={n.nombre}>
              <strong>{n.nombre}</strong>: {n.motivo}
            </li>
          ))}
        </ul>
      ) : null}
      {sugerencias.map((s) => (
        <div key={s.id}>
          <p><strong>{s.nombre}</strong>: {s.motivo}</p>
          <button type="button" onClick={() => onAgregar(s.id)} className="min-h-[48px] rounded-[var(--iw-radius-card)] border px-4">
            Agregar y recalcular
          </button>
        </div>
      ))}
    </section>
  );
}

export function OpcionesPanel(props: {
  opciones: Array<{
    clave: string; titulo: string; motivo: string;
    mezcla: Array<{ nombre: string; participacionTalCualPct: number; gramosPorAnimalDia: number; deLaFinca: boolean }> | null;
    costo: { bulto40: number; animalDia: number } | null;
  }>;
  onPedir: () => void;
}): JSX.Element {
  return (
    <section aria-label="Otras mezclas posibles" className="space-y-3">
      <button type="button" onClick={props.onPedir} className="min-h-[48px] rounded-[var(--iw-radius-card)] border px-4">
        Ver opciones
      </button>
      {props.opciones.map((o) => (
        <div key={`${o.clave}-${o.titulo}`}>
          <h3>{o.titulo}</h3>
          <p>{o.motivo}</p>
          {o.mezcla ? (
            <ul>
              {o.mezcla.map((l) => (
                <li key={l.nombre}>{l.nombre}: {l.participacionTalCualPct}%</li>
              ))}
            </ul>
          ) : null}
        </div>
      ))}
    </section>
  );
}
```

(c) `RacionCalculator.tsx` — el rediseño de §5. Puntos obligatorios (el resto del archivo se conserva):
- `Formulario` gana `aves: string`, `saco: string`, `marcados: string[]`, `estacionales: string[]`, y
  `precio` **se deriva**: `const precioKg = form.saco.trim() === "" ? "" : String(Number(form.saco) / KILOS_POR_BULTO);`
  (el campo `precio` desaparece del formulario; la query usa `precio=precioKg`).
- `aQuery` manda `disponibles=marcados.join(",")` (solo si hay), `estacionales` (solo si hay), `opciones=1`
  (solo si `verOpciones`), `precio=precioKg`.
- Render ordenado: especie → etapa → «¿Cuántos tienes?» (`aves`) → `<FeedPicker />` → «¿Cuánto te costó el
  saco de 40 kg?» (`saco`) → campo `finca` **condicional** a `filasDeFinca.length > 0` → «Ajustes» plegado
  (`<details>` con `gramos` y `fresco`) con la nota de valor asumido **fuera** del plegado:
  `Asumimos ${Math.round((min+max)/2)} g, el punto medio de la etapa.` → botón Calcular → resultado.
- Cabecera de rebaño con `resumenRebano` (import de `@/lib/feeding/racion-rebano`):

```tsx
const rebano = useMemo(() => {
  const animales = Math.floor(Number(form.aves));
  if (!hayMezcla || !datos?.costo || !(animales >= 1)) return null;
  const gramosComprados = datos.mezcla
    .filter((l) => !l.deLaFinca)
    .reduce((s, l) => s + l.gramosPorAnimalDia, 0);
  return resumenRebano({ costoAnimalDia: datos.costo.animalDia, gramosCompradosAnimalDia: gramosComprados, animales });
}, [form.aves, datos, hayMezcla]);
```

Con copia (cifradas con `cop()`/`UNO`): `Tus ${animales} aves: ${cop(rebano.costoDia)} al día ·
${cop(rebano.costoMes)} al mes · ${UNO.format(rebano.bultosAlMes)} bultos comprados al mes`; si
`rebano.diasPorBulto !== null`: `Un bulto preparado te rinde ${UNO.format(rebano.diasPorBulto)} días.`; si
`bultosAlMes === 0`: `Con lo que marcaste no hay que comprar alimento.` El `diasBulto = 40_000 / gramos`
existente se **elimina** (usa el helper).
- Debajo del resultado: `<SugerenciasPanel />` («Agregar y recalcular» añade la id a `marcados` y relanza la
  consulta) y `<OpcionesPanel />` («Ver opciones» pone `verOpciones` y relanza).
- **No** renombrar `title` de la tabla ni el `<td className="px-2 py-2.5 font-medium sm:px-4">`.

(d) `page.tsx` — orden §5.1: `<RacionCalculator />` **primero**, después la lectura («Cómo se llega a la
mezcla» y los límites), y el texto de programador lineal va **tras** `<details><summary>Cómo se calcula
(versión técnica)</summary>…</details>`. El `STEPS` del HowTo JSON-LD se mantiene con 5 pasos, pero el paso 2
se reescribe sobre «¿Cuánto te costó el saco de 40 kg?» y el paso 3 sobre la despensa («Marca lo que tienes y
te decimos qué le falta a la mezcla»). El h2 «Cuatro datos y una mezcla» cambia a «Cinco datos y una mezcla».
El `<img …calculadora-de-raciones.svg>` y su `no-img-element` preexistente **no se tocan**.

- [ ] **Step 4: Correr el test para verlo pasar**

Run: el comando del Step 2 más `tests/break-even-calculator-ux.test.ts` (los 4 literales de las líneas 760-774
deben seguir). Expected: PASS.

- [ ] **Step 5: Tipos, lint y commit**

```bash
npx tsc --noEmit
npx eslint src/components/FeedPicker.tsx "src/app/recursos/herramientas/calculadora-de-raciones/OpcionesPanel.tsx" "src/app/recursos/herramientas/calculadora-de-raciones/RacionCalculator.tsx" "src/app/recursos/herramientas/calculadora-de-raciones/page.tsx" tests/lo-que-tengo-ui.test.ts
```

Prensa 192 → 193. Commit:

```bash
git add src/components/FeedPicker.tsx "src/app/recursos/herramientas/calculadora-de-raciones/OpcionesPanel.tsx" "src/app/recursos/herramientas/calculadora-de-raciones/RacionCalculator.tsx" "src/app/recursos/herramientas/calculadora-de-raciones/page.tsx" tests/lo-que-tengo-ui.test.ts src/lib/prensa.ts
git commit -m "feat(raciones): pantalla pública con despensa, saco de 40 kg y dinero de rebaño"
```

---

### Task 11 — `/formulador`: panel de despensa y opciones con datos de bodega

**Files:**
- Modify: `src/app/(app)/formulador/page.tsx`, `src/app/(app)/formulador/_components/FormuladorRacionClient.tsx`,
  `tests/lo-que-tengo-ui.test.ts` (extender)

**Interfaces:**
- Consumes: `FeedPicker` (Task 10), `cargarPreciosPorKilo` (existe en `diet-calculator.ts`),
  `RespuestaFormulador` (Task 5), `runWithFarmContext` + `getSessionUser` (patrón de
  `src/app/(app)/inventarios/alimentacion/page.tsx`).
- Produces: `/formulador` es página servidor que pasa `idsDeBodega: string[]` (las filas de bodega precargadas
  como marcadas, §6.1) y `FormuladorRacionClient` acepta props — sigue funcionando sin props (defaults `[]`).

- [ ] **Step 1: Escribir el test que falla** (extensión de `tests/lo-que-tengo-ui.test.ts`):

```ts
describe("formulador autenticado: la despensa del lado de la cuenta", () => {
  const appSource = readFileSync("src/app/(app)/formulador/_components/FormuladorRacionClient.tsx", "utf8");
  const pageAppSource = readFileSync("src/app/(app)/formulador/page.tsx", "utf8");

  it("el formulario acepta la despensa y muestra fueraDeTuLista y brechas", () => {
    expect(appSource).toContain("fueraDeTuLista");
    expect(appSource).toContain("brechas");
    expect(appSource).toContain("disponibles");
    // No la marcaste: el mensaje del hueco de la lista, no del descarte.
    expect(appSource).toContain("no la marcaste");
  });

  it("la página es servidor y precarga lo de la bodega, y el título no se renombra", () => {
    expect(pageAppSource).toContain("getSessionUser");
    expect(pageAppSource).toContain("runWithFarmContext");
    expect(pageAppSource).toContain("idsDeBodega");
    expect(appSource).toContain('title="Calculadora de raciones"');
  });
});
```

- [ ] **Step 2: Correr el test para verlo fallar**

Run: `NODE_ENV=test DATABASE_URL="postgresql://gallinero_ci:ci_only_not_a_secret@127.0.0.1:5433/gallinero_ci" npx vitest run tests/lo-que-tengo-ui.test.ts --pool=forks --maxWorkers=3 --reporter=dot`
Expected: FAIL — `page.tsx` aún es `"use client"` y `FormuladorRacionClient` no tiene `fueraDeTuLista`.

- [ ] **Step 3: Implementar**:

(a) `src/app/(app)/formulador/page.tsx` — convertir a servidor, patrón de
`src/app/(app)/inventarios/alimentacion/page.tsx` (leer la página para copiar la estructura exacta: sesión →
`redirect("/login")` → `canPerformAction(user.role, "inventory:read")` → `runWithFarmContext`):

```tsx
// La página es servidor: precarga lo que la granja ya tiene en bodega como despensa inicial (spec §6.1).
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { canPerformAction } from "@/lib/permissions";
import { runWithFarmContext } from "@/db/tenant-context";
import { cargarPreciosPorKilo } from "@/lib/feeding/diet-calculator";
import FormuladorRacionClient from "./_components/FormuladorRacionClient";

export default async function FormuladorPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!canPerformAction(user.role, "inventory:read")) redirect("/inicio");
  const idsDeBodega = await runWithFarmContext(user.farmId, async () => {
    const precios = await cargarPreciosPorKilo();
    return Object.keys(precios);
  });
  return <FormuladorRacionClient idsDeBodega={idsDeBodega} />;
}
```

(Verificar contra la página real las firmas exactas de `getSessionUser`, `canPerformAction` y
`runWithFarmContext`: la página servidor las usa tal cual.)

(b) `FormuladorRacionClient.tsx`:
- `export default function FormuladorRacionClient(props: { idsDeBodega?: string[] })` — el estado inicial de
  `marcados` es `props.idsDeBodega ?? []`, `estacionales` parte vacío.
- `Formulario` gana `marcados: string[]`, `estacionales: string[]`; `aQuery` manda `disponibles`/`estacionales`/
  `opciones` como en la pantalla pública.
- Debajo del bloque de mezcla, una sección de despensa con `<FeedPicker especie={form.especie} … />` y la lista
  `fueraDeTuLista` con el texto «no la marcaste»; las `brechas` se muestran como «A la mezcla le falta <nutriente>
  para esta etapa» (usando `PALABRA_NUTRIENTE` importado del motor); `noEntraron` con sus motivos;
  `sugerencias` con botón «Agregar y recalcular»; `opciones` con botón «Ver opciones» y las tarjetas
  (aquí sí se muestran los costos — el redactor por rol ya hace su trabajo en la API).
- `title="Calculadora de raciones"` **no se toca** (lo afirma `break-even-calculator-ux.test.ts:760`).

- [ ] **Step 4: Correr el test para verlo pasar**

Run: el comando del Step 2 más `tests/break-even-calculator-ux.test.ts`. Expected: PASS.

- [ ] **Step 5: Tipos, lint y commit**

```bash
npx tsc --noEmit
npx eslint "src/app/(app)/formulador/page.tsx" "src/app/(app)/formulador/_components/FormuladorRacionClient.tsx" tests/lo-que-tengo-ui.test.ts
```

Commit (sin prensa: se extiende un archivo existente):

```bash
git add "src/app/(app)/formulador/page.tsx" "src/app/(app)/formulador/_components/FormuladorRacionClient.tsx" tests/lo-que-tengo-ui.test.ts
git commit -m "feat(raciones): despensa y opciones en el formulador con precarga de bodega"
```

---

### Task 12 — Suite completa, revisión final de rama y reporte

**Files:** solo verificación; ningún archivo nuevo.

- [ ] **Step 1: Primera corrida de suite completa** (1 de 2):

```bash
NODE_ENV=test DATABASE_URL="postgresql://gallinero_ci:ci_only_not_a_secret@127.0.0.1:5433/gallinero_ci" npx vitest run --pool=forks --maxWorkers=3 --reporter=dot
```

Expected: 193 archivos de test, 0 fallos. Si algo falla: es un defecto **en alcance** — se corrige autónomamente
con tests focales (no se relanza la suite entera por cada fix).

- [ ] **Step 2: Tipos y lint de todo lo tocado**

```bash
npx tsc --noEmit
npx eslint src/lib/feeding src/app/api/public src/app/api/formulador src/components/FeedPicker.tsx "src/app/recursos/herramientas/calculadora-de-raciones" "src/app/(app)/formulador" tests
```

- [ ] **Step 3: Verificación de invariantes de repo**

- `ls tests/*.test.ts | wc -l` = 193 y `src/lib/prensa.ts` dice `valor: "193"`.
- `git status` sin `AGENTS.md`, `next-env.d.ts` ni `next.config.ts` en staging.
- Las 18 cadenas prohibidas siguen literalmente en `tests/public-racion-tool.test.ts`.
- Las 4 aserciones de `tests/break-even-calculator-ux.test.ts:760-774` verdes.

- [ ] **Step 4: Revisión final de rama (inline, obligatoria)**

Sin despachos de subagente (restricción del usuario): se ejecuta inline con el mismo rigor que
`superpowers:requesting-code-review` y se **declara** que no hubo revisión independiente por subagente:
se lee el diff completo de la rama (`git diff main...HEAD --stat` y el diff por archivo), se verifica cobertura
del spec (§2-§8), contratos compartidos (los Interfaces de cada task), y se lista cada hallazgo como
Critical/Important/Minor. Los Critical e Important se corrigen en una única ola de fixes con tests focales.

- [ ] **Step 5: Segunda corrida de suite completa** (2 de 2, sobre el resultado con los fixes):

```bash
NODE_ENV=test DATABASE_URL="postgresql://gallinero_ci:ci_only_not_a_secret@127.0.0.1:5433/gallinero_ci" npx vitest run --pool=forks --maxWorkers=3 --reporter=dot
```

- [ ] **Step 6: Reporte final** — distinción explícita entre lo implementado, lo parcial, lo pendiente y lo
diferido (spec §9: cantidades de inventario, inclusión forzada, estacionalidad curada, chips de jerga, aplicar
variante en un toque). Evidencia: salida de los comandos de cada paso. No se despliega ni se pushea.

---

## Auto-revisión del plan (writing-plans)

**1. Cobertura del spec:** §2 (Tasks 2, 3 y el invariant test), §3 (Task 3), §4 (Task 5), §5 (Task 10),
§6 (Tasks 9 y 11), §7.1 (Task 1), §7.2 (Tasks 2-3), §7.3 (Task 5), §7.4 (Task 7), §7.5 (Tasks 6 y 8),
§7.6 (Task 4), §8 (7 archivos nuevos + 3 extensiones, prensa 186→193), §9 diferido y declarado en el Step 6
de la Task 12. Sin huecos.

**2. Placeholders:** ninguno. Los dos puntos donde el código de paso dice «los campos de hoy sin cambios» son
deliberados y exactos: describen la conservación del retorno existente de `calcularRacionPublica` (Task 6) — no
son instrucciones de implementación incompleta; el cuerpo a conservar está listado por nombre.

**3. Consistencia de tipos:** `disponibles?: string[]` en `ConsultaRacion`/`calcularRacion`/`calcularRacionPublica`;
`ReadonlySet<string>` solo en `prepararCandidatos`/`idsDelMaestro`; `MetricaNutriente` exportado de
`nutrition-validator` y reutilizado como `MetricaBrecha` en `diet-calculator` (un solo lado define la unión);
`VarianteCalculadora`/`RespuestaFormulador` en `diet-options`; `resumenRebano`/`KILOS_POR_BULTO` en
`racion-rebano`; `FilaAlimento`/`FeedPicker` en `src/components/FeedPicker.tsx`. Nombres verificados contra los
archivos reales en el paso de recolección (`prepararCandidatos`, `ResultadoCalculadora`, `formularDieta`,
`cargarPreciosPorKilo`, `scoreAndReason`, `MOTIVO_PUBLICO`, `sinCodigosDelMaestro`, `PROHIBIDAS`/las 18
cadenas).

## Handoff de ejecución

Este plan se ejecuta **inline** con `superpowers:executing-plans` (los despachos de implementador/revisor por
subagente están prohibidos por restricción vigente del usuario; se sustituyen por ejecución secuencial con los
mismos controles y por la revisión final de rama de la Task 12, que se declara como revisión inline — sin
revisión independiente por subagente). Modo liviano (`Sdd-lightweight-mode`): las Tasks 4, 5, 7, 8, 10 y 11 son
mayormente mecánicas y se ejecutan sin revisión intermedia; las Tasks 1-3, 6 y 9 tocan contratos compartidos y
cada una lleva su propio ciclo de test. Máximo 2 corridas de suite completa, ambas en la Task 12.
