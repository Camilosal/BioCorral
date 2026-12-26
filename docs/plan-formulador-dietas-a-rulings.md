# Cierre del sub-proyecto A — reporte de rulings

**Qué es esto.** El registro de las decisiones que tomaron el spec y el plan sin tomarlas, para que una
revisión independiente pueda discutirlas sin reconstruir la sesión. No repite `plan-formulador-dietas-a-catalogo.md`
(el qué) ni `plan-formulador-dietas-a-ejecucion.md` (el cómo): aquí solo hay decisiones, por qué se tomaron,
qué cuesta si están mal, y qué quedó sin verificar.

**Resultado.** 31 commits de `0b5dd99` a `9e2148a`. El maestro de alimentos pasa de 126 filas planas a
84 alimentos agrupados con procedencia por campo, el no-ofrecimiento de las filas de condición y referencia
llega a la UI y al servidor, y la ficha cita de dónde sale cada número. Ejecución: los 12 tasks del plan con
su revisión, más cuatro tandas cruzadas (batch 9-11, revisión final de rama, ola de fixes, re-revisión
acotada). Suite completa verde sobre el commit de cierre: 170 archivos y 1279 tests pasaron, 0 fallos. Los
4 archivos y 5 tests omitidos son los mismos de la corrida base (`6b8910c`), no algo introducido acá.

## Rulings de datos y vocabulario

| # | Decisión | Por qué | Costo si está mal |
|---|---|---|---|
| A-1 | Agrupar con **columnas en la misma tabla** (`base_label`, `fraction`, `state`, `row_role`), no con tabla de padres. | Dictamen del usuario; evita un join y deja el curado al alcance del instrumento de parcheo. | Si el padre necesita atributos propios (nutrientes heredados, alias), hay que migrar de nuevo. |
| A-2 | `row_role` es vocabulario cerrado de tres valores (`alimento`, `condicion`, `referencia`) con CHECK en la BD. | El plan los describía mal; medir las 126 filas dio exactamente tres comportamientos distintos. | Un rol nuevo requiere migración; es deliberado que agregar uno cueste. |
| A-3 | `fraction` y `state` **no** tienen CHECK en la BD: el vocabulario cerrado vive en `src/lib/feeding/feed-master-csv.ts` y lo aplica el cargador. | El CHECK habría obligado a migrar por cada fracción nueva; el cargador ya rechaza lo desconocido. | Una fila escrita por fuera del cargador puede escapar del vocabulario (30 filas con `fraction IS NULL` son legítimas). |
| A-4 | Las etiquetas visuales están **atadas por tipo** (`Record<FeedFraction, string>`) al vocabulario, con caída al valor crudo en runtime. | Un valor nuevo sin etiqueta no compila; una palabra que ya está en la BD no rompe la pantalla. | Si el tipo se afloja a `Record<string, string>`, el control desaparece silenciosamente. |
| A-5 | `Batata` (IG-039/040) y `Batata / camote` (IG-061) se unifican en un solo literal. | Eran dos cubos para la misma planta; el recuento publicable dependía de eso. | Si el curador quería separar camote de batata, hay que volver a dividirlos. |
| A-6 | El «85 bases» del spec §32 **no** aparece como hecho en ningún archivo. | No es verificable desde el CSV; medido, son 84 grupos y 86 etiquetas de padre. | Ninguno: se reemplazó por el número medido. |
| A-7 | El número publicable de la cabecera es el que muestra la pantalla, no `count(DISTINCT base_label)`. | La pantalla filtra por rol y por granja; el count afirmaría algo que el usuario no puede ver. | Si mañana la cabecera cambia de criterio, hay que revisitar la frase. |
| A-8 | «23 celdas de energía» no es «23 alimentos»: la frase publicada dice **20 alimentos ofrecidos con EM**, y nombra los tres excluidos (IG-115, IG-119, IG-037). | Dos minerales traen energía bruta 0 y una fila es `referencia`; contar celdas inflaba la cifra. | Ninguno: es corrección de exactitud. |
| A-9 | La base de energía es **AMEn de gallo** ( Fedna/INRAE para aviar de postura). | Es la cifra que sostiene el catálogo de 3 660 kcal usado por el plan. | Si el formulador de B usa AMEn de pollo de engorde, hay que recalcular el piso de cobertura. |
| A-10 | Prohibido aproximar una URL de fuente: si la ficha específica no abre, no se cita. | Citar una página que no publica ese valor es afirmar lo no verificado. | Dos URLs (feedipedia y feedtables) no fueron comprobables desde esta red; quedan marcadas como no verificadas abajo. |
| A-11 | Las correcciones de citas van en un parche propio (`curacion-urls.json`), no editando los seis JSON de curación. | El parche es auditable y reversible; reescribir los JSON perdería la trazabilidad del pase. | Más archivos en el workspace; cero riesgo en el CSV. |

