# Despliegue y Operación de Base de Datos

> **Compatibilidad de marca (2026-12-03):** BioCorral es el nombre editorial del producto; Iwagé sigue siendo el ecosistema matriz. Se conservan literales técnicos heredados (`IWAGRANJA_*`, `app_gallinero`, `el_gallinero*`, bases, caché, rutas y dominios como `gallinero.iwage.co` y `biocorral.iwage.co`). Este cambio documental no implica que DNS o servicios externos hayan migrado.

## BioCorral en producción

El proyecto Compose `biocorral` contiene la app web, un programador para ciclo de vida, retención y vencimientos, y Valkey. La app publica el puerto local 4329 y usa PostgreSQL compartido en la red de Negocio. Valkey y los estados de programación reutilizan sus volúmenes existentes.

Desde la raíz del repositorio:

```sh
docker compose --env-file /home/ubuntu/negocio/secrets/biocorral-compose/compose.env -f deploy/biocorral.production.yml ps
docker compose --env-file /home/ubuntu/negocio/secrets/biocorral-compose/compose.env -f deploy/biocorral.production.yml logs --tail 40 scheduler
```

El archivo de entorno externo fija las imágenes locales y las rutas a la configuración privada. Para publicar otra imagen, actualiza `BIOCORRAL_IMAGE` y ejecuta `up -d --wait` con los mismos argumentos. Comprueba la salud pública en `https://biocorral.iwage.co/api/health` y revisa el primer ciclo del programador.

Para revertir solo la aplicación al corte compatible anterior, conserva una copia del valor actual de `BIOCORRAL_IMAGE`, apunta ese parámetro en `compose.env` a la imagen de ese corte y ejecuta `up -d --no-deps --wait app` con los argumentos de arriba. Verifica salud, login y el acceso a la app. El programador y Valkey siguen en el proyecto central. Si hace falta revertir también el programador, revisa primero que la imagen de reversión incluya los tres scripts y sea compatible con el esquema instalado.

### Despliegue del 2026-12-23: `biocorral-app:4c0f23f`

Reemplazó a `biocorral-app:4d68ec7`. El delta son tres commits de superficie pública y documentación —la ola 11 (`/recursos/descargables` y el artículo `/bitacora/planilla-de-excel-vs-biocorral`) y dos correcciones de este documento—, sin cambios bajo `drizzle/`, `db/`, `src/db/` ni `package.json`. Por eso **no corrió migración ni hubo cambio de esquema** y no hizo falta respaldo de PostgreSQL.

Se construyó una sola imagen, desde un árbol limpio del commit para que la etiqueta coincida con lo que corre:

```sh
git worktree add --detach /tmp/build-4c0f23f 4c0f23f
docker build --build-arg BUILD_REVISION=4c0f23f -t biocorral-app:4c0f23f /tmp/build-4c0f23f
```

Dos riesgos que esta ola sí traía y que se confirmaron dentro de la imagen antes de publicar: el generador de `src/lib/export/xlsx.ts` no usa dependencias de terceros, así que sobrevive al `npm prune --omit=dev` de la etapa runner, y el `fs.statSync` de `src/app/recursos/descargables/page.tsx` sobre `public/descargables` resuelve porque la etapa runner copia `./public`. También se vio el prerender de `recursos/descargables.html` y `bitacora/planilla-de-excel-vs-biocorral.html` y los cuerpos de `sitemap.xml` y `llms.txt` ya dentro de la imagen.

Verificación en vivo tras `up -d --wait`: `/api/health` en 200; las dos rutas nuevas respondieron 200 (estaban en 404 antes de desplegar); los cuatro artefactos bajaron con su MIME correcto y **sha256 idéntico al del repositorio** (435 B y 7 839 B la planilla, 2 156 B y 9 503 B el checklist); el sitemap lista `/recursos/descargables` con `lastmod` 2026-12-23 entre 117 `<url>` y `llms.txt` enlaza la ruta. El primer ciclo del programador cerró sin fallos (`[suscripciones-vencidas] vencidas=0 pendientes=0`, `[feed-program-catchup] granjas=2 fallos=0`), con los cuatro procesos hijos vivos y `RestartCount=0` en app y scheduler. Sin regresión: `/`, `/planes`, `/recursos`, `/bitacora`, `/guia`, `/login` y `/registro` en 200, `/api/export` sigue exigiendo sesión (401) y los logs de la app no registraron errores.

Reversión disponible: `biocorral-app:4d68ec7` es el corte compatible y quedó intacto en el almacén local *(Corrección del 27-dic: esta afirmación ya no es cierta, las tres imágenes se podaron junto con `4c0f23f` y `bb595f7`; ver el párrafo de disco del despliegue de `64f6223`)*. Las únicas imágenes de la app que existen son `4c0f23f`, `4d68ec7` y `bb595f7`; la referencia anterior a `biocorral-app:bc5fd28-fix` ya no existe en esta máquina, por eso se reemplazó en el párrafo de arriba. El disco quedó al 95 % (11 G libres) tras compilar y borrar los árboles de compilación de `/tmp`.

### Despliegue del 2026-12-27: `biocorral-app:64f6223`

Reemplazó a `biocorral-app:4c0f23f`. El delta es B0 entero más las tandas de curación C1–C8: el maestro de alimentos curado desde la pantalla con candado optimista e historia por celda, la propagación a bodegas con sus avisos, el formulador y la apertura de conejo y cuy. Es el primer despliegue de esta línea que **sí cambia esquema**: `drizzle/0060`, `0061` y `0062` estaban pendientes en producción, cuyo libro marcaba `0059` como último.

Respaldo antes de tocar esquema, y verificado antes de confiarse: `pg_dump -Fc` de `el_gallinero` → `~/negocio/backups/el_gallinero_predeploy_20261227T011505Z.dump` (3 161 181 B, `PGDMP` correcto, **95 tablas con datos** listadas por `pg_restore -l`, sha256 al lado).

Una imagen, desde un árbol limpio del commit:

```sh
git worktree add --detach /tmp/build-64f6223 64f6223
docker build --build-arg BUILD_REVISION=64f6223 -t biocorral-app:64f6223 /tmp/build-64f6223
```

La migración corrió con el rol `admin` sobre `el_gallinero` (5432 publicado en 127.0.0.1), no con el rol de control, y eso no es un detalle: `0061` hace `GRANT`/`REVOKE` sobre tablas nuevas y **`feed_master_items` es propiedad de `admin`**, así que con el rol de runtime los permisos habrían fallado. Antes de correrla se midieron tres cosas: que `schema_migrations` existe con 85 entradas y tope `drizzle/0059`, que los tres roles citados por los grants (`gallinero_control_role`, `gallinero_tenant_role`, `gallinero_farm_purger`) existen en esta instancia, y que `getOrderedMigrationScripts` descubre `drizzle/` por directorio —las tres nuevas entran sin tocar la lista explícita. Resultado: `Aplicadas: 3, Omitidas (sin cambios): 65`.

**Ventana de incompatibilidad, y por qué el orden no era negociable:** `0061` hace `DROP COLUMN formulation_status`, y la imagen que estaba corriendo sí la consultaba (`src/db/schema.ts`, `src/lib/feeding/feed-master-repository.ts`, `src/lib/feeding/standard-feed-catalog.ts` y `src/app/api/produccion/alimentacion/route.ts` en `4c0f23f`). Migración y `up -d --wait` se corrieron en la misma secuencia, sin nada en medio. Consecuencia para quien revierta: **volver la imagen a `4c0f23f` ya no basta con `--no-deps --wait app`**, porque esa imagen espera una columna que el esquema actual no tiene; la reversión de imagen exige restaurar el respaldo o re-addir la columna.

Estado del esquema tras la migración: 42 columnas en `feed_master_items`, `formulation_status` en 0, **las 126 filas intactas** (`ADD COLUMN` con default solo en `row_role`, ningún `NOT NULL` sin default), y `feed_master_edits` y `feed_master_notices` creadas con su RLS.

**Lo que NO viajó con la imagen: la cura del maestro.** El seeder del repositorio es `seedFeedMasterIfEmpty` con `ON CONFLICT (id) DO NOTHING` —y a propósito no existe un escritor masivo, porque desde B0 la curación se hace por la pantalla y queda auditada—, así que sobre las 126 filas existentes no escribe nada. Producción quedó en su snapshot del 2026-12-22 (`synced_at`), medido contra el maestro curado: `IG-117` sigue con `["gallina","gallo","pollo","codorniz","pato"]` sin `conejo`/`cuy`, `max_inclusion_pct` en NULL y `row_role='alimento'` por default. La divergencia se remidió el 27-dic contra la propia producción con el dry-run del carry, y el primer número estaba corto: son **25 columnas y 1 539 celdas**, no 15. La causa del subconteo tiene nombre — el CSV exportado del snapshot viejo trae 31 de las 42 columnas, así que las diez que la tabla aún no tenía (`base_label`, `field_verdict`, `composition_reviewed_at`, `state`, `state_note`, `fraction`, `published_range`, `field_sources`, `row_role`, `max_inclusion_pct`) no eran comparables y se caían del conteo; solo se volvieron visibles después de aplicar 0060 y 0062. Celdas por columna: `composition_notes` 126, `base_label` 126, `field_verdict` 126, `composition_reviewed_at` 126, `description` 114, `state_note` 114, `state` 108, `fraction` 96, `field_sources` 90, `published_range` 86, `fat_dm_pct` 57, `evidence_quality` 56, `total_phosphorus_dm_pct` 54, `crude_fiber_dm_pct` 53, `calcium_dm_pct` 46, `crude_protein_dm_pct` 24, `source_url` 23, `dry_matter_pct` 22, `energy_kcal_kg_dm` 22, `lysine_dig_dm_pct` 19, `met_cys_dig_dm_pct` 18, `available_phosphorus_dm_pct` 18, `row_role` 9, `max_inclusion_pct` 5, `target_species_json` 1 — que suman exactamente las 1 539 que reporta el script. Las que deciden el formulador son las últimas: `target_species_json` 1 (la fila `IG-117`), `max_inclusion_pct` 5 y `row_role` 9. La pasada no escribió nada: el `md5(string_agg((f.*)::text, '|' ORDER BY f.id))` de las 126 filas y el conteo de `feed_master_edits` (0) salieron idénticos antes y después, y el script cierra en `ROLLBACK`.

**El carry se aplicó el 27-dic, con autorización explícita y después del dry-run.** Precedido por un respaldo dirigido —`pg_dump -Fc -t feed_master_items` tomado dentro del contenedor (el `pg_dump` del host es 14 contra un servidor 16 y se rehúsa)→ `~/negocio/backups/feed_master_pre_carry_20261227T034500Z.dump`, 22 127 B, cabecera `PGDMP`, `pg_restore -l` lista la tabla, sus datos, la PK y tres índices; sha256 `48473407461cf477…` junto al archivo, más el CSV de las 126 filas al lado—. Se corrió `sync.sh el_gallinero 3d724b3f-fcce-4ed0-87dd-b522800391a7 write`, que es el único usuario elegible de producción (`camilosal`, `admin`, granja por defecto): la columna `edited_by` es `uuid` sin FK a propósito (ver el comentario de 0061), así que un id inventado habría pasado en silencio y dejado la auditoría sin dueño. Resultado medido, no esperado: **126 filas tocadas y 1 539 celdas con su fila de historia**, todas atribuibles a ese curador y todas con `source_cited`; 239 de ellas salieron de un valor previo y el resto de `NULL`. Verificada la igualdad real contra el maestro curado: `md5` por fila sobre las 39 columnas de `gallinero_ci` contra `el_gallinero` da **126 filas comparadas, 126 idénticas, 0 distintas**. Y la idempotencia: una segunda pasada en seco reporta `filas_tocadas=0`. El diff del CSV previo contra el posterior cierra exactamente —27 columnas y 1 791 celdas = 1 539 curadas + `updated_at` 126 + `synced_at` 126, las dos marcas de tiempo que el script mueve a propósito—, y el radio quedó acotado a las dos tablas de plataforma: `users` 2, `farms` 2, `feed_inventory` 37, `feed_movements` 647, `feed_programs` 105 sin un solo cambio. `feed_master_notices` quedó en 0 en producción y en 0 en CI, así que no había avisos que llevar. `IG-117` ya publica `["gallina","gallo","pollo","codorniz","pato","conejo","cuy"]` con `max_inclusion_pct = 3`. Tras la escritura `/api/health` sigue en `{"ok":true}`, `RestartCount=0` y cero líneas de error en los logs.

Lo que **no** se verificó de esta escritura: ninguna ración calculada desde la interfaz en producción, porque no hay sesión de curador en la máquina. El `infeasible` con 4 filas formulables que producción servía hasta hoy, y el `optimada` con 17 al que pasa con el maestro curado, son la medición hecha sobre una copia desechable de la instancia de CI (`gallinero_prod_sim`: plantilla de `gallinero_ci` envejecida con el CSV exportado de producción y las diez columnas de B0 devueltas a su estado post-migración, eliminada después de medir) y lo que pinea `tests/diet-calculator.test.ts`. Lo que la escritura añade es la garantía de que las entradas de producción son celda a celda las mismas de esa copia y de la suite, sobre una imagen (`64f6223`) que corre el mismo motor.

Verificación en vivo tras `up -d --wait`: `/api/health` devuelve `{"ok":true}`; el HTML publicado lleva embebido `64f6223`; `RestartCount=0` en app y scheduler, ambos sobre la imagen nueva; el primer ciclo del programador cerró sin fallos (`[feed-program-catchup] granjas=2 fallos=0`, `[suscripciones-vencidas] vencidas=0 pendientes=0`, los dos purgos en `dry_run`); y los logs de la app no registraron errores desde el arranque (Next.js 16.4.6, *Ready in 710 ms*). Sin regresión en superficie pública: `/`, `/planes`, `/recursos`, `/bitacora`, `/guia`, `/login` y `/registro` en 200, `/api/export` sigue en 401. De las rutas nuevas, `/formulador` responde 200 **sin sesión** y eso es correcto pero conviene decir por qué: la página es `"use client"` y su cuerpo no trae datos (cero apariciones de `optimada`, `kcal` o `gramos` en los 71 KB; lo único propio son las etiquetas `author`/`creator`), mientras que su fuente de datos sí está cerrada —`POST` y `GET /api/formulador/dieta` devuelven 401 `{"error":"No autenticado"}`—, igual que `/configuracion/maestro-alimentos` y `/api/superadmin/maestro-alimentos`.

**No verificado en producción:** ninguna pantalla autenticada se recorrió (no se hizo login como curador ni se calculó una ración real desde la interfaz), y las rutas de granja que leen el maestro no se ejercitaron con datos. Eso queda pendiente de una pasada con sesión.

Disco tras compilar: **4.6 G libres (98 % usado)** —bajó de 9.6 G por la imagen nueva y la caché de compilación. Se podó el 27-dic tras publicar: borradas `biocorral-app:bb595f7`, `biocorral-app:4d68ec7`, `biocorral-app:4c0f23f`, `negocio-gallinero_app:latest` y `alpine:latest` (ninguna con contenedor encima ni referencia en el compose activo; el único vínculo era los dos compose de archivo `negocio-compose.validacion.yml` y `negocio-compose.pre-consolidacion.yml`, sin contenedores de esos proyectos). `docker image prune -f` no encontró dangling. Como el almacén es containerd (`io.containerd.snapshotter.v1`), lo que de verdad liberó espacio fue el GC: `ctr -n moby content prune references` y la poda de los 436 blobs fantasma de `moby_history`. Resultado medido: **7.3 G → 17 G libres (97 % → 92 %)**, los 41 contenedores siguen `Up` con su ventana de uptime intacta, ninguno quedó en `exited`/`created`, y `biocorral`, `espaciosplus.com` e `iwage.co` responden 200. Consecuencia para la reversión: las tres imágenes de `biocorral-app` que se citaban como cortes de retroceso ya no existen en esta máquina; la única imagen de la app es `64f6223`. Eso no estrecha el retroceso real, porque el párrafo de arriba ya estableció que la reversión sólo de imagen no es suficiente desde que 0061 eliminó `formulation_status`.

