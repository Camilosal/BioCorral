import { LEGAL, PLAN_PROMISES, RESPONSE_TIME } from "@/lib/legal";

/**
 * Transparencia comercial. Las cifras de esta página no se escriben aquí: salen
 * del motor de `/planes` (`getPublicPricingOffer` y `getPublicPricingMatrix`).
 * Lo que sí se fija aquí son las reglas y los mecanismos, cada uno con el
 * archivo del repositorio donde puede volver a leerse.
 */

export const TRANSPARENCIA_VERIFICADO = "23 de diciembre de 2026";

export interface Afirmacion {
  titulo: string;
  texto: string;
  /** Archivo del repositorio y un literal suyo que sostiene la afirmación. */
  evidencia: { archivo: string; texto: string };
}

/** Orden exacto en que se forma lo que se cobra, según el motor de cotización. */
export const REGLA_PRECIO: Afirmacion[] = [
  {
    titulo: "Tramo marginal por cantidad",
    texto:
      "El precio no es un solo número por plan: cada plaza se cobra en el tramo que le toca. Las primeras unidades pagan el primer tramo y las siguientes escalan al precio menor del tramo correspondiente, así que agregar usuarios nunca sube el total de forma abrupta.",
    evidencia: { archivo: "src/lib/pricing/quote.ts", texto: 'tierSum(quantity, tiers, "unit_price")' },
  },
  {
    titulo: "Se multiplica por los meses del plazo",
    texto:
      "La suscripción se prepaga: lo que se cobra es el total del período elegido, no una factura mensual. El equivalente mensual se muestra solo para comparar.",
    evidencia: {
      archivo: "src/lib/pricing/quote.ts",
      texto: "const volumeAdjustedPeriod = monthlyAfterVolume * months;",
    },
  },
  {
    titulo: "Descuento por duración",
    texto:
      "Sobre el total del período se aplica el porcentaje del plazo elegido. En Productor los plazos van de 3 a 18 meses; en Organización, de 3 a 12. El ahorro por plazo se muestra aparte del ahorro por volumen.",
    evidencia: {
      archivo: "src/lib/pricing/quote.ts",
      texto: "const afterDuration = applyDiscounts(volumeAdjustedPeriod, durationDiscount);",
    },
  },
  {
    titulo: "Fidelidad al renovar, si aplica",
    texto:
      "Al renovar la misma cohorte en un plazo elegible se suma un descuento de continuidad, calculado sobre el subtotal ya descontado por plazo. No se acumula con nada que no esté en la política.",
    evidencia: {
      archivo: "src/lib/pricing/quote.ts",
      texto: "const loyaltyEligible = renewal && planPolicy.renewal_discount_terms.includes(months);",
    },
  },
  {
    titulo: "Impuestos: cero, y versionado",
    texto:
      "La política tributaria vigente declara IVA no cobrado y un monto de cero pesos. No es una interpretación nuestra publicada como opinión: el cálculo lee la versión de la política y ese texto es el que aparece junto al total.",
    evidencia: {
      archivo: "src/lib/pricing/iwagranja-pricing-v2.3.2.json",
      texto: '"iva_charged": false',
    },
  },
];

