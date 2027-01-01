-- 0084: escala de acceso del maestro (clasificación «escala_acceso» de la hoja maestra, 2026-12-31).
--
-- La hoja curada clasifica cada alimento por lo que cuesta conseguirlo —de la propia finca al bulto
-- industrial— y esa columna (escala_acceso) no tenía dónde aterrizar en feed_master_items. Aquí se persiste
-- como vocabulario cerrado con su CHECK, en el patrón de drizzle/0061 (sanitary_status) y 0082 (stage_keys).
--
--  * Códigos: facil_finca («Fácil / Finca», 76 filas), media_agropecuaria
--    («Media / Agropecuaria», 41) e industrial_bulto («Industrial / Bulto», 13).
--  * Null = sin curar: quedan así las 12 filas que la hoja no trae (IG-027, IG-036, IG-037, IG-046, IG-059, IG-071, IG-087, IG-106, IG-108, IG-109, IG-110, IG-113),
--    bloqueadores NO USAR y filas con hueco nuclear declarado, que no se ofrecen al productor.
--  * El backfill viene de la hoja medida el 2026-12-31 (130 filas, cero vacíos); la tanda escribe solo esta
--    columna y no toca ni los valores curados ni los veredictos.
--  * Arreglo heredado de drizzle/0083: las filas nuevas cuya «cita de la fila» de la hoja no es
--    URL quedan con `source_url = null` — el guard de curación exige `http(s)://` (medido en el bucle de
--    reenvío de tests/feed-master-write-route.test.ts: IG-136 era irrenviable). La cita por campo ya vive en
--    `field_sources`, así que el dato no se pierde; solo deja de ocupar una columna con contrato de URL.

--> statement-breakpoint
alter table public.feed_master_items
  add column if not exists "access_scale" varchar(24);
comment on column public.feed_master_items.access_scale is
  'Escala de acceso para el productor: facil_finca | media_agropecuaria | industrial_bulto; null = sin curar (drizzle/0084, hoja maestra 2026-12-31).';

--> statement-breakpoint
alter table public.feed_master_items
  add constraint "feed_master_items_access_scale_check"
  check ("access_scale" is null or "access_scale" in ('facil_finca', 'media_agropecuaria', 'industrial_bulto'));

--> statement-breakpoint
-- IG-001 Concentrado comercial de ponedoras
update public.feed_master_items
   set access_scale = 'media_agropecuaria'
 where id = 'IG-001';

--> statement-breakpoint
-- IG-002 Concentrado comercial prepostura
update public.feed_master_items
   set access_scale = 'media_agropecuaria'
 where id = 'IG-002';

--> statement-breakpoint
-- IG-003 Concentrado comercial de desarrollo
update public.feed_master_items
   set access_scale = 'media_agropecuaria'
 where id = 'IG-003';

--> statement-breakpoint
-- IG-004 Concentrado comercial de iniciación
update public.feed_master_items
   set access_scale = 'media_agropecuaria'
 where id = 'IG-004';

--> statement-breakpoint
-- IG-005 Concentrado comercial para reproductoras
update public.feed_master_items
   set access_scale = 'media_agropecuaria'
 where id = 'IG-005';

--> statement-breakpoint
-- IG-006 Larvas BSF frescas
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-006';

--> statement-breakpoint
-- IG-007 Larvas BSF integrales deshidratadas
update public.feed_master_items
   set access_scale = 'media_agropecuaria'
 where id = 'IG-007';

--> statement-breakpoint
-- IG-008 Harina BSF parcialmente desgrasada
update public.feed_master_items
   set access_scale = 'industrial_bulto'
 where id = 'IG-008';

--> statement-breakpoint
-- IG-009 Prepupas BSF secas
update public.feed_master_items
   set access_scale = 'media_agropecuaria'
 where id = 'IG-009';

--> statement-breakpoint
-- IG-010 Gusano de harina Tenebrio fresco
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-010';

--> statement-breakpoint
-- IG-011 Gusano de harina Tenebrio deshidratado
update public.feed_master_items
   set access_scale = 'media_agropecuaria'
 where id = 'IG-011';

--> statement-breakpoint
-- IG-012 Lombriz roja fresca
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-012';