### Despliegue del 2026-12-28: `biocorral-app:1a5f825`

Reemplazó a `biocorral-app:a194865`. El delta son los trece commits de la calculadora «lo que tengo» —despensa y estacionalidad en las dos pantallas, capa de sugerencias y «ver opciones», picker del maestro con alias regionales, dinero de rebaño y precarga de bodega en el formulador— más dos correcciones que solo aparecieron al desplegar (abajo). Sin cambios bajo `drizzle/`, `db/`, `src/db/` ni `package.json`, así que **no corrió migración ni hubo cambio de esquema** y no hizo falta respaldo de PostgreSQL.

Fueron tres builds y dos correcciones en el camino, y se dicen completas porque son la lección del corte:

1. El build de `b25b5f0` falló con 6 «Module not found» (`dns`/`fs`/`net`/`tls`): `FormuladorRacionClient.tsx` importaba con valor `PALABRA_NUTRIENTE` desde `diet-calculator.ts`, que toca la BD, y Turbopack metía `pg` entero en el bundle del navegador. `42fccc9` muda el mapa de palabras junto a su tipo `MetricaNutriente` en `nutrition-validator.ts` (ya cliente-seguro) y deja el resto como `import type`, que se borra al compilar; el contrato de fuente de `tests/lo-que-tengo-ui.test.ts` bloquea la regresión en las dos pantallas.
2. El build de `42fccc9` sí se publicó, y la verificación posterior encontró `{"error":"No autenticado"}` en `/api/public/alimentos`: la ruta nueva no estaba en `PUBLIC_EXACT` del proxy, que protege `/api/*` completo y solo abre las exactas listadas. El contrato de la ruta llama al handler directo y nunca veía el proxy. `1a5f825` agrega la ruta a la lista y `tests/public-alimentos.test.ts` ahora exige las dos rutas públicas del picker presentes en el proxy.
3. El build de `1a5f825` es el corte publicado y verificado.

```sh
docker build --build-arg BUILD_REVISION=1a5f825 -t biocorral-app:1a5f825 /tmp/build-1a5f825
docker compose --env-file /home/ubuntu/negocio/secrets/biocorral-compose/compose.env -f deploy/biocorral.production.yml up -d --wait
```

Verificación medida en producción, no esperada: `/api/health` responde `{"ok":true}`; `printenv NEXT_PUBLIC_IWAGRANJA_BUILD_REVISION` dentro del contenedor da `1a5f825`; `GET /api/public/alimentos?especie=gallina&q=maiz` devuelve las filas del maestro con alias regionales y sus sellos (`IG-032` FVH de maíz `pendiente`, `IG-015` y `IG-016` maíces); `GET /api/public/racion?especie=gallina&etapa=gallina_postura&precio=2800&disponibles=IG-013,IG-045&opciones=1` devuelve `estado: infeasible` con su motivo, `noEntraron` nombrando la fila que el optimador dejó fuera, 3 sugerencias (`IG-011`, `IG-010`, `IG-028`) y 1 variante (`sin_restriccion`), con el paywall intacto —ningún nombre de columna nutricional en el cuerpo—. El primer ciclo del programador corrió entero y sin fallos: `suscripciones-vencidas` (vencidas=0, pendientes=0), `feed-program-catchup` (granjas=2, fallos=0), `farm-lifecycle-purge` (dry_run, processed=0) e `integration-feed-retention` (dry-run, farmsProcessed=2, rowsWouldPrune=0). Cero líneas de error en los logs de la app.

**No verificado en producción:** ninguna pantalla autenticada se recorrió (no hay sesión de curador en la máquina): el `/formulador` con bodegas reales, el picker dentro de la cuenta y el «Agregar y recalcular» no se ejercitaron. La ruta del formulador autenticado (`/api/formulador/dieta`) quedó probada solo por la suite.

Reversión: `biocorral-app:a194865` sigue en el almacén y, como este delta no cambió esquema, revertir solo la imagen basta (apuntar `BIOCORRAL_IMAGE` y `up -d --no-deps --wait app` según el párrafo de arriba). `biocorral-app:42fccc9` es un corte intermedio con el picker público rojo (401) y no sirve como retroceso.

Disco tras publicar: **11 G libres (95 % usado)**. Quedan las imágenes `1a5f825`, `42fccc9`, `a194865` y `64f6223`; no se podó nada sin autorización.

Nota para quien reconstruya la historia: el despliegue de `a194865` (el corte que corrió hasta hoy) no tiene registro en este archivo.

### Despliegue del 2026-12-29: `biocorral-app:63d050d`

Reemplazó a `biocorral-app:1a5f825` después de nueve commits (tope por especie y aminoácidos del maestro, la pantalla reducida a mezcla/gramos/costo, caída del espejo curado en TypeScript y la unificación nutricional). Esquema: `0072`, `0073` y `0074` ya estaban aplicados y registrados a las 18:47, con `drizzle/0074` borrando `feed_master_edits` y `feed_master_notices` —precedido por `~/negocio/backups/el_gallinero_pre_unificacion_20261229T172924Z.dump`, que contiene los datos de ambas tablas; tomado después el `post0074_20261229T190629Z.dump`, 95 tablas con datos—. **Mientras corrió `1a5f825` sobre ese esquema, cada `PATCH` del maestro falló**: la inserción de auditoría vive dentro de la misma transacción, reproducido con el rol de la app como `42P01 relation "feed_master_edits" does not exist`; el log no lo registró porque no hubo tráfico de curador en esas tres horas. Verificado en vivo, no en suite: `/api/health` en `{"ok":true}`, `printenv NEXT_PUBLIC_IWAGRANJA_BUILD_REVISION` = `63d050d`, `RestartCount=0`, y `/recursos/herramientas/calculadora-de-raciones` calculando en Pre-postura 95 g por gallina con 86 g secos, $266/día a $2.800 el kilo y 15 filas que cierran en 100 %, con la soya y el salvado agregados a mano entrando a la mezcla con gramos propios. Retroceso: **solo cambiar la imagen no basta** —ningún corte anterior a `63d050d` sobrevive al `DROP` de `0074`—; se requiere restaurar el respaldo. Disco tras compilar: **4,7 G libres (98 % usado)**.

### Despliegue del 2026-12-29 (noche): `0075` — el maestro pasa de 65 a 84 alimentos formulables

Migración **solo de datos**: `drizzle/0075_completar_maestro_para_entrar.sql` no toca esquema, así que la imagen en producción sigue siendo `biocorral-app:63d050d` y desplegar fue aplicarla con `npx tsx src/db/migrate-prod.ts`. El motivo es la frase de la calculadora: «De 126 alimentos del maestro, 65 pueden entrar a la mezcla». La puerta exige `%MS`, proteína, energía y calcio no nulos (`src/lib/feeding/diet-calculator.ts:402-418`) y a 44 filas les faltaba al menos una; 19 eran rescatables con fuente publicable. `0075` son 22 sentencias: 19 rellenan las cuatro columnas duras con TCAC ICBF 2015, nodos de Feedipedia, feedtables, Khatun 2021 (TMEn), Matin 2021 (digestibilidad ileal), Diarra MJAS 19(2), Hossain 2016 (OJAFR 6(2):30-37, AMEn medido en gallos) y FoodData Central; donde no había ME aviar publicada se calculó con la ecuación de Wiseman 1987 (`3951 + 54,4·grasa − 88,7·fibra − 40,8·cenizas`) sobre las celdas de la propia ficha y se etiquetó `proxy`, lo cual baja `evidence_quality` a `PROXY` como pide el contrato de procedencia. Las otras tres (IG-009, IG-012, IG-095) no añaden datos: reparan cláusulas que decían «no publica» sobre valores que la columna ya tenía. Cada cláusula nueva conserva el rechazo anterior detrás de «antes: », y cada `UPDATE` va custodiado por `and field_verdict = <veredicto leído>` más `coalesce`, de modo que re-ejecutarla no mueve nada — la segunda corrida reportó «Aplicadas: 1» con cero filas alteradas—.

**Defecto propio y reversión limpia:** la primera aplicación dejó paréntesis desbalanceados en 20 de los 22 veredictos porque el generador añadía `; antes: …)` a textos que ya cerraban con `)`. No se parcheó encima: se devolvieron las 22 filas columna por columna al estado previo (`backups/db/el_gallinero_feed_master_items_pre_0075_20261229T204814Z.dump`, 103 309 B), verificado «diferencias 0», se corrigió el balanceo y se re-aplicó. También salió IG-111, que citaba la raíz de Feedipedia con valores —prohibido— y ahora apunta a su nodo.

Verificado **en vivo, no en laboratorio** (la suite ni arranca con `DATABASE_URL` de producción y montar una BD espeja era el gasto que se pidió evitar): invariantes comprobados directamente sobre las 22 filas —«filas 22 | problemas 0»: cláusulas `Uso`, `P total` y `P disp` intactas, las once presentes, la kcal citada coincide con la columna, todo `EM: proxy` con `PROXY`, paréntesis balanceados—; 0 filas con raíz citada y valores, y siguen 14 filas raíz sin valores como exige `tests/feed-composition-provenance.test.ts`. `/api/health` en `{"ok":true}` y `/recursos/herramientas/calculadora-de-raciones` lee **«De 126 alimentos del maestro, 84 pueden entrar a la mezcla»**: +19 exactos. `db/seed/feed-master-canonical.sql` regenerado desde producción con `scripts/generate-reference-catalog-dumps.ts --tables=feed_master_items` (126 filas). Retroceso: restaurar el dump, no hace falta cambiar imagen.

Quedan fuera **25 filas**, y se dice sin adorno: forrajes y subproductos sin energía aviar ni análisis publicable (IG-030, IG-032, IG-071, IG-075–IG-081, IG-084, IG-085, IG-088–IG-094, IG-096, IG-103–IG-105, IG-108, IG-118) más IG-087, que es `NO USAR`. Se había anotado como candidato IG-086 con «AME 2323 kcal/kg MS medido en gallos, Kavitha 2005»: la cita no se pudo verificar en ninguna fuente accesible, así que no se usó; IG-086 entró en `0076` por el mismo proxy de FoodData Central que el resto de la tanda.


### Despliegue del 2026-12-29 (madrugada): `0076` — el maestro pasa de 84 a 104 alimentos formulables

Migración solo de datos `drizzle/0076_maestro_desde_fooddata_central.sql`, registrada en `src/db/migrate-prod.ts` como `FEED_MASTER_HORTALIZAS_FDC_MIGRATION_FILE`; no toca imagen ni código de la app. Veintiuna filas hortofrutícolas que seguían fuera por no tener `%MS`, proteína, energía y calcio —ninguna tabla forrajera las cubre— se completaron con fichas de **USDA FoodData Central (SR Legacy)**, la misma fuente con la que `0075` ancló el calcio del tomate: agua, proteína, grasa, fibra, cenizas y calcio leídos de la ficha y convertidos a base seca (`Ca %MS = mg/100 g ÷ 10 ÷ %MS`). No se inventó ningún valor. La única energía que publican esas fichas es la de tabla de composición humana, que la regla A-9 prohíbe como ancla, así que `energy_kcal_kg_dm` se derivó con la ecuación aviar de Wiseman 1987 sobre las celdas de grasa, fibra y cenizas de la propia ficha; eso obliga a `EM: proxy` y por tanto a `evidence_quality = 'PROXY'`, y el veredicto declara el sesgo: FoodData Central publica *fibra total dietary* y no fibra cruda de Weende, el término de fibra sobrepenaliza y el número queda como piso conservador (el LP sobre-suple concentrado en vez de prometer energía de más). Las 21 cláusulas conservan el rechazo anterior detrás de `antes: `, y once filas que citaban la raíz de Feedipedia mientras cargaban valores —prohibido por el contrato de procedencia— ahora apuntan a la ficha concreta. Cada sentencia va atada con `and field_verdict = <veredicto leído>`, de modo que la re-ejecución no cambia nada; la segunda pasada del runner reportó «Aplicadas: 1, Omitidas 81».

Aplicación con doble red de seguridad: primero un `BEGIN … ROLLBACK` que dio 21 `UPDATE 1`, las cuatro columnas duras completas en las 21 filas y 0 filas citando raíz; después la aplicación real **dentro de una transacción cuyo bloque de verificación aborta** si alguna cláusula falta, si los paréntesis no balancean o si la kcal citada difiere de la columna —`NOTICE: 0076: 21 filas verificadas, 0 problemas` y `COMMIT`. Falla propia y se dice: las dos primeras tentativas abortaron por errores de sintaxis míos en ese bloque (`%%` en lugar de `%` en los `raise` y un `FOREACH … ARRAY` mal escrito); como el bloque estaba dentro del mismo `BEGIN`, la base quedó intacta ambas veces y no hubo que revertir datos. Las dos abortadas fueron antes del `COMMIT`, por lo que no dejan rastro que corregir.

Verificado en vivo: `/api/health` en `{"ok":true}` y `/api/public/racion?especie=gallina` devuelve `filasConsideradas: 104` en las cuatro etapas (`gallina_cria`, `gallina_levante`, `gallina_prepostura`, `gallina_postura`), antes 84. La cuenta no es 105 porque IG-078 (col) tiene `target_species_json = ["pollo"]` y la vetoa para gallina: no es un fallo de llenado, es la regla de especie; entra en la mezcla de pollo. `db/seed/feed-master-canonical.sql` regenerado desde producción (126 filas, 21 líneas cambiadas — exactas las de la tanda). Retroceso: `backups/db/el_gallinero_feed_master_items_pre_0076_20261229T211105Z.dump` (108 938 B), sin cambio de imagen.

Siguen fuera **cinco filas**, cada una con su motivo escrito en el veredicto: IG-032 (FVH de maíz) e IG-071 (pasto elefante tierno), porque su composición depende de la madurez y las únicas cifras de energía disponibles son de rumiantes, prohibidas por A-9; IG-108 (restos alimentarios), receta variable sin análisis; IG-118 (premezcla vitamínico-mineral), producto genérico de fabricante; IG-087, `row_role = condicion` y `NO USAR`, que no se ofrece de comer. Menor diferido y conocido: la cláusula `Uso` de varias filas dice «la fila no tiene materia seca curada» aunque ahora sí la tenga; es un texto plantilla que ya venían arrastrando 17 filas publicadas (entre ellas IG-090) y reescribirlo solo en estas 21 abriría divergencia sin cambiar la mezcla.


### Despliegue del 2026-12-30: `biocorral-app:5f11999` + `0080` — una sola tabla de alimentos

Reemplazó a `biocorral-app:63d050d`. El delta de imagen son los cuatro commits que quedaron después del corte anterior: `48f2155` y `283fb36` (FVH de maíz/pasto y TMEn de restos alimentarios en el maestro, ya aplicados como datos los días 29 y 30), `7e25f17` (bore y taro secos dejan de contar como alimento de finca) y `5f11999`, que es el corte de esta línea: las rutas dejan de escribir las copias del saco, la despensa las lee del maestro y `drizzle/0080` borra las cuatro columnas copia. Su alcance, las mediciones de las 37 filas y lo que **no** toca están escritos en el encabezado de `drizzle/0080_una_sola_tabla_de_alimentos.sql`; aquí va solo lo que se hizo en la máquina.