## Rulings de alcance

| # | Decisión | Por qué | Costo si está mal |
|---|---|---|---|
| B-1 | El candado duro (FK o `CHECK row_role='alimento'` sobre `standard_catalog_id`) **es de B**, no de A. | Es una migración que toca el esquema que el formulador va a definir; A entrega el dato y tres guards de aplicación. | Hasta B, una fila puede quedar ligada a un padre degradado sin que la BD lo impida. |
| B-2 | Las ~200 bodegas ligadas al maestro que existían antes de la marca **no se reatribuyen**. | No hay registro de cómo nació cada valor; reatribuir sería adivinar por igualdad de números, que es justo lo que el diseño rechaza. | Esas fichas citan sus números como propios. El changelog lo dice explícitamente. |
| B-3 | `src/lib/novedades.ts` no se toca en el cierre de A. | La Tarea 12 manda documentar, no publicar; novedades es superficie de aviso a usuarios y su contenido depende de despliegue. | El cambio no aparece en el inbox hasta que se publique como novedad. |
| B-4 | El componente compartido de tarjeta **no** se extrae dentro de A; se unifica solo el armazón, el encabezado de grupo y el bloque de no-ofrecidos. | Cuatro piezas quedaron separadas a propósito (otro dato, otro contenedor, otro estado). | Dos pantallas con markup parecido; si divergen, la revisión de B lo ve. |

## Rulings de proceso

| # | Decisión | Por qué | Costo si está mal |
|---|---|---|---|
| C-1 | El oráculo de la prosa lo escribió el controlador, no el verificado. | Un verificador que genera su propia expectación solo comprueba que repitió el dato. | Sesgo si mi instantánea estaba mal; quedó mitigado porque el batch releyó la fuente. |
| C-2 | El batch 9-11 se auto-representó en cuatro commits (D1, D2, D3, alineación). | Once tasks del mismo shape en un solo dispatch; la separación por task no aportaba un punto de revisión extra. | Bisect más grueso en el histórico de curación. |
| C-3 | El batch 9-11 no tocó el CSV hasta cerrar el pase de prosa. | Dos agentes escribiendo el mismo archivo con forma de parche distinto garantiza conflicto. |Serialized, más lento; cero pérdida. |
| C-4 | Dos anclas se reubcaron en vez de aflojarse (`grupo.opciones.map`, identidad del grupo). | El revisor tenía razón: pasaban verdes aunque la página no usara la pieza compartida. | Si la reubicación cambia de nuevo, hay que volver a moverlas. |
| C-5 | La ola de fixes fue **una** tanda, no una por hallazgo. | Doce hallazgos de dos revisiones sobre los mismos archivos; tandas separadas habrían peleado por el árbol. | Un diff grande (6 commits, 23 archivos) para la re-revisión. |
| C-6 | El paso 6 de la ola y el cierre de I-1 los ejecutó el controlador. | El ejecutor agotó los 300 turnos del harness dejando el árbol coherente pero roto por un import; re-despachar habría vuelto a gastar turnos reconstruyendo contexto. | Se pierde la independencia del autor en esos dos pasos; la compensación es que cada ancla se rompió por mutación antes de commitar y una revisión independiente midió el resto. |
| C-7 | No se enmiende `73f1e97` ni `a691ee0` para corregir mensajes de commit inexactos. | Reescribir historia publicada no mejora el árbol y borra la trazabilidad de la revisión que los citó. | Dos mensajes de commit afirman de más («siete de las nueve», «los cinco dumps se regeneran desde `gallinero_ci`»); la corrección vive en este archivo y en el ledger. |

