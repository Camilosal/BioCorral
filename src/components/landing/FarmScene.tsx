"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ArrowRight, ClipboardCheck, GraduationCap, Mic, PackageCheck, QrCode, RotateCcw, WifiOff } from "lucide-react";
import { farmProjection, farmSpots, farmView } from "./farmGeometry";
import styles from "./FarmScene.module.css";

const stops = {
  hens: {
    label: "Galpón de ponedoras",
    title: "Abre la ficha desde la puerta",
    detail: "Escanea la etiqueta física del galpón para encontrar el lugar y sus accesos a registro.",
    action: "Simular lectura del QR",
    result: "Galpón 1 · Ponedoras. Ficha abierta. Ya puedes registrar la recolección o consultar el lote.",
    href: "/guia/escanear-qr",
    link: "Cómo funcionan las etiquetas",
    image: "qr",
    icon: QrCode,
  },
  ducks: {
    label: "Corral de patos",
    title: "Anota el consumo sin señal",
    detail: "Con la copia ya preparada en el celular, registra el alimento servido a los patos.",
    action: "Guardar 3 kg sin señal",
    result: "Se guardaron 3 kg en el celular. El registro queda pendiente hasta recuperar la conexión.",
    href: "/realidad-campo",
    link: "Cómo trabajar sin señal",
    image: "sin-senal",
    icon: WifiOff,
  },
  rabbits: {
    label: "Conejos",
    title: "Pregúntale a Gina cuánto alimento queda",
    detail: "Después de la ronda, consulta por voz o por texto cuántos días puedes cubrir con el saldo del lote.",
    action: "Consultar cobertura a Gina",
    result: "Con 6,4 kg disponibles y un consumo de 1,6 kg al día, tienes unos 4 días de alimento.",
    href: "#gina",
    link: "Ver más ejemplos de Gina",
    image: "gina",
    icon: Mic,
  },
  stockroom: {
    label: "Bodega de alimento",
    title: "Decide cuándo pedir alimento",
    detail: "Compara los cuatro días de cobertura del lote de conejos con los tres días que tarda tu proveedor.",
    action: "Comparar cobertura y entrega",
    result: "Te queda un día de margen. Si haces el pedido hoy y el consumo se mantiene, el alimento llegaría antes de agotarse.",
    href: "/guia/inventario-alimentos",
    link: "Ver cómo calcular la cobertura",
    image: "decidir",
    icon: PackageCheck,
  },
  rounds: {
    label: "Ruta de la ronda",
    title: "Repite la práctica entre visitas",
    detail: "Al terminar la ronda de la mañana, anota el alimento servido. Usa ese momento como señal para repetir la tarea.",
    action: "Revisar la constancia",
    result: "Ejemplo de la semana: 5 de 7 días con registro. Revisa qué pasó los dos días restantes y ajusta la rutina con el equipo.",
    href: "#modulos",
    link: "Ver cómo se sostiene el hábito",
    image: "rutinas",
    icon: ClipboardCheck,
  },
  workshop: {
    label: "Mesa de práctica",
    title: "Lleva el taller a la granja",
    detail: "En el taller, las familias aprenden a pesar una ración. En campo pesan el alimento del lote, lo registran y usan el dato para planear la compra.",
    action: "Ver qué revisar en la próxima visita",
    result: "Pide a cada familia que pese una ración sin ayuda, muestre sus registros y explique cuándo haría el próximo pedido.",
    href: "/recursos#microleccion",
    link: "Probar la microlección de alimento",
    image: "aprender",
    icon: GraduationCap,
  },
} as const;

type Stop = keyof typeof stops;
const order = ["hens", "ducks", "rabbits", "stockroom", "rounds", "workshop"] as const;
const initialAngle = -29;