**El orden fue imagen y después migración, y no es negociable en este caso.** El código nuevo inserta sacos omitiendo `catalog_group`, `nutrition_profile` y `max_inclusion_pct` (hibles o con default) y `regional_names`, así que corre bien contra el esquema viejo; al revés, la imagen vieja sí falla, porque Drizzle manda listas explícitas de columnas y un `INSERT`/`SELECT` que nombre una columna ya borrada devuelve `42703`. Cambiar de orden habría roto la despensa durante el rato que tarda el `up -d --wait`. Un solo build, desde árbol limpio del commit (`git worktree add --detach /tmp/build-5f11999 5f11999`), y `BIOCORRAL_IMAGE` respaldado en `compose.env.pre-5f11999.bak` antes de editarlo.

Respaldo tomado antes de tocar esquema: `data/backups/prev_gallinero_0080_20261230.dump` (3 343 463 B). La migración corrió con el rol `admin` de `127.0.0.1:5432` sobre `el_gallinero`, desde el árbol limpio con su copia de `.env.local` (`runPendingMigrations` lee `DATABASE_URL`, y el env del servicio `app` solo define `TENANT`/`CONTROL`/`IDENTITY`, cuyo rol no tiene DDL sobre tablas de `admin`). Resultado: `Aplicadas: 1, Omitidas (sin cambios): 85`. Borrados después el worktree y **la copia del `.env.local` que había quedado en `/tmp`**.

Estado medido en la base viva después del `up -d --wait`: 37 filas intactas en `feed_inventory`, las cuatro columnas copia fuera (`catalog_group`, `regional_names`, `nutrition_profile`, `max_inclusion_pct`), `category`/`feed_type`/`allowed_species` presentes y ya sin `NOT NULL` —un `NULL` significa «lo define la ficha»—, y conservadas `sanitary_status` y `profile_source`, que son de la finca y no de la clase.

Verificado en vivo: `compose --wait` dejó los cuatro contenedores `Healthy`; `printenv NEXT_PUBLIC_IWAGRANJA_BUILD_REVISION` = `5f11999`; `RestartCount=0` en app y scheduler; `/api/health` en `{"ok":true}`; `/`, `/recursos/herramientas/calculadora-de-raciones`, `/planes` y `/login` en 200; `/api/public/alimentos?especie=cuy` sirviendo sus filas; `/api/public/racion` en `optimada` para gallina postura y pollo finalización, con `filasDelMaestro: 126` y 101–105 filas considerables; cero líneas de error en los logs de la app desde el arranque.

**Lo que no se pudo comparar, y por qué se dice.** Se tenían tres resultados guardados de la calculadora para exigir paridad numérica, y dos no coincidieron con lo que responde producción hoy. No es una regresión de `0080`: `0080` no escribe `feed_master_items` ni toca el programador lineal. Al medirlos, uno difiere porque la reconstrucción del query perdió el parámetro `fresco` (el caso lo fijaba en 15 %; sin él manda 20 % el catálogo de la etapa, y de ahí salen los 141 g frente a 147 g y las 21 filas frente a 18), y el otro porque la mezcla cambió de ingredientes por datos del maestro —`Arroz partido` 10,7 % salió y entró `Sorgo en grano`—, es decir por las tandas de curación, que son cambio legítimo de dato y no de esta migración. Los tres casos se volvieron a capturar contra producción ya desplegada y esos son la línea base para el rediseño de la interfaz: la promesa comprobable de un cambio de diseño es que **el mismo query devuelve lo mismo**, no que la cifra no se mueva cuando se cura el maestro.

**No verificado:** ninguna pantalla autenticada se recorrió (no hay sesión de curador en la máquina), así que la despensa `/inventarios/alimentacion`, `/almacen` y sobre todo el `POST` de un saco nuevo no se ejercitaron con datos reales contra el esquema sin copias. Eso queda pendiente de una pasada con sesión; el insert nuevo es lo único que podría fallar ahí.

Retroceso: **cambiar la imagen no basta** —`63d050d` espera columnas que el esquema ya no tiene—; la reversión es restaurar `prev_gallinero_0080_20261230.dump`. Disco tras publicar y podar las cuatro imágenes reemplazadas (`64f6223`, `a194865`, `42fccc9`, `1a5f825`): **2,0 G → 6,5 G libres (97 %)**. Se conservó `63d050d` mientras se confirma la release.


## Inicialización limpia en una instancia nueva

Para levantar cualquier instancia nueva (local, VPS o Docker) desde una base de datos PostgreSQL vacía, usa un único comando idempotente:

```bash
ADMIN_USERNAME='admin' ADMIN_PASSWORD='elige-una-clave-segura-de-12-caracteres' npm run db:bootstrap
```

`npm run db:bootstrap` (`src/db/bootstrap.ts`) ejecuta automáticamente:

1. **Migraciones unificadas (`npm run db:migrate` / `src/db/migrate-prod.ts`):**
   - `drizzle/0000_baseline.sql`: todas las tablas, enums, llaves foráneas e índices definidos en `src/db/schema.ts`.
   - `drizzle/0001_roles_constraints_and_rls.sql`: rol PostgreSQL `gallinero_tenant_role`, restricciones `CHECK`, índices parciales (tokens activos, factores de gallinaza y registro diario único) y políticas estrictas RLS multi-tenant (`tenant_isolation_policy`) más catálogo compartido.
   - Registro en `schema_migrations` para no re-aplicar archivos ya ejecutados.
2. **Semilla base obligatoria (`npm run db:seed-config` / `src/db/seed-config.ts`):**
   - Granja base (`DEFAULT_FARM_ID`) y suscripción activa inicial (`farm_subscriptions`).
   - Configuración global por defecto (`app_settings`), catálogos maestros multi-especie (`catalogos`), parámetros por especie, estándares de peso (`breed_weight_standards`), planes de vacunación (`vaccination_templates`), factores de compostaje (`manure_factors`) y alimentos/planes iniciales de alimentación mixta.
3. **Administrador inicial opcional:**
   - Si `ADMIN_USERNAME` y `ADMIN_PASSWORD` (mínimo 12 caracteres) están configurados y la tabla `users` está vacía, crea el primer usuario `admin`. Si ya existen usuarios, omite este paso sin error.

## Actualización de una instancia existente

1. Haz una copia de seguridad de PostgreSQL antes de desplegar cambios de esquema.
2. En una base existente, ejecuta únicamente `npm run db:migrate`. No ejecutes `db:bootstrap` ni `db:seed-config` como parte de un despliegue normal: pueden incorporar valores iniciales a una granja que ya tiene configuración propia.
   - Si la base provenía de `drizzle-kit push` o de migraciones previas (`farms`, `users`, `catalogos`, `export_tokens` y `external_data_snapshots` ya existen sin `schema_migrations`), el runner adopta `drizzle/0000_baseline.sql` sin recrear tablas y luego aplica las migraciones pendientes.
3. En contenedores Docker, deja `AUTO_MIGRATE_ON_BOOT=false` en producción y ejecuta explícitamente:
   ```bash
   docker compose --profile migrate run --rm migrate
   ```
   El servicio `migrate` ejecuta solo `db:migrate`. Al arrancar, la aplicación no migra ni siembra datos.
   - Ojo con el alcance: ese servicio está definido en `docker-compose.yml` (el stack auto-hospedado con su
     propia base `app_db`), **no** en `deploy/biocorral.production.yml`, que tampoco declara perfiles. En el
     proyecto `biocorral` de producción la migración se corre contra la base viva desde un árbol limpio del
     commit desplegado (`git worktree add --detach /tmp/migrate <sha>`, copiar ahí `.env.local` y
     `npm run db:migrate`), porque `runPendingMigrations` lee `DATABASE_URL` (`src/db/migrate-prod.ts:187`)
     y el env del servicio `app` solo define `TENANT_DATABASE_URL` / `CONTROL_DATABASE_URL` / `IDENTITY_DATABASE_URL`.
     Pasar `DATABASE_URL="$TENANT_DATABASE_URL"` dentro del contenedor no sustituye este paso: el rol tenant
     no tiene DDL sobre tablas de `admin`. Medido y aplicado así el 2026-12-23 con `4d68ec7`.

Usa `npm run db:bootstrap` solo para crear una instancia nueva o cuando hayas aprobado por separado la incorporación de configuración inicial. El parámetro `AUTO_MIGRATE_ON_BOOT=true` activa ese flujo completo y no debe usarse para desplegar sobre una granja personalizada.

## Orden estricto de despliegue (catálogos DB-only)

El runtime de ICA/normativa/DIVIPOLA lee exclusivamente de la BD (sin fallback
a constantes). En instalaciones frescas el orden es obligatorio:

1. Migraciones (`runPendingMigrations` / flujo de deploy existente).
2. Seed de referencia: `npm run db:seed-reference-catalogs` (aplica
   `db/seed/*.sql`, idempotente; incluye el maestro global de alimentos
   `feed-master-canonical.sql` — 126 ingredientes IG-001…IG-126) y seed del
   maestro financiero si aplica
   (`POST /api/superadmin/conceptos-maestros/seed` o
   `CONTROL_DATABASE_URL=<url> npx tsx scripts/seed-finance-masters.ts`).
   Prerrequisito del paso: `npm run db:seed`, `db:seed-config` y `db:bootstrap`
   ya siembran el maestro financiero por su cuenta cuando está vacío (vía
   `runCoreSeed` → `ensureFinanceMasterSeeded`, dump
   `db/seed/finance-master-canonical.sql`), así que no requieren este paso
   previo; sobre un maestro ya curado no tocan nada. Requieren, eso sí, el dump
   en el árbol de trabajo y `CONTROL_DATABASE_URL` (el maestro son filas
   `farm_id NULL` que solo escribe el rol de control).
3. Propagar la curación a las granjas (solo cuando haya cambios en
   `reference_settings`):
   `docker compose --env-file /home/ubuntu/negocio/secrets/biocorral-compose/compose.env -f deploy/biocorral.production.yml run --rm app npm run db:apply-reference`
   para ver el plan, y la misma línea con `-- --apply` para escribir. En una
   instalación fresca este paso no tiene nada que hacer: `db:migrate` ya siembra
   las primeras 216 claves (migración 0056) y aún no hay `previous_value`. La
   curación se hace UPDATEando `reference_settings` (el trigger
   `reference_settings_track_previous` guarda el valor viejo en `previous_value`)
   y regenerando el dump con `scripts/generate-reference-catalog-dumps.ts`, que
   reescribe `db/seed/reference-settings-canonical.sql` desde la BD curada
   (`previous_value` queda fuera por ser contabilidad de runtime). Tras
   regenerar el dump hay que reflejar los mismos valores nuevos en el bloque
   `INSERT` de `drizzle/0056_reference_settings.sql`: el guard de paridad
   (`tests/reference-catalog-dumps.test.ts`) compara dump y migración tupla por
   tupla, así que omitir ese paso deja el repo rojo. Es seguro editarlo —la
   siembra es `ON CONFLICT (key) DO NOTHING`— y mantiene la siembra inicial de
   una instalación fresca coincidente con la referencia curada.
4. App live.

Sin el paso 2, los catálogos responden `source: "database_empty"` (vacío
explícito, no datos stale). Para regenerar dumps tras curaduría en BD:
`DATABASE_URL=<url> npx tsx scripts/generate-reference-catalog-dumps.ts` y
commitear el resultado.

### Seed de referencia in-container (producción)

El paso 2 también puede ejecutarse dentro del contenedor de la app, sin
clonar el repo ni exponer credenciales en el host: la imagen runner incluye
`db/seed/` (los dumps canónicos, copiado explícito en el `Dockerfile`) y
`tsx` como dependencia de producción. El env del servicio `app` define
`CONTROL_DATABASE_URL` con el host `sostenibilidad_db`, que resuelve por DNS
dentro de la red del proyecto:

```sh
docker compose --env-file /home/ubuntu/negocio/secrets/biocorral-compose/compose.env \
  -f deploy/biocorral.production.yml run --rm app npm run db:seed-reference-catalogs
```

Esta vía requiere una imagen construida desde la inclusión de `db/seed` en el
runner (a3bc030) en adelante; sobre imágenes anteriores —p. ej. los objetivos
de reversión— corresponde usar la vía en el host documentada más abajo en
esta misma sección.

El seeder es idempotente (`ON CONFLICT DO NOTHING`): siembra solo lo que falta
e imprime una línea por catálogo (`ica_vademecum`, `normative_catalog`,
`divipola`, `feed_master`) con `seeded` y el conteo de filas insertadas. La vía
histórica en el host sigue siendo válida para desarrollo y reparación puntual:
`CONTROL_DATABASE_URL=<url> npx tsx scripts/seed-reference-catalogs.ts`.

### Propagar la curación de la referencia (`db:apply-reference`)

`scripts/apply-reference-to-farms.ts` (`npm run db:apply-reference`) lleva los cambios de
`reference_settings` a `app_settings` de las granjas que siguen la referencia. La tabla se lee
con el pool de control: el rol tenant tiene `SELECT` y su `INSERT`/`UPDATE`/`DELETE` está
revocado en `drizzle/0056_reference_settings.sql` (el `GRANT SELECT` no bastaba: los permisos por
defecto de `drizzle/0001:169` ya le habían dado `ALL` al crearse la tabla), así que la curación escribe
solo con el rol de control. `app_settings` se lee y escribe
dentro de `runWithFarmContext`, porque el rol de control no tiene una política amplia sobre esa
tabla. Candidata es toda clave con `previous_value` distinto de `value`: si el valor de la granja
coincide con `previous_value` se actualiza, si la fila nunca existió se crea, y si la granja
desvió el valor a mano no se toca.

**Invariante general de las tablas de referencia global.** El mismo hueco de `0056` no era aislado:
`drizzle/0001:169` (`ALTER DEFAULT PRIVILEGES ... GRANT ALL PRIVILEGES ON TABLES`) concede escritura
al rol tenant a *toda* tabla creada después. De las 95 tablas del esquema, 83 tienen `farm_id` y están
cubiertas por RLS con `FORCE ROW SECURITY`; las 12 globales no tienen filtro que las proteja, así que
la única barrera real es el catálogo de permisos. Hoy el inventario medido es: diez tablas de lectura
tenant / escritura control, `farms` (la escribe el alta de granja y sí tiene RLS) y `schema_migrations`
(sin acceso para ninguno de los dos roles; la toca el dueño de la BD). Se cerraron en tres pasos —
`0056` (`reference_settings`), `drizzle/0057_reference_catalogs_write_lock.sql` (`ica_vademecum_items`,
`epidemiological_alerts`, `normative_catalog_items`, `divipola_municipalities`, `feed_master_items`,
`school_modules`, `school_microlessons`) y `drizzle/0058_weight_vaccine_reference_write_lock.sql`
(`breed_weight_standards`, `vaccination_templates`). Las dos últimas eran las únicas globales que
editaba una granja desde la UI; se optó por curación central en lugar de granja-escoparlas, porque la
curva de peso es justo el umbral contra el que se calculan las alertas de desviación (bajarla silencia
la propia alarma) y la biblioteca de vacunación es compartida. Las rutas de escritura
(`/api/configuracion/estandares-peso`, `/api/configuracion/vacunas` y sus dos `seed`) quedaron tras
`requirePlatformCurator()` y escriben por `controlDb`; `PesosTab`/`VacunasTab` siguen leyendo por el
pool tenant y muestran la tabla de solo lectura a una granja. `offlineMirror.ts` no se toca: su lista
es de espejado por `GET`, no de reenvío de escrituras, y esas lecturas siguen abiertas. En 0058 el
`GRANT` a `gallinero_control_role` va *antes* del `REVOKE` al tenant: esas dos tablas no tenían ninguna
fila de ACL para el rol de control, y como el fixture de pruebas entra al pool de control como dueño
de la BD, ese error solo aparecería en producción. El inventario y la sonda funcional los sostienen
`tests/reference-catalog-privileges.test.ts` y `tests/reference-curator-rbac.test.ts`.

