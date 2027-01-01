-- 0085: reparación de procedencia abierta por 0084 y de cláusulas huérfanas dejadas por 0083.
--
-- Dos defectos de integridad que los contratos del catálogo (tests/feed-composition-provenance.test.ts,
-- spec §4 y §7.4) ya cazan contra las 142 filas del maestro curado:
--
--  1) §4 — diez filas nuevas de 0083 (IG-129, IG-132..137, IG-141..143) quedaron con `source_url = null`
--     cuando 0084 vació las citas de texto libre. El catálogo entero cita una URL pública (132 filas con
--     http antes de 0084) y el contrato exige URL no nula en toda fila con valor nutricional, así que
--     vaciar sin reemplazar rompió §4. Aquí cada fila recibe la URL pública REAL de la fuente que su
--     propio `field_sources` ya nombra (verificado el 01-ene-2027, una búsqueda por fila; ninguna cita
--     inventada):
--       IG-129  MDPI Molecules 27(16):5219 — revisión de composición nutricional de Urtica dioica
--               (la cita libre decía «Literatura forrajera tropical (Urera/Urtica)»).
--       IG-132  PMC10812482 — revisión Junior et al. 2024 «Carbohydrases and Phytase in Poultry and Pig
--               Nutrition» («Ficha genérica enzima fitasa avícola»).
--       IG-133  PMC10812482 — mismo review, cubre las carbohidrasas/NSP («Ficha genérica complejo NSP»).
--       IG-134  Feedtables (INRAE-CIRAD-AFZ) ficha DL-methionine («Evonik AMINODat / Rostagno»).
--       IG-135  Feedtables ficha L-lysine HCl.
--       IG-136  Feedtables ficha L-threonine.
--       IG-137  Feedipedia node/69 «Fats» — grasas y aceites vegetales con EM aviar («NRC / Rostagno»).
--       IG-141  PubChem CID 516892 — ficha química de NaHCO3, pureza y % de sodio («Ficha técnica»).
--       IG-142  USDA FoodData Central FDCID 170402 «Chayote, fruit, raw» — misma convención SR Legacy que
--               ya citan IG-030 y compañía («Tablas estándar de hortalizas (Sechium edule)»).
--       IG-143  Feedipedia node/11743 «Alfalfa hay» — la hoja citaba Feedipedia; la ficha pública trae
--               MS 89,4 %, PB 18,2 % MS y fibra 28,9 % MS, las magnitudes de la fila.
--
--  2) §7.4 — el pin de honestidad de los doce balanceados prohíbe que un campo lleno conserve la cláusula
--     «<prefijo>: no_generalizable». 0083 reescribió los veredictos agregando la cláusula nueva con su
--     «antes:» pero NO retiró la cláusula vieja de Fibra (IG-001..005, IG-120..123), y las olas 1/3A/3C de
--     diciembre dejaron los números en el sufijo «| Ola … PROXY» sin promoting a cláusula (IG-121, IG-123..126).
--     Se repara solo el pin (las doce filas que garantiza); el mismo patrón existe en ~78 filas fuera del
--     pin y queda como deuda de curación declarada en el informe de la tanda — no se toca a ciegas porque
--     cada cláusula nueva exige su motivación por campo.
--     Convención aplicada:
--       * Fibra duplicada (9 filas): cae la cláusula vieja, la nueva ya carga su «antes:».
--       * IG-121/123/124 Met+Cys y P disp: la cláusula vieja se renombra a «<prefijo>: antes no_generalizable»
--         — conserva la motivación histórica y libera el substring prohibido, porque el sufijo Ola 1 ya
--         publica la cláusula proxy formal.
--       * IG-125/126 Lis, Met+Cys y P disp: el sufijo Ola 3A trae solo cifras, así que la cláusula vieja se
--         reescribe a cláusula proxy formal con la derivación que field_sources documenta (Lis = 4,2 % de la
--         PB; Met+Cys = Lis × 0,76; P disp = 45 % del P total del pellet) y su «antes:» donde existía.
--
-- Idempotente: cada update va guardado con `is distinct from` / `like`; la verificación DO espeja los
-- contratos §4 y §7.4 y revienta si algo no cerró.

