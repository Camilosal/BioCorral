-- 0086: purga de las 10 filas `NO USAR` del maestro curado.
--
-- Pedido explícito del curador (01-ene-2027): borrar las filas clasificadas como no usar en el campo
-- sanitario. Medido en prod antes de la purga: CONDICIONAL 120, RESTRINGIDO 12, NO USAR 10 — el
-- "son 12" del pedido correspondía a RESTRINGIDO, que NO se toca (confirmado con el curador: alcance
-- = solo las 10 NO USAR).
--
-- Las 10 filas son bloqueo pedagógico puro (la nota de cada una dice «no va al comedero/la ración»):
--   IG-027 Soya cruda sin tratamiento · IG-036 Yuca raíz fresca sin tratar · IG-037 Yuca tubérculo
--   fresco - referencia SIN habilitar · IG-046 Papa cruda verde o brotada · IG-059 Follaje de yuca
--   fresco SIN tratar · IG-087 Tomate verde / tallos y hojas · IG-106 Aguacate cáscara, pepa y
--   hojas · IG-109 Restos de cocina salados/condimentados · IG-110 Alimento con moho o fermentación
--   no controlada · IG-113 Fruto de cacao/chocolate/café.
--
-- Integridad verificada antes de borrar (01-ene-2027, prod): `feed_master_items` no tiene claves
-- foráneas entrantes (pg_constraint = 0) y un barrido de las 546 columnas texto/jsonb restantes del
-- esquema no encontró NINGUNA referencia a los diez ids (0 hits). Respaldo físico previo en
-- `backups/maestro-0086-purga-20270101T024735Z/` con sha256.
--
-- Efecto en el maestro: 142 → 132 filas. El DELETE va limitado por id Y por estado, para que la
-- migración sea un no-op si una fila ya fue reclasificada o borrada (reversible con el respaldo).
--> statement-breakpoint
delete from public.feed_master_items
 where sanitary_status = 'NO USAR'
   and id in ('IG-027','IG-036','IG-037','IG-046','IG-059','IG-087','IG-106','IG-109','IG-110','IG-113');
--> statement-breakpoint
do $$
declare
  n_total   int;
  n_nousar  int;
  n_vivas   int;
begin
  select count(*) into n_total from public.feed_master_items;
  select count(*) into n_nousar from public.feed_master_items where sanitary_status = 'NO USAR';
  select count(*) into n_vivas from public.feed_master_items
   where id in ('IG-027','IG-036','IG-037','IG-046','IG-059','IG-087','IG-106','IG-109','IG-110','IG-113');

  if n_nousar <> 0 or n_vivas <> 0 then
    raise exception '0086: quedan % filas NO USAR y % de las diez vivas tras la purga', n_nousar, n_vivas;
  end if;
  if n_total <> 132 then
    raise exception '0086: el maestro quedó en % filas, se esperaban 132 (142 - 10)', n_total;
  end if;
end $$;