- El maestro CAPEX/OPEX no tiene copia en código: se borraron `finance-master-map.ts` y las dos hojas `standard-*-catalog-data.ts`; la única fuente es `db/seed/finance-master-canonical.sql` vía `seedFinanceMasters` (`POST /api/superadmin/conceptos-maestros/seed`, que rechaza con 409 si el maestro ya tiene filas).
- `finance_concept_families.is_quick_capture` (0059) es la dueña de la lista de 1 toque, poblada solo en `farm_id IS NULL`; instalar sin sembrar el maestro deja esa lista vacía y la UI lo dice en vez de ofrecer familias inventadas.
- Los dos endpoints financieros entran al espejo offline; un dispositivo sin señal conserva catálogo y familias desde la caché por granja.
- El snapshot (`src/lib/finance/finance-catalog-snapshot.ts`) cachea 60 s por `farmId:includeInactive`: tras curar el maestro global en producción, la propagación tarda hasta un minuto por proceso (o se fuerza con una escritura/`invalidateFinanceCatalogCache`).

| Flag | Efecto real |
|---|---|
| sin flags | **Dry-run**: lee, imprime el plan (`propondria …`) y no escribe nada ni abre transacción. |
| `-- --apply` | Escribe. Es lo único que saca al script del dry-run. |
| `-- --farm <id>` | Acota a una granja. Si el id no existe en `farms`, aborta antes de tocar la BD. Si existe y no está `active`, avisa e intenta igual: el trigger `farm_lifecycle_write_guard` rechaza esas escrituras, así que la granja aparece como fallada en el resumen (en dry-run el plan se imprime igual). |
| `-- --family <prefijo>` | Filtro por **prefijo** de clave (`<familia>.`), no una lista cerrada: la migración 0056 siembra 21 familias (`alerts` … `valuation`) y cualquier prefijo adicional es válido. |
| `-- --key <clave>` | Repetible. Cura un solo parámetro legal (p. ej. el SMLMV) sin tocar el resto. |

- Cada granja se escribe en una transacción propia: un fallo no la deja a medias, no detiene el
  resto de la flota y se cuenta en `failed`. El proceso sale con código 1 si `failed > 0`, para
  que un cron o un operador vea que la flota quedó a medias. **No hay transacción entre granjas**:
  las granjas ya aplicadas conservan su escritura aunque una posterior falle.
- Los flags mal escritos (desconocidos, repetidos o sin valor) abortan antes de conectar la BD:
  un flag ignorado convertiría un alcance pedido en un barrido silencioso de todas las granjas.
- El resumen cierra con `dry-run`/`aplicado`, granjas recorridas, actualizaciones, filas nuevas,
  desviaciones respetadas y granjas falladas. Las desviaciones se linean como
  `respeta desvio <granja> <clave>: <valor> (referencia anterior <valor>)`.
- `confirmed_at` no se toca: limpiarlo dejaría a todas las granjas en estado *review* y los guards
  de `requireConfiguredNumbers` responderían 428 tras cada actualización legal.
- Tras el commit de cada granja se invalida la caché de settings de ESA granja. La llamada va dentro
  de `runWithFarmContext` y después del commit por dos razones: `invalidateSettingsCache()` borra
  solo la clave de `getCurrentFarmId()` (`src/lib/settings.ts`), así que fuera del contexto limpiaba
  la granja equivocada (`DEFAULT_FARM_ID`) y dejaba intacta la recién escrita; y antes del commit, una
  lectura concurrente recargaría el valor viejo —su snapshot todavía no ve los UPDATE— y lo volvería
  a cachear.
- Esa invalidación no llega al servidor web: la caché de settings vive **en el proceso** y dura
  **30 s** (`CACHE_TTL_MS` en `src/lib/settings.ts`). El script corre en el contenedor del cron, de
  modo que una petición ya en curso en el servidor puede seguir sirviendo el valor viejo hasta que
  venza la TTL o se reinicie el proceso.

**Estados del repositorio de referencia.**
`src/lib/configuration/reference-settings-repository.ts` no tiene fallback silencioso: si
`reference_settings` está vacía reporta `source: "database_empty"`, los parámetros marcados
`requiresReference` **desaparecen de la lista** que devuelve `getSettingsForApi` —el filtro es
`isVisibleSetting` en `src/lib/settings.ts`, que excluye la def entera en vez de dejarla sin su
columna de referencia— (sin error HTTP; `getMasterReferenceValues()`
devuelve entonces solo el vocabulario nutricional de código) y el vacío se cachea 60 s.
Arrancar un tenant con la tabla vacía sí se anuncia: `seedTenantMasterCatalog` registra el hueco en
`stderr` y siembra únicamente la nutrición, sin abortar el registro.
Recuperación: `npm run db:seed-reference-catalogs`, idempotente — siembra desde
`db/seed/reference-settings-canonical.sql` solo si la tabla está vacía y limpia la caché al terminar,
falle o no el dump. La siembra inicial de las 216 claves ya viaja dentro de `db:migrate`
(migración 0056).

## Variables de entorno

Todas las variables de entorno requeridas y opcionales están documentadas en [`.env.example`](../.env.example):

- **Obligatorias:** `DATABASE_BOOTSTRAP_URL` (respaldo/migración), `TENANT_DATABASE_URL` (datos de granjas), `CONTROL_DATABASE_URL` (identidad y ciclo de vida) e `IDENTITY_DATABASE_URL` (credenciales y sesiones). `DATABASE_URL` se conserva como alias de arranque para herramientas locales.
- **Arranque y admin inicial:** `AUTO_MIGRATE_ON_BOOT`, `PORT`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `ADMIN_NAME`.
- **Asistente Gina (opcional):** `ASSISTANT_AI_*`, `ASSISTANT_STT_*`, `ASSISTANT_VISION_*` (o `DEEPSEEK_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`) y `ASSISTANT_INTERNAL_BASE_URL`.
- **Correo, alertas y pagos (opcional):** `SMTP_*`, `NOTIFY_EMAIL`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `WOMPI_*`.
- **Canal Telegram bidireccional (opcional):** `TELEGRAM_WEBHOOK_SECRET` (secreto del webhook, header `X-Telegram-Bot-Api-Secret-Token`) y `APP_URL` (URL pública para el webhook y los deep-links). Sin ellos, el bot sigue enviando alertas salientes pero no recibe mensajes.
- **Cron del agente proactivo:** `CRON_SECRET` (compartido con el scheduler de fuentes externas) y `AGENT_PROACTIVE_HOUR_BOGOTA` (hora del briefing diario, por defecto 6).
- **IoT, analítica y datos legales (opcional):** `SENSOR_WEBHOOK_TOKEN`, `NEXT_PUBLIC_SWETRIX_*`, `LEGAL_*`.

> **Qué archivo carga cada entorno:** Next.js local suele usar `.env.local`. Docker Compose, si no recibe `--env-file`, carga `.env` junto a los archivos Compose; no carga `.env.local` automáticamente. El comando documentado de staging sí pasa `--env-file .env.staging`, así que staging toma ese archivo. `.env.example` es solo una plantilla. Mantén secretos separados por entorno y no copies los de staging a producción.

## Límites distribuidos y proxy confiable

Compose levanta Valkey en una red interna sin puertos publicados, con autenticación, AOF y política noeviction. La app devuelve 503 y bloquea la operación sensible si Valkey o su configuración no están disponibles. No hay fallback productivo a memoria.

Antes de iniciar Compose, configura en .env tres secretos independientes de al menos 32 bytes. Por ejemplo, genera cada uno con openssl rand -hex 32; conserva el resultado solo en el gestor de secretos del entorno. RATE_LIMIT_REDIS_PASSWORD admite únicamente caracteres hexadecimales o URL-safe (A-Z a-z 0-9 _ -). Compose no inicia sin esos valores.

El reverse proxy frontal debe eliminar cualquier X-IwaGranja-Proxy-Auth y X-IwaGranja-Client-IP recibida del cliente, y luego escribir sus propios valores: el primer header con TRUSTED_PROXY_SHARED_SECRET y el segundo con la IP cliente validada por el proxy. Estos nombres son el contrato técnico heredado y no deben renombrarse sin actualizar también el proxy y la app. Restringe el acceso de red a la app para que las solicitudes de navegador pasen por ese proxy. Nunca derives la IP confiable directamente de un X-Forwarded-For arbitrario. Las rutas con límite por IP responden 503 si falta la prueba del proxy.

Los límites vigentes son: registro 12/15 min por IP; recuperación 5 solicitudes y 8 restablecimientos por 15 min, cada uno por IP y por usuario; sugerencias de búsqueda 30/min por IP; matriz de precios 240/15 min por IP; cotizador 120/15 min por IP; contacto 10/15 min por IP; API de agente 60/min por token; Telegram 20/min por chat. El contador usa operación atómica y clave HMAC en Valkey. Una respuesta 429 incluye Retry-After.

Valkey conserva los buckets durante reinicios mediante su volumen AOF. Incluye el volumen en respaldos operativos; si se restaura o pierde, las ventanas activas vuelven a iniciar. Supervisa disponibilidad y espacio del volumen. noeviction hace que un almacenamiento lleno falle cerrado en vez de reiniciar los contadores por expulsión.

## Datos de demostración (solo desarrollo / staging)

No ejecutes `npm run db:seed` en producción. Es un seed de demostración destructivo (requiere `--allow-destructive` y `DEMO_ADMIN_PASSWORD` de al menos 12 caracteres) y está bloqueado cuando `NODE_ENV=production`.

## Staging local aislado con Docker Compose

El perfil de staging usa otro proyecto Compose, una base PostgreSQL y un volumen propios. La aplicación y PostgreSQL solo escuchan en `127.0.0.1` (puertos `3100` y `55432` por defecto), así que no quedan expuestos a la red pública.

1. Crea `.env.staging` a partir de `.env.example` y completa credenciales exclusivas para staging. Genera valores aleatorios para `POSTGRES_PASSWORD` y `CRON_SECRET`; configura también `POSTGRES_USER=iwa_staging`, `POSTGRES_DB=iwagranja_staging`, `ADMIN_USERNAME` y `ADMIN_PASSWORD` únicos para ese entorno. No reutilices credenciales de producción.
2. Valida y activa el entorno:

   ```bash
   docker compose --env-file .env.staging -p iwagranja-staging -f docker-compose.yml -f docker-compose.staging.yml config --quiet
   docker compose --env-file .env.staging -p iwagranja-staging -f docker-compose.yml -f docker-compose.staging.yml up -d --build
   ```

3. Confirma `/api/health` en `http://127.0.0.1:3100/api/health`, revisa los logs de `app` y `external-sources-scheduler`, e inicia sesión con el administrador de staging definido en el archivo local.
4. Para detener o reiniciar staging, conserva el nombre del proyecto `iwagranja-staging`. `down` mantiene el volumen de datos; agrega `-v` solo si deliberadamente quieres borrar la base de staging.

La red bridge de staging debe permanecer con `internal: false` para permitir las consultas externas. Esto no reemplaza las reglas del firewall o del proveedor de nube. Camino A requiere TCP saliente a `appweb.dane.gov.co:9001` y `visualizador.ideam.gov.co:443`; Camino B requiere `www.dane.gov.co:443` para anexos SIPSA y `bart.ideam.gov.co:443` para el CSV de alertas. En la instancia revisada, el anexo SIPSA Excel respondió HTTP 200 desde el contenedor en `www.dane.gov.co:443`. El código del conector IDEAM apunta al archivo directo `https://bart.ideam.gov.co/ospa/DatosAbiertos/Alertas_Hidrologicas/alertas_hidrologicas.csv`; la sincronización automática queda registrada por el sincronizador cuando el contenedor alcanza esa URL.

El scheduler requiere `CRON_SECRET`. El sincronizador usa `external.sync_enabled` de la base de staging; si una fuente falla, conserva el último dato válido y reintenta en el siguiente intervalo sin repetir el ciclo completo. Los valores externos se guardan como observaciones y no reemplazan automáticamente los datos maestros.

## API de herramientas del agente y servidor MCP

La instancia expone dos puertas para agentes externos (Claude, orquestadores, n8n, clientes MCP), ambas autenticadas con tokens de integración creados en **Exportar → Conectores**:

- `GET/POST /api/v1/agent/tools[/{name}]` — manifiesto y ejecución de herramientas (scopes `agent:read` / `agent:write`).
- `POST /api/mcp` — servidor MCP (Streamable HTTP, JSON-RPC 2.0: `initialize`, `tools/list`, `tools/call`) sobre el mismo ejecutor.

Consideraciones operativas:

1. **Tokens de escritura acotados:** un token con `agent:write` exige fecha de expiración obligatoria de máximo 90 días (validado en servidor). Los conectores ERP legacy siguen siendo de solo lectura por defecto.
2. **Confirmación humana intacta:** las escrituras sensibles (ventas, gastos, cierres, pagos, etc.) devuelven `202` con `actionId` y solo se ejecutan tras `POST /api/asistente/acciones/{id}/confirmar` con el mismo token o desde la app. El piso duro no es configurable ni por MCP.
3. **Rate limit y auditoría:** 60 solicitudes/minuto por token, distribuido mediante Valkey. Toda acción queda en `ai_actions` con `origin: external_agent` y `token_id`.
4. **Sin configuración extra:** no requiere variables de entorno nuevas; usa la misma base de datos y el mismo puerto de la app. Las rutas se auto-autentican (no necesitan sesión de navegador).
5. **Preparar el token:** en **Exportar → Conectores**, crea un token con `agent:read` para consultas. Añade `agent:write` solo si necesitas que el agente proponga registros; esas acciones sensibles siguen requiriendo confirmación y el token vence en máximo 90 días.
6. **Claude (servidor remoto):** en `Customize → Connectors`, selecciona `Add custom connector`, agrega la URL `https://biocorral.iwage.co/api/mcp` y continúa. Como el servidor usa un token fijo y no OAuth, elige `No sign in`; en `Request headers`, añade `Authorization` con el valor `Bearer <TOKEN>`. Después conecta el conector y habilítalo en la conversación desde `+ → Connectors`. En planes Team/Enterprise, primero debe agregarlo un propietario desde `Organization settings → Connectors`. Para MCP remoto, Claude Desktop se configura desde Connectors; `claude_desktop_config.json` corresponde a servidores locales.

   En **otros clientes**, usa el transporte Streamable HTTP, la URL `https://biocorral.iwage.co/api/mcp` y el encabezado `Authorization: Bearer <TOKEN>`. La forma de configurar ese encabezado depende del cliente. Si solo admite OAuth y no permite encabezados fijos, no podrá autenticarse con esta implementación.

   Verificación rápida sin cliente MCP:

   ```bash
   curl -s https://biocorral.iwage.co/api/mcp -H "Authorization: Bearer glli_exp_TU_TOKEN" \
     -H "Content-Type: application/json" \
     -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
   ```

## Canal Telegram bidireccional (Gina)

