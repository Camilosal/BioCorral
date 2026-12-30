-- 0078: energía metabolizable aviar medida para los restos alimentarios (IG-108) y cierre documentado del
-- barrido en las otras tres filas que seguían bloqueadas (IG-071, IG-106, IG-118).
--
-- El pedido era buscar en el catálogo de datos.gov.co y en los boletines AGROSAVIA/CIPAV una energía
-- metabolizable aviar para esas cuatro. El resultado del barrido es negativo y queda registrado: el dataset
-- AlimenTro (datos.gov.co 6arb-d547) tiene 36 columnas, cinco de ellas de energía, y las cinco son de
-- rumiantes (ED, EM, ENm, ENl y ENg en Mcal/kg MS) — no publica ninguna columna de aves ni minerales —, el
-- boletín de tablas de forrajes de AGROSAVIA está retirado y la búsqueda del catálogo devuelve cero
-- resultados para CIPAV. Ninguna de las cuatro se pudo llenar desde la fuente pedida. Sí apareció energía
-- aviar medida para una de ellas en la literatura, y esa entra con dato medido en gallo.
--
-- IG-108 restos alimentarios aptos sin sal  ←  Hill et al. 2023, Frontiers in Sustainable Food Systems
-- 7:1180249 (acceso abierto, CC-BY). Residuo alimentario doméstico secado en dispositivo in-home en 38
-- hogares de 31 estados de EE. UU., excluidos líquidos, aceites y grasas. El estudio reporta proteína cruda
-- 15,9 %, grasa cruda 13,3 %, FDN 22,6 %, calcio 3,2 %, fósforo total 0,33 %, sodio 0,46 %, potasio 1,1 % y
-- cloro 0,72 % en base materia seca, y una TMEn medida in vivo en gallos por alimentación única (Parsons et
-- al. 1982, n = 5 jaulas sobre la muestra agrupada) de 3,18 kcal/g «by dry weight», o sea 3180 kcal/kg MS.
-- Es el único dato de energía aviar medido sobre el propio ingrediente que encontró el barrido.
--
-- Se publican cinco columnas y NO se publica la materia seca. La fila es `cocido`; el 90,5 % del estudio es
-- producto de un secado de 4 a 8 h a 60,0-80,5 °C, y el formulador pondera cada fila con 100/%MS
-- (src/lib/feeding/diet-formulator.ts:410-439) para resolver la restricción de ingredientes frescos: ponerle
-- al balde de sobras el agua de un alimento seco relajaría esa restricción con un dato de otro producto. Los
-- nutrientes publicados son en base MS justamente porque viajan sin el agua: en cuanto el productor declara
-- su propia materia seca en la ficha de su residuo, la fila entra a la mezcla. Con el catálogo de referencia
-- puro sigue fuera por faltarle %MS, así que `filasConsideradas` no cambia (105 en las cuatro etapas de
-- gallina) — llenar este hueco no es un ingreso nuevo, es dejar la fila lista para el dato que solo la finca
-- tiene.
--
-- Las otras tres, y por qué el barrido no las mueve:
-- · IG-071 pasto elefante tierno: sigue sin energía metabolizable aviar publicada (ver la cláusula EM de
--   0077, que ya muestra la aritmética del rechazo de Wiseman). Se agrega al historial la evidencia del
--   dataset oficial: ninguna columna de energía de aves existe en AlimenTro.
-- · IG-106 aguacate cáscara/pepa/hojas: no es un hueco de datos, es un veto. `sanitary_status = NO USAR`
--   bloquea antes de las cuatro columnas duras (src/lib/feeding/diet-calculator.ts:374-376), así que ninguna
--   composición la haría entrar. Se documenta lo único hallado en aves y se rechaza con razón explícita:
--   Skenjana (2011), tesis M.Sc. Universidad de Pretoria, midió en harina de aguacate desgrasada de planta
--   extractora —otro producto, sin cáscara, pepa ni hoja— una AME de 2,802 MJ/kg por el método enzimático de
--   McNab & Blair (1988), no un bioensayo, y su ensayo con pollo de engorde terminó con consumo y peso
--   deprimidos al sustituir maíz.
-- · IG-118 premezcla vitamínico-mineral: el cero de las filas minerales (IG-114 a IG-117 e IG-119, todas con
--   MS 97-100 % y EM 0 afirmada) NO es trasladable. Aquí decide el portador: mineral, y la energía es cero;
--   subproducto molido, y la premezcla arrastra la energía de ese portador. Sin la etiqueta del producto
--   concreto, publicar un cero afirmaría una composición que no se conoce. La fila sigue pidiendo etiqueta.
--
-- Contrato con el analizador: el `published_range` de IG-108 se escribe para que `rango-publicado.ts` lea de
-- él exactamente los cinco valores de las columnas y nada más. Ninguna cláusula arranca con la etiqueta `MS`
-- —el guard lo asegura—, porque una materia seca rescatada del texto metería la fila como ingrediente seco.
--
-- Cada cláusula conserva el rechazo anterior detrás de «antes: ». Cada sentencia va cercada por una condición
-- que solo es verdadera antes del cambio (`published_range is null`, `field_verdict not like ...`), de modo
-- que re-ejecutar la migración no duplica texto ni pisa curaduría posterior.
--> statement-breakpoint
-- IG-108 Restos alimentarios aptos sin sal  ←  Hill et al. 2023, Front. Sustain. Food Syst. 7:1180249
update public.feed_master_items
   set field_verdict = 'MS: no_generalizable (la única materia seca medida de este residuo es la del producto secado en máquina, 90,5 %, y esta fila es cocido: publicarla le asignaría al balde de sobras el agua de un alimento seco y rompería la restricción de fresco del formulador, que pondera cada fila con 100/%MS. La banda FAO 8,8-35,9 % sigue sin representar un plato concreto, así que la columna queda vacía a propósito. Con proteína, energía, calcio, fósforo total y grasa ya publicados en base MS, la fila entra en cuanto el productor declare su propia materia seca en la ficha de su residuo; antes: sobras de receta variable); PB: tabla (15,9 % MS: Hill et al. 2023, Frontiers in Sustainable Food Systems 7:1180249, §3.1 y resumen — residuo alimentario doméstico secado en dispositivo in-home en 38 hogares de 31 estados de EE. UU., excluidos líquidos, aceites y grasas. Describe un residuo homogeneizado de cocina, no un plato: la receta de cada fina cambia el número); EM: tabla (3180 kcal/kg MS: energía verdadera metabolizable corregida a retención cero de nitrógeno, TMEn, medida in vivo en gallos por alimentación única con el método de Parsons et al. 1982, n = 5 jaulas sobre la muestra agrupada de los 38 hogares, reportada en peso seco. Es la única energía aviar medida sobre el propio residuo que apareció en el barrido: las cifras de residuos que circulan como energía metabolizable suelen ser de dieta completa, incluida la del mismo estudio, o predicciones para cerda, que la regla A-9 no deja anclar aquí. La ecuación de predicción del paper, 2.707,71 + 5,863 × EE(g/kg) − 1,606 × NDF, daba 3.120 kcal/kg y el factor corrector 1,02 la sube a la medida; antes: no_generalizable); Ca: tabla (3,2 % MS: mismo estudio y sección. Es calcio alto porque el residuo arrastra hueso y cáscara de huevo, y por eso el programador lineal lo usa como restricción y no como aporte neutro; antes: no_generalizable); P disp: no_generalizable (el estudio lo estima como 40 % del fósforo total, o sea 0,13 %, y declara que no existe dato de fósforo disponible para este residuo en aves: la razón la toma de granos usados en cerda. No se publica una estimación ajena; antes: no_generalizable); P total: tabla (0,33 % MS: mismo estudio y sección; antes: no_generalizable); Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en www.researchgate.net/publication/395343356_Kitchen_Waste_A_Sustainable_Approach_for_Backyard_Poultry_Farming, restos aptos en aves de tras patio (se nombran y descartan 30 % de la misma ficha y 75 % de Bughio, y el piso de la banda FAO 5-10 % coincide). Se documenta sin adoptarse que Hill et al. 2023 modeló con WUFFDA 2.1 inclusiones medias de hasta 33 % en pollo y 37 % en gallina sobre producto seco, después de imponer techos de sodio 0,23 % (Cobb-Vantress 2022) y potasio 1,11 % a un residuo homogeneizado y con análisis de inocuidad; el balde de una finca no es homogéneo ni está analizado, así que el tope de la casa sigue en 5 %; Lis: no_generalizable (el estudio midió aminoácidos digestibles en gallos, n = 5 jaulas, pero publica los valores del ingrediente solo como figura, sin número citable en el texto. Los 1,06 % y 0,74 % de lisina digestible de su Tabla 1 son los requisitos de la dieta de Cobb 500 y Hy-Line, no el contenido del residuo; antes: no_generalizable); Met+Cys: no_generalizable (igual que la lisina: solo figura, sin número citable; antes: no_generalizable); Grasa: tabla (13,3 % MS: extracto etéreo promedio del mismo estudio. Con ese nivel el residuo es sustrato de oxidación y la fuente lo confirma: peróxidos de 2,8-21,6 meq/kg grasa con media 8,4, p-anisidina media 52,2 y Totox de 17 a 191; antes: no_generalizable); Fibra: no_generalizable (la fuente reporta 22,6 % de fibra neutro detergente y no publica fibra cruda de Weende, que es la columna del formulador; antes: no_generalizable)',
       composition_notes = 'Mezcla sin receta fija: la referencia FAO (feedipedia.org/node/17196) da residuos con materia seca de 8,8 a 35,9 % y proteína de 7,7 a 24,3 % según cuál, y ese intervalo no representa un plato concreto, así que la materia seca de esta fila no se inventa: pese lo que realmente aporta. Lo que sí existe es un perfil medido en aves sobre residuo homogéneo: Hill et al. 2023 (Front. Sustain. Food Syst. 7:1180249, CC-BY) secó en dispositivo in-home el residuo apto de 38 hogares —excluidos líquidos, aceites y grasas— y lo analizó entero: proteína 15,9 %, grasa cruda 13,3 %, FDN 22,6 %, calcio 3,2 %, fósforo total 0,33 %, sodio 0,46 %, potasio 1,1 % y cloro 0,72 % sobre materia seca, con TMEn medida en gallos de 3,18 kcal/g. De esa ficha se adoptan los cinco nutrientes en base seca y no se adopta su materia seca (90,5 %, resultado de secar 4-8 h a 60,0-80,5 °C) porque la fila es cocido, ni su fósforo disponible (estimado con una razón de granos de cerdo que el propio autor declara). Inocuidad del mismo estudio: sin metales pesados ni Salmonella, Listeria, E. coli o S. aureus detectados; 1 de 38 muestras con fumonisina B1 a 0,3 ppm y 2 con ocratoxina de 2,6 a 5,8 ppb; el riesgo recurrente es la oxidación de grasa. La restricción sanitaria de la fila no se levanta con composición: siguen siendo residuos de la propia finca, cocidos, sin sal ni mohos, y la norma ICA aplicable a residuos de cocina en alimentación animal se verifica aparte.',
       published_range = 'PB 15,9 % MS (Hill et al. 2023, residuo alimentario doméstico deshidratado, media de 38 hogares); grasa 13,3 % MS (extracto etéreo del mismo estudio); NDF 22,6 % MS (no es fibra cruda de Weende); Ca 3,2 % MS; P total 0,33 % MS; Na 0,46 % MS; K 1,1 % MS; Cl 0,72 % MS; EM 3180 kcal/kg MS (TMEn medida in vivo en gallos con el método de Parsons et al. 1982, n = 5 jaulas sobre muestra agrupada, reportada en peso seco. La ecuación de predicción del propio paper daba 3120 con factor corrector 1,02); El residuo secado en máquina quedó a 90,5 % de sólidos, base que no corresponde a esta fila cocida y por eso no se adopta; Uso: tope 5 % de la ración tal cual',
       field_sources = '{"crude_protein": "frontiersin.org/articles/10.3389/fsufs.2023.1180249/full (Hill et al. 2023, Front. Sustain. Food Syst. 7:1180249, §3.1: proteína cruda 15,9 % en base materia seca, media de 38 hogares)", "energy": "frontiersin.org/articles/10.3389/fsufs.2023.1180249/full (Hill et al. 2023: TMEn medida in vivo en gallos, método Parsons et al. 1982, n = 5 jaulas, 3,18 kcal/g en peso seco)", "calcium": "frontiersin.org/articles/10.3389/fsufs.2023.1180249/full (Hill et al. 2023, §3.1: calcio 3,2 % base materia seca)", "total_phosphorus": "frontiersin.org/articles/10.3389/fsufs.2023.1180249/full (Hill et al. 2023, §3.1: fósforo total 0,33 % base materia seca; el P disponible de 0,13 % es estimación del autor al 40 % del total, no medida)", "fat": "frontiersin.org/articles/10.3389/fsufs.2023.1180249/full (Hill et al. 2023, §3.1: grasa cruda 13,3 % base materia seca)"}'::jsonb,
       source_url = 'https://www.frontiersin.org/articles/10.3389/fsufs.2023.1180249/full',
       evidence_quality = 'TABLA PARCIAL',
       composition_reviewed_at = '2026-12-30',
       crude_protein_dm_pct = coalesce(crude_protein_dm_pct, 15.9),
       energy_kcal_kg_dm = coalesce(energy_kcal_kg_dm, 3180),
       calcium_dm_pct = coalesce(calcium_dm_pct, 3.2),
       total_phosphorus_dm_pct = coalesce(total_phosphorus_dm_pct, 0.33),
       fat_dm_pct = coalesce(fat_dm_pct, 13.3)
 where id = 'IG-108'
   and published_range is null
   and field_verdict like 'MS: no_generalizable (sobras de receta variable)%';
