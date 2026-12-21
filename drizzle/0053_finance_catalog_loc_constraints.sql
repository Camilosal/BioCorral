-- Amplía los CHECK de expense_catalog_id de budget_items, purchase_products y
-- cost_allocations para aceptar códigos propios del tenant (LOC-###). Necesario
-- porque las partidas de presupuesto, los productos frecuentes de compra y los
-- prorrateos persisten el código LOC resuelto desde BD (Task 8): la validación
-- de existencia en API (Task 6, assertConceptCodeAllowed) ya acepta LOC, pero
-- estos regex ^(CST-[0-9]{3}$ heredados de 0018 rechazan LOC-### con error 500.
-- Misma red de seguridad que 0048 (transactions/farm_assets) y 0052
-- (transactions.capex_catalog_id): la regex ampliada es una red de seguridad
-- secundaria; la fuente de verdad es la tabla de conceptos (maestro + LOC por granja).

ALTER TABLE budget_items DROP CONSTRAINT IF EXISTS budget_items_expense_catalog_id_valid;
ALTER TABLE budget_items ADD CONSTRAINT budget_items_expense_catalog_id_valid
  CHECK (expense_catalog_id IS NULL OR expense_catalog_id ~ '^(CST|LOC)-[0-9]{3}$');

ALTER TABLE purchase_products DROP CONSTRAINT IF EXISTS purchase_products_expense_catalog_id_valid;
ALTER TABLE purchase_products ADD CONSTRAINT purchase_products_expense_catalog_id_valid
  CHECK (expense_catalog_id IS NULL OR expense_catalog_id ~ '^(CST|LOC)-[0-9]{3}$');

ALTER TABLE cost_allocations DROP CONSTRAINT IF EXISTS cost_allocations_expense_catalog_id_valid;
ALTER TABLE cost_allocations ADD CONSTRAINT cost_allocations_expense_catalog_id_valid
  CHECK (expense_catalog_id IS NULL OR expense_catalog_id ~ '^(CST|LOC)-[0-9]{3}$');