El bot envía alertas y el parte diario, y además recibe consultas, notas de voz y confirmaciones de acciones pendientes.

1. **Crear el bot** con @BotFather y definir en el entorno: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME` (usuario público sin `@`, para el QR), `TELEGRAM_WEBHOOK_SECRET` (cadena aleatoria larga) y `APP_URL` (URL pública HTTPS de la app). `TELEGRAM_CHAT_ID` sigue siendo opcional para alertas salientes heredadas.
2. **Registrar el webhook** con el secret_token (una sola vez por entorno):

   ```bash
   TELEGRAM_BOT_TOKEN=... TELEGRAM_WEBHOOK_SECRET=... APP_URL=https://biocorral.iwage.co \
     node scripts/telegram-setup.mjs
   # Para volver a modo getUpdates en desarrollo:
   node scripts/telegram-setup.mjs --delete
   ```

   El webhook apunta a `POST /api/telegram/webhook` y la app valida el header `X-Telegram-Bot-Api-Secret-Token` contra `TELEGRAM_WEBHOOK_SECRET`; sin secreto configurado el webhook rechaza todo.
3. **Vincular el chat del usuario:** en la app (Configuración → Módulos → Canal Telegram) se genera un QR dinámico con un enlace `https://t.me/<bot>?start=<codigo>`. Al escanearlo, Telegram abre el chat privado y el usuario debe pulsar **Iniciar**; el código de pairing se consume una sola vez y dura 10 minutos. Como alternativa, puede enviar `/start CODIGO` manualmente. El chat queda en `telegram_chats`, hereda el rol y permisos de ese usuario, y puede cortarse con `/desvincular` o revocarse desde la app.
4. **Confirmaciones y auditoría:** las escrituras sensibles llegan como tarjeta con botones Confirmar/Cancelar; al confirmar se ejecutan con el mismo ejecutor del agente y quedan en `ai_actions` con `origin: telegram` y `chat_id`. El piso duro aplica igual que en la app.

## Cron del agente proactivo y schedulers

- **Briefing diario:** el servicio `agent-proactivo-scheduler` de `docker-compose.yml` ejecuta `scripts/agent-proactive-scheduler.mjs`, que dispara una vez al día (06:00 America/Bogota por defecto, configurable con `AGENT_PROACTIVE_HOUR_BOGOTA`) contra `POST /api/cron/agente-proactivo` autenticado con `CRON_SECRET`. Genera briefings idempotentes por granja/día/tipo (`agent_briefings`) y los entrega en inbox, push y chats de Telegram vinculados.
- **Fuentes externas:** el servicio `external-sources-scheduler` ejecuta `scripts/external-sources-scheduler.mjs` contra `/api/cron/fuentes-externas` con el mismo `CRON_SECRET` e intervalo `EXTERNAL_SOURCES_SYNC_INTERVAL_MINUTES` (60 por defecto).
- **Retención del feed ERP:** `integration-feed-retention-scheduler` ejecuta diariamente `POST /api/cron/integration-feed-retention`. El modo predeterminado es solo lectura (`INTEGRATION_FEED_RETENTION_DRY_RUN=true`); revisa `rowsWouldPrune` durante el preflight. Cambiarlo a `false` permite purgar eventos mayores de 90 días. El scheduler mantiene un heartbeat en volumen persistente, reintenta fallos cada 15 minutos, registra `ALERT` si falla o detecta más de 48 horas y queda `unhealthy` si el heartbeat supera esa edad. El monitor de contenedores debe alertar por ese estado y por el patrón `[ALERT][integration-feed-retention]`.
- **Sin Docker:** cualquier cron del sistema puede invocar los mismos endpoints con el header de autorización del `CRON_SECRET`; sin `CRON_SECRET` los schedulers se desactivan sin error.
- Los crons respetan el gating de módulos: un briefing nunca recomienda rutas bloqueadas para la escala de la granja.

### Despliegue del 2026-12-29 (madrugada-2): `0077` — AGROSAVIA AlimenTro sube el maestro de 104 a 105

Migración solo de datos `drizzle/0077_maestro_desde_agrosavia.sql`, registrada en `src/db/migrate-prod.ts` como `FEED_MASTER_AGROSAVIA_MIGRATION_FILE`; también se registró ahí `FEED_MASTER_HORTALIZAS_FDC_MIGRATION_FILE` (`0076`), que faltaba en `ORDERED_MIGRATION_SCRIPTS` y hasta ahora solo entraba por el descubrimiento de `drizzle/` — ninguna migración se re-ejecutó, el runner reportó «Aplicadas: 1, Omitidas 82» y `schema_migrations` confirma las 82 con su checksum. No toca imagen ni código de la app.

La fuente nueva es el dataset oficial **AGROSAVIA AlimenTro** (`datos.gov.co` `6arb-d547`), que trae análisis bromatológicos colombianos estratificados por edad de corte y por fracción de la planta — nada de eso lo publican Feedipedia ni FeedTables para estos dos productos. Sus columnas son todas en base seca y no publica minerales ni materia seca en fresco, así que de ahí salieron proteína, grasa, cenizas y fibras; el `%MS` en fresco y el calcio vinieron de Salas-Pérez 2010 (Terra Latinoamericana 28(4):355-360, Cuadro 2) y de Cuesta & Machado 2009 (Bioetnia 6(2):127-134) para el FVH, y de los promedios de Feedipedia `node/395` para el pasto elefante.

**IG-032 Forraje verde hidropónico de maíz entra a la mezcla**: `%MS` 15,79 en fresco, PB 13,28, Ca 0,16, P total 0,17, grasa 2,69 % MS y energía 2193,28 kcal/kg MS. La energía es `proxy` —ecuación aviar de Wiseman 1987 sobre las celdas de grasa, cenizas y FDA de los propios registros de AGROSAVIA— porque ninguna fuente publica EM aviar para brotes de bandeja y la regla A-9 prohíbe anclar en la energía de rumiantes que AGROSAVIA sí publica (2,00-2,27 Mcal EM/kg MS), lo que obliga a `evidence_quality = 'PROXY'`. Sesgo declarado en la cláusula: el coeficiente de fibra está calibrado en fibra cruda de Weende y se usó FDA, que es mayor, así que el número queda como piso. Rechazados y nombrados: 3216 kcal/kg y Ca 0,33-0,34 % de las tablas derivadas de IJAT, imposibles en base seca. Su tope pasó de 23 (tal cual, guardado cuando la fila no tenía `%MS`) a **5 % de la MS** con la regla D de `0072` (`m = 100·p·d/(p·d + 88·(100−p))`, guardado `piso₁(mínimo(p,m))`), la misma fórmula que reproduce los 4,3 de IG-006 y los 9 de IG-007 ya en producción.

**IG-071 Pasto elefante tierno se completa pero sigue fuera**, y esta tanda corrige por qué estaba mal escrito: `composition_notes` afirmaba que AGROSAVIA no estratifica por edad de corte (sí lo hace: 29 registros de hoja y tallo de 21 a 91 días, proteína 14,12 % MS en los ocho cortes de 21-42 días) y rehusaba fibra y fósforo total «no publicados» cuando Feedipedia sí publica medios (fibra bruta 36,1 % MS n=1091, P 2,9 g/kg MS n=1762). Se llenaron `%MS` 17,9, PB 14,12, Ca 0,36, P total 0,29, grasa 1,86 y fibra 36,1, con tope 5 → **1 % de la MS**. El bloqueo real es uno solo: no existe EM aviar publicada para pasto elefante, y la ecuación de Wiseman sobre los promedios de la ficha da 294,69 kcal/kg MS —7 % de su propia energía bruta de 4158,7—, o sea la ecuación sale de su dominio de calibración con fibra de forraje, no que el pasto sea inerte. Por eso la cláusula `EM: no_generalizable` se mantiene y la columna sigue nula.

Verificación, sin laboratorio: primero `BEGIN … ROLLBACK` de las tres sentencias, después el bloque `do $$` de la propia migración aborta si IG-032 pierde alguna de las cuatro columnas duras, si IG-071 ganara una energía sin respaldo, si alguna cláusula siguiera rehusando un valor ya cargado, si la kcal citada difiere de la columna o si el tope no sale de la regla D. Y el control que sí cazó un defecto: correr `parsearRangosPublicados` real sobre los `published_range` producidos en el rollback devolvió exactamente los seis valores de las columnas por fila, ningún campo extra y ninguna energía para IG-071 — pero IG-032 no devolvía energía porque `EM estimada 2.193,28 kcal/kg MS` se lee como miles y el analizador pierde el resto; se escribió `2193,28` para que el rango publicado también sirva de red de rescate.

En vivo: `/api/health` `{"ok":true}` y `/api/public/racion?especie=gallina` devuelve `filasConsideradas: 105` en las cuatro etapas (`gallina_cria`, `gallina_levante`, `gallina_prepostura`, `gallina_postura`), antes 104. Con honestidad sobre el resultado del LP: IG-032 es elegible pero la ración optimizada de postura a $2.800/kg no lo compra —15 ingredientes, ninguno forraje—, porque su tope de 5 % de la MS y su energía de piso no lo hacen competitivo; entra en el catálogo de opciones, no en el plato, y el análisis propio de la bandeja de cada finca sigue siendo preferible. `db/seed/feed-master-canonical.sql` regenerado desde producción (126 filas, 2 líneas cambiadas — exactas las de la tanda). Retroceso: `backups/db/feed_master_items-antes-de-0077.dump` (112 923 B), sin cambio de imagen.

Quedan **4 filas alimento sin energía** y cada una tiene motivo, no descuido: IG-071 (sin EM aviar publicada), IG-106 residuos de aguacate —se volvió a consultar AlimenTro: `aguacate` 0 registros, solo aparece *aguacatillo* `Persea mutisii` hoja-tallo, otro producto—, IG-108 restos alimentarios (receta variable por definición) y IG-118 premezcla vitamínico-mineral (producto genérico de fabricante sin tabla publicada). IG-087 es `NO USAR` e IG-078 queda vetada por especie para gallina pero sí entra en pollo.

### Despliegue del 2026-12-30: `0078` — energía metabolizable aviar de los restos alimentarios (la fila entra cuando la finca declara su materia seca)

Migración solo de datos `drizzle/0078_energia_aviar_restos_alimentarios.sql`, registrada en `src/db/migrate-prod.ts` como `FEED_MASTER_ROOSTER_MEASURED_LEFTOVERS_MIGRATION_FILE` (última de `ORDERED_MIGRATION_SCRIPTS`, coincidente con el descubrimiento de `drizzle/`: 0 faltantes, 0 sobrantes). El runner reportó «Aplicadas: 1, Omitidas: 83». No toca imagen ni código de la app.

El pedido era buscar energía metabolizable aviar para las cuatro filas que seguían bloqueadas (`IG-071`, `IG-106`, `IG-108`, `IG-118`) en el catálogo de datos.gov.co y en los boletines AGROSAVIA/CIPAV. **Ese barrido es negativo y quedó escrito en las filas**: AlimenTro (`6arb-d547`) tiene 36 columnas, cinco de ellas de energía, y las cinco son de rumiantes (ED, EM, ENm, ENl y ENg en Mcal/kg MS) — no publica energía para aves ni minerales; el boletín de tablas de forrajes de AGROSAVIA está retirado del catálogo y la búsqueda devuelve cero resultados para CIPAV. Ninguna de las cuatro se llenó desde la fuente pedida. La energía aviar de `IG-108` salió de la literatura: **Hill et al. 2023, Frontiers in Sustainable Food Systems 7:1180249** (acceso abierto, CC-BY), residuo alimentario doméstico secado en dispositivo in-home en 38 hogares de 31 estados de EE. UU., con TMEn **medida in vivo en gallos** por alimentación única (Parsons et al. 1982, n = 5 jaulas sobre la muestra agrupada) de 3,18 kcal/g «by dry weight».

**IG-108 Restos de cocina** publica cinco columnas en base materia seca: PB 15,9, grasa 13,3, Ca 3,2, P total 0,33 % MS y **EM 3180 kcal/kg MS**, con `evidence_quality = 'TABLA PARCIAL'`, `field_sources` por los cinco campos y fuente en el artículo (no en la raíz). **No se publica su materia seca**, y esa es la decisión de la tanda: la fila es `cocido` y el 90,5 % del estudio es producto de secar 4-8 h a 60,0-80,5 °C; el formulador pondera cada fila con `100/%MS` (`src/lib/feeding/diet-formulator.ts:410-439`) para resolver la restricción de ingredientes frescos, así que ponerle al balde de sobras el agua de un alimento seco relajaría esa restricción con datos de otro producto. Los nutrientes publicados son en base seca justamente porque viajan sin el agua: `IG-108` entra a la mezcla en cuanto el productor declara su propia materia seca en la ficha de su residuo. Rechazados y nombrados en la cláusula: el P disponible de 0,13 % (estimación del autor al 40 % del total con una razón de granos de cerda, declarada como no medida en aves), el FDN 22,6 % (no es fibra cruda de Weende) y los aminoácidos digestibles, que el paper publica solo como figura — con el detalle de que los 1,06 % y 0,74 % de su Tabla 1 son requisitos de dieta Cobb 500 y Hy-Line, no contenido del ingrediente.

Las otras tres no se mueven, y ahora se sabe por qué cada una: **IG-106** no es un hueco de datos sino un veto — `sanitary_status = NO USAR` bloquea antes de las cuatro columnas duras (`src/lib/feeding/diet-calculator.ts:374-376`), así que ninguna composición la haría entrar; se documenta y se rechaza lo único hallado en aves (Skenjana 2011, tesis M.Sc. Universidad de Pretoria: harina de aguacate desgrasada de planta extractora, otro producto sin cáscara, pepa ni hoja, AME 2,802 MJ/kg por el método enzimático de McNab & Blair 1988 —predicción, no bioensayo— y ensayo con pollo de engorde con consumo −0,74 y peso −25,9). **IG-071** sigue sin EM aviar publicada; se agrega al historial la evidencia del dataset oficial pedido. **IG-118**: el cero de las filas minerales (`IG-114` a `IG-117` e `IG-119`, todas con MS 97-100 % y energía afirmada en 0) no es trasladable porque decide el portador — mineral, y la energía es cero; subproducto molido, y la premezcla arrastra la suya —, así que la fila sigue pidiendo la etiqueta del fabricante, con la que se llenan MS, proteína, energía y calcio en una sola pasada.

Verificación, sin laboratorio: `BEGIN … ROLLBACK` de las cuatro sentencias; el bloque `do $$` de la propia migración aborta si las cinco columnas difieren de la fuente, si `IG-108` ganara `%MS`, fibra, P disponible o aminoácidos, si alguna cláusula del `published_range` arrancara con una etiqueta que el analizador pudiera leer como materia seca/fibra/lisina, si faltara fuente por campo o `source_url` o fecha, si la URL fuera raíz, si la cláusula EM difiriera de la columna, si el tope dejara de ser 5 % tal cual, si alguna de las tres filas de cierre ganara energía, o si `IG-106` dejara de ser la fila vetada. El control volvió a cazarse a sí mismo: el primer borrador del `published_range` perdía la energía porque la frase `Uso: tope 5 % …` iba pegada a la cláusula `EM` con punto, y el analizador descarta por diseño cualquier cláusula que contenga «tope» — separadas con `;`, `parsearRangosPublicados` sobre el rango producido en el rollback devolvió exactamente los cinco valores de las columnas, ningún campo extra y **cero lecturas de materia seca**. Segundo control: correr las cuatro sentencias otra vez dentro de `BEGIN … ROLLBACK` devolvió `UPDATE 0` en las cuatro y el guard verde, o sea la migración es idempotente. Tercero, con las funciones reales sobre la fila ya en producción: sin declarar nada, a `IG-108` le falta `dryMatterPct` y queda fuera; con una ficha que declare su `%MS`, las cuatro columnas duras se completan (PB/EM/Ca del maestro, MS de la finca) y la fila pasa la puerta.