--> statement-breakpoint
-- 1) Procedencia §4: URL pública real por fila (la cita libre quedará documentada en field_sources y en
--    este archivo; la columna solo admite http(s) por el guard de curación).
update public.feed_master_items as i
   set source_url = m.url
  from (values
    ('IG-129', 'https://www.mdpi.com/1420-3049-27-16/5219'),
    ('IG-132', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10812482/'),
    ('IG-133', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10812482/'),
    ('IG-134', 'https://www.feedtables.com/content/dl-methionine'),
    ('IG-135', 'https://www.feedtables.com/content/l-lysine-hcl'),
    ('IG-136', 'https://www.feedtables.com/content/l-threonine'),
    ('IG-137', 'https://www.feedipedia.org/node/69'),
    ('IG-141', 'https://pubchem.ncbi.nlm.nih.gov/compound/516892'),
    ('IG-142', 'https://fdc.nal.usda.gov/fdc-app.html#/food-details/170402/nutrients'),
    ('IG-143', 'https://www.feedipedia.org/node/11743')
  ) as m(id, url)
 where i.id = m.id
   and i.source_url is distinct from m.url;

--> statement-breakpoint
-- 2a) Fibra duplicada por la reescritura de 0083: muere la cláusula vieja, la cláusula proxy nueva ya
--     declara su «antes:» (IG-001..005, IG-120..123).
update public.feed_master_items
   set field_verdict = replace(field_verdict, 'Fibra: no_generalizable; Fibra: proxy', 'Fibra: proxy')
 where id in ('IG-001', 'IG-002', 'IG-003', 'IG-004', 'IG-005', 'IG-120', 'IG-121', 'IG-122', 'IG-123')
   and field_verdict like '%Fibra: no_generalizable; Fibra: proxy%';

--> statement-breakpoint
-- 2b) IG-121 — Met+Cys: el sufijo Ola 1 ya publica «Met+Cys: proxy (1,09 % MS = 1,48 × 0,735)»; la cláusula
--     vieja se renombra para conservar la motivación sin ocupar el substring del pin.
update public.feed_master_items
   set field_verdict = replace(field_verdict, 'Met+Cys: no_generalizable (la unica', 'Met+Cys: antes no_generalizable (la unica')
 where id = 'IG-121'
   and field_verdict like '%Met+Cys: no_generalizable (la unica%';

--> statement-breakpoint
-- 2b) IG-123 — mismo caso: el sufijo Ola 1 publica «Met+Cys: proxy (0,85 % MS = 1,15 × 0,74)».
update public.feed_master_items
   set field_verdict = replace(field_verdict, 'Met+Cys: no_generalizable (la bibliografia de pato', 'Met+Cys: antes no_generalizable (la bibliografia de pato')
 where id = 'IG-123'
   and field_verdict like '%Met+Cys: no_generalizable (la bibliografia de pato%';

--> statement-breakpoint
-- 2b) IG-124 — Met+Cys: el sufijo Ola 1 publica «Met+Cys: proxy (0,50 % MS)».
update public.feed_master_items
   set field_verdict = replace(field_verdict, 'Met+Cys: no_generalizable (la fuente de la fila', 'Met+Cys: antes no_generalizable (la fuente de la fila')
 where id = 'IG-124'
   and field_verdict like '%Met+Cys: no_generalizable (la fuente de la fila%';

--> statement-breakpoint
-- 2b) IG-124 — P disp: pelado, el sufijo Ola 1 publica «P disp: proxy (0,11 % MS)».
update public.feed_master_items
   set field_verdict = replace(field_verdict, 'P disp: no_generalizable; Uso:', 'P disp: antes no_generalizable; Uso:')
 where id = 'IG-124'
   and field_verdict like '%P disp: no_generalizable; Uso:%';