--> statement-breakpoint
-- IG-071 Pasto elefante tierno: se agrega al historial la evidencia negativa del dataset oficial pedido.
update public.feed_master_items
   set composition_notes = composition_notes || ' Barrido de 2026-12-30 sobre la fuente pedida: el dataset AlimenTro tiene 36 columnas y cinco de ellas son de energía, todas de rumiantes (energía digestible, energía metabolizable y ENm, ENl y ENg en Mcal/kg MS); no publica ninguna columna de energía para aves ni minerales, y el catálogo de datos.gov.co no devuelve el boletín AGROSAVIA de tablas de forrajes ni resultado para CIPAV. La conclusión de la cláusula EM no cambia: no existe energía metabolizable aviar publicada para hoja de pasto elefante.',
       composition_reviewed_at = '2026-12-30'
 where id = 'IG-071'
   and composition_notes not like '%Barrido de 2026-12-30%';
--> statement-breakpoint
-- IG-106 Aguacate: queda registrado que el bloqueo es de sanidad, no de datos, y el hallazgo rechazado.
update public.feed_master_items
   set field_verdict = 'MS: no_generalizable (fila bloqueada y sin ficha de composición); PB: no_generalizable; EM: no_generalizable (no es un hueco de datos: la fila está en Estado sanitario NO USAR, que vetoa antes de las cuatro columnas duras del formulador, así que ninguna composición la haría entrar. Para cerrar el barrido se documenta lo único encontrado en aves y se rechaza: Skenjana (2011), tesis M.Sc. Universidad de Pretoria «The potential nutritive value of waste products from the sub-tropical fruit processing industry as livestock feed», midió en harina de aguacate desgrasada de planta extractora —otro producto, sin cáscara, pepa ni hoja— una energía metabolizable aparente de 2,802 MJ/kg por el método enzimático de McNab & Blair (1988), o sea predicción enzimática y no bioensayo, y su ensayo con pollo de engorde cerró con consumo (−0,74) y peso final (−25,9) deprimidos al sustituir maíz. No es transferible a la fila, que es cáscara, pepa y hoja frescos con hoja como la parte más tóxica); Ca: no_generalizable; P disp: no_generalizable; P total: no_generalizable; Uso: tope 5 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en fao.org/4/i3273e/i3273e.pdf, aguacate (se nombra la restricción de saponinas y taninos de article.scholarena.com y nutrinews.com/en/fruit-processing-waste-finds-new-value-in-broiler-feed/, que no publican techo numérico aviar); Lis: no_generalizable; Met+Cys: no_generalizable; Grasa: no_generalizable; Fibra: no_generalizable',
       composition_notes = 'Hojas, corteza, pepa y tallos de aguacate tienen persina: la fuente documenta necrosis del miocardio en aves y mamíferos y señala la hoja como la parte más tóxica. No publica una dosis segura para aves de corral. El bloqueo de esta fila es sanitario y no se levanta con composición: aunque existiera una ficha analítica del producto exacto, `NO USAR` vetoa antes de la puerta de datos del formulador. Única energía aviar hallada en el barrido (2026-12-30): harina de aguacate desgrasada de planta extractora, otro producto, con AME enzimática de 2,802 MJ/kg y ensayo en pollo de engorde con desempeño deprimido — Skenjana 2011, tesis M.Sc., Universidad de Pretoria.',
       composition_reviewed_at = '2026-12-30'
 where id = 'IG-106'
   and field_verdict not like '%Skenjana%';