En vivo: `/api/health` `{"ok":true}` y `/api/public/racion?especie=gallina` sigue en **`filasConsideradas: 105`** en las cuatro etapas (`gallina_cria`, `gallina_levante`, `gallina_prepostura`, `gallina_postura`). No subió, y decir lo contrario sería mentira: el catálogo de referencia no tiene materia seca para una fila `cocido`, así que `IG-108` se vuelve elegible en la granja que declare la suya, no en la simulación de referencia. Estado del maestro después de la tanda: 117 filas `alimento`, 3 sin energía (`IG-071`, `IG-106`, `IG-118`), 113 con las cuatro columnas duras completas. `db/seed/feed-master-canonical.sql` regenerado desde producción (126 filas, 4 líneas cambiadas — las cuatro filas de la tanda). Retroceso: `backups/db/feed_master_items-antes-de-0078.dump` (116 918 B).

### Despliegue del 2026-12-30 (noche): imagen `80b5ead` — un solo concentrado por etapa y la mezcla en una sola vista

Tanda completa: dos migraciones de datos (`0081`, `0082`) y cambio de imagen `biocorral-app:80b5ead` (1,74 GB, commit `80b5ead`, 45 archivos y 3598 inserciones). El orden no es cosmético: `0082` es aditiva —añade la columna `stage_keys_json` a `feed_master_items`—, así que primero se migró (la imagen vieja sigue sirviendo sin esa columna, verificado en vivo) y solo después se cambió la imagen, porque el código nuevo consulta `stage_keys_json` y sin ella la ruta revienta con `42703`. Al revés el despliegue habría caído la calculadora pública.

**Respaldo antes de tocar:** `/home/ubuntu/negocio/data/backups/prev_gallinero_0081_0082_20261230T174946Z.dump`, 3 339 358 B, 1123 entradas de TOC. El primer intento desde el host quedó en 0 bytes —`pg_dump` 14 del host contra servidor 16.16 rechaza el trabajo— y se refugó corriendo el volcado dentro del contenedor `sostenibilidad_db` como rol `admin` y sacándolo con `docker cp`. El fichero vacío se borró; un respaldo de 0 bytes engaña a quien intente restaurar.

**`0081_fibra_concentrados_aviares.sql`** llena `crude_fiber_dm_pct` en los nueve concentrados aviares del maestro. No era un hueco de completeness: `src/lib/feeding/diet-formulator.ts:366` usa la fibra contra el tope de etapa y una fila sin fibra no pasa, así que los concentrados —la columna vertebral de cualquier plato de gallina— quedaban excluidos en silencio, sin aviso en la respuesta.

**`0082_concentrado_por_etapa.sql`** crea `stage_keys_json` y mapea cada concentrado a su etapa (`IG-001`→`gallina_postura`, `IG-002`→`gallina_prepostura`, `IG-003`→`gallina_levante`, y sus equivalentes en pollo y codorniz). Es lo que hace cumplir de verdad el pedido del productor: **un solo concentrado por etapa**. Runner: «Aplicadas: 2, Omitidas (sin cambios): 86».

La parte de interfaz son los diez puntos del productor sobre la calculadora pública: la tarjeta «De tu finca / comprado» pasa a llamarse **Origen**; las notas de cada campo viven en un tooltip y no escritas debajo; las tres tarjetas del resultado van en una sola fila en PC; debajo sale la **barra de promedios** ($/kg de alimento y $/kg de producto obtenido, con «Sin dato» y su motivo cuando el número no existe — `src/components/racion/BarraPromedios.tsx` nunca inventa cifra); cada ingrediente cabe en dos líneas dentro de una rejilla de contenedor; los cinco pasos se explican al inicio y no se repiten abajo; el perfil de la mezcla recibe el título «Cómo quedó el plato»; la invitación de la sección de alcance dice qué hace la cuenta sin adivinanzas; el bloque de límites tiene título, términos en negrita y cero siglas; y el título es un gancho comercial con la tarjeta de pasos llenando el hueco que dejaba la descripción. El contenedor editorial pasó de 1160 a 1400 px (pantalla de referencia 1440).

Verificación, sin laboratorio: **los tests de contrato de UI no pueden cazar un JSX inválido** —leen cadenas fuente—, así que la evidencia dura es `tsc --noEmit` en 0, 31/31 en `tests/lo-que-tengo-ui.test.ts`, 135/135 en las suites del motor y eslint sin errores; eso fue lo que descubrió las cuatro concatenaciones de string dentro de un atributo (`<Tooltip text="a" + "b">` es sintaxis inválida y exige llaves) en `PasoAlimentos`, `ListaExcluidos`, `ListaIngredientes` y `MisAlimentosModal`.

En vivo, sobre la imagen nueva: `NEXT_PUBLIC_IWAGRANJA_BUILD_REVISION` = `80b5ead`, contenedor `healthy` con `RestartCount=0`, `/api/health` 200 en 0,61 s, `/`, `/recursos/herramientas/calculadora-de-raciones`, `/planes` y `/login` en 200 (0,42-0,54 s) y tres minutos de log sin una sola coincidencia de `error`, `exception`, `unhandled` ni `42703`. El contrato del API, con `?especie=gallina&etapa=gallina_postura&gramos=125&fresco=20&precio=3200&finca=900`: 200 en 1,27 s, `estado: optimada`, **10 filas** (el tope de alimentos por mezcla), un único concentrado, `costo.kilo` 2815,23 y `producto` «kg de huevo» a 7580,83 — justo las dos cifras que alimenta la barra nueva. Y el rechazo sigue siendo legible: `especie=gallina_ponedora` devuelve 400 con «no es una especie formulable».

Verificación visual a 1440 px contra producción, midiendo el DOM real (no el laboratorio): las tres tarjetas del encabezado del resultado comparten `top=749` y miden 192 px de ancho —una fila, no tres—; la barra de promedios muestra «Precio del kilo de alimento $ 2.800 / kg» y «Precio del kg de carne en canal $ 14.424 / kg» con su nota de conversión; las tarjetas de ingrediente salen en dos columnas de 297 × 127 px; el `<h4>` «Cómo quedó el plato» precede a los nueve chips del perfil (`dl` de 9 hijos, 601 px); **54 disparadores de tooltip, 0 sin nombre accesible**; la sigla `FCR` no aparece en ningún texto visible de la página; el contenedor mide 1400 px y el `h1` es «Calculadora de raciones: la mezcla más barata que cumple tu etapa» con la tarjeta «Cinco pasos, en orden» ocupando el hueco del encabezado.

Por qué la verificación visual se hizo en producción y no en dev: `/api/public/racion` responde **503 en 86 ms** sobre `localhost:3005` porque `.env.local` no define ninguna variable `RATE_LIMIT_*`, y `src/lib/rate-limit.ts:81-99` lanza `RateLimitStoreUnavailable` —el panel de resultado nunca se monta, así que en dev no hay nada que medir. Es un hueco de configuración local, no del producto; arreglar `.env.local` queda pendiente.

Estado de los diferidos (§9 de `docs/plan-calculadora-lo-que-tengo.md`): el punto 2, **inclusión forzada, cerrado** —`diet-calculator.ts:839-846` separa `forzadas = marcadas.filter((m) => !estacional.has(m))`, o sea «Permanente» obliga y «A veces» prefiere sin exigir—; el punto 1, cantidades de inventario y duración real, queda **PARCIAL** (`diasDeCobertura` existe en `src/app/recursos/herramientas/calculadora-de-raciones/MisAlimentosModal.tsx:44` pero la cuenta del lote todavía no lee el stock de `feed_inventory`); los puntos 3 a 6 siguen siendo diferimiento deliberado, no defecto. *(Este párrafo quedó desactualizado el mismo 31-dic: `MisAlimentosModal.tsx` y `PasoAlimentos.tsx` ya no existen —la ventana pasó a `src/components/racion/AlimentosModal.tsx` y `diasDeCobertura` se borró por falso—; el estado vigente es el de §9.)*

Retroceso: imagen `biocorral-app:39e91e5` con `/home/ubuntu/negocio/secrets/biocorral-compose/compose.env.pre-80b5ead.bak`, más el dump de 3,3 MB. Disco al cierre de la tanda: 98 % usado, 4,1 GB libres; las imágenes reemplazadas `2e5b689` (1,74 GB) y `5f11999` (1,32 GB) siguen instaladas a la espera de autorización para podar.

### Despliegue del 2026-12-31 (madrugada): imagen `aab26af` — la calculadora manda sobre el inventario, no al revés

Rango `80b5ead..aab26af`: tres commits de código (`79b584f` limpieza de una sola vista, `753b9e5` el origen lo declara el productor, `aab26af` el formulador escrito al revés) y uno de documentación, 39 archivos, 1 821 inserciones y 646 supresiones, imagen `biocorral-app:aab26af` de 1,74 GB. **Sin migraciones**: `git diff --stat 80b5ead..aab26af -- db/ migrations/ src/db/` sale vacío, así que no aplica el orden respaldo → migrar → cambiar imagen de la tanda anterior; el retroceso es puramente de imagen.

Lo que responde este despliegue son los cuatro reclamos del productor sobre `/formulador`. **(1) El inventario había invertido la calculadora.** `disponibles` no es una sugerencia: restringe el pool *y* fuerza la inclusión de cada fila (piso, no techo). Precargarlo desde la despensa obligaba a mezclar todos los sacos con precio de la granja —aunque hubiera un grano más barato y cumplidor de etapa—, así que la pantalla dejaba de optimar. Hoy el formulario arranca abierto al catálogo completo, la bodega quedó como sello `· en tu bodega` en el buscador y como el atajo «Usar solo mis…», que el productor pulsa cuando de verdad quiere ceñirse a lo que tiene. **(2) El sentido contrario sí existe ahora:** la fila `porConseguir` de la tarjeta «Qué hay que conseguir» se registra en el inventario desde ahí —`POST /api/produccion/alimentacion` con la clase del maestro, `unit: "kg"`, el $/kg que declara el productor y `currentStock: 0`— y la mezcla se recalcula con ese precio (`router.refresh()` + refresco de la consulta). Se escribe stock cero a propósito: inventar kilos sería exactamente el dato falso que ya hizo borrar el «alcanza para N días». **(3) El costo por kilo de producto ahora sale de la mezcla**, no de una recomposición aparte: `costoPorKgDeProducto` subió al motor (`diet-calculator.ts`) como fuente única, `public-ration.ts` lo consume en vez de recalcularlo, la cuenta pinta `<BarraPromedios/>` y la salida derivada (`producto`, que lleva el $/kilo adentro) entró en `FINANCE_ONLY_FIELDS` para que un rol sin `finance:read` no reciba precios por una puerta lateral. **(4) La pantalla se conecta con el inventario de aves:** `leerLotesVivos` trae los lotes `activo`/`listo_sacrificio` y `etapaDeEdad` convierte la edad en la etapa que entiende la calculadora (`src/lib/feeding/lote-etapa.ts`, sobre `ageInWeeks` y `stageForAge` del ciclo de vida ya publicado), de modo que especie, etapa y número de animales salen del lote y no de la memoria del usuario.

Verificación antes del cambio de imagen: `tsc --noEmit` en 0, `eslint` en 0, suites focales 191/191 en 7 archivos y 42 nuevas (`tests/lote-etapa.test.ts` contra las ventanas del maestro, no contra números copiados; `tests/diet-calculator.test.ts` para el invariant «o hay producto o hay motivo, nunca los dos»; los contratos de UI en `tests/lo-que-tengo-ui.test.ts`, que son cadenas fuente y por eso exigen typecheck). Dos pruebas siguen rojas **desde antes de esta tanda** —`diet-sugerencias` («una despensa pobre en proteína cierra…») y `dieta-disponibles` (««a veces» no se fuerza…»)— y se reprodujeron idénticas sobre HEAD en un worktree limpio: es deriva de la curación del maestro, no regresión de este cambio.

En vivo, sobre la imagen nueva: `NEXT_PUBLIC_IWAGRANJA_BUILD_REVISION` = `aab26af`, contenedor `healthy` con `RestartCount=0`, `/api/health` 200 en 0,33 s, y `/`, `/recursos/herramientas/calculadora-de-raciones`, `/planes`, `/login` y `/formulador` en 200 (0,42–2,36 s). El contrato público, con los mismos parámetros de la tanda anterior (`?especie=gallina&etapa=gallina_postura&gramos=125&fresco=20&precio=3200&finca=900`): 200 en 1,83 s, `estado: optimada`, `costo.kilo` **2 815,23** —idéntico al de `80b5ead`, o sea la subida del costo de producto al motor no movió la mezcla— y `producto` «kg de huevo» a **7 580,83** con su conversión afirmada (134 g de alimento al día ÷ 50 g de huevo = 2,69 kg de alimento por kg de huevo, fuente Hy-Line W-36, tabla de rendimiento agosto 2025). Cinco minutos de log sin una sola coincidencia de `error`, `exception` ni `unhandled`.

**Lo que NO se verificó en vivo:** la pantalla autenticada a 1440 px. El navegador headless no tiene sesión y `/formulador` redirige a `/login` (lo que sirve el servidor anónimo es el shell del layout (`<title>Panel operativo · BioCorral</title>`, 71 KB con «Cargando…»): cero coincidencias de «Registrar en mi inventario», «en tu bodega», `costoKg`, `"producto"` y `gallina_postura`, o sea no filtra mezcla ni precios), pero con eso no hay evidencia de layout del selector de lote, del sello de bodega ni de la barra de promedios dentro de la cuenta. Lo medido en producción a 1440 px fue la pública: contenedor de 1 400 px y título intactos. Falta la pasada autenticada con la cuenta del productor.

Corrección a un hecho mal registrado: la tanda de `80b5ead` atribuyó el 503 de `/api/public/racion` en desarrollo a la falta de `RATE_LIMIT_HMAC_SECRET`. No: en no-producción sin host de Redis el límite se abre (`src/lib/rate-limit.ts:169-174`). Medido hoy sobre el mismo `next dev -p 3005`, `/api/health` cae en 500 con `{"ok":false}` y `/api/public/alimentos` en 503 mientras el `DATABASE_URL` de `.env.local` conecta bien desde el host —lo que falta son `TENANT_DATABASE_URL` y `CONTROL_DATABASE_URL`, y `runtimePool` rechaza conectar sin ellas (`src/db/runtime-pool.ts:36-42`). Hueco de configuración local, no del producto.

Retroceso: imagen `biocorral-app:80b5ead` (sigue instalada) con `/home/ubuntu/negocio/secrets/biocorral-compose/compose.env.pre-aab26af.bak`, 325 B. Sin dump nuevo: el rango no toca esquema ni datos. Disco: el build dejó 97 % / 7,6 GB libres; tras `docker builder prune -f` (4,017 GB de caché regenerable) la tanda cierra en **94 % / 13 GB libres**. Las imágenes reemplazadas `2e5b689` (1,74 GB), `5f11999` (1,32 GB), `39e91e5` (1,74 GB) y `753b9e5` (1,74 GB) siguen instaladas a la espera de autorización para podar.

### Despliegue del 2026-12-31 (mañana): imagen `cedafe1` — las alternativas se usan, y el panel no se interpone