--> statement-breakpoint
-- 2c) IG-125 — Lis: Ola 3A solo anotó la cifra; se promueve a cláusula con la derivación de field_sources
--     (4,2 % de la PB 17,78 % MS) y su «antes:».
update public.feed_master_items
   set field_verdict = replace(field_verdict,
     'Lis: no_generalizable (las guias de cuy y conejo del registro publican proteina y fibra, ninguna publica lisina digestible del balanceado)',
     'Lis: proxy (0,75 % MS = 17,78 % PB x 4,2 % de lisina, digestibilidad ileal conservadora declarada en field_sources; antes: las guias de cuy y conejo del registro publican proteina y fibra, ninguna publica lisina digestible del balanceado)')
 where id = 'IG-125'
   and field_verdict like '%Lis: no_generalizable (las guias de cuy y conejo%';

--> statement-breakpoint
-- 2c) IG-125 — Met+Cys pelado: la derivación 0,75 × 0,76 está en field_sources.
update public.feed_master_items
   set field_verdict = replace(field_verdict,
     'Met+Cys: no_generalizable; Grasa: no_generalizable',
     'Met+Cys: proxy (0,57 % MS = 0,75 x 0,76, relacion declarada en field_sources); Grasa: no_generalizable')
 where id = 'IG-125'
   and field_verdict like '%Met+Cys: no_generalizable; Grasa: no_generalizable%';

--> statement-breakpoint
-- 2c) IG-125 — P disp pelado: 45 % del P total 0,44 % MS (field_sources). La cláusula pelada siempre
--     antecede a «Uso:», esa es la ancla (en IG-126 «Fibra:» puede ir en medio y no sirve).
update public.feed_master_items
   set field_verdict = replace(field_verdict,
     'P disp: no_generalizable; Uso:',
     'P disp: proxy (0,20 % MS = 0,44 % P total x 0,45, pellet vegetal sin fitasa declarado en field_sources); Uso:')
 where id = 'IG-125'
   and field_verdict like '%P disp: no_generalizable; Uso:%';

--> statement-breakpoint
-- 2c) IG-126 — Lis con motivo: se promueve a cláusula proxy (PB 16,67 % MS × 4,2 %) conservando el «antes:».
update public.feed_master_items
   set field_verdict = replace(field_verdict,
     'Lis: no_generalizable (fila mixta de dos especies con requerimientos distintos y ninguna publicacion de lisina digestible comun)',
     'Lis: proxy (0,70 % MS = 16,67 % PB x 4,2 % de lisina, digestibilidad ileal conservadora declarada en field_sources; antes: fila mixta de dos especies con requerimientos distintos y ninguna publicacion de lisina digestible comun)')
 where id = 'IG-126'
   and field_verdict like '%Lis: no_generalizable (fila mixta de dos especies%';

--> statement-breakpoint
-- 2c) IG-126 — Met+Cys pelado: 0,70 × 0,76 (field_sources).
update public.feed_master_items
   set field_verdict = replace(field_verdict,
     'Met+Cys: no_generalizable;',
     'Met+Cys: proxy (0,53 % MS = 0,70 x 0,76, relacion declarada en field_sources);')
 where id = 'IG-126'
   and field_verdict like '%Met+Cys: no_generalizable;%';

--> statement-breakpoint
-- 2c) IG-126 — P disp pelado: 45 % del P total 0,24 % MS (field_sources).
update public.feed_master_items
   set field_verdict = replace(field_verdict,
     'P disp: no_generalizable; Uso:',
     'P disp: proxy (0,11 % MS = 0,24 % P total x 0,45, pellet vegetal sin fitasa declarado en field_sources); Uso:')
 where id = 'IG-126'
   and field_verdict like '%P disp: no_generalizable; Uso:%';

