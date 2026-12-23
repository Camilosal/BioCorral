/**
 * Estado de la demo pública con datos de ejemplo: reproduce el ciclo diario del
 * producto (recolección, ración y cierre) sobre la granja de ejemplo medida en
 * el tour, con estado local puro. Ninguna función habla con el backend y ningún
 * dato del visitante sale del navegador.
 */

export interface DemoEvento {
  tipo: "recoleccion" | "racion" | "cierre";
  hogar?: number;
  venta?: number;
  kg?: number;
}

export interface DemoFarmState {
  animales: { activos: number; enPostura: number };
  posturaEsperada: { gallinas: number; huevosDia: number };
  /** Acumulado del ejemplo (mes de la captura del tour). */
  acumulado: { huevos: number; hogar: number; venta: number; rotos: number };
  alimento: { diasCobertura: number };
  /** Lo registrado durante la jornada de la demo. */
  dia: { hogar: number; venta: number; racionKg: number; cerrado: boolean };
  eventos: DemoEvento[];
}

function enteroNoNegativo(valor: number): number {
  if (!Number.isFinite(valor) || valor <= 0) return 0;
  return Math.floor(valor);
}

export function initialDemoFarmState(): DemoFarmState {
  return {
    animales: { activos: 14, enPostura: 5 },
    posturaEsperada: { gallinas: 3, huevosDia: 2.6 },
    acumulado: { huevos: 84, hogar: 27, venta: 55, rotos: 0 },
    alimento: { diasCobertura: -48 },
    dia: { hogar: 0, venta: 0, racionKg: 0, cerrado: false },
    eventos: [],
  };
}

export function reiniciarDemo(): DemoFarmState {
  return initialDemoFarmState();
}

export function registrarRecoleccion(
  state: DemoFarmState,
  datos: { hogar: number; venta: number },
): DemoFarmState {
  if (state.dia.cerrado) throw new Error("La jornada está cerrada: no se aceptan registros retroactivos.");
  const hogar = enteroNoNegativo(datos.hogar);
  const venta = enteroNoNegativo(datos.venta);
  return {
    ...state,
    acumulado: {
      ...state.acumulado,
      huevos: state.acumulado.huevos + hogar + venta,
      hogar: state.acumulado.hogar + hogar,
      venta: state.acumulado.venta + venta,
    },
    dia: { ...state.dia, hogar: state.dia.hogar + hogar, venta: state.dia.venta + venta },
    eventos: [...state.eventos, { tipo: "recoleccion", hogar, venta }],
  };
}

export function registrarRacion(state: DemoFarmState, kg: number): DemoFarmState {
  if (state.dia.cerrado) throw new Error("La jornada está cerrada: no se aceptan registros retroactivos.");
  const servida = Number.isFinite(kg) && kg > 0 ? Math.round(kg * 100) / 100 : 0;
  return {
    ...state,
    dia: { ...state.dia, racionKg: Math.round((state.dia.racionKg + servida) * 100) / 100 },
    eventos: [...state.eventos, { tipo: "racion", kg: servida }],
  };
}

export function cerrarJornada(state: DemoFarmState): DemoFarmState {
  if (state.dia.cerrado) throw new Error("La jornada ya está cerrada.");
  return {
    ...state,
    dia: { ...state.dia, cerrado: true },
    eventos: [...state.eventos, { tipo: "cierre" }],
  };
}