Rango `aab26af..cedafe1`: tres commits de código sobre la pública, 16 archivos, 593 inserciones y 118 supresiones, imagen `biocorral-app:cedafe1` de 1,74 GB. **Sin migraciones** (`git diff --stat aab26af..cedafe1 -- db/ migrations/ src/db/` vacío), así que el retroceso es puramente de imagen.

Responde las cinco mejoras de uso pedidas sobre `/recursos/herramientas/calculadora-de-raciones`. **(1)** «Ración por animal (g/día)» bajó del paso 5 al paso 4 y quedó frente a «Cantidad de aves»: las dos cifras que definen el lote se leen juntas, y `racionSource` no admite que aparezca dos veces (aserción contada en el contrato). **(2)** Las 12 mezclas alternativas se pueden **aplicar**: cada tarjeta lleva «Usar esta mezcla» y el motor publica, junto a la variante, el trío exacto con que la calculó (`aplicar`), que es lo que el formulario escribe —no una instrucción «úsala» que el optimizador ignora—. **(3)** El texto bajo el título presenta la herramienta (qué calcula, qué busca, qué le aporta) y el encabezado dejó de estar cojo: la columna de lectura pasó a `minmax(0,44rem)` y la figura a `minmax(0,1fr)` con `items-stretch`; medido antes, el contenido se detenía en x=1117 contra un `body` de 1344, y después fila, introducción y figura cierran en el mismo borde inferior (662). **(4)** «Nada de lo que escribes se guarda» se dice **una** sola vez (contado con regex sobre la fuente) y la invitación a la cuenta quedó indirecta: «hace falta una cuenta … donde viven el inventario, los lotes y el historial». **(5)** «Lo que se tuvo en cuenta» pasó a acordeón `<details>/<summary>` con el chevron de la casa.

Dos defectos salieron **midiendo en producción**, no en laboratorio, y van en los commits siguientes. `13c44f8`: en el estado por defecto de la calculadora —catálogo abierto, `disponibles` vacío— `explorarOpciones` salía antes de buscar variantes porque no había pool que recortar, de modo que el botón recién estrenado no tenía respuesta (`botonesUsar: 0`); ahora el plan B se arma prohibiendo la fila, la tarjeta «sin restricción» solo existe cuando el pool estaba acotado, y las variantes **heredan los descartes previos** del productor, que antes se perdían al aplicar (bug de fidelidad silencioso: la tarjeta prometía una mezcla y entregaba otra con el alimento que él había quitado). `cedafe1`: aplicar una mezcla desmontaba `OpcionesPanel` mientras llegaba la consulta nueva y el remontaje volvía a abrir el `<dialog>` encima del plato recién elegido (`dialogoCerrado: false` medido); la ventana pasó a ser **controlada** desde `RacionCalculator` —como ya lo era en `/formulador`— y el panel quedó sin estado propio. Esto último no es gusto: abrir por efecto al ver `opciones.length` pasar de cero viola `react-hooks/set-state-in-effect`, que en React 19 es error.

Verificación antes del cambio de imagen: `tsc --noEmit` en 0, `eslint` en 0 sobre los archivos tocados, suites focales **172/172** en 4 archivos (`lo-que-tengo-ui` 42, `public-racion-tool` 44, `diet-options` 7 con tres nuevas —contrato de `aplicar`, catálogo abierto, y herencia de descartes—, `break-even-calculator-ux` 79). Las dos pruebas que vienen rojas **desde antes de esta tanda** (`diet-sugerencias`, `dieta-disponibles`) siguen igual y son deriva de la curación del maestro, reproducidas idénticas sobre HEAD.

En vivo, sobre la imagen nueva: `NEXT_PUBLIC_IWAGRANJA_BUILD_REVISION` = `cedafe1`, contenedor `healthy` con `RestartCount=0`, `Ready in 839 ms`, `/api/health` `{"ok":true}`; `/`, la calculadora, `/formulador` y `/api/public/racion` en 200 (0,37–1,58 s) y `/inicio` en 401 —es ruta autenticada y la sonda es anónima, no es caída—. Seis minutos de log sin una coincidencia de `error`, `exception` ni `unhandled`. El flujo pedido, con Chromium headless a 1440 px **sobre producción**: «Ver mezclas alternativas» → «Ver las 7 mezclas alternativas», 7 botones «Usar esta mezcla» cada uno con su seña (`aria-label` = «Usar esta mezcla: Sin …»), clic normal sin necesidad de atajo programático, el plato cambió de **7 a 10 alimentos** y `dialogoCerrado: true`. El build entero tomó ~18 min (compilación Turbopack 4,3 min).

Ruido a dejar declarado: el hook `PostToolUse` marcó `[HIGH] eval executes code from a string` los `page.evaluate`/`$$eval` de mis sondas en `/tmp/gallinero-chk/*.mjs`. Son funciones mías, estáticas, sin cadenas dinámicas ni entrada no confiable, y nunca se ejecutó intérprete desde un árbol descargado: falso positivo, sin cambio de código.

**Lo que NO se verificó:** la pasada autenticada a 1440 px de `/formulador`, sigue pendiente desde `aab26af`; y como `/api/public/racion` en desarrollo cae en 503 (faltan `TENANT_DATABASE_URL` y `CONTROL_DATABASE_URL` en `.env.local`), todo lo que depende de resultado se midió solo en producción. Los contratos de UI son cadenas de fuente —`tests/lo-que-tengo-ui.test.ts` no hay arnés de render—, así que prueban la intención del componente, no su pintado; el pintado se vio a 1440 px en vivo.

Estado de los diferidos: §9 punto 5 (**aplicar una variante con un botón**) pasó a **CERRADO** y se re-escribió con lo que sí quedó abierto; el punto 1 sigue abierto (días de cobertura contra stock real, requiere decidir unidad del saco y qué lote consume qué clases), los puntos 2 (mínimo por fila), 3 (estacionalidad regional curada), 4 (chips de etapa en jerga) y 6 (el tope de 10 alimentos como campo) siguen diferimiento deliberado. Nuevos abiertos y declarados: la mezcla aplicada **no se guarda** como formulación, y la marca «de mi finca» de la pública no puede aterrizar en `feed_inventory` porque no hay sesión que la escriba.

Retroceso: `/tmp/compose.env.pre-cedafe1.bak`. **No hay imagen previa instalada** —podadas `13c44f8`, `8a17363`, `aab26af`, `753b9e5`, `80b5ead` y `39e91e5`—, así que retroceder ahora significa reconstruir desde `git worktree add --detach /tmp/build-<sha> <sha>` (~18 min), no cambiar una etiqueta.

Disco tras la poda autorizada: de 19 GB libres a **25 GB** (88 %). Lo recuperado: 6 imágenes de 1,74 GB, 1,438 GB de caché de build y 83 blobs del namespace `moby_history`; `ctr -n moby content prune references` no encontró nada sin referencia, o sea el almacén de capas vivo ya estaba limpio. Los worktrees de compilación `/tmp/build-8a17363`, `/tmp/build-13c44f8` y `/tmp/build-cedafe1` se retiraron (detached, cero cambios, sus commits están en `main`).

### Despliegue del 2026-12-31 (noche): imagen `07f77e5` — la cuenta usa la calculadora compartida y el precio se guarda en el saco

Rango `cedafe1..07f77e5`: ocho commits (seis de código y refactor, dos de bitácora), 22 archivos, 1 648 inserciones y 784 supresiones; imagen `biocorral-app:07f77e5` de 1,74 GB. **Sin migraciones** —`git diff --stat cedafe1..07f77e5 -- db/ drizzle/ src/db/` sale vacío—, así que el retroceso es solo de imagen y no aplica el orden respaldo → migrar → cambiar imagen.

Responde los cuatro puntos del productor sobre `/formulador`. **(1) El precio de los alimentos que eligió el optimizador ahora se puede cambiar y se guarda.** Era un defecto de contrato, no de interfaz: el motor siempre prefirió el número del saco sobre lo escrito en pantalla (`diet-calculator.ts:509`, `fila.precioKgTalCual ?? sinBodega ?? 0`), así que editar `precios=` en una fila con bodega era escribir en el vacío. La fila pasó a ser editable siempre que la clase exista y el rol lea costos, y lo que se digita se escribe en `feed_inventory` por la misma autoridad que usa Inventarios (`PUT /api/produccion/alimentacion`, convirtiendo $/kg ↔ la unidad del costal con `normalizeFeedQuantityToKg`), con `router.refresh()` + refresco de la mezcla. Cuando el número **no** puede quedar, la pantalla lo dice con el motivo exacto (rol sin permiso de bodega, sin saco de esa clase, unidad que no declara su peso) en vez de callarlo. **(2) Dar click al alimento abre su tabla de datos.** `07f77e5` hace que el nombre del renglón dentro del plato sea botón; el primer commit del rango lo había dejado accesible solo desde «Ver mi lista», que es un paso más tarde de donde se hace la pregunta. **(3) Los seleccionados viven en un modal**, no desplegados en la pantalla. **(4) Formato de dos columnas** (entrada fija a la izquierda, plato a la derecha con su propio scroll `lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)]`) y la franja del método a lo ancho debajo, como en la pública.

La decisión estructural del rango es que **no hay dos calculadoras**: `/formulador` consume `AlimentosEntrada`, `AlimentosModal` y `FichaAlimento` de `src/components/racion`, la ficha reutiliza `FeedFichaModal` (que ya dice de dónde salió cada cifra con `describeValueProvenance`) en vez de escribir una segunda, y `src/components/FeedPicker.tsx` se borró porque ninguna pantalla lo importaba. Lo exclusivo de la cuenta entra por props opcionales (`enBodega`, `notaPrecio`, `guardandoPrecio`, `onAbrirFicha`), no por un componente paralelo. El maestro se ve y **no** se edita desde la ficha: `/configuracion/maestro-alimentos` exige `expectedUpdatedAt` y fuente por número, y reimplementar ese candado dentro del calculador partiría la curaduría en dos pantallas que se pisan — el admin de plataforma recibe el enlace **con la clase ya buscada** (`?q=IG-013`, sembrado como `initialQuery`, el mismo patrón del inventario de alimentación). Completan el rango `40be7a8` (la marca «a veces» vuelve a nombrarse cuando el plato no necesitó el alimento), `6e6ef08` (el hueco crítico probado sobre la mecánica y no sobre una fila curada) y `4e28022`+`cc5d5ff` (exportador de huecos del maestro, con las filas `NO USAR` fuera de la hoja).

Verificación antes del cambio de imagen, acotada a lo que prueba algo: `tsc --noEmit` en 0 en los dos tsconfig, `eslint` en 0 sobre los archivos tocados (calló el warning de `origenEnMezcla` —objeto nuevo en cada render dentro de una lista de dependencias— envolvéndolo en `useMemo`), suites focales **108/108 en 6 archivos**, con `lo-que-tengo-ui` en 65 aserciones: el contrato nuevo exige que la fila editable escriba el saco y no el número de la finca, que la ficha mande `0` y no `null` en las tres columnas `notNull().default("0")` (mandar `null` es un no-op silencioso del `PUT`), que `src/components/FeedPicker.tsx` siga sin existir y que `ListaIngredientes` reciba `onAbrirFicha` opcional mientras `PanelResultado` **no** lo pasa. La revisión profunda de seguridad del rango no reportó hallazgos. Se corrigió en el camino un `TS2345` real: el `string | undefined` de `saco.id` escapaba del narrowing porque la condición de escritura estaba repartida en cuatro `if` derivados; ahora las cuatro precondiciones entran en una sola guarda y el camino de escritura solo se toma con el id y los kg estrechados.

En vivo, sobre la imagen nueva: `NEXT_PUBLIC_IWAGRANJA_BUILD_REVISION` = `07f77e5` (leído del entorno del contenedor, no de la etiqueta), `--wait` dejó los cuatro servicios `Healthy`, `/api/health` 200 en 0,30 s, y `/`, `/login`, `/planes`, `/formulador` y la calculadora en 200 (0,34–1,51 s). Cinco minutos de bitácora de la app: **cero** coincidencias de `error`, `exception` ni `unhandled`. El contrato público no cambió de comportamiento con el refactor de la espina: `?especie=gallina&etapa=gallina_postura&gramos=125&fresco=20&precio=3200&finca=900` sigue en `estado: optimada`. Medido en el navegador real (Chromium headless sobre producción, no laboratorio): la pública a 1440 px tiene su rejilla de dos columnas —contenedor de 1 344 px con dos hijos de 662 px al mismo `top=917`—, sin desborde horizontal (`scrollWidth` 1 425 ≤ 1 440); a 390 px los mismos dos hijos miden 343 px y se apilan (`top` 2 212 y 4 117) sin desborde (`scrollWidth` 375 ≤ 390); el `h1` intacto, siete renglones de mezcla pintados y **`botonesFicha: 0`**, que es la señal buscada: el botón nuevo del nombre no se coló en la pantalla abierta, donde no hay saco que corregir. Carga inicial de la pública: 1,63 s.

**Lo que NO se verificó en vivo, por tercera tanda seguida:** la pasada autenticada de `/formulador` a 1 440 px. El navegador de sondas no tiene sesión —`/formulador` devuelve 200 pero el cuerpo es el shell del layout (71 555 B, `<title>Panel operativo · BioCorral</title>`, «Cargando…», cero coincidencias de «Tu mezcla para:», «Registrar en mi inventario» ni «en tu bodega») y el navegador de sondas, que sí ejecuta el cliente, termina en `/login` —medido antes de cambiar la imagen—; el repo no guarda credenciales de demo ni tiene arnés e2e operativo (`docs/plan-formulador-dietas-b0-ejecucion.md:74`, y la corrección de esta misma bitácora sobre el 503 de desarrollo: lo que falta en `.env.local` son `TENANT_DATABASE_URL` y `CONTROL_DATABASE_URL`). Tampoco hay arnés de React, así que los contratos de UI son cadenas de fuente. Traducido sin adorno: **el precio que se escribe en el saco, la ficha abierta desde el renglón y las dos columnas de la cuenta están verificadas por tipos, contrato de fuente y build, pero no pintadas en un navegador con sesión.** Fabricar la sesión (crear un usuario o una granja de prueba en producción, o insertar un renglón de sesión ajena en la BD de identidad) quedó fuera por no ser acción pedida; se cierra en cuanto haya credenciales de la cuenta del productor para la sonda.

Retroceso: `/tmp/compose.env.pre-07f77e5.bak` (5 líneas) y la imagen **`biocorral-app:cedafe1` sigue instalada** —a diferencia de la tanda de `cedafe1`, ahora hay a qué volver con un solo `up -d`. Disco tras el build: 90 % usado, 20 GB libres. Las dos imágenes de 1,74 GB (`cedafe1`, `07f77e5`) esperan autorización para podar la vieja; el worktree de compilación `/tmp/build-07f77e5` (37 MB, detached, sin cambios) se retiró.

### Incremento del 2027-01-01 (registro al cerrar Task 10; se desplegó después, ver el último apartado): mezclas guardadas — el enlace anónimo, la mezcla activada y su origen en el inventario

Rango `c2a5eeb~1..HEAD`: diez commits, 40 archivos, 3 320 inserciones y 192 supresiones sobre `src`, `tests` y `docs` (medido antes de escribir esta bitácora; los nueve commits previos solos son 35 / 3 290 / −182). Spec `docs/plan-dietas-guardadas.md`, ejecución `docs/plan-dietas-guardadas-ejecucion.md` con su bloque de diferencias por task. **No hay imagen nueva ni cambio en producción**: este registro cierra el código, no un despliegue.