## Ruling revocado durante la ejecución

`progress.md:1026` afirmaba que la ficha ya mostraba de dónde sale cada número. **Falso** para el camino
principal hasta `9e2148a`: verifiqué las líneas de render sin recorrer el POST que produce la fila. La
UI copia los números del maestro al formulario, así que la celda llegaba llena, la marca quedaba vacía y
la ficha citaba «registrado en esta ficha» un dato de tabla.

Lección consignada: una afirmación sobre *cómo se etiqueta un dato* se verifica caminando la escritura que
produjo ese dato, no leyendo el componente que lo pinta. Las dos anclas nuevas de `9e2148a` (contrato de
fuente en `AlimentacionTab` y body reconstruido campo por campo) existen porque ni el plan ni la ola de
fixes cubrieron ese camino.

## Verificaciones NO hechas

- **Cuatro comprobaciones visuales en navegador** (picker, grid, ficha y explorador sobre la pantalla
  real). Bloqueadas: el harness e2e del repo está inoperante (`docs/CI_GITHUB_ACTIONS.md:28`: baseURL 3001
  contra servicio 4327) y no hay credenciales de demo en ninguna BD alcanzable. No se fabricaron capturas.
- **Round-trip del cargador** `{"inserted":126,"skipped":0}` sobre `el_gallinero_test`: esa BD no existe en
  el puerto 5433 y verificarlo exige TRUNCAR una BD compartida. Sustituto: concordancia exacta CSV ↔ BD ↔
  dump canónico medida por la re-revisión.
- **Regeneración de los cinco dumps desde `gallinero_ci`**: el generador aborta porque ese catálogo está
  vacío en la BD de CI (M-1). Lo que sí se verificó es que la salida es determinística tras quitar el
  timestamp de la cabecera.
- **Dos URLs de fuente** (feedipedia para IG-014/IG-026 y las fichas de feedtables para los rangos
  2950-3360 / 2400-2810): timeout y 503 desde esta red. La de FAO medida en HTTP 200.

## Evidencia reproducible

```bash
# Suite completa sobre 9e2148a (2ª y última corrida permitida).
DATABASE_URL=postgresql://gallinero_ci:ci_only_not_a_secret@127.0.0.1:5433/gallinero_ci \
  DEMO_ADMIN_PASSWORD=ci_local_test_only_12345 npx vitest run --pool=forks --reporter=dot
# SUITE-2: Test Files 170 passed | 4 skipped (174) · Tests 1279 passed | 5 skipped (1284) · 750 s

# Los cuatro archivos del contrato de procedencia, con las 3 anclas nuevas.
npx vitest run tests/feed-composition-provenance.test.ts tests/feed-catalog-agrupacion-ui.test.ts \
  tests/feed-catalog-grouping.test.ts tests/feed-master-csv.test.ts \
  tests/standard-feed-catalog-validation.test.ts --pool=forks --maxWorkers=3 --reporter=dot
# 5 archivos / 104 tests verdes (medido antes del commit 9e2148a)

# Cobertura y rol del maestro, y que nada ajeno entró al rango.
psql "$CI" -Atc "select count(*), count(*) filter (where row_role='alimento') from feed_master_items"
git diff --stat 7812a05..HEAD
```

`npx tsc --noEmit` y `npx eslint` sobre los archivos tocados: exit 0 en el árbol de `9e2148a`.
