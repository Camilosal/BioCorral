-- drizzle/0058_weight_vaccine_reference_write_lock.sql
-- Continúa el bloqueo de 0057 en las dos tablas de referencia global que faltaban. Se curan de
-- forma central desde este incremento: la UI (PesosTab/VacunasTab) pasó a requirePlatformCurator y
-- sus escrituras usan el pool de control, así que el catálogo debe quedar de acuerdo con la app.
--> statement-breakpoint
-- Orden obligatorio: estas dos tablas NO tenían ninguna fila de ACL para gallinero_control_role
-- (relacl = {admin=arwdDxt/admin, gallinero_tenant_role=arwd/admin}), porque 0001:169 solo fija
-- privilegios por defecto hacia el rol tenant. Bajo el fixture de pruebas controlDb entra como el
-- dueño de la BD y por eso ningún test lo había notado; en producción el pool de control conecta
-- como gallinero_control_role (src/db/runtime-pool.ts:24 verifica current_user = session_user), de
-- modo que sin este GRANT la curación fallaría con permission denied apenas se revoque al tenant.
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.breed_weight_standards,
  public.vaccination_templates
TO gallinero_control_role;
--> statement-breakpoint
GRANT SELECT ON
  public.breed_weight_standards,
  public.vaccination_templates
TO gallinero_tenant_role;
--> statement-breakpoint
-- El runtime de granja conserva la lectura: /api/produccion/alertas y vaccination-db.ts siguen
-- consultando por el pool tenant. Lo que se retira es la capacidad de reescribir, para una granja,
-- la curva contra la que se calculan sus propias alertas y la biblioteca de plantillas de todas.
REVOKE INSERT, UPDATE, DELETE ON
  public.breed_weight_standards,
  public.vaccination_templates
FROM gallinero_tenant_role;