--> statement-breakpoint
-- IG-013 Harina de lombriz deshidratada
update public.feed_master_items
   set access_scale = 'media_agropecuaria'
 where id = 'IG-013';

--> statement-breakpoint
-- IG-014 Grillos enteros secos
update public.feed_master_items
   set access_scale = 'media_agropecuaria'
 where id = 'IG-014';

--> statement-breakpoint
-- IG-015 Maíz amarillo seco en grano
update public.feed_master_items
   set access_scale = 'media_agropecuaria'
 where id = 'IG-015';

--> statement-breakpoint
-- IG-016 Maíz blanco seco en grano
update public.feed_master_items
   set access_scale = 'media_agropecuaria'
 where id = 'IG-016';

--> statement-breakpoint
-- IG-017 Maíz partido o molido
update public.feed_master_items
   set access_scale = 'media_agropecuaria'
 where id = 'IG-017';

--> statement-breakpoint
-- IG-018 Sorgo en grano
update public.feed_master_items
   set access_scale = 'media_agropecuaria'
 where id = 'IG-018';

--> statement-breakpoint
-- IG-019 Trigo blando en grano
update public.feed_master_items
   set access_scale = 'media_agropecuaria'
 where id = 'IG-019';

--> statement-breakpoint
-- IG-020 Avena con cascarilla
update public.feed_master_items
   set access_scale = 'media_agropecuaria'
 where id = 'IG-020';

--> statement-breakpoint
-- IG-021 Cebada en grano
update public.feed_master_items
   set access_scale = 'media_agropecuaria'
 where id = 'IG-021';

--> statement-breakpoint
-- IG-022 Arroz partido
update public.feed_master_items
   set access_scale = 'media_agropecuaria'
 where id = 'IG-022';

--> statement-breakpoint
-- IG-023 Salvado de arroz con aceite
update public.feed_master_items
   set access_scale = 'media_agropecuaria'
 where id = 'IG-023';

--> statement-breakpoint
-- IG-024 Salvado de trigo
update public.feed_master_items
   set access_scale = 'media_agropecuaria'
 where id = 'IG-024';

--> statement-breakpoint
-- IG-025 Harina de soya solvente 48 %
update public.feed_master_items
   set access_scale = 'industrial_bulto'
 where id = 'IG-025';

--> statement-breakpoint
-- IG-026 Soya entera tostada
update public.feed_master_items
   set access_scale = 'media_agropecuaria'
 where id = 'IG-026';

--> statement-breakpoint
-- IG-028 Semilla de girasol entera
update public.feed_master_items
   set access_scale = 'media_agropecuaria'
 where id = 'IG-028';

--> statement-breakpoint
-- IG-029 Torta de girasol
update public.feed_master_items
   set access_scale = 'industrial_bulto'
 where id = 'IG-029';

--> statement-breakpoint
-- IG-030 Semillas de calabaza limpias
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-030';

--> statement-breakpoint
-- IG-031 Maíz germinado 2-4 días
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-031';

--> statement-breakpoint
-- IG-032 Forraje verde hidropónico de maíz 7-10 días
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-032';

--> statement-breakpoint
-- IG-033 Arveja cocida
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-033';

--> statement-breakpoint
-- IG-034 Fríjol común bien cocido
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-034';

--> statement-breakpoint
-- IG-035 Yuca raíz fresca pelada TRATADA
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-035';

--> statement-breakpoint
-- IG-038 Harina de yuca procesada
update public.feed_master_items
   set access_scale = 'media_agropecuaria'
 where id = 'IG-038';

--> statement-breakpoint
-- IG-039 Batata / camote raíz fresca
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-039';

--> statement-breakpoint
-- IG-040 Batata / camote raíz deshidratada
update public.feed_master_items
   set access_scale = 'media_agropecuaria'
 where id = 'IG-040';

--> statement-breakpoint
-- IG-041 Bore (Alocasia) rizoma tratado
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-041';

--> statement-breakpoint
-- IG-042 Bore (Alocasia) hojas tratadas
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-042';

--> statement-breakpoint
-- IG-043 Malanga / taro cormo procesado
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-043';

--> statement-breakpoint
-- IG-044 Malanga / taro hojas procesadas
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-044';

--> statement-breakpoint
-- IG-045 Papa cocida sin brotes ni verde
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-045';