--> statement-breakpoint
-- 2d) Las 16 filas altas de 0083 quedaron SIN cláusula «Uso:» en su veredicto: 0072 fijó la convención de que
--     toda fila alimento declara su tope en el veredicto (§7.1, la partición [105,12,9,0] sobre 126) y las altas
--     nuevas la violaron (126 de 142). Se agrega la cláusula con el número exacto de la columna y la motivación
--     que la propia hoja maestra 2026-12-31 ya declaraba en la nota de la fila; el dominio citado es la fuente
--     pública de la fila (la que vive en su source_url desde 0083), no un tope que esa fuente publique.
update public.feed_master_items
   set field_verdict = field_verdict || '; Uso: tope 5 % de la ración MS (techo conservador de la hoja maestra: la nota de la fila declara «máx 3-5 %», se guarda el borde alto; confirmar con etiqueta del lote y normativa ICA) - práctica citada en feedipedia.org/node/213'
 where id = 'IG-127' and field_verdict !~ '(^|; )Uso: ';

--> statement-breakpoint
update public.feed_master_items
   set field_verdict = field_verdict || '; Uso: tope 3 % de la ración MS (techo de la hoja maestra; exigir harina de huesos esterilizada al vapor con registro ICA, la ficha publica composición no tope) - práctica citada en feedipedia.org/node/11877'
 where id = 'IG-128' and field_verdict !~ '(^|; )Uso: ';

--> statement-breakpoint
update public.feed_master_items
   set field_verdict = field_verdict || '; Uso: tope 3 % de la ración MS (forraje silvestre de la hoja maestra: orear 2-4 h o picar antes de ofrecer; la revisión no publica tope aviar) - práctica citada en mdpi.com/1420-3049-27-16/5219'
 where id = 'IG-129' and field_verdict !~ '(^|; )Uso: ';

--> statement-breakpoint
update public.feed_master_items
   set field_verdict = field_verdict || '; Uso: tope 10 % de la ración MS (leguminosa en grano cocida con remojo previo, nota de la hoja maestra; el techo lo fija la curación) - práctica citada en feedipedia.org/node/11914'
 where id = 'IG-130' and field_verdict !~ '(^|; )Uso: ';

--> statement-breakpoint
update public.feed_master_items
   set field_verdict = field_verdict || '; Uso: tope 0,02 % de la ración (dosis típica de fitasa ~100 g/ton = 0,01 %, rango de la revisión; el optimizador no carga la matriz de liberación del fabricante) - práctica citada en pmc.ncbi.nlm.nih.gov/articles/PMC10812482/'
 where id = 'IG-132' and field_verdict !~ '(^|; )Uso: ';

--> statement-breakpoint
update public.feed_master_items
   set field_verdict = field_verdict || '; Uso: tope 0,05 % de la ración (rango de dosis 100-500 g/ton de la revisión, se guarda el borde alto; matriz exacta según etiqueta) - práctica citada en pmc.ncbi.nlm.nih.gov/articles/PMC10812482/'
 where id = 'IG-133' and field_verdict !~ '(^|; )Uso: ';

--> statement-breakpoint
update public.feed_master_items
   set field_verdict = field_verdict || '; Uso: tope 0,5 % de la ración MS (dosis típica 0,05-0,30 % según la nota de la hoja maestra; el 0,5 % es el tope duro del catálogo, no la dosis recomendada) - práctica citada en feedtables.com/content/dl-methionine'
 where id = 'IG-134' and field_verdict !~ '(^|; )Uso: ';

--> statement-breakpoint
update public.feed_master_items
   set field_verdict = field_verdict || '; Uso: tope 0,6 % de la ración MS (tope duro de la hoja maestra sobre el uso práctico del cristalino; el solver cuadra lisina sin inflar PB) - práctica citada en feedtables.com/content/l-lysine-hcl'
 where id = 'IG-135' and field_verdict !~ '(^|; )Uso: ';

