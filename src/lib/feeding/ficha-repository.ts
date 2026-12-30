/**
 * Lectura de la DESPENSA: una fila por saco registrado en `feed_inventory`, con sus propios números.
 *
 * Reemplaza a la lectura que resolvía «una ficha por ingrediente» (28-dic-2026). aquella colaba dos defectos:
 * dos bolsas del mismo IG en la misma bodega (IG-004 en Granja Iwagé: Pollitas Iniciación $3.200 y Pollo Inicio
 * $3.100) se reducían a una por `updated_at` —el orden de lectura, no una decisión— y los campos que la ficha no
 * declaraba se rellenaban en cada petición contra `feed_master_items`, de modo que editar el catálogo movía la
 * ración de una granja que no tocó nada. Aquí no hay colapso: la lectura devuelve lo que la fila de la finca
 * escribió. El número del maestro llega más tarde y a la vista, en `perfilEfectivoDeFila` de `diet-calculator.ts`,
 * porque `drizzle/0074` borró las copias que se guardaban acá; así se puede responder qué saco se usó sin que una
 * casilla vacía dependa de la hora en que se leyó.
 *
 * Desde `drizzle/0080` la fila tampoco guarda clase: categoría, tipo, grupo, tope y sinónimos de un saco vinculado
 * se leen de `feed_master_items` al resolver, así que curar el maestro mueve la despensa sin escribirla.
 *
 * Va aparte de `ficha-perfil.ts` para que ese módulo siga importable desde la pantalla: el componente del
 * formulador necesita los tipos y la regla de origen, nunca un `import` que arrastre el pool de PostgreSQL.
 *
 * Filtra por `farm_id` explícitamente además de correr bajo el contexto de inquilino (`src/db/index.ts` fija
 * `app.current_farm_id`). En producción RLS sí alcanza —el rol de la app es `capturas_tenant`, sin superusuario
 * ni BYPASSRLS, y `feed_inventory` tiene `FORCE ROW LEVEL SECURITY`—; el filtro escrito importa donde RLS no
 * llega: CI, que conecta como superusuario, y los CLIs que corren fuera del contexto de granja.
 */
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { feedInventory, feedMasterItems } from "@/db/schema";
import { getCurrentFarmId } from "@/db/tenant-context";
import { normalizeFeedQuantityToKg } from "@/lib/feeding/units";
import {
  numeroLegible, proteinaEnMateriaSeca,
  type EscalaProteina, type PerfilNumerico,
} from "@/lib/feeding/ficha-perfil";

/**
 * Una fila de despensa lista para el LP. `clave` es `feed_inventory.id`: es lo que hace único al ingrediente
 * aunque dos sacos compartan clase del catálogo, y es la clave con la que después se marca, se excluye y se
 * nombra la fila en pantalla.
 */
export interface FilaDespensa {
  clave: string;
  /** Clase del catálogo (`IG-xxx`) o `null` si el productor registra un producto que el catálogo no tiene. */
  ig: string | null;
  nombre: string;
  categoria: string;
  /** Los ocho números, ya en base materia seca, leídos de la propia fila. */
  perfil: PerfilNumerico;
  /** Tope de uso % MS declarado en la fila; `null` = sin tope propio. */
  maximoInclusionPct: number | null;
  /** $/kg tal cual convertido con la unidad de esta fila. `null` = sin precio de bodega. */
  precioKgTalCual: number | null;
  /** Escala en que la fila declara su proteína: `fresco` significa que hubo conversión por su propio %MS. */
  escala: EscalaProteina;
  /** true si la proteína convertida salió de dividir el número digitado, no de una columna ya en base seca. */
  proteinaConvertida: boolean;
  /** Especies compatibles; vacío = compatible con todas (la fila es de la granja, no del catálogo). */
  especies: string[];
  bloqueada: boolean;
  /** Dueño declarado de cada número por la fusión: `ficha`, `catalogo`, `vacio`… `null` si nunca se fusionó. */
  procedencia: Record<string, string> | null;
}

