import { round2, toNumber } from "../punto-de-equilibrio/calculator-model";

export interface CalibreFila {
  nombre: string;
  /** Lo que la persona escribió, tal cual: la calculadora no deduce precios de totales. */
  precio: number;
  /** El costo por cubeta del período, idéntico para todos los calibres. */
  costo: number | null;
  margen: number | null;
  coberturaPct: number | null;
  cubre: boolean | null;
}

/**
 * Compara un precio de venta contra el costo real de la cubeta. Un calibre no tiene su propio costo:
 * el gasto del galpón ya está pagado por los huevos que salen, así que lo único que cambia entre
 * calibres es cuánto pagan, y eso se lee como margen sobre el mismo número.
 */
export function calibreFila(nombre: string, precioEscrito: string, costo: number | null): CalibreFila | null {
  if (precioEscrito.trim() === "") return null;
  const precio = toNumber(precioEscrito);
  if (precio <= 0) return null;
  const sinCosto = costo === null || !Number.isFinite(costo);
  return {
    nombre,
    precio,
    costo,
    margen: sinCosto ? null : round2(precio - costo),
    // Con costo cero no hay reparto que porcentualizar: el porcentaje se queda vacío, no en infinito.
    coberturaPct: sinCosto || costo === 0 ? null : round2((precio / costo) * 100),
    cubre: sinCosto ? null : precio >= costo,
  };
}
