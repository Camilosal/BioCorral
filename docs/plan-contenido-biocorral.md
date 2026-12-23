# Plan de contenido — BioCorral

Documento de trabajo para la web pública y el contenido de captación. Se apoya en los activos reales del repositorio y en el [plan integral](plan-integral-biocorral.md); no duplica decisiones ya tomadas, las referencia.

Fecha de corte: 2026-12-21. Cada pieza publicada se registra en el [registro de cambios](#10-registro-de-cambios) de este mismo documento.

## 1. Diagnóstico (con números, verificado el 2026-12-21)

| Activo | Estado real | Medida |
| --- | --- | --- |
| `/recursos/herramientas/costo-por-huevo` | Regular | 82 líneas de componente |
| `/recursos/herramientas/presupuesto-seguimiento` | Regular | 62 líneas de componente |
| `/recursos/herramientas/p1` (formulación de proyectos) | **Avanzada** | Reutiliza `ProjectFormulator`, dentro de los ~1.500 líneas de `/planeacion` |
| `/funcionalidades` | Una sola página narrativa | 239 líneas, 12 subtítulos, sin página por módulo |
| `/guia` | Casi vacía | 34 líneas, sin subtítulos ni enlaces |
| `/ayuda` | Casi vacía | 65 líneas, 4 enlaces |
| `/planes` | Enxuta | 41 líneas |
| `/bitacora` | Sólida | 8 artículos publicados en `src/lib/bitacora-content.ts` |
| `/recursos/novedades`, `/realidad-campo`, `/open-source` | Existentes | 208 líneas en open-source; el resto fino |

**Lección de P1**: lo que funciona es publicar un componente real del producto en la web, no escribir una página alrededor de un producto que no se ve. Ese es el patrón que se replica a partir de ahora.

## 2. Regla de oro

**Ninguna página nueva sin un dato propio, una captura real, una fórmula del repositorio o un caso verificable.** Si una página se puede escribir sin eso, se elimina del plan. Lo no verificado no se afirma: ni precios de terceros, ni reseñas, ni cifras de pilotos sin evidencia con período y consentimiento.

## 3. Posicionamiento

**BioCorral es la app de granja mixta colombiana que sabe calcular**: seis especies (gallina, pollo, codorniz, pato, conejo, cuy), parámetros zootécnicos reales, contabilidad analítica por especie y lote, y cumplimiento del marco sanitario ICA/MADR.

| Diferenciador | Evidencia verificable | Qué NO prometemos |
| --- | --- | --- |
| Especialidad, no inventario de especies | [Fórmulas y cálculos](formulas-y-calculos.md), 16 secciones de parámetros | Manejar "1.200 especies" ni fauna ajena al trópico colombiano |
| Gina en los canales del productor | Telegram (parte diario) y WhatsApp (distribución editorial), decisión D3 | Un asistente que decide por el productor |
| Campo real: sin señal, QR y normativa | PWA offline-first con caché `gallinero-app-*`, QR por estación, bloqueos por tiempo de retiro | Funcionar sin electricidad ni sin el cierre diario |

## 4. Superficie de contenido

Cuatro capas con intención de búsqueda distinta. "Estado" usa tres valores: **existe**, **fino** (existe pero insuficiente), **nuevo**.

### A · Producto: describir lo que la app hace

| Pieza | Objetivo | Estado |
| --- | --- | --- |
| Hub de funcionalidades | Ordenar y enlazar | existe (una sola página) |
| **Una página por módulo** — registros por especie, alimentación y cobertura, sanidad y bloqueos de retiro, inventarios y PEPS, finanzas y contabilidad analítica, incubación y reproducción, compostaje y gallinaza, offline y QR, multi-usuario y permisos, Torre de Control y cohortes, escuela, exportaciones | Cada página: qué resuelve, captura real, flujo en 3 pasos, enlace a su guía y su calculadora, y qué **no** hace | nuevo |
| Tour del producto (primera semana) | Mostrar el producto real en secuencia, aprovechando el hilo ya escrito en `/funcionalidades` | nuevo |
| Demo con datos de ejemplo | Probar sin crear cuenta, patrón de P1 | nuevo |
| Páginas por especie (6) y por perfil de comprador | Reunir módulo + guía + calculadora por caso de uso | nuevo |

### B · Cómo se hacer: centro de ayuda

| Pieza | Objetivo | Estado |
| --- | --- | --- |
| How-to con capturas paso a paso | FarmKeep publica 15 artículos de ayuda; nosotros casi nada | nuevo (hoy `/guia` y `/ayuda` son casi vacías) |
| Glosario técnico | FCR, HD%, HAA, PEPS, NTC 1240, gallinaza, punto de equilibrio, subsidio cruzado | nuevo |
| FAQ ampliada con lo que llega a soporte | Recuperación de cuenta, cierre diario, offline, QR | fino |
| Página de borrado de cuenta y tratamiento de datos | Obligación legal y señal de confianza | nuevo |

### C · Autoridad y confianza

| Pieza | Objetivo | Estado |
| --- | --- | --- |
| **Metodología y fuentes** | Cómo calculamos, contra qué norma (ICA, NTC, AGROSAVIA), límites del cálculo. Lo que FarmKeep no tiene | nuevo |
| Pilar de normativa | Res. 3650-3652/2014, 12486/2023, MADR 205/2022, ICA 16409/2024, 8452/2025, Res. 30292/2017, NTC 1240; enlaza las guías ya escritas y advierte que es guía operativa, no asesoría legal | nuevo |
| Open-core y API | Conectar `/open-source` con el uso real y el estándar de datos CC BY-SA 4.0 | existe |
| Novedades por versión | Qué cambió, para quién, fecha; alimenta el JSON-LD `SoftwareApplication` | fino |
| Kit de prensa | Logo, descripción corta, datos verificables, contacto — para que las menciones externas sean fáciles | nuevo |
| Transparencia comercial | Precios idénticos a `/planes`, cómo se factura, condiciones de la prueba | fino |

### D · Conversión y distribución

| Pieza | Objetivo | Estado |
| --- | --- | --- |
| Comparativas honestas | "BioCorral vs planilla de Excel"; "app de granja mixta en Colombia: qué revisar", reconociendo la amplitud de especies de productos como FarmKeep y dónde gana la especialidad. Citar precios de terceros solo con fecha de verificación | nuevo |
| Casos y testimonios | Nombre, lugar, período, cifra verificable, foto real | **bloqueado por consentimiento (D7)** |
| Instituciones y cohortes | Torre de Control, seis meses o más (D2), para escuelas, proyectos y gremios | nuevo |
| Aliados | Fichas de alianzas reales (tipo `/partners` de FarmKeep) | nuevo |
| Descargables | Planilla de registro diario y checklist de bioseguridad ICA en PDF | nuevo |
| Escuela y Formación | Extracto público de una microlección por semana, con enlace a la app y sincronización con Formación | existe (app) |

## 5. Calculadoras: rehacer con el patrón P1

Las dos existentes se rehacen publicando el componente real de la app (como P1 con `ProjectFormulator`), no un formulario simplificado. Cada una cita su fórmula del [documento de fórmulas](formulas-y-calculos.md) por código.

| # | Herramienta | Fuente | Estado |
| --- | --- | --- | --- |
| H04 | Costo por huevo y por cubeta | Finanzas y contabilidad analítica | rehacer; añadir calibres NTC 1240 |
| H05 | Punto de equilibrio unitario | Finanzas y contabilidad analítica | publicada 2026-12-21 |
| H06 | Cobertura de alimento en días por lote | Alimentación + INV-06 | rehacer |
| H07 | Conversión alimenticia (FCR) | Zootecnia y Alimentación | nuevo |
| H08 | Mortalidad y ajuste de parvada | Ciclo de vida y parvada | nuevo |
| H09 | Saldo PEPS de huevo | INV-02, HUE-08 | nuevo |
| H10 | Valor comercial del día | HUE-07 | nuevo |
| H11 | Incubación y gestación por especie (6) | Reproducción e incubación | nuevo |
| H12 | Días de retiro farmacológico y bloqueo de venta | Sanidad y bioseguridad | nuevo; marcar apoyo, no asesoría legal |
| H13 | Madurez del compost y plan de vueltas | Gallinaza y compostaje | **pendiente de parámetros del productor**; no publicar con valores inventados |

Criterio de aceptación por calculadora: resultado en menos de 4 interacciones, fórmula citada, alto contraste para luz solar, ningún dato de granja sale del navegador, y la llamada a la app aparece después del resultado, no antes.

## 6. Entidad, marcado y accesibilidad

- **JSON-LD por plantilla**: `SoftwareApplication` (con `featureList`, capturas y ofertas reales), `Article` con autor y fechas reales, `HowTo` para calculadoras, `FAQPage` solo con preguntas visibles en la página, `Organization`/`WebSite` con `@id` estables compartidos con el ecosistema Iwagé.
- Nada de marcado que la página no muestre. Sin reseñas, precios ni horarios inventados.
- **Texto principal legible en el HTML sin JavaScript**; Open Graph 1200×630 y `alt` descriptivo; una sola H1 por página.
- Sitemap e IndexNow al publicar; ninguna URL del sitemap puede redirigir, dar 404 ni llevar `noindex`. Diagnosticar los 403 en clientes automatizados antes de atribuirlos al rastreo.
- Sin duplicación entre marcas hermanas sin canónica ni adaptación real.

## 7. Distribución

| Canal | Uso |
| --- | --- |
| Gina en Telegram | Parte diario de la granja (decisión D3) |
| Gina en WhatsApp | Distribución de la pieza semanal (decisión D3) |
| IndexNow + sitemap | Indexación al publicar |
| Search Console y Bing | Detectar "descubierta sin indexar" y medir |
| Escuela/Formación | Circuito de aprendizaje hacia la app |

## 8. Medición y cadencia

- **Línea base de 2 semanas antes de fijar metas** (decisión del plan integral).
- Indicadores: visitas que pasan de página de producto a herramienta, cálculos completados, demos iniciadas, primeros registros atribuidos, continuidad a 7 días.
- Cadencia: una pieza principal semanal como objetivo interno (decisión D5); derivados según canal disponible.
- Revisión mensual de conversiones y enlaces rotos; revisión trimestral de la arquitectura.

## 9. Riesgos y bloqueos

| Riesgo | Tratamiento |
| --- | --- |
| Casos sin consentimiento (D7) | Bloqueado; ningún caso con cifras hasta tener autorización expresa |
| Kit QR sin alcance confirmado (D8) | No prometerlo como servicio |
| H13 sostenibilidad en pausa (D6) | Dejar el compost fuera del primer corte |
| Parámetros de compost y KPI sin valor en producción | Registrarlos en Configuración › Catálogos › Parámetros antes de publicar H13 y los KPI |
| 403 en clientes automatizados | Diagnosticar antes de publicar el pilar normativo |
| Páginas sin dato propio | Se eliminan; es la regla de oro |

## 10. Registro de cambios

Cada publicación o cambio mayor se registra con fecha de publicación y fecha de verificación. Sin registro no se puede atribuir causa a efecto.

| Fecha | Pieza | Acción | Verificado por |
| --- | --- | --- | --- |
| 2026-12-21 | H05 · Punto de equilibrio unitario (`/recursos/herramientas/punto-de-equilibrio`) | Publicación con patrón P1: fórmula FIN-05 compartida app/web, fichas FIN-05/06 corregidas | 2026-12-21 |
| 2026-12-22 | Comparativo FarmKeep vs BioCorral (`/bitacora/farmkeep-vs-biocorral`) | Publicación citando solo lo verificado en farmkeep.com (URL y fecha 2026-12-22), reconociendo su amplitud de 1.200+ especies | 2026-12-22 |
| 2026-12-22 | Páginas de módulo modelo: sanidad-bloqueos-retiro y finanzas-contabilidad-analitica | Patrón A con captura real 1200×750, flujo 3 pasos, guía, calculadora y qué no hace | 2026-12-22 |
| 2026-12-22 | Ola 1 de módulos: registros-por-especie, alimentacion-y-cobertura, inventarios-y-peps | Tres páginas con capturas reales del producto (datos demo), guía por página y calculadora de costo por huevo en inventarios-y-peps | 2026-12-22 |
| 2026-12-22 | Ola 2 de módulos: incubacion-y-reproduccion, compostaje-y-gallinaza, offline-y-qr | Tres páginas con capturas reales del producto (datos demo) y guía por página; hub de funcionalidades migrado a enlaces múltiples por tarjeta | 2026-12-22 |
| 2026-12-23 | Ola 3 de módulos: usuarios-y-permisos, exportaciones-y-conectores, escuela-biocorral | Tres páginas con capturas reales del producto (datos demo), flujo de 3 pasos, guía por página y límites declarados. "Torre de Control y cohortes" queda fuera de la ola: no existe como pantalla, solo como copy de pricing marcado `not_available` | 2026-12-23 |
| 2026-12-23 | Ola 4 · `/especies` + seis páginas por especie (gallina-ponedora, pollo-de-engorde, codorniz, pato, conejo, cuy) | Mismo patrón A sobre `SurfacePageBody` (reutilizado, no duplicado). Cada cifra salió de la columna filtrada de *Parámetros productivos por especie* en `/configuracion/catalogos?tab=especies` — la única pantalla con datos reales de las seis especies; ninguna página afirma números que la tabla mostrara vacíos. Descubribilidad en hub, footer, menú y `/funcionalidades`; las seis rutas en sitemap con `lastModified`. Faltante de la ola: páginas por perfil de comprador | 2026-12-23: `tsc --noEmit` limpio; 29 tests focales verdes (`species-pages`, `module-pages`, `seo-sitemap-og`, `launch-legal`); curl de las 6 rutas con los cinco bloques y 404 para slug inexistente; Playwright confirma los cinco bloques en DOM, capturas 1200×750 decodificadas y sin scroll horizontal a 390 px |
| 2026-12-23 | Ola 4 (cierre) · `/perfiles` + seis páginas por perfil de comprador (hogar, ingresos, diversificacion, sanidad-bienestar, aprender-en-campo, grupo-asociacion) | Los perfiles no se inventan: son `FARM_PURPOSE_CATALOG` (`src/lib/onboarding.ts`), las mismas opciones que pregunta el onboarding. Cada página mide una pantalla que ninguna página de módulo usó — Soberanía Alimentaria, Ventas, Adquisiciones, Calendario Sanitario, `/manual`, Clientes y Proveedores — y cita solo lo que la captura muestra; donde la granja demo marcaba cero (`$ 0` de ahorro familiar, `$0` de inversión, contactos en 0) la copia declara el límite en vez de estimarlo. `sostenibilidad` queda diferida: su única pantalla es la del módulo de compostaje, ya documentada. Sanidad va sin calculadora porque H12 (días de retiro) no existe todavía. `SurfacePageBody` ganó un enlace opcional al módulo documentado, sin cambiar la salida de las 17 páginas previas | 2026-12-23: `tsc --noEmit` limpio; 39 tests verdes (`buyer-profiles`, `species-pages`, `module-pages`, `seo-sitemap-og`, `launch-legal`); curl de las 6 rutas + hub con los cinco bloques, assets 200 `image/webp` y 404 para slug inexistente; Playwright confirma los cinco bloques, el enlace de módulo correcto por perfil, capturas decodificadas y sin scroll horizontal a 390 px. Las citas textuales (eyebrows de `hero-themes`, contadores, columnas, avisos rotativos de `behavioral-nudges`, «54 de 54 guías», «Diario · 5 min, Inventario vigente hoy: 14 animales (5 gallinas, 5 en postura · 4 gallos · 1 lote)») se verificaron contra el DOM en vivo, no contra la memoria |
| 2026-12-23 | Ola 5 · Tour del producto, primera semana (`/tour`) | Seis pantallas en el orden del hilo «Arranque, rutina diaria y cierre» (`GUIDE_WORKFLOWS` → `operacion-diaria`), una por paso: Inicio (`/inicio`), escala y módulos (`/configuracion/modulos`), rutina del día (`/planeacion/calendario`), recolección de huevos (`/produccion/huevos`), alimentación (`/produccion/alimentacion`) y cierre auditable (`/operaciones/cierre`). Cada paso: captura real 1200×750 (`tour-*.webp`, datos demo), «lo que muestra la pantalla» con citas en «comillas» verificadas contra el DOM vivo (contadores, tarjetas, avisos y botones) y «lo que haces ahí» según los controles reales; enlace por paso a su guía del hilo. Donde la granja de ejemplo marca cero la copia lo declara: contadores del cierre en 0 con «Jornada abierta», «Sin precio» en la sustitución hogar y «—» en telemetría sin lecturas. Descubribilidad en footer, nav y `/funcionalidades`; `/tour` en sitemap (semanal, 0.9) y `lastModified`. Nota de medición: la sonda Playwright murió una vez en `/produccion/huevos` por revalidación de navegación («Execution context was destroyed»); la sonda tolerante a navegación lo absorbe con reintento, sin tocar el producto | 2026-12-23: `tsc --noEmit` limpio; 49 tests verdes (`product-tour` con 10 pruebas nuevas, más `buyer-profiles`, `species-pages`, `module-pages`, `seo-sitemap-og`, `launch-legal` como regresión); curl de `/tour` con los seis pasos, seis capturas únicas y las seis guías enlazadas; Playwright confirma 6/6 bloques, seis figuras decodificadas y sin scroll horizontal a 390 px |
| 2026-12-23 | Ola 6 · Demo con datos de ejemplo, sin cuenta (`/demo`) | Primera página interactiva del sitio: el ciclo diario del producto (recolección hogar/venta, ración y cierre auditable) sobre la granja de ejemplo del tour —14 animales, 5 en postura, acumulado 84 huevos— usando los componentes UI reales (`@/components/ui`: StatCard, Input, Button, Badge, EmptyState) y estado local puro sin red. Desviación declarada del «patrón de P1»: `QuickCaptureModal` no se puede publicar tal cual (2854 líneas acopladas a `apiFetch`); la demo compone el kit real en vez de compartir ese componente, y el refactor de extracción queda diferido. Nada se inventa: la ración no recalcula cobertura (queda en los −48 d medidos y el input lo dice), los contadores de Bajas/Ventas COP/Sanidad siguen en cero y los límites se declaran en la propia página; invariantes probadas: sin `apiFetch`/`fetch(` en los tres archivos, cierre que bloquea registros retroactivos y reinicio al estado inicial. Descubribilidad en footer, nav, `/tour` y sitemap | 2026-12-23: `tsc --noEmit` limpio; 60 tests verdes (`demo-sandbox` con 11 pruebas nuevas, más `product-tour`, `buyer-profiles`, `species-pages`, `module-pages`, `seo-sitemap-og`, `launch-legal`); Playwright usa la demo de verdad en el navegador: recolección 2+5 → «Total Huevos · 29 Para el Hogar · 60 Excedentes Venta», ración 4 kg, cierre con botones deshabilitados y resumen «…7 huevos (2 hogar · 5 venta) y 4 kg de ración», reinicio al estado inicial; capturas 1200/390 decodificadas y sin scroll horizontal. Defecto encontrado y corregido en la verificación: las etiquetas largas de las StatCards se cortaban con «…» en la rejilla de 4 columnas (el kit fija `line-clamp-2`); el resumen del día pasó a 2 columnas y las cuatro etiquetas medidas se ven completas |
| 2026-12-23 | Ola 7 · Centro de ayuda: `/glosario`, FAQ ampliada en `/ayuda` y `/borrar-cuenta` | B2/B3/B4 del Track B; B1 (how-to con capturas) queda cubierto por `/guia` (58 guías con pasos y capturas), sin reconstruir. `/glosario`: 8 términos (FCR, HD%, HAA%, PEPS, NTC 1240, gallinaza, punto de equilibrio, subsidio cruzado) en 3 grupos; cada término cita su código real del documento de fórmulas (`ZOO-06`, `HUE-03/04/06/08`, `INV-01/02/07`, `GAL-01/02`, `FIN-02/05/06/11`, `KPI-02/03`) y su fórmula es literal del doc; los enlaces apuntan a rutas vivas (módulos, guías y la calculadora H05). FAQ de `/ayuda` +5 respuestas (recuperación con código de 15 minutos, cierre auditable, modo sin señal con IndexedDB, escáner QR con códigos parciales, borrado de cuenta), cada una amarrada por test al código que la implementa (`api/auth/recover`, `/operaciones/cierre`, `guide-data`) con imagen real y ≤80 palabras (contrato de `launch-legal`). `/borrar-cuenta` declara «No hay botón de auto-borrado en la app» y solo cita mecanismos existentes (`DELETE` de usuarios, cierre de sesiones, Ley 1581); `LEGAL_LINKS` no se tocó (contrato fijado en tests) — la descubribilidad va por footer, nav y `/ayuda`. Hallazgo y defecto corregido: `LandingDesktopNav` (el menú con «Más») era código muerto —ninguna página lo montaba desde su creación—; se conectó en `PublicNavigation` para desktop y el test quedó con el invariante de montaje | 2026-12-23: `tsc --noEmit` limpio; 73 tests verdes (`help-center` con 13 pruebas nuevas, más `demo-sandbox`, `product-tour`, `buyer-profiles`, `module-pages`, `species-pages`, `seo-sitemap-og`, `launch-legal`); curl 200 de las tres rutas con los marcadores renderizados (fórmulas, códigos, «No hay botón de auto-borrado», canonical); Playwright a 1200/390: sin scroll horizontal, 19/19 FAQ abiertas con su respuesta e imagen, menú «Más» operativo con los dos enlaces, footer verificado; capturas decodificadas |
| 2026-12-23 | Ola 8 · Autoridad y confianza: `/metodologia` y `/normativa` | C1/C2 del Track C, escritos solo desde artefactos medidos. **`/metodologia`**: ocho secciones sobre `docs/formulas-y-calculos.md` recalculado en el test (77 fichas `### XX-nn`, 16 secciones, 6 campos por ficha, 13 prefijos de dominio) con 13 citas literales del documento, tabla de 10 anclas *ficha ↔ archivo ↔ símbolo* (HUE-06 `classifyWeightNtc1240`, SAN-02 `assertNoActiveWithdrawal`, GAL-03 `suggestCarbonKg`, SEN-01, FIN-05 `computeUnitBreakEven`, ZOO-01, ALI-03, S1, S5), el origen real de los parámetros (dump canónico con 216 claves, `MissingMasterSettingsError` → HTTP 428, propagación con `db:apply-reference`), la cadena de dependencias por dominio, los 7 pasos de mantenimiento del §16 y cinco límites declarados («No es un motor certificado», «Un valor sin confirmar corta el cálculo», «No sustituye al técnico responsable»). No se afirma licencia CC BY-SA. **`/normativa`**: 12 fichas generadas desde `db/seed/normative-catalog-canonical.sql` (versión `2026.11-REV3`), campo por campo literal de su fila, más `implementa` (archivo + token) y `limite` escritos desde el código. El panel dice el conteo real del catálogo: 12 referencias · **0 verificadas · 11 pendientes** · 5 obligatorias/3 estándares/4 guías, y la captura `catalogo-normas.webp` (1200×820) es la pantalla Configuración › Catálogos › Normas con esa cabecera visible. Honestidad resuelta caso por caso: Res. ICA 30292/2017 publicada como *Antecedente reemplazado* (Res. 094488/2021, base operativa AGROSAVIA), 16409/2024 sin flujo de certificación, 12486 RSPP informativa («no se tramita en BioCorral»), NTC 1240 voluntaria y solo de gallina; cierre con «guía operativa, no asesoría legal». Descubribilidad en `STATIC_ROUTE_LAST_MODIFIED` (sitemap), menú «Más», footer y `/ayuda`. **Defectos encontrados y diferidos** (tocan pantallas privadas y tests que las fijan, no esta ola): (a) el catálogo curado y `src/lib/agent/knowledge.ts:60` siguen afirmando bodega «13 °C–18 °C y 70–80 % HR», contradiciendo `db/seed/reference-settings-canonical.sql:51-54` y `docs/formulas-y-calculos.md:65-66` (10–15 °C · 75–85 % HR) — la página nueva usa el valor canónico y omite el no verificado; (b) la Res. 30292/2017 sigue citada como base del compostaje en `src/app/(app)/kit-campo/page.tsx:282`, `src/app/api/.../entregables-ruta2/route.ts:218`, `src/lib/turnkey-pdf.ts:670,790` y `src/lib/micro-insights.ts:789,803,824`, con `tests/micro-insights.test.ts:180` fijando ese texto. El riesgo §9 «403 en clientes automatizados» sigue abierto: nada de esto está desplegado | 2026-12-23: `tsc --noEmit` limpio; 21 tests verdes (`metodologia-normativa.test.ts`, nuevo) que recalculan las cifras del documento, cotejan las 13 citas, verifican los 12 ids y cada campo contra la fila del seed, comprueban que cada archivo ancla existe y contiene el símbolo, y que ninguna de las dos páginas haga `fetch`; curl 200 en ambas rutas (406 KB / 438 KB) con los marcadores renderizados (incluidos `2026.11-REV3`, `094488`, `16409/2024`, `10–15 °C`, `catalogo-normas.webp`); sitemap con las dos URLs; Playwright a 1200 y 390 px: 0 px de desborde horizontal, 12 fichas, 10 filas de anclas, captura decodificada, badges 11 pendientes + 1 reemplazado, Playwright a 1200 y 390 px: 0 px de desborde horizontal, 12 fichas, 10 filas de anclas, captura decodificada, badges 11 pendientes + 1 reemplazado, y menú «Más»/footer/`/ayuda` exponiendo las dos rutas. Defecto encontrado y corregido en la regresión posterior al commit: `SEO-02` comparó el archivo contra lo declarado y la captura nueva mide 1200×820 en disco, pero al no estar en `OG_IMAGE_DIMENSIONS` recibía el fallback 1200×750 — se registró su tamaño real y `/normativa` pasó a usarla como imagen social (`og:image` 1200×820 verificado por curl); el pin quedó en `metodologia-normativa.test.ts` para que una captura fuera del fallback no vuelva a declararse mal |

| 2026-12-23 | Ola 9 · Kit de prensa (`/prensa`) y novedades por versión (`/recursos/novedades`) | C3/C4 del Track C, ambas medidas contra el repositorio. **`/recursos/novedades`** dejó de ser el estado vacío escrito a mano: ahora es espejo de `CHANGELOG.md` — 4 entradas (1.0.0, 1.1.0, 1.2.0 publicadas + «Sin publicar» en preparación) y 17 cambios, cada uno con `evidencia.archivo` y el fragmento literal que debe aparecer ahí. El test recalcula las cabeceras del changelog y exige igualdad de conjuntos (ni una versión omitida ni una inventada, ni fechas reinterpretadas), que cada cita aparezca literal en su archivo y que `buildSoftwareNode().softwareVersion` salga de `ultimaVersionPublicada()` (1.2.0) en lugar de un literal: el JSON-LD ya no puede desfasarse del changelog. La entrada en preparación conserva el defecto declarado por el propio changelog («Todavía no está desplegado»). No se lee `CHANGELOG.md` en tiempo de render: la etapa runtime del Dockerfile no lo copia, así que el registro vive en `src/lib/novedades.ts` y el pin es la prueba. **`/prensa`**: 9 secciones sin una sola cifra de memoria — 5 logos + 3 ilustraciones + 6 capturas con dimensiones leídas del encabezado del archivo (PNG IHDR, WebP VP8X/VP8/pérdido), paleta de 9 hex tomadas de `tokens/tokens.json`, 2 tipografías con su respaldo, 9 cifras cada una con el archivo del que se recalcula (6 especies · 77 fichas · 216 parámetros · 12 referencias · **0 verificadas** · 74 capturas · 158 archivos de prueba · 53 rutas públicas · 4 calculadoras), 3 textos con tope de 160/400 caracteres y prohibición explícita por test de citar audiencia o autoproclamarse líder, 6 límites y contacto derivado de `LEGAL`/`APP_BRAND`/`APP_DEVELOPER` (no copiado). **Cinco defectos que el contrato atrapó y se corrigieron en la ola**: (a) `PRENSA_CIFRAS` declaraba 7 referencias porque el filtro solo probaba `('norm-` y los ids usan prefijos `norm-`/`std-`/`guia-`; (b) `color.success` transcrito `#28674A` contra el `#286B4A` real de los tokens; (c) conteos desfasados por la propia ola (157→158 pruebas, 52→53 rutas); (d) el pie de `sanidad-calendario.webp` afirmaba bloqueo por tiempo de retiro que la pantalla no muestra — reescrito contra el `alt` medido, igual que las otras tres capturas tomadas de la guía y el tour; (e) typo «mauqquetas». **Diferido con causa**: las 6 capturas del kit son del build anterior a la renomenclatura (barra lateral «El Gallinero», confirmado en `8b15122`); no se pudo verificar qué muestra hoy la app desplegada — `gallinero.iwage.co` no resuelve desde esta máquina y `biocorral.iwage.co` sirve una página mínima —, así que en vez de re-capturar a ciegas la página declara el nombre antiguo y ofrece reemplazo, y la re-captura queda atada al despliegue de la marca. Siguen diferidos a la ola 10: transparencia comercial (precios desde `src/lib/pricing/iwagranja-pricing-v2.3.2.json`, para no duplicar constantes) y open-core/licencia dual (existe solo en `COMMERCIAL-LICENSE.md:30`, sin pantalla que medir) | 2026-12-23: `tsc --noEmit` limpio; 67 tests verdes en 5 archivos (21 nuevos en `prensa-novedades.test.ts`, más `seo-sitemap-og`, `seo-geo-skill`, `metodologia-normativa`, `launch-legal` como regresión); curl 200 en ambas rutas con los marcadores renderizados (`GNU AGPL-3.0`, `23 de diciembre de 2026`, `#286B4A`, `catalogo-normas.webp`, `CHANGELOG.md`, las cuatro versiones) y `/prensa` en el sitemap, además de la fecha real de `/recursos/novedades` (2026-11-18 → 2026-12-23 por su reescritura); JSON-LD de `/` publicando `"softwareVersion":"1.2.0"`; Playwright a 1200 y 390 px: 0 px de desborde en las dos rutas, 9 secciones, 14 enlaces de descarga, 9 muestras de paleta, 9 cifras con su fuente, 4 tarjetas de versión, 17 «verificado en», 7 piezas enlazadas, 3 «Publicada» + 1 «En preparación», imágenes decodificadas y `/prensa` expuesto en el menú «Más» y en el pie. Dos alertas de la sonda resultaron falsos positivos y se descartaron midiendo, no apagando el assert: el logo del pie parecía roto porque se leía antes de que terminara el carga diferida (`naturalWidth: 310` tras esperar, igual en `/metodologia` y `/planes`) y la regex de «seis especies» no toleraba el salto de línea entre el número y la etiqueta. Un defecto real sí corregido: los 6 enlaces `descargar` de las capturas medían 12 px de alto en móvil; pasaron a chip con `min-h-9` y los botones primarios a `min-h-11`, con la medida fijada en la pasada visual |

## 11. Primer corte (2 semanas)

1. **Rehacer H05 (punto de equilibrio) y H06 (cobertura de alimento)** con el patrón P1: componente real, fórmula citada.
2. **Dos páginas de módulo** como modelo de la capa A (contabilidad analítica y sanidad/bloqueos de retiro), con captura real y enlace a guía y calculadora.
3. **Pilar de normativa** que enlace las guías normativas ya escritas en bitácora.
4. Medir línea base y registrar cada pieza en la tabla de cambios.

Criterios de aceptación del corte: las dos calculadoras responden en menos de 4 interacciones en móvil y muestran la fórmula, las páginas de módulo incluyen captura real y declaran sus límites, el pilar enlaza sin duplicar texto, y todo queda en el sitemap y en el registro de cambios.
