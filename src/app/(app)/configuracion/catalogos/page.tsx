"use client";

import { hasFixedCatalogCodes } from "@/lib/configuration/coded-lists";
import { nutritionGroup, NUTRITION_STAGES } from "@/lib/configuration/nutrition-master";
import { useEffect, useState, useCallback, useMemo } from "react";
import { ArrowLeft } from "lucide-react";
import { AppIcon } from "@/components/AppIcon";
import { PageHeader, HeroActionLink, Button, Card, Table, Badge, Modal, Input, Select, Textarea, EmptyState } from "@/components/ui";
import { apiFetch } from "@/lib/fetch";
import TableSearch from "@/components/TableSearch";
import { matchesTextQuery } from "@/lib/text";
import { useRouter, useSearchParams } from "next/navigation";
import { useActionQuery } from "@/lib/useActionQuery";
import ParametrosTab from "./_components/ParametrosTab";
import EspeciesTab from "./_components/EspeciesTab";
import ContactsDirectory from "@/components/contacts/ContactsDirectory";
import VacunasTab from "./_components/VacunasTab";
import PesosTab from "./_components/PesosTab";
import GallinazaTab from "./_components/GallinazaTab";
import AlimentacionTab from "@/app/(app)/produccion/_components/AlimentacionTab";
import CapexCatalogTab from "./_components/CapexCatalogTab";
import EgresosCatalogTab from "./_components/EgresosCatalogTab";
import FuentesExternasTab from "./_components/FuentesExternasTab";
import NormasGuiasTab from "./_components/NormasGuiasTab";
import { MANAGED_SPECIES } from "@/lib/animal-breeds";

interface CatalogItem {
  id: string;
  category: string;
  value: string;
  description: string | null;
  customLabel?: string | null;
  price: string | null;
  units: number | null;
  tipo: string | null;
  minWeeks: number | null;
  maxWeeks: number | null;
  expectedEggsPerHen: string | null;
  sortOrder: number;
  isActive: boolean;
}

interface CatalogCategoryDef {
  key: string;
  label: string;
  icon: string;
  group: string;
}

const CATEGORY_GROUPS: { id: string; title: string }[] = [
  { id: "animales", title: "Animales y especies" },
  { id: "produccion", title: "Producción y ventas" },
  { id: "alimentacion", title: "Alimentación e insumos" },
  { id: "sanidad", title: "Sanidad y mantenimiento" },
  { id: "finanzas", title: "Finanzas" },
  { id: "proyectos", title: "Proyectos y alianzas" },
];

const CATEGORIES: CatalogCategoryDef[] = [
  // Animales y especies
  { key: "raza", label: "Razas por especie", icon: "paw-print", group: "animales" },
  { key: "tipo_ave", label: "Tipos de animal", icon: "bird", group: "animales" },
  { key: "etapa_crecimiento", label: "Etapas de crecimiento", icon: "sprout", group: "animales" },
  { key: "estado_gallina", label: "Estados de animal / lote", icon: "rooster", group: "animales" },
  { key: "causa_mortalidad", label: "Causas de mortalidad", icon: "mortality", group: "animales" },
  // Producción y ventas
  { key: "tamano_huevo", label: "Tamaños de huevo (NTC 1240)", icon: "egg", group: "produccion" },
  { key: "presentacion_venta", label: "Presentaciones de venta", icon: "package", group: "produccion" },
  { key: "presentacion_compra", label: "Presentaciones de compra", icon: "cart", group: "produccion" },
  { key: "unidad_medida", label: "Unidades de medida", icon: "scale", group: "produccion" },
  // Alimentación e insumos
  { key: "categoria_alimento", label: "Categorías de alimento", icon: "leaf", group: "alimentacion" },
  { key: "tipo_alimento", label: "Tipos de alimento", icon: "wheat", group: "alimentacion" },
  { key: "categoria_insumo", label: "Categorías de insumos", icon: "package-open", group: "alimentacion" },
  // Sanidad y mantenimiento
  { key: "tipo_sanidad", label: "Tipos de evento sanitario", icon: "pill", group: "sanidad" },
  { key: "enfermedad", label: "Enfermedades y diagnósticos", icon: "health", group: "sanidad" },
  { key: "tipo_mantenimiento", label: "Tareas de mantenimiento", icon: "wrench", group: "sanidad" },
  // Finanzas
  { key: "categoria_ingreso", label: "Categorías de ingreso", icon: "incoming", group: "finanzas" },
  { key: "categoria_egreso", label: "Categorías de egreso", icon: "outgoing", group: "finanzas" },
  { key: "categoria_capex", label: "Familias CapEx e inversiones", icon: "wrench", group: "finanzas" },
  // Proyectos y alianzas
  { key: "proyecto_proposito", label: "Propósitos de proyecto", icon: "target", group: "proyectos" },
  { key: "beneficiario_arquetipo", label: "Perfiles de beneficiarios", icon: "users", group: "proyectos" },
  { key: "enfoque_transversal", label: "Enfoques transversales", icon: "users", group: "proyectos" },
  { key: "ruta_implementacion", label: "Rutas de implementación", icon: "arrow-right", group: "proyectos" },
  { key: "alcance_proyecto", label: "Alcances del proyecto", icon: "boxes", group: "proyectos" },
  { key: "componente_gallinero", label: "Componentes de BioCorral", icon: "folder", group: "proyectos" },
  { key: "medicion_proyecto", label: "Medición del proyecto", icon: "chart", group: "proyectos" },
  { key: "actividad_proyecto", label: "Actividades para proyectos", icon: "clipboard", group: "proyectos" },
  { key: "supuesto_proyecto", label: "Supuestos de proyectos", icon: "target", group: "proyectos" },
  { key: "continuidad_proyecto", label: "Acciones de continuidad y sostenibilidad", icon: "refresh", group: "proyectos" },
];