--> statement-breakpoint
-- IG-118 Premezcla: por qué el cero de las filas minerales no es trasladable y qué hace falta.
update public.feed_master_items
   set field_verdict = 'MS: no_generalizable (formulado del fabricante); PB: no_generalizable; EM: no_generalizable (el cero de las filas minerales del maestro —IG-114 a IG-117 e IG-119, todas con materia seca de 97-100 % y energía afirmada en 0— no es trasladable acá porque decide el portador: si es caliza o fosfato dicálcico el aporte energético es cero, y si es un subproducto molido la premezcla arrastra la energía de ese portador. A 0,25 % de inclusión el error es pequeño, pero publicar un cero afirmaría una composición que no se conoce; antes: no_generalizable); Ca: no_generalizable; P disp: no_generalizable; P total: no_generalizable; Uso: tope 0,25 % de la ración tal cual (la fila no tiene materia seca curada, así que el techo no es convertible a base MS y se guarda el valor tal cual como referencia documental) — práctica citada en asp-inc.com/products/documents/prodinfo/p/poulscie.pdf, datasheet de fabricante, Mix at the rate of 5 pounds per ton of finished feed (se nombran y descartan el 1,0 % del extremo alto de la banda vitamínico-mineral y la dilución 1:100 de viwors.com/products/poultry-premix); Lis: no_generalizable; Met+Cys: no_generalizable; Grasa: no_generalizable; Fibra: no_generalizable',
       composition_notes = 'Cada premezcla tiene su fórmula: lo único válido es la etiqueta del fabricante. Ninguna cifra genérica de proteína o energía la representa, así que no se le asignan valores; dosis y niveles garantizados se leen del saco, no del catálogo. Lo que bloquea la energía no es la falta de tabla sino el portador desconocido: mineral (caliza, fosfato dicálcico) y la energía es cero como en las filas minerales del maestro; orgánico (salvado, afrechillo, grano molido) y la fila arrastra la energía de ese portador. Con la etiqueta del producto concreto se llenan materia seca, proteína, energía y calcio en una sola pasada.',
       composition_reviewed_at = '2026-12-30'
 where id = 'IG-118'
   and field_verdict not like '%portador%';