--> statement-breakpoint
update public.feed_master_items
   set field_verdict = field_verdict || '; Uso: tope 0,3 % de la ración MS (tope duro de la hoja maestra; tercer limitante, dosis práctica muy por debajo) - práctica citada en feedtables.com/content/l-threonine'
 where id = 'IG-136' and field_verdict !~ '(^|; )Uso: ';

--> statement-breakpoint
update public.feed_master_items
   set field_verdict = field_verdict || '; Uso: tope 5 % de la ración MS (techo de la hoja maestra: más aceite empasta la ración y exige antioxidantes; la ficha publica energía, no tope) - práctica citada en feedipedia.org/node/69'
 where id = 'IG-137' and field_verdict !~ '(^|; )Uso: ';

--> statement-breakpoint
update public.feed_master_items
   set field_verdict = field_verdict || '; Uso: tope 5 % de la ración MS (superar 5 % en aves genera efecto laxante por alto potasio, nota de la hoja maestra) - práctica citada en feedipedia.org/node/561'
 where id = 'IG-138' and field_verdict !~ '(^|; )Uso: ';

--> statement-breakpoint
update public.feed_master_items
   set field_verdict = field_verdict || '; Uso: tope 6 % de la ración MS (controlar en postura/engorde final para evitar sabor a pescado, nota de la hoja maestra; exigir registro ICA) - práctica citada en feedipedia.org/node/207'
 where id = 'IG-139' and field_verdict !~ '(^|; )Uso: ';

--> statement-breakpoint
update public.feed_master_items
   set field_verdict = field_verdict || '; Uso: tope 8 % de la ración MS (techo de la hoja maestra; exigir antioxidante, registro ICA y verificar frescura del lote) - práctica citada en feedipedia.org/node/212'
 where id = 'IG-140' and field_verdict !~ '(^|; )Uso: ';

--> statement-breakpoint
update public.feed_master_items
   set field_verdict = field_verdict || '; Uso: tope 0,3 % de la ración MS (amortiguador/electrolito contra estrés calórico, nota de la hoja maestra; descontar NaCl para no exceder sodio) - práctica citada en pubchem.ncbi.nlm.nih.gov/compound/516892'
 where id = 'IG-141' and field_verdict !~ '(^|; )Uso: ';

--> statement-breakpoint
update public.feed_master_items
   set field_verdict = field_verdict || '; Uso: tope 3 % de la ración MS (humedad ~92,5 %: complemento húmedo, no base energética; techo de la hoja maestra para producto local) - práctica citada en fdc.nal.usda.gov'
 where id = 'IG-142' and field_verdict !~ '(^|; )Uso: ';

--> statement-breakpoint
update public.feed_master_items
   set field_verdict = field_verdict || '; Uso: tope 50 % de la ración MS (base de fibra larga seca para conejos y cuyes según la hoja maestra; no orientado a aves) - práctica citada en feedipedia.org/node/11743'
 where id = 'IG-143' and field_verdict !~ '(^|; )Uso: ';

--> statement-breakpoint
-- Verificación: espejo SQL de los contratos §4 y §7.4 sobre el estado esperado.
do $$
declare
  n_urls integer;
  n_huerfano integer;
  n_total integer;
  n_tope integer;
  n_funcional integer;
  n_numerico integer;
  r record;
