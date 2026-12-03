-- Conserve the values already visible to each farm. Stages can be referenced by
-- historical feed movements and sanitary events and keep their shared identity.
ALTER TABLE public.catalogos NO FORCE ROW LEVEL SECURITY;

INSERT INTO public.catalogos (
  farm_id, category, value, description, price, units, tipo, min_weeks, max_weeks,
  expected_eggs_per_hen, sort_order, is_active
)
SELECT farm.id, base.category, base.value, base.description, NULL, base.units,
       base.tipo, base.min_weeks, base.max_weeks, base.expected_eggs_per_hen, base.sort_order, base.is_active
FROM public.farms AS farm
CROSS JOIN public.catalogos AS base
WHERE farm.id <> '00000000-0000-0000-0000-000000000001'
  AND base.farm_id = '00000000-0000-0000-0000-000000000001'
  AND base.category IN (
    'raza','tipo_ave','estado_gallina','causa_mortalidad','tamano_huevo',
    'presentacion_venta','presentacion_compra','unidad_medida','categoria_alimento','tipo_alimento',
    'categoria_insumo','tipo_sanidad','enfermedad','tipo_mantenimiento','categoria_ingreso',
    'categoria_egreso','categoria_capex','proyecto_proposito','beneficiario_arquetipo','enfoque_transversal',
    'ruta_implementacion','alcance_proyecto','componente_gallinero','medicion_proyecto','continuidad_proyecto'
  )
ON CONFLICT (farm_id, category, value) DO NOTHING;

DROP POLICY catalogos_tenant_select_policy ON public.catalogos;
CREATE POLICY catalogos_tenant_select_policy ON public.catalogos FOR SELECT USING (
  farm_id = coalesce(nullif(current_setting('app.current_farm_id', true), '')::uuid,
                     '00000000-0000-0000-0000-000000000001'::uuid)
  OR (farm_id = '00000000-0000-0000-0000-000000000001' AND category = 'etapa_crecimiento')
);
ALTER TABLE public.catalogos FORCE ROW LEVEL SECURITY;
