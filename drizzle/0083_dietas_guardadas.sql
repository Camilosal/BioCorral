-- drizzle/0083_dietas_guardadas.sql
-- Dietas guardadas: el plato que la calculadora eligió deja de ser efímero (docs/plan-dietas-guardadas.md).
-- `feed_diets` guarda la intención con su consulta (`insumos`), `feed_diet_items` la instantánea renglón por
-- renglón y `public_ration_drafts` el plato de quien todavía no tiene cuenta.
--
-- Por qué `feed_diet_items` lleva `farm_id` aunque cuelgue de `feed_diets`, y por qué `public_ration_drafts`
-- no declara ninguna FK a tabla con `farm_id`. Medido sobre `el_gallinero`: de las 107 FKs que apuntan a una
-- tabla con `farm_id`, cero salen de una tabla que no lo tenga. `prepare_farm_lifecycle_purge`
-- (drizzle/0036_farm_lifecycle.sql:292-319) aborta con FARM_LIFECYCLE_CROSS_TENANT_REFERENCE cuando el hijo no
-- puede declarar su inquilino, así que una hija sin `farm_id` habría dejado de poder borrar cualquier finca
-- con mezclas guardadas. El borrador anónimo se salva porque no referencia a ninguna tabla particionada.
--
-- `stage_catalogo_id` es `on delete set null` y no `cascade`: borrar la etapa del catálogo no borra la memoria
-- de lo que se dio de comer. La dieta conserva su `stage_key`, que es lo que la pantalla necesita para volver
-- a ofrecerla.

--> statement-breakpoint
create table if not exists public.feed_diets (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null default coalesce(nullif(current_setting('app.current_farm_id', true), '')::uuid,
                                          '00000000-0000-0000-0000-000000000001'::uuid),
  nombre varchar(120) not null,
  especie varchar(20) not null,
  stage_key varchar(40) not null,
  stage_catalogo_id uuid references public.catalogos(id) on delete set null,
  batch_id uuid references public.broiler_batches(id) on delete set null,
  gramos_por_animal numeric(6,2) not null,
  animales integer not null,
  costo_kg_tal_cual numeric(12,4) not null,
  costo_animal_dia numeric(12,4) not null,
  insumos jsonb not null,
  revision integer not null default 1,
  estado varchar(12) not null default 'guardada',
  origen_borrador_hash varchar(64),
  created_by uuid references public.users(id) on delete set null,
  created_at timestamp not null default now(),
  updated_at timestamp not null default now(),
  activated_at timestamp,
  constraint feed_diets_estado_check check (estado in ('guardada', 'activa', 'reemplazada')),
  constraint feed_diets_gramos_check check (gramos_por_animal > 0 and gramos_por_animal <= 9999.99),
  constraint feed_diets_animales_check check (animales > 0)
);

--> statement-breakpoint
create index if not exists feed_diets_stage_idx on public.feed_diets (farm_id, stage_key, revision desc);

--> statement-breakpoint
create index if not exists feed_diets_batch_idx on public.feed_diets (batch_id) where batch_id is not null;

--> statement-breakpoint
-- Una sola dieta activa por etapa y finca. Parcial: las `guardada` y las `reemplazada` se acumulan sin tope
-- porque son el historial que la pantalla lista.
create unique index if not exists feed_diets_unica_activa_idx
  on public.feed_diets (farm_id, stage_catalogo_id) where estado = 'activa';

--> statement-breakpoint
create table if not exists public.feed_diet_items (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null default coalesce(nullif(current_setting('app.current_farm_id', true), '')::uuid,
                                          '00000000-0000-0000-0000-000000000001'::uuid),
  diet_id uuid not null references public.feed_diets(id) on delete cascade,
  ordinal smallint not null,
  -- `varchar(40)` y no 12: la clave de renglón es el uuid del saco de la finca (36) para lo comprado y el
  -- código `IG-###` para lo que solo existe en el maestro. Un ancho de catálogo cortaría los uuid.
  ig varchar(40) not null,
  feed_inventory_id uuid references public.feed_inventory(id) on delete set null,
  nombre varchar(200) not null,
  gramos_por_animal numeric(6,2) not null,
  participacion_tal_cual_pct numeric(5,2) not null,
  precio_kg_tal_cual numeric(12,4),
  de_la_finca boolean not null default false,
  origen_precio varchar(12) not null,
  campos_estimados jsonb not null default '[]'::jsonb,
  constraint feed_diet_items_ordinal_unique unique (diet_id, ordinal),
  constraint feed_diet_items_gramos_check check (gramos_por_animal >= 0),
  constraint feed_diet_items_origen_check check (origen_precio in ('bodega', 'declarado', 'referencia'))
);

--> statement-breakpoint
create index if not exists feed_diet_items_ig_idx on public.feed_diet_items (ig);

--> statement-breakpoint
create index if not exists feed_diet_items_saco_idx on public.feed_diet_items (feed_inventory_id)
  where feed_inventory_id is not null;

--> statement-breakpoint
create table if not exists public.public_ration_drafts (
  id uuid primary key default gen_random_uuid(),
  token_hash varchar(64) not null unique,
  token_prefix varchar(12) not null,
  -- Cadena canónica tal cual la arma `aQuery`, no un objeto: `ConsultaRacion.precios` es un `ReadonlyMap` y
  -- serializado daría `{}`, con lo que el precio que el visitante editó se perdería al guardar.
  consulta text not null,
  resultado jsonb not null,
  nombre varchar(120),
  ip_hash varchar(64) not null,
  expires_at timestamptz not null,
  claimed_farm_id uuid,
  claimed_diet_id uuid,
  created_at timestamptz not null default now(),
  constraint public_ration_drafts_nombre_check check (nombre is null or char_length(nombre) <= 120)
);

--> statement-breakpoint
create index if not exists public_ration_drafts_expires_idx on public.public_ration_drafts (expires_at);

--> statement-breakpoint
create index if not exists public_ration_drafts_ip_idx on public.public_ration_drafts (ip_hash, created_at desc);

--> statement-breakpoint
-- Guarda (idioma de drizzle/0078_energia_aviar_restos_alimentarios.sql:96): la migración no solo crea,
-- comprueba. Si algo de lo que los tasks 2-7 asumen no se cumplió, el despliegue se detiene acá.
do $$
declare
  n integer;
begin
  if (select count(*) from information_schema.columns
       where table_schema = 'public' and table_name = 'feed_diets'
         and column_name in ('insumos', 'estado', 'stage_catalogo_id')) <> 3 then
    raise exception '0083: feed_diets quedó sin sus columnas ancla';
  end if;

  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'feed_diet_items' and column_name = 'farm_id') then
    raise exception '0083: feed_diet_items sin farm_id — rompería el purgado de fincas (drizzle/0036)';
  end if;

  select count(*) into n from (
    select farm_id, stage_catalogo_id from public.feed_diets
     where estado = 'activa' and stage_catalogo_id is not null
     group by 1, 2 having count(*) > 1
  ) d;
  if n <> 0 then
    raise exception '0083: % etapas con más de una dieta activa a la vez', n;
  end if;

  if exists (select 1 from public.feed_diet_items where origen_precio not in ('bodega', 'declarado', 'referencia')) then
    raise exception '0083: origen_precio fuera del vocabulario';
  end if;
end $$;
