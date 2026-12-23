-- drizzle/0057_reference_catalogs_write_lock.sql
-- Programa Elementos Quemados, incremento de privilegios. Las tablas de referencia GLOBAL (sin
-- farm_id) nacieron con INSERT/UPDATE/DELETE concedidos al rol tenant: 0001:169 fija
-- `ALTER DEFAULT PRIVILEGES ... GRANT ALL PRIVILEGES ON TABLES TO gallinero_tenant_role`, así que
-- toda tabla creada después hereda escritura del pool de runtime. Por eso el `GRANT SELECT` de
-- 0056 no alcanzó para reference_settings y tampoco habría bastado aquí (véase 0056:43).
--> statement-breakpoint
-- Alcance: las siete cuyos únicos escritores son el rol de control —los repositorios de catálogo
-- (divipola, ica-vademecum, normative, school, feeding/feed-master) y scripts/load-feed-master-csv
-- importan controlDb; ningún sitio de src/ ni de tests/ las escribe por pool tenant.
-- Quedan fuera, a propósito, breed_weight_standards y vaccination_templates: también son globales
-- pero las editan las granjas desde /api/configuracion/estandares-peso y /api/configuracion/vacunas
-- por el pool tenant (con espejo offline). Revocarlas rompería esa edición; su cierre exige decidir
-- antes si se curan centralmente o se granja-escopan. Se reporta como incremento aparte.
--> statement-breakpoint
-- No se activa RLS: sin columna farm_id no hay filas que filtrar, el control correcto es el REVOKE.
-- No se revoca de PUBLIC: el relacl catalogado de las siete no registra privilegios para PUBLIC.
GRANT SELECT ON
  public.ica_vademecum_items,
  public.epidemiological_alerts,
  public.normative_catalog_items,
  public.divipola_municipalities,
  public.feed_master_items,
  public.school_modules,
  public.school_microlessons
TO gallinero_tenant_role;
--> statement-breakpoint
REVOKE INSERT, UPDATE, DELETE ON
  public.ica_vademecum_items,
  public.epidemiological_alerts,
  public.normative_catalog_items,
  public.divipola_municipalities,
  public.feed_master_items,
  public.school_modules,
  public.school_microlessons
FROM gallinero_tenant_role;
--> statement-breakpoint
-- El runtime de granja sigue leyendo; la curación sigue siendo del rol de control (0025).
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.ica_vademecum_items,
  public.epidemiological_alerts,
  public.normative_catalog_items,
  public.divipola_municipalities,
  public.feed_master_items,
  public.school_modules,
  public.school_microlessons
TO gallinero_control_role;