--> statement-breakpoint
-- Guardas: la fila queda como el contrato del analizador y del formulador exigen.
do $$
declare
  fila record;
  leido integer;
begin
  select * into fila from public.feed_master_items where id = 'IG-108';

  if fila.id is null then
    raise exception '0078: falta IG-108';
  end if;

  -- 1. Los cinco valores publicados coinciden con las columnas.
  if fila.crude_protein_dm_pct is distinct from 15.9
     or fila.energy_kcal_kg_dm is distinct from 3180
     or fila.calcium_dm_pct is distinct from 3.2
     or fila.total_phosphorus_dm_pct is distinct from 0.33
     or fila.fat_dm_pct is distinct from 13.3 then
    raise exception '0078: IG-108 quedó con columnas distintas de Hill et al. 2023 (15,9 / 3180 / 3,2 / 0,33 / 13,3)';
  end if;

  -- 2. La fila sigue cocida y sin materia seca: si apareciera un %MS, el formulador trataría el balde
  --    como ingrediente seco y la restricción de fresco quedaría aflojada con datos de otro producto.
  if fila.dry_matter_pct is not null or fila.crude_fiber_dm_pct is not null
     or fila.available_phosphorus_dm_pct is not null or fila.lysine_dig_dm_pct is not null
     or fila.met_cys_dig_dm_pct is not null then
    raise exception '0078: IG-108 no puede tener MS, fibra, P disponible ni aminoácidos digestibles — la fuente no los publica para el producto de la fila';
  end if;

  -- 3. Ninguna cláusula del published_range arranca con la etiqueta MS, ni con una banda que el analizador
  --    pudiera leer como materia seca (bases ["pct"]) o como un campo no curado.
  if fila.published_range ~* '(^|[;·\n])[[:space:]]*(ms|materia[[:space:]]+seca|fibra|fb|lis|lisina|met)' then
    raise exception '0078: IG-108 publicó una cláusula que el analizador leería como materia seca, fibra o aminoácidos';
  end if;

  -- 4. Cada celda curada trae su fuente por campo, source_url y fecha de consulta (regla de decencia de
  --    src/lib/feeding/feed-master-editable.ts:182-191).
  if not (fila.source_url ~* '^https?://' and fila.composition_reviewed_at = date '2026-12-30') then
    raise exception '0078: IG-108 quedó sin fuente general o sin fecha de consulta';
  end if;
  if position('/articles/' in coalesce(fila.source_url, '')) = 0 then
    raise exception '0078: IG-108 quedó con URL raíz, no con el artículo';
  end if;

  select count(*) into leido from jsonb_object_keys(fila.field_sources) as k(key)
   where k.key in ('crude_protein', 'energy', 'calcium', 'total_phosphorus', 'fat');
  if leido <> 5 then
    raise exception '0078: IG-108 tiene columnas curadas sin fuente por campo (% de 5)', leido;
  end if;
  if exists (select 1 from jsonb_object_keys(fila.field_sources) as k(key)
              where k.key not in ('crude_protein', 'energy', 'calcium', 'total_phosphorus', 'fat')) then
    raise exception '0078: IG-108 publicó fuentes para campos que no tienen número';
  end if;

  -- 5. Coherencia entre la cláusula EM y la columna, con el mismo lector que usa 0077.
  if fila.field_verdict !~* 'EM: tabla \(3180 kcal/kg MS' then
    raise exception '0078: IG-108 cambió la cláusula EM sin cambiar la columna';
  end if;

  -- 6. El tope de IG-108 sigue en tal cual mientras la fila no tenga materia seca curada (regla D de 0072).
  if fila.max_inclusion_pct is distinct from 5 then
    raise exception '0078: IG-108 perdió el tope de 5 %% de la ración tal cual';
  end if;

  -- 7. Las tres filas de cierre documental no ganan números: el barrido no las habilita.
  if exists (select 1 from public.feed_master_items
              where id in ('IG-071', 'IG-106', 'IG-118')
                and energy_kcal_kg_dm is not null) then
    raise exception '0078: el cierre documental escribió energía donde no correspondía';
  end if;
  if exists (select 1 from public.feed_master_items
              where id = 'IG-106' and (sanitary_status <> 'NO USAR' or dry_matter_pct is not null
                                       or crude_protein_dm_pct is not null or calcium_dm_pct is not null)) then
    raise exception '0078: IG-106 dejó de ser la fila vetada o ganó composición';
  end if;
  if exists (select 1 from public.feed_master_items
              where id = 'IG-118' and (max_inclusion_pct is distinct from 0.25 or published_range is not null)) then
    raise exception '0078: IG-118 cambió de tope o publicó un rango sin etiqueta del fabricante';
  end if;
  if not exists (select 1 from public.feed_master_items where id = 'IG-071'
                  and composition_notes like '%Barrido de 2026-12-30%')
     or not exists (select 1 from public.feed_master_items where id = 'IG-106'
                  and field_verdict like '%Skenjana%')
     or not exists (select 1 from public.feed_master_items where id = 'IG-118'
                  and field_verdict like '%portador%') then
    raise exception '0078: alguna fila de cierre documental no quedó registrada';
  end if;
end;
$$;