export function FarmScene() {
  const [angle, setAngle] = useState(initialAngle);
  const [selected, setSelected] = useState<Stop>("hens");
  const [completed, setCompleted] = useState<Stop[]>([]);
  const [dragging, setDragging] = useState(false);
  const task = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; start: number; angle: number } | null>(null);
  const scene = farmProjection(angle);
  const active = stops[selected];

  return (
    <section id="granja-3d" aria-labelledby="farm-title" className={styles.section}>
      <h2 id="farm-title">Explora una granja mixta en 3D</h2>
      <p className={styles.intro}>Gira la maqueta y toca un icono para abrir la tarea.</p>
      <div className={styles.layout}>
        <div className={styles.viewer}>
          <div className={styles.viewport}>
            <svg
              viewBox={`0 0 ${farmView.width} ${farmView.height}`}
              className={styles.model}
              data-dragging={dragging}
              role="img"
              aria-label="Maqueta tridimensional de una granja con galpón, corrales, bodega, sendero y mesa de práctica"
              onPointerDown={event => {
                if (!event.isPrimary || event.button !== 0) return;
                drag.current = { id: event.pointerId, start: event.clientX, angle };
                event.currentTarget.setPointerCapture(event.pointerId);
                setDragging(true);
              }}
              onPointerMove={event => {
                const origin = drag.current;
                if (origin?.id === event.pointerId) setAngle(origin.angle + (event.clientX-origin.start)*.65);
              }}
              onLostPointerCapture={() => { drag.current = null; setDragging(false); }}
            >
              <ellipse className={styles.shadow} cx="325" cy="281" rx="205" ry="84" />
              {scene.faces.map(face => (
                <polygon
                  key={face.index}
                  points={face.vertices.map(point => {
                    const { x, y } = scene.project(point);
                    return `${x.toFixed(2)},${y.toFixed(2)}`;
                  }).join(" ")}
                  data-material={face.material}
                  style={{ filter: face.shade === 1 ? undefined : `brightness(${face.shade})` }}
                />
              ))}
            </svg>
            {order.map(key => {
              const point = scene.project(farmSpots[key]);
              const Icon = stops[key].icon;
              return (
                <button
                  type="button"
                  key={key}
                  aria-label={stops[key].label}
                  aria-pressed={key === selected}
                  aria-controls="farm-task"
                  className={styles.marker}
                  style={{ left: `${point.x/farmView.width*100}%`, top: `${point.y/farmView.height*100}%` }}
                  onClick={() => {
                    setSelected(key);
                    task.current?.focus({ preventScroll: true });
                    task.current?.scrollIntoView({ block: "nearest" });
                  }}
                ><Icon size={20} aria-hidden="true" /><span className={styles.tooltip} aria-hidden="true">{stops[key].label}</span></button>
              );
            })}
          </div>
          <div className={styles.controls} role="group" aria-label="Rotar la maqueta">
            <button type="button" aria-label="Girar a la izquierda" onClick={() => setAngle(value => value-30)}><ArrowLeft size={18} aria-hidden="true" /></button>
            <button type="button" onClick={() => setAngle(initialAngle)}><RotateCcw size={16} aria-hidden="true" /> Vista inicial</button>
            <button type="button" aria-label="Girar a la derecha" onClick={() => setAngle(value => value+30)}><ArrowRight size={18} aria-hidden="true" /></button>
          </div>
        </div>
        <div className={styles.panel}>
          <div ref={task} id="farm-task" className={styles.task} role="region" aria-labelledby="farm-task-title" tabIndex={-1}>
            <div aria-live="polite" aria-atomic="true">
              <Image
                src={`/media/acciones/${active.image}.webp`}
                alt=""
                width={720}
                height={720}
                sizes="(max-width: 859px) 92vw, 380px"
                className={styles.illustration}
              />
              <h3 id="farm-task-title">{active.title}</h3>
              <p>{active.detail}</p>
            </div>
            <button
              type="button"
              className={styles.action}
              onClick={() => setCompleted(value => value.includes(selected) ? value : [...value, selected])}
              aria-expanded={completed.includes(selected)}
              aria-controls="farm-result"
            >{active.action}</button>
            <p id="farm-result" role="status" className={styles.result}>
              {completed.includes(selected) && active.result}
            </p>
            <p className={styles.note}>Demostración con datos de ejemplo.</p>
            <Link href={active.href} className={styles.link}>{active.link} <ArrowRight size={16} aria-hidden="true" /></Link>
          </div>
        </div>
      </div>
    </section>
  );
}
