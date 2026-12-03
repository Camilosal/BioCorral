"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { SpeciesIllustration } from "@/components/illustrations/SpeciesFieldIllustrations";
import styles from "./LandingJourneys.module.css";

const profiles = {
  producer: {
    label: "Tengo una granja",
    title: "Tu granja mixta, más clara cada día.",
    intro: "Registra tus animales, aprende en campo y toma decisiones con Gina, incluso sin señal.",
    cta: "Crear mi granja gratis",
    href: "/registro",
  },
  manager: {
    label: "Gestiono un proyecto",
    title: "Lleva lo aprendido del aula a la granja.",
    intro: "Las familias practican con BioCorral y sostienen la rutina entre visitas.",
    cta: "Formular mi proyecto",
    href: "/recursos/herramientas/p1",
  },
} as const;

const lots = [
  { species: "gallina", name: "Ponedoras", place: "Galpón 1", task: "Recolección de huevos", stock: 12, daily: 2.4 },
  { species: "pollo", name: "Pollos de engorde", place: "Galpón 2", task: "Pesaje de engorde", stock: 15, daily: 3 },
  { species: "codorniz", name: "Codornices", place: "Módulo 1", task: "Registro de postura", stock: 6, daily: 1 },
  { species: "pato", name: "Patos", place: "Corral 1", task: "Seguimiento de crecimiento", stock: 12, daily: 3 },
  { species: "conejo", name: "Conejos", place: "Corral 2", task: "Seguimiento de camadas", stock: 8, daily: 1.6 },
  { species: "cuy", name: "Cuyes", place: "Corral 3", task: "Control de peso", stock: 6, daily: 2 },
] as const;

const practices = [
  {
    name: "Separar huevos para el hogar",
    training: "Practican cómo separar los huevos para el hogar.",
    field: "En la recolección, anotan cuántos huevos dejan para casa.",
    routine: "Repiten el registro al cerrar la ronda.",
    evidence: "En la visita revisas fechas y cantidades. Meta de ejemplo: 8 de 10 familias registran este mes.",
  },
  {
    name: "Registrar alimento por lote",
    training: "Aprenden a pesar la ración y calcular la cobertura.",
    field: "Pesan la ración de su lote y registran los kilos en la app.",
    routine: "Anotan el consumo cada mañana y revisan cuándo reponer.",
    evidence: "En la visita revisas los registros. Meta de ejemplo: 8 de 10 familias completan siete días.",
  },
] as const;

const numberLabel = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 1 });

function ProducerDemo() {
  const [selected, setSelected] = useState(0);
  const [saved, setSaved] = useState<number[]>([]);
  const [synced, setSynced] = useState<number[]>([]);
  const lot = lots[selected];
  const isSaved = saved.includes(selected);
  const isSynced = synced.includes(selected);
  const remaining = isSaved ? lot.stock - lot.daily : lot.stock;
  const coverage = Math.floor(remaining / lot.daily);

  return (
    <>
      <div className={styles.species} role="group" aria-label="Lote de ejemplo">
        {lots.map(({ name, species }, index) => (
          <button type="button" key={name} aria-pressed={selected === index} onClick={() => setSelected(index)}>
            <SpeciesIllustration species={species} variant="specimen" className={styles.specimen} />
            {name}
          </button>
        ))}
      </div>
      <div className={styles.result} aria-live="polite" aria-atomic="true">
        <span>{lot.place} · {lot.task}</span>
        <strong>{coverage} días de alimento</strong>
        <span>{numberLabel.format(remaining)} kg asignados al lote · {numberLabel.format(lot.daily)} kg/día</span>
        {isSaved && <span>{isSynced ? "Sincronizado" : "Guardado en el celular · Pendiente de sincronizar"}</span>}
      </div>
      <div className={styles.actions}>
        {!isSaved ? (
          <button type="button" onClick={() => {
            setSaved([...saved, selected]);
          }}>Guardar consumo de {numberLabel.format(lot.daily)} kg sin señal</button>
        ) : (
          <>
            {!isSynced && <button type="button" onClick={() => setSynced(saved)}>Simular regreso de la señal</button>}
            <Link href="/#modulos">Ver qué hacer con este dato <ArrowRight size={15} aria-hidden="true" /></Link>
          </>
        )}
      </div>
    </>
  );
}

function ManagerDemo() {
  const [selected, setSelected] = useState(0);
  const practice = practices[selected];

  return (
    <>
      <fieldset>
        <legend className={styles.legend}>Elige una práctica para el proyecto</legend>
        <div className={styles.choices}>
          {practices.map(({ name }, index) => (
            <button key={name} type="button" aria-pressed={selected === index} onClick={() => setSelected(index)}>{name}</button>
          ))}
        </div>
      </fieldset>
      <dl className={styles.measures} aria-live="polite" aria-atomic="true">
        <div><dt>En el aula</dt><dd>{practice.training}</dd></div>
        <div><dt>En campo</dt><dd>{practice.field}</dd></div>
        <div><dt>Entre visitas</dt><dd>{practice.routine}</dd></div>
        <div><dt>Seguimiento</dt><dd>{practice.evidence}</dd></div>
      </dl>
    </>
  );
}

export function LandingJourneys() {
  const [profile, setProfile] = useState<keyof typeof profiles>("producer");
  const current = profiles[profile];

  return (
    <section id="como-funciona" className={styles.hero} aria-labelledby="landing-title">
      <div className="land-wrap">
        <div className={styles.profile} role="group" aria-label="Elige tu recorrido">
          {Object.entries(profiles).map(([key, item]) => (
            <button
              key={key}
              type="button"
              aria-pressed={profile === key}
              onClick={() => setProfile(key === "manager" ? "manager" : "producer")}
            >{item.label}</button>
          ))}
        </div>
        <div className={styles.layout}>
          <div className={styles.story}>
            <div aria-live="polite">
              <h1 id="landing-title">{current.title}</h1>
              <p>{current.intro}</p>
            </div>
            <Link className={styles.primary} href={current.href}>
              {current.cta} <ArrowRight size={17} aria-hidden="true" />
            </Link>
            {profile === "producer" && <a className={styles.storyLink} href="#gina">Ver cómo ayuda Gina <ArrowRight size={15} aria-hidden="true" /></a>}
            {profile === "manager" && <a className={styles.storyLink} href="#granja-3d">Probar una tarea en campo <ArrowRight size={15} aria-hidden="true" /></a>}
          </div>

          <div id="vitrina" className={styles.demo}>
            {profile === "manager" && (
              <div className={styles.scene}>
                <Image className={styles.illustration} src="/media/recorridos/proyecto.webp" alt="" fill fetchPriority="high" sizes="(max-width: 760px) 100vw, 50vw" />
              </div>
            )}
            <div className={styles.detail}>
              <p className={styles.caption}>Demostración con datos de ejemplo</p>
              {profile === "producer" ? <ProducerDemo /> : <ManagerDemo />}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
