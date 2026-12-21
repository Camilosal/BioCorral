-- Amplía el CHECK de transactions.capex_catalog_id para aceptar códigos propios
-- del tenant (LOC-###). Necesario porque las transacciones generadas desde activos
-- CAPEX con concepto propio (POST /api/operaciones/activos con recordCashPurchase)
-- y las compras CapEx registradas desde /api/finanzas persisten el código LOC en
-- transactions.capex_catalog_id. 0048 ya había ampliado transactions.expense_catalog_id
-- ^(CST|LOC)-[0-9]{3}$ y farm_assets.capex_catalog_id ^(CAP|LOC)-[0-9]{3}$.
-- La validación de existencia en API (Task 6) queda como control primario; esta
-- regex ampliada es la red de seguridad (spec §6.3).

ALTER TABLE transactions DROP CONSTRAINT transactions_capex_catalog_id_valid;
ALTER TABLE transactions ADD CONSTRAINT transactions_capex_catalog_id_valid
  CHECK (capex_catalog_id IS NULL OR capex_catalog_id ~ '^(CAP|LOC)-[0-9]{3}$');