**Implementado.** (1) `drizzle/0083_dietas_guardadas.sql` crea `feed_diets`, `feed_diet_items` y `public_ration_drafts`, con `feed_diets_estado_check` en `guardada | activa | reemplazada`. (2) **Guardar = activar**, la decisión del productor: `POST /api/formulador/dietas` recalcula la mezcla contra las fichas y los sacos de la finca, escribe la revisión nueva y reemplaza el programa de la etapa en `program-apply.ts`; `GET /api/formulador/dietas` lista con estado, revisión y `descontaraDesde` —desde qué día el catch-up materializa `consumo_programa` y descuenta stock—; `POST /[id]/activar` reactiva reaplicando la instantánea guardada y `DELETE` se niega a borrar la activa. (3) **Borrador anónimo en servidor**: `POST /api/public/racion/guardar` (5/h por IP, `consulta` ≤ 4 000 caracteres) almacena solo el digesto del token, 90 días, y devuelve `/formulador?borrador=<token>`; `GET .../guardar/[token]` (30/h) responde 404 y 410 con el mismo cuerpo, que es lo que impide enumerar enlaces. (4) La pública ofrece «Guardar mi mezcla» y la app recibe el enlace: `GuardarBorrador` muestra la dirección una sola vez (el servidor no la recupera), `/formulador` arrastra `?borrador=` a través de `/login?next=` y el cliente rellena el formulario, recalcula con las fichas de la finca y avisa distinto si el enlace murió. (5) Inventarios dice de qué mezcla viene el programa que va a servir, con «Deshacer» que reactiva la `reemplazada` de mayor revisión **sin tocar los consumos ya registrados**.

**Parcial, dicho sin adorno.** El enlace anónico no siembra `feed_diets`: rellena el formulario y el visitante que se registra vuelve a cero, porque activar exige granja y sacos. La nota del inventario se apoya en `GET /api/formulador/dietas` y calla si la lista no viene (rol sin `inventory:read` o ruta caída) —no hay versión inventada del origen—. El banderín de la app no distingue todavía «esta mezcla ya es la activa».

**Diferido — los cinco puntos de §10 de la spec, no los cuatro que decía el plan:** un plato por lote (`feed_diets.batch_id` guarda el lote pero `feed_programs` sigue por etapa); edición de una dieta guardada (se guarda revisión nueva, no hay PATCH); nutrientes almacenados (se recalculan); purga programada de borradores (se purgan de paso en la ruta que crea); precios del maestro como origen de costo (mande el saco, `diet-calculator.ts:509`).

**Verificación, con las salidas reales.** Focal: `tests/lo-que-tengo-ui.test.ts` **54/54** (los dos pins nuevos del origen en Inventarios y los cinco del enlace público); los cuatro archivos del plan —`dietas-guardadas-api`, `public-racion-borrador`, `lo-que-tengo-ui`, `formulador-dieta`— **104 passed / 1 failed**. La única falla no es de este incremento: `tests/formulador-dieta.test.ts:107` espera `> 0.98` sobre la fracción de materia seca y sale **`0.9698125262326247`**, falla con el archivo solo y se mueve con cada curación del maestro (lo dice el comentario del propio test); el origen es que otra sesión aplicó a `el_gallinero_test` las migraciones `0083_maestro_completo_llenado.sql` y `0084_maestro_escala_acceso.sql`. **No se aflojó la aserción** para ponerla en verde. Task 9 documentó su rojo primero (3 failed / 49 passed → 52/52) y su tanda de 4 archivos de UI en **146/146**. Tipos: `npx tsc --noEmit -p tsconfig.json` y `-p tsconfig.cli.json`, **exit 0** los dos y bitácora sin un diagnóstico, sobre árbol congelado. `npx eslint` sobre los archivos tocados: exit 0. **No corrido:** `npx vitest run` completo —queda al cierre de rama, primera de las dos permitidas—; y no hay build de imagen, así que nada de esto se ha visto pintado en producción.

**Esquema, que es lo que hay que saber antes de autorizar un deploy.** `drizzle/0083_dietas_guardadas.sql` **no está aplicado**: `el_gallinero` tiene **0 de las 3 tablas nuevas** y su último migración registrada es `drizzle/0083_maestro_completo_llenado.sql` del 2027-01-01. Ojo con la trampa del `.env.local`: `DATABASE_URL` apunta a `127.0.0.1:5432/el_gallinero` y ese puerto **es el contenedor de producción** (`docker port sostenibilidad_db` → `5432/tcp -> 127.0.0.1:5432`; mismo `current_database`, mismos 95 esquemas públicos), así que **no existe una BD de desarrollo separada** donde probar: desde este checkout se toca producción. Lo que sí tiene las tablas es `el_gallinero_test`, el servidor donde corrieron las pruebas de API. Conviven dos archivos `0083_*`: el mío está en git y el de la otra sesión no, y `runPendingMigrations` ordena por nombre de archivo (`getOrderedMigrationScripts`), así que `dietas_guardadas` entra antes y `maestro_completo_llenado` ya figura aplicado y se salta —el orden no rompe, pero **el repo a `HEAD` no reproduce el esquema de producción**, porque las dos migraciones `maestro_*` están fuera de git. Eso se resuelve antes del despliegue y la decisión de renombrar le pertenece a quien las escribió.

**Retroceso.** Nada desplegado: no hay imagen previa que recuperar ni `compose.env` que respaldar. Hoy el retroceso es `git revert` de los diez commits; la migración, al no estar aplicada, no exige dump. Para el despliegue sí: `pg_dump` de `sostenibilidad_db/el_gallinero` antes de aplicar 0083; el cambio es aditivo (tablas nuevas, ninguna columna ajena tocada), así que retroceder la app deja las tablas intactas y vacías.
### Cierre del mismo incremento (2027-01-01): entra **0085** junto con 0083 (todavía sin imagen; el despliegue está al final)

La corrida completa que el plan exigía al cerrar la rama pagó su costo: `24 archivos fallidos | 178 pasados`,
`53 casos fallidos | 1 731 pasados`, 1 552 s. Quince de los 53 eran del mismo tronco y eran míos:
`purgeTestFarm` → `prepare_farm_lifecycle_purge` reventaba con `permission denied for table feed_diet_items`,
porque `drizzle/0083_dietas_guardadas.sql` creó dos tablas con `farm_id` sin el vestido que `drizzle/0036` aplica a
todas las de su tipo. Al root-causear salió el par de defectos hermanos: las mezclas no tenían RLS forzado (la
aislación quedaba en la consulta, no en la base) y el borrador anónimo escribía por `@/db`, que en producción
rechaza toda conexión sin `runWithFarmContext` —el enlace público habría caído a 500 en el primer click real.

**Qué cambia para el despliegue.** Ya no es una migración, son dos: `0083_dietas_guardadas.sql` y
`0085_dietas_rls_y_purgador.sql`, ambas registradas en `ORDERED_MIGRATION_SCRIPTS` y ambas verificadas sobre una
copia restaurada del dump de producción (`RESTORE=0`; `npx tsx src/db/migrate-prod.ts` → `Aplicadas: 3, Omitidas:
89`, segunda corrida `Aplicadas: 0, Omitidas: 92`; en la copia `feed_diets`/`feed_diet_items` `rls=t/forzado=t` y
`public_ration_drafts` `f/f`). La 0085 termina en un bloque `do $$ … $$` que **aborta la transacción** si alguna de
las ocho condiciones no quedó puesta, así que un despliegue a medias no es posible: o las mezclas quedan vestidas,
o `db:migrate` falla en voz alta. Antes de aplicar hay que tomar `pg_dump` nuevo —el verificado es el de las 01:17,
`backups/db/pre-0083_dietas_guardadas-2027-01-01.dump`.

**Riesgo nuevo que hay que conocer.** Con `FORCE ROW LEVEL SECURITY`, cualquier lectura o escritura de
`feed_diets` / `feed_diet_items` fuera de `runWithFarmContext` devuelve cero filas en vez de todas; el pool de
negocio ya exigía el contexto, así que ningún camino conocido cambia de comportamiento. El trigger
`farm_lifecycle_write_guard` puede responder `FARM_LIFECYCLE_BLOCKED` si se intenta guardar una mezcla de una finca
en cierre o purgándose —es el mismo contrato de `feed_programs`, pero ahora también aplica acá. El rol tenant perdió
todo permiso sobre `public_ration_drafts` (no lo usaba nadie; es lo que devuelve verde la invariante de
`tests/reference-catalog-privileges.test.ts`) y el rol de control ganó `SELECT, INSERT, UPDATE, DELETE`.

**Retroceso.** `git revert` de los once commits deja la app como estaba y las tablas intactas; desvestir la base no
tiene por qué automatizarse —bastaría `DROP POLICY/TRIGGER` y los `REVOKE` de 0085— pero tampoco hace falta: sin
aplicar 0083 no hay datos que recuperar y con 0085 aplicado las tablas siguen vacías para cualquier versión previa
del código.

**Lo que quedó verde al cerrar.** `dietas-guardadas-migracion` 10 casos (cuatro nuevos: catálogo de RLS/policies,
la sonda del purgador en `SET LOCAL ROLE` revertida, el reparto tenant/control del borrador y el pin de que la
librería habla con `@/db/control` y de que 0085 está en la cola) + `public-racion-borrador` 9 +
`reference-catalog-privileges` 6 = **25/25**; `program-apply` 7 + `superadmin-tenants` 3 = **10/10**; `tsc` de las
dos configuraciones y `eslint` de los archivos tocados, **exit 0**. Quedan por fuera, con su causa escrita en
`docs/plan-dietas-guardadas.md` §12: las dos migraciones `maestro_*` fuera de git (rompen `db-bootstrap` y
`db-migrations-runner` solo en este checkout), las bandas de conteo que mueve la curación del maestro, el 500
ambiental de `superadmin-tenants` por agotamiento de conexiones y los siete casos de `diet-options` que necesitan
más de los 30 s del techo configurado.

### Despliegue del 2027-01-01: `biocorral-app:46eecff` — mezclas guardadas vivas en biocorral.iwage.co

Rango `07f77e5..46eecff`: **16 commits, 40 archivos, 6 635 inserciones y 118 supresiones** contados uno por uno: diez de
código del incremento (`c2a5eeb`…`21d8c9d`), cuatro de spec y plan (`77c86ca`, `f54081e`, `896b39b`, `635c2cf`), uno
de bitácora previa (`17f9415`) y el vestido 0085 (`46eecff`). Imagen de 1,75 GB
construida desde worktree desprendido (`git worktree add --detach /tmp/build-46eecff 46eecff`,
`docker build --build-arg BUILD_REVISION=46eecff`, `BUILD=0`, ~19 min). El orden fue el de la regla de la tanda
`80b5ead`: **primero migrar, después cambiar imagen**, porque el código nuevo lee `feed_diets` y sin las tablas la
ruta caería con `42703`.

**Respaldo y migración, en ese orden.** `docker exec sostenibilidad_db pg_dump -U admin -Fc el_gallinero` →
`backups/db/pre-0085_dietas_rls-2027-01-01_0227.dump` (3 378 323 B; lo único que dijo fue el aviso conocido de
`collation version mismatch`). La migración corrió contra la base viva desde `/tmp/migrate-46eecff` —worktree
limpio del commit, con su copia de `.env.local` y `node_modules` enlazado— y **no** desde el árbol de trabajo, que
tiene los dos `0083/0084_maestro_*` sin rastrear: correr desde ahí habría vuelto a aplicar sobre producción una
migración de datos ajena cuyo checksum puede no coincidir con el de la que se aplicó. Resultado
`npm run db:migrate`: `Aplicadas: 2, Omitidas (sin cambios): 88` (`drizzle/0083_dietas_guardadas.sql`,
`drizzle/0085_dietas_rls_y_purgador.sql`); segunda corrida `Aplicadas: 0, Omitidas: 90`. Estado medido en la base
viva: `feed_diets` y `feed_diet_items` `rls=t/forzado=t`, `public_ration_drafts` `f/f`, 4 policies, 2 triggers
`farm_lifecycle_write_guard`, `has_table_privilege` → purgador `true`, control sobre el borrador `true`, tenant
`false`. Las tablas de mezclas están **vacías** (0 filas), así que el cambio no tocó dato de ninguna granja. El
worktree de migración se retiró con su copia del `.env.local` dentro.

**Cambio de imagen.** `BIOCORRAL_IMAGE` de
`/home/ubuntu/negocio/secrets/biocorral-compose/compose.env` de `biocorral-app:07f77e5` a `biocorral-app:46eecff`,
previo respaldo `/tmp/compose.env.pre-46eecff.bak` (mismas 5 claves, verificado por `diff` de nombres).
`docker compose --env-file …/compose.env -f deploy/biocorral.production.yml up -d --wait` → `app`, `scheduler`,
`valkey` y `proxy` **Healthy**; el servicio `app` y el `scheduler` comparten `${BIOCORRAL_IMAGE}`, así que la
sonda nocturna quedó en el mismo código.

**Salud en vivo, medida desde el dominio y no desde el laboratorio.** `/` 200, `/formulador` 200, `/api/health`
200, `/login?next=%2Fformulador` 200. El camino anónimo —que es el que estaba roto y solo se veía en producción—
probado de punta a punta: `POST /api/public/racion/guardar` con `especie=gallina&etapa=gallina_postura&…&precio=2500`
devolvió **200** con `{"ok":true,"token":"Vfgy…layy","enlace":"/formulador?borrador=Vfgy…layy",
"expiraEn":"2027-04-01T02:45:04.862Z"}` —noventa días, 32 caracteres, y el pool de control escribiendo sin
contexto de granja; antes del fix esto era un 500 en el primer click—. `GET` del token devolvió 200 con la cadena
de consulta y el costo recalculado por el servidor (`kilo 2423,96`), y un token inexistente del mismo largo
respondió **404** con el cuerpo genérico, así que no se pueden enumerar enlaces. El rechazo por precio faltante
también se vio en vivo con su mensaje real (400 «Escribe el precio de referencia por kilo…»), y la fila de prueba
se borró después: la tabla quedó en 0 renglones.

**Lo que NO se probó en vivo, dicho en claro.** Todo lo que exige sesión quedó verificado solo contra la base de
pruebas: `POST/GET /api/formulador/dietas`, `/[id]/activar`, el `DELETE` que protege la activa, la nota de origen
en Inventarios con su «Deshacer», y la pasada autenticada de `/formulador` a 1 440 px que viene pendiente desde
`aab26af`. Fabricar una cuenta de demostración escribiría datos reales en la finca de alguien, así que se prefiere
reportar el hueco a llenarlo con datos inventados. El reclamo del borrador al crear cuenta tampoco está: las
columnas `claimed_farm_id` y `claimed_diet_id` viajan sin escritor (§12.9 de la spec).

**Retroceso.** Volver a `BIOCORRAL_IMAGE=biocorral-app:07f77e5` con la copia de `compose.env` y `up -d --wait`: la
imagen vieja sigue instalada y las tablas nuevas, al estar vacías, no estorban a ningún código anterior. Si además
se quisiera desvestir la base, son `DROP POLICY`/`DROP TRIGGER` y los `REVOKE` de 0085 —no hace falta, y hay dump
de por medio.

**Disco.** El build dejó **91 % usado, 19 GB libres**. Siguen instaladas a la espera de autorización para podar
`biocorral-app:cedafe1` (1,74 GB, ya sin uso) y `07f77e5` (1,74 GB, que es el retroceso de esta tanda y no se toca
hasta confirmar que 46eecff aguanta).
