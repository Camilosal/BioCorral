"use client";

/**
 * La barra de los dos promedios, debajo de las tres tarjetas del resultado.
 *
 * Las tarjetas dicen cuánto se echa y cuánto vale el día. Esta barra cierra la cuenta que el productor decide
 * con eso: el precio del kilo de alimento que entra al comedero y el precio del kilo de lo que sale —carne en
 * canal, huevo o peso vivo, según la etapa—. El número que une los dos es la conversión alimenticia, y por eso
 * se muestra escrito entre los dos precios: «2,55 kg de alimento por kg de carne» es la frase que hace que los
 * dos pesos tengan sentido juntos.
 *
 * El precio del kilo de producto no es una medición de la finca: sale de la curva publicada de la raza y del
 * rendimiento de faena del maestro (`costo-producto.ts`), así que viaja con su aritmética y su fuente en el
 * tooltip. Ninguno de los dos precios se rellena: si la curva no llega a la etapa, la barra dice «Sin dato» y el
 * porqué, en vez de inventar un margen que nadie afirmó.
 */
import { concentracion, moneda } from "@/lib/numeros-es-co";
import type { CostoProducto } from "@/lib/feeding/costo-producto";
import { Tooltip } from "@/components/ui";

function Promedio(props: { titulo: string; ayuda: string; valor: string; nota: string | null }) {
  const { titulo, ayuda, valor, nota } = props;
  return (
    <div className="min-w-0 rounded-[var(--iw-radius-card)] bg-[var(--iw-semantic-bg-surface)] p-3 ring-1 ring-[var(--iw-semantic-border-default)]">
      <p className="flex items-center gap-1 text-sm font-bold text-[var(--iw-semantic-text-primary)]">
        {titulo}
        <Tooltip text={ayuda} />
      </p>
      <p className="mt-0.5 text-lg font-bold tabular-nums text-[var(--iw-semantic-text-primary)]">{valor}</p>
      {nota ? (
        <p className="mt-0.5 text-xs leading-snug text-[var(--iw-semantic-text-secondary)]">{nota}</p>
      ) : null}
    </div>
  );
}

export function BarraPromedios(props: {
  /** Precio de un kilo de la mezcla tal cual, o `null` si no hay mezcla ni costo que promediar. */
  costoKgAlimento: number | null;
  producto: CostoProducto | null;
  motivoSinProducto: string | null;
}) {
  const { costoKgAlimento, producto, motivoSinProducto } = props;
  const ayudaAlimento = costoKgAlimento === null
    ? "Aún no hay mezcla: sin mezcla no hay kilo que promediar."
    : "Es el precio promedio de TU mezcla: cada alimento pesa según la participación que salió en la fórmula y"
      + " se tasa al precio que declaraste (o al de tu bodega, dentro de la cuenta). No es el precio de la tienda"
      + " ni el del saco: es lo que te cuesta a ti echar un kilo de esta mezcla al comedero.";

  const ayudaProducto = producto
    ? `Cuánto cuesta un ${producto.etiqueta} con esta ración.\n\n${producto.formula}\n\n`
      + `Ese kilo de alimento vale ${moneda(costoKgAlimento)}.\n\nDato: ${producto.fuente}. En la calculadora`
      + " abierta es la curva de la raza publicada, no la conversión medida de tu lote: pesa tus animales y verás"
      + " el tuyo."
    : motivoSinProducto
      ?? "Sin mezcla calculada no hay ración que convertir en kilos de producto.";

  return (
    // Mismo arreglo que en `TarjetasResumen`: el contenedor y la rejilla van en elementos distintos, porque un
    // elemento nunca es su propio contenedor.
    <div className="@container">
      <div className="grid gap-2 @xs:grid-cols-2">
        <Promedio
          titulo="Precio del kilo de alimento"
          ayuda={ayudaAlimento}
          valor={costoKgAlimento === null ? "Sin dato" : `${moneda(costoKgAlimento)} / kg`}
          nota={costoKgAlimento === null ? "Aparece en cuanto hay mezcla." : "la mezcla tal cual, al precio que declaraste"}
        />
        <Promedio
          titulo={producto ? `Precio del ${producto.etiqueta}` : "Precio del kilo de carne o huevo"}
          ayuda={ayudaProducto}
          valor={producto ? `${moneda(producto.costoKg)} / kg` : "Sin dato"}
          nota={producto ? `${concentracion(producto.conversionKgKg)} kg de alimento por ${producto.etiqueta}` : null}
        />
      </div>
    </div>
  );
}