--> statement-breakpoint
-- IG-047 Ñame cocido
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-047';

--> statement-breakpoint
-- IG-048 Arracacha cocida
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-048';

--> statement-breakpoint
-- IG-049 Zanahoria raíz fresca
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-049';

--> statement-breakpoint
-- IG-050 Zanahoria raíz deshidratada
update public.feed_master_items
   set access_scale = 'media_agropecuaria'
 where id = 'IG-050';

--> statement-breakpoint
-- IG-051 Remolacha forrajera raíz fresca
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-051';

--> statement-breakpoint
-- IG-052 Plátano verde fresco
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-052';

--> statement-breakpoint
-- IG-053 Plátano verde pelado
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-053';

--> statement-breakpoint
-- IG-054 Moringa hojas frescas
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-054';

--> statement-breakpoint
-- IG-055 Moringa hojas deshidratadas
update public.feed_master_items
   set access_scale = 'media_agropecuaria'
 where id = 'IG-055';

--> statement-breakpoint
-- IG-056 Morera blanca hojas frescas
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-056';

--> statement-breakpoint
-- IG-057 Morera negra follaje fresco
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-057';

--> statement-breakpoint
-- IG-058 Alfalfa parte aérea fresca
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-058';

--> statement-breakpoint
-- IG-060 Follaje de yuca tratado
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-060';

--> statement-breakpoint
-- IG-061 Hojas de batata frescas
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-061';

--> statement-breakpoint
-- IG-062 Botón de oro (Tithonia) fresco
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-062';

--> statement-breakpoint
-- IG-063 Botón de oro (Tithonia) seco
update public.feed_master_items
   set access_scale = 'media_agropecuaria'
 where id = 'IG-063';

--> statement-breakpoint
-- IG-064 Azolla fresca
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-064';

--> statement-breakpoint
-- IG-065 Lenteja de agua fresca
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-065';

--> statement-breakpoint
-- IG-066 Lenteja de agua deshidratada
update public.feed_master_items
   set access_scale = 'media_agropecuaria'
 where id = 'IG-066';

--> statement-breakpoint
-- IG-067 Leucaena follaje fresco
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-067';

--> statement-breakpoint
-- IG-068 Matarratón hojas frescas
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-068';

--> statement-breakpoint
-- IG-069 Nacedero hojas frescas
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-069';

--> statement-breakpoint
-- IG-070 Ramio hojas frescas
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-070';

--> statement-breakpoint
-- IG-072 Espinaca de agua hojas frescas
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-072';

--> statement-breakpoint
-- IG-073 Hojas de remolacha
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-073';

--> statement-breakpoint
-- IG-074 Hojas de zanahoria
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-074';

--> statement-breakpoint
-- IG-075 Hojas de acelga
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-075';

--> statement-breakpoint
-- IG-076 Espinaca común
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-076';

--> statement-breakpoint
-- IG-077 Lechuga romana
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-077';

--> statement-breakpoint
-- IG-078 Repollo verde hojas
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-078';

--> statement-breakpoint
-- IG-079 Col rizada / kale
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-079';

--> statement-breakpoint
-- IG-080 Hojas de brócoli
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-080';

--> statement-breakpoint
-- IG-081 Hojas de coliflor
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-081';

--> statement-breakpoint
-- IG-082 Ahuyama / calabaza pulpa fresca
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-082';

--> statement-breakpoint
-- IG-083 Subproducto de cosecha de calabaza
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-083';

--> statement-breakpoint
-- IG-084 Calabacín / zucchini
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-084';

--> statement-breakpoint
-- IG-085 Pepino cohombro
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-085';

--> statement-breakpoint
-- IG-086 Tomate rojo maduro
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-086';

--> statement-breakpoint
-- IG-088 Pimentón rojo maduro
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-088';

--> statement-breakpoint
-- IG-089 Brócoli inflorescencia
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-089';

--> statement-breakpoint
-- IG-090 Coliflor inflorescencia
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-090';

--> statement-breakpoint
-- IG-091 Habichuela tierna cocida
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-091';

--> statement-breakpoint
-- IG-092 Apio tallos frescos
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-092';

--> statement-breakpoint
-- IG-093 Cilantro hojas
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-093';