const CATEGORIES_WITH_TIPO_TEXT = new Set([
  "presentacion_venta",
  "tipo_alimento",
  "tipo_ave",
]);

function ListasTab({ groupFilter }: { groupFilter?: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedCategory = searchParams.get("category");
  const categoryDefs = groupFilter ? CATEGORIES.filter((item) => item.group === groupFilter) : CATEGORIES;
  const fallbackCategory = categoryDefs[0]?.key || "raza";
  const isLegacyContactCat = !groupFilter && (requestedCategory === "comprador" || requestedCategory === "proveedor");

  const [items, setItems] = useState<CatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeCat, setActiveCat] = useState(() =>
    requestedCategory && categoryDefs.some((item) => item.key === requestedCategory)
      ? requestedCategory
      : fallbackCategory,
  );
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CatalogItem | null>(null);
  const [value, setValue] = useState("");
  const codedList = hasFixedCatalogCodes(activeCat);
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [units, setUnits] = useState("");
  const [tipo, setTipo] = useState("");
  const [minWeeks, setMinWeeks] = useState("");
  const [maxWeeks, setMaxWeeks] = useState("");
  const [expectedEggsPerHen, setExpectedEggsPerHen] = useState("");
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

  const selectCategory = (key: string) => {
    setActiveCat(key);
    setSearch("");
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", groupFilter === "proyectos" ? "proyectos" : "listas");
    params.set("category", key);
    router.replace(`/configuracion/catalogos?${params.toString()}`, { scroll: false });
  };

  const load = useCallback(() => {
    apiFetch("/api/configuracion/catalogos?manage=1")
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "No se pudo cargar la lista");
        setItems(data);
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const activeDef = CATEGORIES.find((c) => c.key === activeCat);
  const filtered = items.filter((i) => i.category === activeCat);
  const activeCount = filtered.filter((i) => i.isActive).length;

  const searched = useMemo(() => {
    if (!search.trim()) return filtered;
    return filtered.filter((item) =>
      matchesTextQuery(search, [
        item.value,
        item.customLabel,
        item.description,
        item.tipo,
        item.price,
        item.units,
        item.sortOrder,
        item.isActive ? "activo" : "inactivo",
      ]),
    );
  }, [filtered, search]);

  const openNew = () => {
    setEditing(null);
    setValue("");
    setDescription("");
    setPrice("");
    setUnits("");
    setTipo(activeCat === "raza" ? "gallina" : "");
    setMinWeeks("");
    setMaxWeeks("");
    setExpectedEggsPerHen("");
    setError("");
    setModalOpen(true);
  };

  useActionQuery(isLegacyContactCat || codedList ? null : searchParams.get("nuevo"), { "1": openNew });

  const openEdit = (item: CatalogItem) => {
    setEditing(item);
    setValue(codedList ? item.customLabel || item.value.replaceAll("_", " ") : item.value);
    setDescription(item.description || "");
    setPrice(item.price || "");
    setUnits(item.units != null ? String(item.units) : "");
    setTipo(activeCat === "raza" ? item.tipo || "gallina" : item.tipo || "");
    setMinWeeks(item.minWeeks != null ? String(item.minWeeks) : "");
    setMaxWeeks(item.maxWeeks != null ? String(item.maxWeeks) : "");
    setExpectedEggsPerHen(item.expectedEggsPerHen || "");
    setError("");
    setModalOpen(true);
  };

  const save = async () => {
    setError("");
    const v = value.trim();
    if (!v) {
      setError("El valor no puede estar vacío");
      return;
    }
    if (activeCat === "raza" && !tipo) {
      setError("Selecciona la especie asociada a esta raza");
      return;
    }
    const method = editing ? "PUT" : "POST";
    const body = editing && codedList
      ? { id: editing.id, value: editing.value, customLabel: v }
      : editing ? { id: editing.id, value: v, description: description.trim() || null, price, units, tipo, minWeeks, maxWeeks, expectedEggsPerHen }
        : { category: activeCat, value: v, description: description.trim() || null, price, units, tipo, minWeeks, maxWeeks, expectedEggsPerHen };

    const res = await apiFetch("/api/configuracion/catalogos", {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error || "Error al guardar");
      return;
    }
    setModalOpen(false);
    load();
  };

  const toggle = async (item: CatalogItem) => {
    const response = await apiFetch("/api/configuracion/catalogos", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: item.id, value: item.value, isActive: !item.isActive }),
    });
    if (!response.ok) {
      setError((await response.json().catch(() => null))?.error || "No se pudo cambiar el estado de la opción");
      return;
    }
    setError("");
    load();
  };

  const remove = async (id: string) => {
    if (!confirm("¿Eliminar este valor?")) return;
    const response = await apiFetch(`/api/configuracion/catalogos?id=${id}`, { method: "DELETE" });
    if (!response.ok) {
      setError((await response.json().catch(() => null))?.error || "No se pudo eliminar la opción");
      return;
    }
    setError("");
    load();
  };

  if (isLegacyContactCat) {
    return (
      <ContactsDirectory
        embedded
        initialRole={requestedCategory === "comprador" ? "cliente" : "proveedor"}
        actionNuevo={searchParams.get("nuevo")}
      />
    );
  }

  const showTipoCol =
    activeCat === "raza" ||
    activeCat === "etapa_crecimiento" ||
    CATEGORIES_WITH_TIPO_TEXT.has(activeCat);

  const tableHeaders =
    activeDef?.group === "proyectos"
      ? ["Nombre", "Definición / uso en el proyecto", "Orden", "Estado", ""]
      : activeCat === "etapa_crecimiento"
        ? ["Etapa", "Especie", "Sem. Mín", "Sem. Máx", "Huevos/día", "Estado", ""]
        : showTipoCol
          ? [activeCat === "raza" ? "Raza" : "Valor", activeCat === "raza" ? "Especie" : "Tipo", "Precio", "Unidades", "Orden", "Estado", ""]
          : ["Valor", "Precio", "Unidades", "Orden", "Estado", ""];
  const visibleGroups = groupFilter
    ? CATEGORY_GROUPS.filter((group) => group.id === groupFilter)
    : CATEGORY_GROUPS;

  return (
    <div className="space-y-5">
      {groupFilter === "proyectos" && (
        <Card>
          <h2 className="font-semibold text-slate-800">Variables para formular proyectos y alianzas</h2>
          <p className="mt-1 text-sm text-slate-600">
            Organiza propósitos, perfiles, enfoques, rutas, alcances, componentes, medición y continuidad. Son catálogos editables para adaptar cada propuesta al proyecto y territorio; no representan por sí solos una iniciativa ni una población observada.
          </p>
        </Card>
      )}
      <Card>
        <div className="grid gap-4 sm:grid-cols-2">
          {!groupFilter && (
            <Select label="Área de la lista" touchSize="field" value={activeDef?.group} onChange={(event) => {
              const firstInGroup = categoryDefs.find((category) => category.group === event.target.value);
              if (firstInGroup) selectCategory(firstInGroup.key);
            }}>
              {visibleGroups.map((area) => <option key={area.id} value={area.id}>{area.title}</option>)}
            </Select>
          )}
          <Select label="Lista a editar" touchSize="field" value={activeCat} onChange={(event) => selectCategory(event.target.value)}>
            {categoryDefs.filter((category) => category.group === activeDef?.group).map((category) => (
              <option key={category.key} value={category.key}>{category.label}</option>
            ))}
          </Select>
        </div>
      </Card>

      <Card>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="font-semibold text-slate-700 flex items-center gap-2">
              <AppIcon icon={activeDef?.icon || "folder"} className="w-4 h-4 text-slate-500" />
              {activeDef?.label}
            </h3>
            <p className="text-xs text-slate-400">
              {activeCount} activos de {filtered.length}
            </p>
          </div>
          {!codedList && <Button onClick={openNew}>+ Agregar</Button>}
        </div>

        {!modalOpen && error && <p role="alert" className="mb-3 text-sm text-[var(--iw-semantic-status-danger)]">{error}</p>}
        {loading ? (
          <p className="text-center py-8 text-slate-400">Cargando...</p>
        ) : filtered.length === 0 ? (
          <EmptyState icon="folder" message={codedList ? "No hay opciones disponibles en esta lista." : "No hay valores en esta lista. Agrega el primero."} />
        ) : (
          <>
            <TableSearch
              value={search}
              onChange={setSearch}
              placeholder="Buscar valor en este catálogo..."
              resultCount={searched.length}
              totalCount={filtered.length}
              className="mb-4"
            />
            {searched.length === 0 ? (
              <EmptyState icon="folder" message="No hay valores que coincidan con la búsqueda" />
            ) : (
              <Table headers={tableHeaders}>
                {searched.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium">{item.customLabel || (codedList ? item.value.replaceAll("_", " ") : item.value)}</td>
                    {activeDef?.group === "proyectos" ? (
                      <>
                        <td className="px-4 py-3 text-sm text-slate-600 whitespace-pre-line max-w-2xl">
                          {item.description || "—"}
                        </td>
                        <td className="px-4 py-3 text-sm text-slate-400">{item.sortOrder}</td>
                      </>
                    ) : activeCat === "etapa_crecimiento" ? (
                      <>
                        <td className="px-4 py-3 text-sm">
                          {MANAGED_SPECIES.find((s) => s.value === item.tipo)?.label || item.tipo || "General"}
                        </td>
                        <td className="px-4 py-3 text-sm">{item.minWeeks != null ? `${item.minWeeks} sem` : "—"}</td>
                        <td className="px-4 py-3 text-sm">{item.maxWeeks != null ? `${item.maxWeeks} sem` : "—"}</td>
                        <td className="px-4 py-3 text-sm">{item.expectedEggsPerHen || "—"}</td>
                      </>
                    ) : (
                      <>
                        {showTipoCol && (
                          <td className="px-4 py-3 text-sm text-slate-600">
                            {activeCat === "raza"
                              ? MANAGED_SPECIES.find((s) => s.value === (item.tipo || "gallina"))?.label || item.tipo || "Gallina"
                              : item.tipo || "—"}
                          </td>
                        )}
                        <td className="px-4 py-3 text-sm">{item.price ? `$${Number(item.price).toLocaleString()}` : "—"}</td>
                        <td className="px-4 py-3 text-sm">{item.units != null ? item.units : "—"}</td>
                        <td className="px-4 py-3 text-sm text-slate-400">{item.sortOrder}</td>
                      </>
                    )}
                    <td className="px-4 py-3">
                      <Badge color={item.isActive ? "green" : "gray"}>
                        {item.isActive ? "Activo" : "Inactivo"}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex gap-2">
                        <button onClick={() => toggle(item)} className="text-slate-600 hover:underline text-xs">
                          {item.isActive ? "Desactivar" : "Activar"}
                        </button>
                        <button onClick={() => openEdit(item)} className="text-blue-600 hover:underline text-xs">
                          Editar
                        </button>
                        {!codedList && <button onClick={() => remove(item.id)} className="text-red-600 hover:underline text-xs">
                          Eliminar
                        </button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </Table>
            )}
          </>
        )}
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Editar en ${activeDef?.label}` : `Agregar a ${activeDef?.label}`}
      >
        <div className="space-y-4">
          {error && <p className="text-sm text-red-600 bg-red-50 p-3 rounded-lg">{error}</p>}
          <Input
            label={codedList ? "Nombre visible" : "Valor"}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="Nombre del valor"
            autoFocus
            help="El texto que aparecerá en el campo de selección del catálogo"
          />
          {activeDef?.group === "proyectos" && (
            <Textarea
              label="Definición y ficha breve"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe el propósito, perfil, ruta, alcance, medición o continuidad según el catálogo."
              help={activeCat === "beneficiario_arquetipo"
                ? "Incluye historia y rutina, propósito de vida, dolores, necesidades, expectativas, emociones y acceso a TIC. Adapta los datos al proyecto y territorio."
                : "Registra criterios de uso, población o condiciones relevantes para formular el proyecto."}
              rows={6}
            />
          )}
          {!codedList && <>
            <Input
              label={
                activeCat === "tamano_huevo"
                  ? "Precio ($) — se usará al vender"
                  : "Precio ($) — opcional"
              }
              type="number"
              step="0.01"
              min="0"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="Ej: 600"
              help="Precio unitario de referencia asociado a este elemento."
            />
            {(activeCat === "presentacion_venta" || activeCat === "presentacion_compra") && (
              <Input
                label="Unidades / peso por presentación"
                type="number"
                min="1"
                step="1"
                value={units}
                onChange={(e) => setUnits(e.target.value)}
                placeholder={activeCat === "presentacion_compra" ? "Ej: bulto = 40 (kg)" : "Ej: cubeta = 30"}
                help="Equivalencia numérica usada al convertir compras o ventas."
              />
            )}
            {activeCat === "raza" && (
              <Select
                label="Especie asociada"
                value={tipo}
                onChange={(e) => setTipo(e.target.value)}
                help="Esta raza solo aparecerá al registrar o filtrar animales de la especie seleccionada."
              >
                {MANAGED_SPECIES.map((species) => (
                  <option key={species.value} value={species.value}>
                    {species.label}
                  </option>
                ))}
              </Select>
            )}
            {activeCat === "etapa_crecimiento" && (
              <>
                <Select
                  label="Especie asociada (opcional)"
                  value={tipo}
                  onChange={(e) => setTipo(e.target.value)}
                  help="Si aplica a todas las aves o a una especie concreta."
                >
                  <option value="">General / Todas</option>
                  {MANAGED_SPECIES.map((species) => (
                    <option key={species.value} value={species.value}>
                      {species.label}
                    </option>
                  ))}
                </Select>
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label="Semanas mínimas"
                    type="number"
                    min="0"
                    step="1"
                    value={minWeeks}
                    onChange={(e) => setMinWeeks(e.target.value)}
                    placeholder="Ej: 0"
                  />
                  <Input
                    label="Semanas máximas"
                    type="number"
                    min="0"
                    step="1"
                    value={maxWeeks}
                    onChange={(e) => setMaxWeeks(e.target.value)}
                    placeholder="Vacío = abierto"
                  />
                </div>
                <Input
                  label="Huevos/ave/día (esperados)"
                  type="number"
                  step="0.01"
                  min="0"
                  max="1"
                  value={expectedEggsPerHen}
                  onChange={(e) => setExpectedEggsPerHen(e.target.value)}
                  placeholder="Ej: 0.85"
                  help="Solo para etapas de postura. 0 = no produce huevos."
                />
              </>
            )}
            {CATEGORIES_WITH_TIPO_TEXT.has(activeCat) && (
              <Input
                label="Subtipo o línea (opcional)"
                value={tipo}
                onChange={(e) => setTipo(e.target.value)}
                placeholder={
                  activeCat === "presentacion_venta"
                    ? "Ej: huevos_codorniz, carne_conejo, abono"
                    : activeCat === "tipo_ave"
                      ? "Ej: ave o mamifero"
                      : "Ej: cunicultura, coturnicultura, forraje_fresco"
                }
              />
            )}
          </>}
          <div className="flex gap-3">
            <Button onClick={save}>{editing ? "Actualizar" : "Agregar"}</Button>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancelar
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

const TABS = [
  { key: "parametros", label: "Datos de la granja", icon: "settings" },
  { key: "precios", label: "Costos y precios", icon: "banknote" },
  { key: "impuestos", label: "Impuestos y retenciones", icon: "receipt" },
  { key: "personal", label: "Personal y nómina", icon: "users" },
  { key: "especies", label: "Producción por especie", icon: "paw-print" },
  { key: "listas", label: "Listas maestras", icon: "folder" },
  { key: "proyectos", label: "Proyectos y alianzas", icon: "book-open" },
  { key: "vacunas", label: "Vacunas", icon: "vaccine" },
  { key: "pesos", label: "Estándares de peso", icon: "scale" },
  { key: "gallinaza", label: "Factores de gallinaza", icon: "sprout" },
  { key: "alimentos", label: "Fichas de alimentos", icon: "wheat" },
  { key: "alimentacion", label: "Programas de alimentación", icon: "wheat" },
  { key: "nutricion", label: "Referencias nutricionales", icon: "wheat" },
  { key: "egresos", label: "Catálogo de egresos", icon: "outgoing" },
  { key: "capex", label: "Catálogo CapEx e inversiones", icon: "wrench" },
  { key: "contactos", label: "Clientes y Proveedores", icon: "handshake" },
  { key: "fuentes", label: "Tablas maestras externas", icon: "globe" },
  { key: "normas", label: "Normas, estándares y guías", icon: "book-open" },
];

const CATALOG_SECTIONS = [
  { key: "granja", label: "Granja y cálculo", tabs: ["parametros", "especies", "alimentacion", "alimentos", "nutricion", "pesos", "gallinaza"] },
  { key: "listas", label: "Listas y contactos", tabs: ["listas", "proyectos", "contactos"] },
  { key: "costos", label: "Costos y finanzas", tabs: ["precios", "impuestos", "personal", "egresos", "capex"] },
  { key: "sanidad", label: "Sanidad y fuentes", tabs: ["vacunas", "fuentes", "normas"] },
];

function NutritionTab() {
  const [stageKey, setStageKey] = useState(NUTRITION_STAGES[0].stageKey);
  const stage = NUTRITION_STAGES.find((entry) => entry.stageKey === stageKey) ?? NUTRITION_STAGES[0];
  return (
    <div className="space-y-4">
      <Card>
        <Select label="Etapa de alimentación" touchSize="field" value={stageKey} onChange={(event) => setStageKey(event.target.value)}>
          {NUTRITION_STAGES.map((entry) => <option key={entry.stageKey} value={entry.stageKey}>{entry.stageLabel}</option>)}
        </Select>
      </Card>
      <ParametrosTab key={stageKey} group={nutritionGroup(stage)} title={stage.stageLabel}
        description="Revisa y confirma los rangos que se usan para evaluar la ración de esta etapa." />
    </div>
  );
}

export default function CatalogosPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const requestedTab = searchParams.get("tab");
  const requestedCategory = searchParams.get("category");
  const requestedTable = searchParams.get("table");
  const effectiveTab =
    requestedCategory === "comprador" || requestedCategory === "proveedor"
      ? "contactos"
      : requestedTab === "fuentes" && requestedTable === "normas"
        ? "normas"
        : TABS.some((item) => item.key === requestedTab)
          ? requestedTab!
          : "parametros";

  const section = CATALOG_SECTIONS.find((entry) => entry.tabs.includes(effectiveTab)) ?? CATALOG_SECTIONS[0];
  const [catalogSearch, setCatalogSearch] = useState("");
  const visibleTabs = TABS.filter((item) => catalogSearch.trim()
    ? matchesTextQuery(catalogSearch, [item.label])
    : section.tabs.includes(item.key));

  const selectTab = (key: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", key);
    setCatalogSearch("");
    params.delete("nuevo");
    if (key === "proyectos") params.set("category", "proyecto_proposito");
    else params.delete("category");
    if (key !== "fuentes") params.delete("table");
    router.replace(`/configuracion/catalogos?${params.toString()}`, { scroll: false });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Catálogos y Datos Maestros"
        description="Gestione los datos maestros de la granja y organice variables para proyectos y alianzas que integren BioCorral."
        help="Usa el filtro Por diligenciar para encontrar campos sin valor. Confirma las referencias revisadas para que se apliquen a los cálculos."
        actions={
          <HeroActionLink href="/configuracion" tone="glass">
            <ArrowLeft className="w-4 h-4" />
            <span>Volver a Configuración</span>
          </HeroActionLink>
        }
      />

      <Card>
        <nav aria-label="Áreas de Catálogos" className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {CATALOG_SECTIONS.map((area) => (
            <Button key={area.key} type="button" variant={area.key === section.key ? "primary" : "secondary"}
              aria-pressed={area.key === section.key} onClick={() => selectTab(area.tabs[0])} className="min-h-12 justify-start">
              {area.label}
            </Button>
          ))}
        </nav>
        <div className="mt-4">
          <Input label="Buscar en Catálogos" type="search" value={catalogSearch}
            onChange={(event) => setCatalogSearch(event.target.value)} placeholder="Ej. vacunas o alimentación" />
        </div>
        <nav aria-label="Pantallas de Catálogos" className="mt-4 flex flex-wrap gap-2">
          {visibleTabs.map((item) => (
            <Button key={item.key} type="button" variant={effectiveTab === item.key ? "primary" : "secondary"}
              aria-current={effectiveTab === item.key ? "page" : undefined} onClick={() => selectTab(item.key)} className="min-h-12">
              <AppIcon icon={item.icon} className="h-4 w-4" aria-hidden="true" />
              {item.label}
            </Button>
          ))}
          {visibleTabs.length === 0 && <p role="status" className="text-sm">No hay catálogos que coincidan.</p>}
        </nav>
      </Card>

      {effectiveTab === "parametros" && (
        <ParametrosTab
          excludeGroups={["Costos y precios", "Impuestos y retenciones", "Costos laborales y nómina"]}
        />
      )}
      {effectiveTab === "precios" && (
        <div className="space-y-5">
          <ParametrosTab group="Costos y precios" title="Precios generales y valoración" description="Referencias de precios y costos que se aplican a los cálculos nuevos. El precio final de venta se puede ajustar al registrar la operación." />
          <EspeciesTab mode="prices" />
        </div>
      )}
      {effectiveTab === "impuestos" && (
        <ParametrosTab group="Impuestos y retenciones" title="Impuestos y retenciones" description="Define las tasas y umbrales vigentes que se guardan en cada operación nueva. Los registros anteriores conservan las tasas con las que fueron creados." />
      )}
      {effectiveTab === "personal" && (
        <ParametrosTab group="Costos laborales y nómina" title="Costos laborales y nómina" description="Revisa fuentes y valores para liquidaciones nuevas, y calibra los minutos de cuidado, limpieza, registro y tamaño de los grupos usados para estimar el trabajo propio. Esos tiempos son supuestos por granja, no estándares laborales. Las tarifas particulares se administran en Personal." />
      )}
      {effectiveTab === "especies" && <EspeciesTab />}
      {effectiveTab === "nutricion" && <NutritionTab />}
      {effectiveTab === "listas" && <ListasTab />}
      {effectiveTab === "proyectos" && <ListasTab groupFilter="proyectos" />}
      {effectiveTab === "vacunas" && <VacunasTab />}
      {effectiveTab === "pesos" && <PesosTab />}
      {effectiveTab === "gallinaza" && <GallinazaTab />}
      {effectiveTab === "alimentacion" && <AlimentacionTab key="programas" catalogView="programs" />}
      {effectiveTab === "alimentos" && <AlimentacionTab key="alimentos" catalogView="feeds" />}
      {effectiveTab === "egresos" && <EgresosCatalogTab />}
      {effectiveTab === "capex" && <CapexCatalogTab />}
      {effectiveTab === "contactos" && (
        <ContactsDirectory
          embedded
          initialRole={requestedCategory === "comprador" ? "cliente" : requestedCategory === "proveedor" ? "proveedor" : undefined}
          actionNuevo={searchParams.get("nuevo")}
        />
      )}
      {effectiveTab === "fuentes" && <FuentesExternasTab />}
      {effectiveTab === "normas" && <NormasGuiasTab />}
    </div>
  );
}