/** Qué pasa realmente entre que alguien pulsa continuar y la cuenta queda activa. */
export const MECANICA_PAGO: Afirmacion[] = [
  {
    titulo: "Calcular no es contratar",
    texto:
      "Mover la cantidad o el plazo en la calculadora no genera un cobro ni cambia el plan de la cuenta. La suscripción solo se modifica después de aceptar condiciones y pagar.",
    evidencia: {
      archivo: "src/lib/pricing/quote.ts",
      texto: "El cálculo por sí solo no inicia el cobro ni activa la suscripción.",
    },
  },
  {
    titulo: "El servidor recalcula antes de cobrar",
    texto:
      "Al continuar, BioCorral vuelve a calcular el total con la política versionada en lugar de confiar en el importe que trae el navegador. Si el recálculo falla, no se crea ningún intento de pago.",
    evidencia: {
      archivo: "src/app/api/billing/checkout/route.ts",
      texto: "only after recalculating the offer in BioCorral",
    },
  },
  {
    titulo: "Pide aceptación expresa",
    texto:
      "Sin la aceptación de las condiciones vigentes el checkout se detiene con un mensaje claro. La aceptación queda registrada con su versión.",
    evidencia: {
      archivo: "src/app/api/billing/checkout/route.ts",
      texto: "TERMS_ACCEPTANCE_REQUIRED",
    },
  },
  {
    titulo: "Rechaza un total que no cuadre con la política",
    texto:
      "El intento de pago solo se crea si el total sale de un cálculo del servidor, con los impuestos incluidos y acordes a la política tributaria. Cualquier otro caso se bloquea.",
    evidencia: {
      archivo: "src/app/api/billing/checkout/route.ts",
      texto: "CHECKOUT_TAX_POLICY_REQUIRED",
    },
  },
  {
    titulo: "Si el canal no está habilitado, no se cobra",
    texto:
      "Cuando el servicio de pagos no está configurado, el checkout responde que el pago en línea no está disponible en vez de dejar colgado el intento o cobrar por otro camino. Puedes dejar tu configuración lista y continuar cuando el canal vuelva.",
    evidencia: {
      archivo: "src/app/api/billing/checkout/route.ts",
      texto: "CHECKOUT_PROVIDER_URL_INVALID",
    },
  },
  {
    titulo: "Organización no se auto-contrata",
    texto:
      "Un proyecto institucional no se activa pulsando un botón: su alcance, su implementación y su padrón se validan con el equipo antes de cobrar. Por eso el checkout directo está cerrado para ese segmento.",
    evidencia: {
      archivo: "src/app/api/billing/checkout/route.ts",
      texto: "AGGREGATOR_CHECKOUT_UNAVAILABLE",
    },
  },
  {
    titulo: "Se activa con la confirmación, no con la redirección",
    texto:
      "El plan se habilita cuando llega la confirmación verificada del pago, firmada y comprobada contra el secreto del servicio. Volver al sitio después de pagar no activa nada por sí solo.",
    evidencia: {
      archivo: "src/lib/pricing/catalog.ts",
      texto: "espera la confirmación firmada antes de activar el plan",
    },
  },
  {
    titulo: "Un reintento no significa doble cobro",
    texto:
      "Cada intento de pago tiene identidad y vigencia. Si vence o ya terminó, el sistema lo dice y pide confirmar de nuevo la selección antes de generar otro.",
    evidencia: {
      archivo: "src/app/api/billing/checkout/route.ts",
      texto: "CHECKOUT_ATTEMPT_EXPIRED",
    },
  },
  {
    titulo: "Los pagos pasan por Wompi; las tarjetas no pasan por nosotros",
    texto:
      "La transacción la gestiona Wompi con los medios que ofrece el país (Nequi, Daviplata o PSE). BioCorral no guarda datos de tarjeta.",
    evidencia: {
      archivo: "src/lib/legal-content.ts",
      texto: "no guardamos datos de tarjetas",
    },
  },
  {
    titulo: "El reembolso vuelve por el mismo medio",
    texto:
      "Si un reembolso procede, se devuelve por el medio con el que se pagó. El tiempo en que se refleja depende de la entidad financiera, no de nosotros.",
    evidencia: {
      archivo: "src/lib/legal-content.ts",
      texto: "por el mismo medio de pago (Nequi, Daviplata o PSE a través de Wompi)",
    },
  },
];

/** Lo que significa empezar sin pagar, dicho con los límites encima. */
export const CONDICIONES_PRUEBA: Afirmacion[] = [
  {
    titulo: "No hay un contador de días",
    texto:
      "No publicamos «X días gratis» porque no existe un período de prueba cronometrado en el producto. La prueba es el plan Gratis: se usa igual que el pagado y se queda con los límites de la tabla de cupos.",
    evidencia: {
      archivo: "src/components/pricing/InteractivePricingPage.tsx",
      texto: 'priceNote="para siempre"',
    },
  },
  {
    titulo: "El Gratis trae límites reales, no simbólicos",
    texto:
      "Una cuenta, una localización de manejo y un lote activo por especie, con su propio cupo mensual de Gina y sin kit de placas físicas. Esos números están en la política versionada y la app los aplica en servidor.",
    evidencia: {
      archivo: "src/lib/pricing/iwagranja-pricing-v2.3.2.json",
      texto: '"active_batches_per_species": 1',
    },
  },
  {
    titulo: "Las cuentas abiertas antes no se modificaron",
    texto:
      "Los límites del plan Gratis se aplican a las altas nuevas. A quien ya tenía su cuenta no se le cambió el plan ni se le recortaron los cupos por decreto.",
    evidencia: {
      archivo: "src/lib/pricing/catalog.ts",
      texto: "las cuentas actuales no se migraron ni se modificaron",
    },
  },
  {
    titulo: "Sin cobros automáticos ni permanencia",
    texto: PLAN_PROMISES.noAutoCharge + " " + PLAN_PROMISES.expiry,
    evidencia: {
      archivo: "src/lib/legal.ts",
      texto: "Sin cobros automáticos ni cláusulas de permanencia.",
    },
  },
];

