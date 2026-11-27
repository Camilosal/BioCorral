import { db } from "@/db";
import { sql } from "drizzle-orm";
import { getCurrentFarmId } from "@/db/tenant-context";

export interface OperationalDifference {
  domain: "alimentacion" | "insumos" | "huevos" | "autoconsumo";
  source: string;
  recordId: string;
  relatedIds?: string[];
  label: string;
  unit: string;
  expected: number;
  observed: number;
  opening?: number;
  movementDelta?: number;
}

export interface OperationalReconciliation {
  date: string;
  status: "clean" | "discrepancies";
  differences: OperationalDifference[];
}

/** Compare ledger totals with their independent counterparty in one database snapshot. */
export async function readOperationalReconciliation(date: string): Promise<OperationalReconciliation> {
  const { rows } = await db.execute<{ differences: OperationalDifference[] }>(sql`
    with scope as (select ${getCurrentFarmId()}::uuid as farm, ${date}::date as day),
    movements as (
      select 'alimentacion' as domain, m.id, m.feed_id as item, m.date,
        case when m.is_entry then m.quantity else -m.quantity end as delta
      from feed_movements m join scope s on s.farm = m.farm_id
      union all
      select 'insumos', m.id, m.supply_id, m.date,
        case when m.is_entry then m.quantity else -m.quantity end
      from supply_movements m join scope s on s.farm = m.farm_id
    ),
    totals as (
      select m.domain, m.item,
        coalesce(sum(delta) filter (where date < s.day), 0) as opening,
        coalesce(sum(delta) filter (where date = s.day), 0) as movement_delta,
        coalesce(sum(delta) filter (where date > s.day), 0) as later,
        count(*) filter (where date <= s.day) as entries_through_day,
        array_agg(m.id order by m.id) filter (where date = s.day) as day_ids
      from movements m cross join scope s
      group by m.domain, m.item
    ),
    stock as (
      select 'alimentacion' as domain, f.id, f.name, f.unit, f.current_stock, f.created_at
      from feed_inventory f join scope s on s.farm = f.farm_id
      union all
      select 'insumos', i.id, i.name, i.unit, i.current_stock, i.created_at
      from supply_inventory i join scope s on s.farm = i.farm_id
    ),
    stock_differences as (
      select jsonb_build_object(
        'domain', i.domain, 'source', case when i.domain = 'alimentacion' then 'feed_movements' else 'supply_movements' end,
        'recordId', i.id, 'relatedIds', coalesce(t.day_ids, '{}'::uuid[]), 'label', i.name, 'unit', i.unit,
        'opening', coalesce(t.opening, 0), 'movementDelta', coalesce(t.movement_delta, 0),
        'expected', coalesce(t.opening, 0) + coalesce(t.movement_delta, 0),
        'observed', i.current_stock - coalesce(t.later, 0)
      ) as issue
      from stock i
      left join totals t on t.domain = i.domain and t.item = i.id
      cross join scope s
      where (i.created_at::date <= s.day or t.entries_through_day > 0)
        and i.current_stock - coalesce(t.later, 0) <> coalesce(t.opening, 0) + coalesce(t.movement_delta, 0)
    ),
    egg_checks as (
      select p.id, p.lot_code,
        (p.total_collected - p.broken - p.discarded - p.for_incubation) as expected,
        coalesce(sum(d.quantity), 0) as observed,
        array_remove(array_agg(d.id order by d.id), null) as detail_ids
      from egg_production p join scope s on s.farm = p.farm_id and s.day = p.date
      left join egg_production_details d on d.farm_id = p.farm_id and d.production_id = p.id
      group by p.id
    ),
    egg_sale_checks as (
      select v.id, v.quantity as expected, sum(d.quantity) as observed, array_agg(d.id order by d.id) as detail_ids
      from egg_sales v join scope s on s.farm = v.farm_id and s.day = v.date
      join egg_sales_items d on d.farm_id = v.farm_id and d.sale_id = v.id
      group by v.id
    ),
    household_expected as (
      select p.id, 'huevo' as product, 'unidades' as unit, p.quantity_autoconsumo as expected
      from egg_production p join scope s on s.farm = p.farm_id and s.day = p.date
      union all
      select p.id, 'carne_canal', 'kg', p.weight_kg_autoconsumo
      from slaughter p join scope s on s.farm = p.farm_id and s.day = p.date
    ),
    household_checks as (
      select p.*, coalesce(sum(a.quantity) filter (where a.unit = p.unit and a.date = s.day and a.product_type = p.product), 0) as observed,
        array_remove(array_agg(a.id order by a.id), null) as log_ids
      from household_expected p cross join scope s
      left join autoconsumo_logs a on a.farm_id = s.farm and
        ((p.product = 'huevo' and a.egg_production_id = p.id)
          or (p.product = 'carne_canal' and a.slaughter_id = p.id))
      group by p.id, p.product, p.unit, p.expected
      having coalesce(sum(a.quantity) filter (where a.unit = p.unit and a.date = s.day and a.product_type = p.product), 0) <> p.expected
        or count(a.id) filter (where a.unit <> p.unit or a.date <> s.day or a.product_type <> p.product) > 0
    ),
    differences as (
      select issue from stock_differences
      union all
      select jsonb_build_object('domain', 'huevos', 'source', 'egg_production_details',
        'recordId', id, 'relatedIds', detail_ids, 'label', coalesce(lot_code, 'Clasificación de huevos'),
        'unit', 'unidades', 'expected', expected, 'observed', observed)
      from egg_checks where expected <> observed
      union all
      select jsonb_build_object('domain', 'huevos', 'source', 'egg_sales_items',
        'recordId', id, 'relatedIds', detail_ids, 'label', 'Detalle de venta de huevos',
        'unit', 'unidades', 'expected', expected, 'observed', observed)
      from egg_sale_checks where expected <> observed
      union all
      select jsonb_build_object('domain', 'autoconsumo', 'source', 'autoconsumo_logs',
        'recordId', id, 'relatedIds', log_ids,
        'label', case when product = 'huevo' then 'Autoconsumo de huevos' else 'Autoconsumo de carne' end,
        'unit', unit, 'expected', expected, 'observed', observed)
      from household_checks
    )
    select coalesce(jsonb_agg(issue order by issue->>'domain', issue->>'source', issue->>'recordId'), '[]'::jsonb) as differences
    from differences
  `);
  const differences = rows[0]?.differences ?? [];
  return { date, status: differences.length ? "discrepancies" : "clean", differences };
}