export async function leerDespensa(farmId: string = getCurrentFarmId()): Promise<FilaDespensa[]> {
  const filas = await db.select({
    clave: feedInventory.id,
    ig: feedInventory.standardCatalogId,
    nombre: feedInventory.name,
    /** Clasificación del saco: solo dice algo cuando `ig` es `null` (alimento propio de la finca). */
    categoria: feedInventory.category,
    categoriaDelMaestro: feedMasterItems.defaultCategory,
    especiesDelSaco: feedInventory.allowedSpecies,
    especiesDelMaestro: feedMasterItems.targetSpeciesJson,
    sanitarioDelSaco: feedInventory.sanitaryStatus,
    sanitarioDelMaestro: feedMasterItems.sanitaryStatus,
    unidad: feedInventory.unit,
    costPerUnit: feedInventory.costPerUnit,
    dryMatterPct: feedInventory.dryMatterPct,
    crudeProteinPct: feedInventory.crudeProteinPct,
    crudeProteinDmPct: feedInventory.crudeProteinDmPct,
    proteinBasis: feedInventory.proteinBasis,
    energyKcalKgDm: feedInventory.energyKcalKgDm,
    calciumDmPct: feedInventory.calciumDmPct,
    availablePhosphorusDmPct: feedInventory.availablePhosphorusDmPct,
    crudeFiberDmPct: feedInventory.crudeFiberDmPct,
    lysineDigDmPct: feedInventory.lysineDigDmPct,
    metCysDigDmPct: feedInventory.metCysDigDmPct,
    profileSource: feedInventory.profileSource,
  })
    .from(feedInventory)
    .leftJoin(feedMasterItems, eq(feedMasterItems.id, feedInventory.standardCatalogId))
    .where(eq(feedInventory.farmId, farmId))
    .orderBy(feedInventory.name, feedInventory.id);

  return filas.map((fila) => {
    const materiaSeca = numeroLegible(fila.dryMatterPct);
    const digitada = proteinaEnMateriaSeca(
      numeroLegible(fila.crudeProteinPct), materiaSeca,
      fila.proteinBasis === "ms" || fila.proteinBasis === "fresco" ? fila.proteinBasis : undefined,
    );
    // La columna en base seca es el número fusionado; donde no está, se convierte el del saco. El catálogo no
    // interviene en ninguna de las dos: si la fila no lo dice, la fila no lo tiene.
    const proteina = digitada.valor ?? numeroLegible(fila.crudeProteinDmPct);
    const costo = numeroLegible(fila.costPerUnit);
    const kg = normalizeFeedQuantityToKg(1, fila.unidad).quantityKg;
    return {
      clave: fila.clave,
      ig: fila.ig,
      nombre: fila.nombre,
      // `drizzle/0080` deja `category` en NULL para toda fila vinculada: la clase es del maestro. Esta es la
      // línea por la que `isFreshFeedCategory` —el tope de agua del plato y la deducción de origen cuando el
      // productor no marcó— sigue al catálogo sin que haya que tocar un solo saco. El precio sí es del saco.
      categoria: fila.ig ? (fila.categoriaDelMaestro ?? "Preparados") : (fila.categoria ?? "Preparados"),
      perfil: {
        dryMatterPct: materiaSeca,
        crudeProteinDmPct: proteina,
        energyKcalKgDm: numeroLegible(fila.energyKcalKgDm),
        calciumDmPct: numeroLegible(fila.calciumDmPct),
        availablePhosphorusDmPct: numeroLegible(fila.availablePhosphorusDmPct),
        crudeFiberDmPct: numeroLegible(fila.crudeFiberDmPct),
        lysineDigDmPct: numeroLegible(fila.lysineDigDmPct),
        metCysDigDmPct: numeroLegible(fila.metCysDigDmPct),
      },
      // `drizzle/0080` borra `max_inclusion_pct` del saco: 0 de 37 filas lo traían y ninguna ruta lo escribía.
      // El tope con el que se formula llega del maestro en `prepararCandidatos` (`topeParaEspecie`).
      maximoInclusionPct: null,
      precioKgTalCual: costo !== null && costo > 0 && kg !== null && kg > 0 ? costo / kg : null,
      escala: digitada.escala,
      proteinaConvertida: digitada.convertida,
      especies: fila.ig ? (fila.especiesDelMaestro ?? []) : (fila.especiesDelSaco ?? []),
      // El estado sanitario sí es del lote: la granja bloquea su bolsa aunque la clase esté publicada.
      bloqueada: (fila.sanitarioDelSaco ?? fila.sanitarioDelMaestro) === "NO USAR",
      procedencia: (fila.profileSource as Record<string, string> | null) ?? null,
    };
  });
}