export const RETRACTO_PUNTOS: Afirmacion[] = [
  {
    titulo: "Cinco días hábiles desde el pago",
    texto:
      "Por ser compra a distancia, el retracto se ejerce dentro de los 5 días hábiles siguientes al pago, conforme al Estatuto del Consumidor (Ley 1480 de 2011).",
    evidencia: {
      archivo: "src/lib/legal-content.ts",
      texto: "dentro de los 5 días hábiles siguientes al pago",
    },
  },
  {
    titulo: "Devolución del ciento por ciento",
    texto:
      "Si el ciclo no se consumió, se reintegra el total pagado sin descuentos ni retenciones. No aplicamos una «tarifa por apertura» ni descontamos los días usados.",
    evidencia: {
      archivo: "src/lib/legal-content.ts",
      texto: "reintegramos el 100 % del valor pagado sin descuentos ni retenciones",
    },
  },
  {
    titulo: "Se pide por escrito, con la referencia del pago",
    texto:
      `Basta un mensaje a ${LEGAL.email} o por WhatsApp al ${LEGAL.whatsapp} con el nombre de la granja, el usuario y la referencia del pago. Respondemos en ${RESPONSE_TIME}.`,
    evidencia: { archivo: "src/lib/legal-content.ts", texto: "2. Cómo solicitarlo" },
  },
  {
    titulo: "Y si no estás conforme",
    texto:
      "Puedes acudir a la Superintendencia de Industria y Comercio. El enlace está en la página de retracto, no solo en los términos.",
    evidencia: { archivo: "src/lib/legal.ts", texto: "https://www.sic.gov.co" },
  },
];

/** Lo que decidimos no publicar, con la razón en cada caso. */
export const NO_PUBLICAMOS: ReadonlyArray<{ titulo: string; texto: string; evidencia?: Afirmacion["evidencia"] }> = [
  {
    titulo: "Costos internos ni márgenes",
    texto:
      "El costo de imprimir, de operar la infraestructura y el margen que protege un contrato institucional viven en una política financiera privada, cargada por variable de entorno en el servidor. No salen en ninguna página ni en ninguna respuesta pública.",
    evidencia: {
      archivo: "src/lib/pricing/financial-policy.ts",
      texto: "IWAGRANJA_PRICING_FINANCIAL_POLICY_JSON",
    },
  },
  {
    titulo: "Tarifa de la implementación institucional",
    texto:
      "La puesta en marcha de un proyecto se calcula por cohorte y se acuerda antes de contratar. No publicamos una lista de precios de implementación porque el monto depende del alcance validado.",
    evidencia: {
      archivo: "src/lib/pricing/financial-policy.ts",
      texto: "minimum_direct_margin_basis_points",
    },
  },
  {
    titulo: "Cuántos clientes somos o cuánto facturan",
    texto:
      "Sin un dato medido y con período claro, preferimos decir que no lo tenemos. Tampoco publicamos testimonios de productores sin su consentimiento escrito.",
    evidencia: {
      archivo: "src/lib/prensa.ts",
      texto: "No publicamos número de usuarios, granjas activas ni facturación.",
    },
  },
  {
    titulo: "Lo que cuesta otro producto",
    texto:
      "No comparamos contra tarifas de terceros. Cambian sin avisar y mantener esa cifra verificada no es nuestra función.",
    evidencia: {
      archivo: "src/lib/prensa.ts",
      texto: "No citamos cuánto cuesta otro producto.",
    },
  },
  {
    titulo: "Una capacidad que aún no está operativa",
    texto:
      "La política comercial incluye Torre de Control y reportes de cohorte en Organización, pero el módulo no está operativo. No lo vendemos como disponible ni lo contamos entre lo que puedes contratar hoy.",
    evidencia: {
      archivo: "src/lib/pricing/catalog.ts",
      texto: "no se ofrece como capacidad disponible",
    },
  },
  {
    titulo: "Un precio histórico que no reprecificamos",
    texto:
      "Las suscripciones contratadas antes de la política vigente conservan el monto y el ciclo con el que se pactaron. Cambiar la experiencia de compra no cambia contratos en curso.",
    evidencia: {
      archivo: "src/lib/subscription.ts",
      texto: "Legacy limits and periods remain for existing subscription IDs",
    },
  },
];

export const TRANSPARENCIA_ENLACES = [
  { href: "/planes", label: "Calcular mi plan", descripcion: "La calculadora con el mismo motor: cantidad, plazo y total del período." },
  { href: "/retracto", label: "Retracto y reembolsos", descripcion: "El texto completo de la política, con el enlace a la SIC." },
  { href: "/terminos", label: "Términos y condiciones", descripcion: "Lo que se acepta al contratar, en su versión vigente." },
  { href: "/privacidad", label: "Tratamiento de datos", descripcion: "Qué datos se recolectan y quién procesa el pago." },
  { href: "/contacto", label: "Hablar con el equipo", descripcion: "Para Organización, A la medida o cualquier cifra que falte aquí." },
  { href: "/demo", label: "Ver la app con datos de ejemplo", descripcion: "Demo público, sin cuenta." },
] as const;
