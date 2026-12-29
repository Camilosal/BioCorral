-- drizzle/0063_feed_inventory_fuente_unica.sql
-- La ficha de la granja deja de ser un parche sobre el catálogo y pasa a ser el dato completo.
--
-- Medido en producción antes de este archivo: `Granja Iwagé` tiene 18 fichas, todas ligadas a un IG y todas con
-- %MS; aun así el formulador iba número por número a `feed_master_items` y solo cubría el hueco con la ficha
-- (`aplicarFicha`, src/lib/feeding/ficha-perfil.ts:129). Dos tablas alimentando la misma ración es lo que el
-- productor ve como «los números cambian solos»: IG-004 tiene dos sacos distintos en su propia bodega
-- (Pollitas Iniciación $3.200 y Pollo Inicio $3.100) y `elegirFichaPorIngrediente` escoge uno por `updated_at`,
-- así que la mezcla depende del orden de lectura; IG-120 repite con $0 y $2.800 por la misma razón.
--
-- Estas cuatro columnas existen para que la fusión (`src/lib/feeding/fusion-catalogo.ts`) pueda escribir un
-- resultado, en vez de recomponerlo en cada petición:
--
--   · `crude_protein_dm_pct` — la proteína YA convertida a base materia seca, que es la única escala con la que
--     el LP compara contra el requerimiento de la etapa. `crude_protein_pct` queda como lo digitó el productor
--     (en la escala que declara `protein_basis`) y su división por el %MS de SU propia fila se materializa una
--     sola vez, con `profile_source` diciendo de dónde salió. Así desaparece la conversión en tiempo de petición
--     y el umbral %MS ≥ 80 que hoy la decide por suposición.
--   · `protein_basis` — la escala declarada. Sin esta columna «18 %» significa dos cosas distintas según la
--     humedad de la fila, que es justo el error de base que `escalaPorDefecto` venía a paliar.
--   · `max_inclusion_pct` — el tope que frena al minimizador (sal 29,59 % y carbonato 12,02 % en una ración de
--     postura, doc. drizzle/0062_feed_master_max_inclusion.sql). Si el número vive en la despensa, el tope tiene
--     que vivir ahí también; si no, la fusión no cierra el círculo.
--   · `profile_source` — procedencia por campo (`ficha` / `catalogo`), para que la pantalla pueda nombrar de
--     dónde salió cada cifra en vez de presentar 8 números sin dueño.
--> statement-breakpoint
ALTER TABLE public.feed_inventory
  ADD COLUMN IF NOT EXISTS crude_protein_dm_pct numeric(5, 2);
--> statement-breakpoint
ALTER TABLE public.feed_inventory
  ADD COLUMN IF NOT EXISTS protein_basis varchar(8);
--> statement-breakpoint
ALTER TABLE public.feed_inventory
  ADD COLUMN IF NOT EXISTS max_inclusion_pct numeric(5, 2);
--> statement-breakpoint
ALTER TABLE public.feed_inventory
  ADD COLUMN IF NOT EXISTS profile_source jsonb;
--> statement-breakpoint
-- Mismos controles que 0062 pone en el maestro, por la misma razón: un tope de 0 vaciaría la fila del LP y uno
-- mayor que 100 no significa nada. El bloque DO deja el archivo re-ejecutable.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'feed_inventory_max_inclusion_chk'
  ) THEN
    ALTER TABLE public.feed_inventory
      ADD CONSTRAINT feed_inventory_max_inclusion_chk
      CHECK (max_inclusion_pct IS NULL OR (max_inclusion_pct > 0 AND max_inclusion_pct <= 100));
  END IF;
END $$;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'feed_inventory_protein_basis_valid'
  ) THEN
    ALTER TABLE public.feed_inventory
      ADD CONSTRAINT feed_inventory_protein_basis_valid
      CHECK (protein_basis IS NULL OR protein_basis IN ('ms', 'fresco'));
  END IF;
END $$;