--> statement-breakpoint
-- IG-094 Albahaca hojas
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-094';

--> statement-breakpoint
-- IG-095 Remolacha de mesa raíz fresca
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-095';

--> statement-breakpoint
-- IG-096 Ají picante
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-096';

--> statement-breakpoint
-- IG-097 Rábano raíz fresca
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-097';

--> statement-breakpoint
-- IG-098 Banano maduro entero
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-098';

--> statement-breakpoint
-- IG-099 Banano maduro sin cáscara
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-099';

--> statement-breakpoint
-- IG-100 Papaya madura
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-100';

--> statement-breakpoint
-- IG-101 Mango maduro
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-101';

--> statement-breakpoint
-- IG-102 Guayaba madura
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-102';

--> statement-breakpoint
-- IG-103 Sandía pulpa fresca
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-103';

--> statement-breakpoint
-- IG-104 Melón pulpa
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-104';

--> statement-breakpoint
-- IG-105 Piña pulpa fresca
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-105';

--> statement-breakpoint
-- IG-107 Descarte limpio de hortalizas segregado
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-107';

--> statement-breakpoint
-- IG-111 Fracciones de germinación / raíz de bandeja
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-111';

--> statement-breakpoint
-- IG-112 Pulpa de tomate deshidratada
update public.feed_master_items
   set access_scale = 'industrial_bulto'
 where id = 'IG-112';

--> statement-breakpoint
-- IG-114 Conchilla de ostra grado alimenticio
update public.feed_master_items
   set access_scale = 'media_agropecuaria'
 where id = 'IG-114';

--> statement-breakpoint
-- IG-115 Carbonato de calcio grado alimenticio
update public.feed_master_items
   set access_scale = 'media_agropecuaria'
 where id = 'IG-115';

--> statement-breakpoint
-- IG-116 Cáscara de huevo propia higienizada
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-116';

--> statement-breakpoint
-- IG-117 Fosfato dicálcico apto para aves
update public.feed_master_items
   set access_scale = 'media_agropecuaria'
 where id = 'IG-117';

--> statement-breakpoint
-- IG-118 Premezcla vitamínico-mineral para ponedoras
update public.feed_master_items
   set access_scale = 'industrial_bulto'
 where id = 'IG-118';

--> statement-breakpoint
-- IG-119 Sal de mesa de consumo humano
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-119';

--> statement-breakpoint
-- IG-120 Concentrado comercial de pollo de engorde
update public.feed_master_items
   set access_scale = 'media_agropecuaria'
 where id = 'IG-120';

--> statement-breakpoint
-- IG-121 Concentrado comercial codorniz cría / iniciación
update public.feed_master_items
   set access_scale = 'media_agropecuaria'
 where id = 'IG-121';

--> statement-breakpoint
-- IG-122 Concentrado comercial codorniz postura
update public.feed_master_items
   set access_scale = 'media_agropecuaria'
 where id = 'IG-122';

--> statement-breakpoint
-- IG-123 Concentrado comercial para patos
update public.feed_master_items
   set access_scale = 'media_agropecuaria'
 where id = 'IG-123';

--> statement-breakpoint
-- IG-124 Concentrado peletizado para conejos
update public.feed_master_items
   set access_scale = 'media_agropecuaria'
 where id = 'IG-124';

--> statement-breakpoint
-- IG-125 Concentrado peletizado para cuyes / curíes
update public.feed_master_items
   set access_scale = 'media_agropecuaria'
 where id = 'IG-125';

--> statement-breakpoint
-- IG-126 Concentrado peletizado mixto conejos y cuyes
update public.feed_master_items
   set access_scale = 'media_agropecuaria'
 where id = 'IG-126';

--> statement-breakpoint
-- IG-127 Harina de plumas hidrolizada
update public.feed_master_items
   set access_scale = 'industrial_bulto'
 where id = 'IG-127';

--> statement-breakpoint
-- IG-128 Harina de huesos al vapor
update public.feed_master_items
   set access_scale = 'media_agropecuaria'
 where id = 'IG-128';

--> statement-breakpoint
-- IG-129 Príngamosa / ortiga hojas (fresca u oreada)
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-129';