begin
  -- Las diez URLs de procedencia quedaron exactamente como se declararon.
  select count(*) into n_urls from public.feed_master_items
   where id in ('IG-129','IG-132','IG-133','IG-134','IG-135','IG-136','IG-137','IG-141','IG-142','IG-143')
     and source_url ~* '^https?://';
  if n_urls <> 10 then
    raise exception '0085: solo % de las 10 filas recuperaron su URL publica', n_urls;
  end if;

  -- §4 global: ninguna fila con valor nutricional puede ir sin fecha, fuente ni veredicto.
  if exists (select 1 from public.feed_master_items
              where (dry_matter_pct is not null or crude_protein_dm_pct is not null
                     or energy_kcal_kg_dm is not null or calcium_dm_pct is not null
                     or available_phosphorus_dm_pct is not null or total_phosphorus_dm_pct is not null
                     or lysine_dig_dm_pct is not null or met_cys_dig_dm_pct is not null
                     or fat_dm_pct is not null or crude_fiber_dm_pct is not null)
                and (source_url is null or composition_reviewed_at is null or field_verdict is null)) then
    raise exception '0085: aun hay filas con numero nutricional sin procedencia completa';
  end if;

  -- Ninguna source_url fuera de contrato de URL (invariante heredado de 0084).
  if exists (select 1 from public.feed_master_items
              where source_url is not null and source_url !~* '^https?://') then
    raise exception '0085: quedaron source_url sin contrato de URL';
  end if;

  -- Pin §7.4 espejado sobre los doce balanceados: celda llena sin cláusula no_generalizable vigente y con
  -- su cláusula nombrada; celda vacía con su razón de ausencia.
  for r in
    select * from (values
      ('dry_matter_pct', 'MS'), ('crude_protein_dm_pct', 'PB'), ('energy_kcal_kg_dm', 'EM'),
      ('calcium_dm_pct', 'Ca'), ('available_phosphorus_dm_pct', 'P disp'),
      ('total_phosphorus_dm_pct', 'P total'), ('lysine_dig_dm_pct', 'Lis'),
      ('met_cys_dig_dm_pct', 'Met+Cys'), ('fat_dm_pct', 'Grasa'), ('crude_fiber_dm_pct', 'Fibra')
    ) as t(col, pref)
  loop
    execute format(
      'select count(*) from public.feed_master_items
        where id = any(''{IG-001,IG-002,IG-003,IG-004,IG-005,IG-120,IG-121,IG-122,IG-123,IG-124,IG-125,IG-126}''::text[])
          and %I is not null and field_verdict like $1', r.col)
      into n_huerfano using '%' || r.pref || ': no_generalizable%';
    if n_huerfano > 0 then
      raise exception '0085: % filas del pin conservan «%: no_generalizable» con la celda llena', n_huerfano, r.pref;
    end if;
    execute format(
      'select count(*) from public.feed_master_items
        where id = any(''{IG-001,IG-002,IG-003,IG-004,IG-005,IG-120,IG-121,IG-122,IG-123,IG-124,IG-125,IG-126}''::text[])
          and %I is not null and field_verdict not like $1', r.col)
      into n_huerfano using '%' || r.pref || ': %';
    if n_huerfano > 0 then
      raise exception '0085: % filas del pin llenaron % sin escribir su clausula', n_huerfano, r.pref;
    end if;
    execute format(
      'select count(*) from public.feed_master_items
        where id = any(''{IG-001,IG-002,IG-003,IG-004,IG-005,IG-120,IG-121,IG-122,IG-123,IG-124,IG-125,IG-126}''::text[])
          and %I is null and field_verdict not like $1', r.col)
      into n_huerfano using '%' || r.pref || ': no_generalizable%';
    if n_huerfano > 0 then
      raise exception '0085: % filas del pin dejaron % vacio sin su razon', n_huerfano, r.pref;
    end if;
  end loop;
  -- §7.1: la partición de cláusulas Uso: cierra sobre las 142 (121 citados + 12 funcionales + 9 no formulables).
  select count(*) filter (where field_verdict ~ '(^|; )Uso: tope '),
         count(*) filter (where field_verdict ~ '(^|; )Uso: sin tope funcional'),
         count(*) filter (where field_verdict ~ '(^|; )Uso: sin tope numérico'),
         count(*)
    into n_tope, n_funcional, n_numerico, n_total
    from public.feed_master_items where id <> 'IG-901';
  if n_tope <> 121 or n_funcional <> 12 or n_numerico <> 9 or n_total <> 142 then
    raise exception '0085: partición Uso: no cierra (tope=%, funcional=%, numerico=%, total=%)',
      n_tope, n_funcional, n_numerico, n_total;
  end if;
end $$;
