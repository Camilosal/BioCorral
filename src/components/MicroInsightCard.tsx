"use client";

import Link from "next/link";
import { AlertCircle, ArrowRight, CheckCircle2, WifiOff } from "lucide-react";
import { Button } from "@/components/ui";
import { SchoolLessonAction } from "@/components/SchoolLessonAction";
import { readCachedActiveFarmMeta } from "@/lib/active-farm-client";
import { useOnboardingState } from "@/lib/useOnboardingState";
import {
  adaptMicroInsightForPurpose,
  inferInsightFamily,
  type MicroInsightNextAction,
  type MicroInsightPayload,
} from "@/lib/micro-insights";

interface MicroInsightCardProps {
  insight: MicroInsightPayload;
  onDismiss?: () => void;
  onNextAction?: (mode: NonNullable<MicroInsightNextAction["mode"]>) => void;
  allowedModes?: readonly NonNullable<MicroInsightNextAction["mode"]>[];
  doneLabel?: string;
}

export default function MicroInsightCard({
  insight,
  onDismiss,
  onNextAction,
  allowedModes,
  doneLabel = "Listo",
}: MicroInsightCardProps) {
  const { config } = useOnboardingState();
  const effectiveInsight = insight.learningAction && insight.purposeMode !== undefined
    ? insight
    : adaptMicroInsightForPurpose(insight, {
        purposes: config?.purposes,
        primaryPurpose: config?.primaryPurpose,
        activeSpecies: config?.selectedSpecies,
        farmId: readCachedActiveFarmMeta()?.id ?? null,
      });
  const { syncStatus, offline, destinationBreakdown, nextAction, learningAction } = effectiveInsight;
  const confirmed = !offline && (syncStatus === undefined || syncStatus === "confirmed");
  const needsReview = syncStatus === "failed" || syncStatus === "conflict";
  const draft = syncStatus === "local_draft";
  const StatusIcon = confirmed ? CheckCircle2 : needsReview ? AlertCircle : WifiOff;
  const family = inferInsightFamily(effectiveInsight);
  const pendingDestination = family === "huevos" && (destinationBreakdown?.pending ?? 0) > 0;
  const lowFeedCoverage = family === "alimentacion" && (effectiveInsight.tone === "warning" || effectiveInsight.tone === "critical");
  const lessonHref = confirmed && !allowedModes ? learningAction?.targetHref : undefined;

  let recommendation: MicroInsightNextAction | undefined;
  if (confirmed) {
    if (pendingDestination && !allowedModes) {
      recommendation = { label: "Revisar la recolección", href: "/produccion?tab=huevos" };
    } else if (lowFeedCoverage && !allowedModes) {
      recommendation = { label: "Revisar existencias", href: "/produccion?tab=alimentacion" };
    } else if (lessonHref) {
      recommendation = { label: "Ver microlección", href: lessonHref };
    } else if (nextAction?.mode && onNextAction && (!allowedModes || allowedModes.includes(nextAction.mode))) {
      recommendation = nextAction;
    } else if (!allowedModes) {
      recommendation = nextAction?.href ? nextAction : undefined;
    }
  }
  const nextMode = recommendation?.mode;

  return (
    <section aria-label="Resumen del registro"
      className="space-y-3 rounded-xl border border-[var(--iw-semantic-border-default)] bg-[var(--iw-semantic-bg-surface)] p-4 text-[var(--iw-semantic-text-primary)]">
      <div role="status" className="flex items-start gap-2.5">
        <StatusIcon className={`mt-0.5 h-5 w-5 shrink-0 ${confirmed ? "text-[var(--iw-semantic-status-success)]" : "text-[var(--iw-semantic-status-warning)]"}`} aria-hidden="true" />
        <div className="min-w-0 space-y-1">
          <h3 className="text-sm font-semibold sm:text-base">
            {confirmed ? effectiveInsight.title : needsReview ? "Registro pendiente de revisión" : draft ? "Borrador guardado" : "Guardado en este dispositivo"}
          </h3>
          <p className="text-sm text-[var(--iw-semantic-text-secondary)]">
            {confirmed ? effectiveInsight.subtitle : needsReview
              ? "Consulta el estado de sincronización para revisar qué pasó."
              : draft ? "Completa el envío para registrar los datos." : "El registro se confirmará cuando se sincronice."}
          </p>
        </div>
      </div>

      {confirmed && <p className="rounded-lg bg-[var(--iw-semantic-bg-feature)] px-3 py-2 text-sm">
        {effectiveInsight.nudgeBody}
        {lessonHref && lessonHref !== recommendation?.href && (
          <SchoolLessonAction href={lessonHref} onPractice={onDismiss} className="ml-2 inline-flex min-h-11 items-center font-semibold underline underline-offset-4">
            Ver microlección
          </SchoolLessonAction>
        )}
      </p>}

      {(recommendation || onDismiss) && <div className="flex flex-wrap items-center gap-2">
        {lessonHref && recommendation?.href === lessonHref ? (
          <SchoolLessonAction href={lessonHref} onPractice={onDismiss}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-[var(--iw-radius-control)] bg-[var(--iw-semantic-action-primary)] px-3 text-sm font-semibold text-[var(--iw-semantic-action-primary-text)] hover:bg-[var(--iw-semantic-action-primary-hover)]">
            Ver microlección <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </SchoolLessonAction>
        ) : recommendation?.href ? (
          <Link href={recommendation.href} onClick={onDismiss}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-[var(--iw-radius-control)] bg-[var(--iw-semantic-action-primary)] px-3 text-sm font-semibold text-[var(--iw-semantic-action-primary-text)] hover:bg-[var(--iw-semantic-action-primary-hover)]">
            {recommendation.label}<ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        ) : nextMode && (
          <Button type="button" className="inline-flex min-h-11 items-center gap-1.5" onClick={() => onNextAction?.(nextMode)}>
            {recommendation?.label}<ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        )}
        {onDismiss && <Button type="button" variant="ghost" onClick={onDismiss}>{doneLabel}</Button>}
      </div>}
    </section>
  );
}