--> statement-breakpoint
-- IG-130 Fríjol guandú / quinchoncho cocido (Cajanus cajan)
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-130';

--> statement-breakpoint
-- IG-132 Fitasa comercial (500-1000 FTU/kg)
update public.feed_master_items
   set access_scale = 'industrial_bulto'
 where id = 'IG-132';

--> statement-breakpoint
-- IG-133 Complejo multienzimático NSP (xilanasa / ?-glucanasa)
update public.feed_master_items
   set access_scale = 'industrial_bulto'
 where id = 'IG-133';

--> statement-breakpoint
-- IG-134 DL-Metionina (99 %)
update public.feed_master_items
   set access_scale = 'industrial_bulto'
 where id = 'IG-134';

--> statement-breakpoint
-- IG-135 L-Lisina HCl (78,8 % Lis)
update public.feed_master_items
   set access_scale = 'industrial_bulto'
 where id = 'IG-135';

--> statement-breakpoint
-- IG-136 L-Treonina (98,5 %)
update public.feed_master_items
   set access_scale = 'industrial_bulto'
 where id = 'IG-136';

--> statement-breakpoint
-- IG-137 Aceite vegetal (palma / soya / girasol)
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-137';

--> statement-breakpoint
-- IG-138 Melaza de caña
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-138';

--> statement-breakpoint
-- IG-139 Harina de pescado (65 % PB)
update public.feed_master_items
   set access_scale = 'industrial_bulto'
 where id = 'IG-139';

--> statement-breakpoint
-- IG-140 Harina de vísceras de ave (60 % PB)
update public.feed_master_items
   set access_scale = 'industrial_bulto'
 where id = 'IG-140';

--> statement-breakpoint
-- IG-141 Bicarbonato de sodio
update public.feed_master_items
   set access_scale = 'media_agropecuaria'
 where id = 'IG-141';

--> statement-breakpoint
-- IG-142 Cidra / chayote fruto fresco (Sechium edule)
update public.feed_master_items
   set access_scale = 'facil_finca'
 where id = 'IG-142';

--> statement-breakpoint
-- IG-143 Heno de alfalfa / gramíneas seco
update public.feed_master_items
   set access_scale = 'media_agropecuaria'
 where id = 'IG-143';

--> statement-breakpoint
-- Cita de fila sin contrato de URL (arrastre de las altas de 0083): se vacía la columna;
-- la cita por campo sigue intacta en field_sources.
update public.feed_master_items
   set source_url = null
 where id in ('IG-129', 'IG-132', 'IG-133', 'IG-134', 'IG-135', 'IG-136', 'IG-137', 'IG-141', 'IG-142', 'IG-143')
   and source_url !~* '^https?://';

--> statement-breakpoint
-- Verificación: el corte de filas y los tres conteos cierran exactos contra la hoja.
do $$
declare
  n_total integer;
  n_ff integer;
  n_ma integer;
  n_ib integer;
  n_null integer;
begin
  select count(*) into n_total from public.feed_master_items;
  if n_total <> 142 then
    raise exception '0084: se esperaban 142 filas, hay %', n_total;
  end if;
  select count(*) filter (where access_scale = 'facil_finca'),
         count(*) filter (where access_scale = 'media_agropecuaria'),
         count(*) filter (where access_scale = 'industrial_bulto'),
         count(*) filter (where access_scale is null)
    into n_ff, n_ma, n_ib, n_null
    from public.feed_master_items;
  if n_ff <> 76 or n_ma <> 41
     or n_ib <> 13 or n_null <> 12 then
    raise exception '0084: conteos de escala no cierran (facil_finca=%, media_agropecuaria=%, industrial_bulto=%, null=%)',
      n_ff, n_ma, n_ib, n_null;
  end if;
  if exists (select 1 from public.feed_master_items
              where access_scale is null
                and id not in ('IG-027','IG-036','IG-037','IG-046','IG-059','IG-071','IG-087','IG-106','IG-108','IG-109','IG-110','IG-113')) then
    raise exception '0084: quedaron filas sin escala que sí venían clasificadas en la hoja';
  end if;
  if exists (select 1 from public.feed_master_items
              where source_url is not null and source_url !~* '^https?://') then
    raise exception '0084: aún hay source_url sin contrato de URL';
  end if;
end $$;
