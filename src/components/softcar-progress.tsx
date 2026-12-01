import { memo, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { api } from "@/lib/api";
import { workMinutesLabel } from "@/lib/work-time";
import { isoWeek } from "../../public/calendar-utils.js";

type Week = {
  startDate: string;
  endDate: string;
  seconds: number;
  targetMinutes: number;
  cumulativeTargetMinutes: number;
};

type MonthlyProgress = { targetMinutes: number; totalSeconds: number; weeks: Week[] };
type Result = { month: string; progress: MonthlyProgress } | { month: string; error: true };

const monthFormat = new Intl.DateTimeFormat("fr-CH", { month: "long", year: "numeric", timeZone: "UTC" });
const weekFormat = new Intl.DateTimeFormat("fr-CH", { day: "numeric", month: "short", timeZone: "UTC" });
const date = (day: string) => new Date(day + "T00:00:00Z");
const hours = (seconds: number) => workMinutesLabel(Math.floor(seconds / 60));
const remaining = (seconds: number) => workMinutesLabel(Math.ceil(seconds / 60));

function weekDetail(week: Week, today: string) {
  const goal = workMinutesLabel(week.targetMinutes);
  if (week.startDate > today && !week.seconds) return `À venir · repère de ${goal}`;
  if (!week.targetMinutes) return `${hours(week.seconds)} facturées`;
  const difference = week.seconds - week.targetMinutes * 60;
  const status = difference < 0
    ? `${remaining(-difference)} jusqu’au repère`
    : difference >= 60 ? `${hours(difference)} au-dessus du repère` : "Repère atteint";
  return `${hours(week.seconds)} / ${goal} · ${status}`;
}

export const BillingProgress = memo(function BillingProgress({ today, revision }: { today: string; revision?: number }) {
  const currentMonth = today.slice(0, 7);
  const [viewedMonth, setViewedMonth] = useState<string | null>(null);
  const month = viewedMonth ?? currentMonth;
  const [result, setResult] = useState<Result | null>(null);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void api<{ progress: MonthlyProgress }>(`/api/billing-progress?month=${month}`, "GET", undefined, undefined, controller.signal)
      .then(({ progress }) => { if (!controller.signal.aborted) setResult({ month, progress }); })
      .catch(() => { if (!controller.signal.aborted) setResult({ month, error: true }); });
    return () => controller.abort();
  }, [month, revision, retry]);

  function moveMonth(direction: number) {
    const first = date(month + "-01");
    first.setUTCMonth(first.getUTCMonth() + direction);
    const next = first.toISOString().slice(0, 7);
    setViewedMonth(next === currentMonth ? null : next);
    setSelectedDate(null);
  }

  const shown = result?.month === month ? result : null;
  const progress = shown && "progress" in shown ? shown.progress : null;

  const target = progress?.targetMinutes ?? 0;
  const total = progress?.totalSeconds ?? 0;
  const reached = !!progress && total >= target * 60;
  const percent = target ? Math.min(100, total / (target * 60) * 100) : 0;
  const selected = progress?.weeks.find(week => week.startDate === selectedDate)
    ?? progress?.weeks.find(week => week.startDate <= today && today <= week.endDate)
    ?? (month < currentMonth ? progress?.weeks.at(-1) : progress?.weeks[0]);

  return (
    <section className="billing-progress" aria-labelledby="billing-progress-title" data-reached={reached}>
      <div className="billing-progress-header">
        <h2 id="billing-progress-title">Objectif de facturation <span>· Tous clients</span></h2>
        {progress ? <div className="billing-progress-amount"><strong>{hours(total)}</strong> / {workMinutesLabel(target)}</div> : null}
        {progress ? (
          <p className="billing-progress-status">
            {reached
              ? `Objectif atteint${total - target * 60 >= 60 ? ` · ${hours(total - target * 60)} en plus` : ""}`
              : `${Math.min(99, Math.round(percent))} % · ${remaining(target * 60 - total)} restantes`}
          </p>
        ) : null}
        <div className="billing-progress-month" role="group" aria-label="Mois de facturation">
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Mois de facturation précédent" disabled={month <= "2000-01"} onClick={() => moveMonth(-1)}><ChevronLeft /></Button>
          <span aria-live="polite">{monthFormat.format(date(month + "-01"))}</span>
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Mois de facturation suivant" disabled={month >= "2099-12"} onClick={() => moveMonth(1)}><ChevronRight /></Button>
        </div>
      </div>
      {progress ? (
        <>
          <div className="billing-progress-track">
            <Progress value={percent} aria-label="Objectif mensuel de facturation" aria-valuetext={`${hours(total)} facturées sur ${workMinutesLabel(target)}`} />
            {progress.weeks.filter(week => week.targetMinutes && week.cumulativeTargetMinutes < target).map(week => (
              <i key={week.startDate} aria-hidden="true" style={{ left: `${week.cumulativeTargetMinutes / target * 100}%` }} />
            ))}
          </div>
          <div className="billing-progress-weeks" role="group" aria-label="Semaines de facturation">
            {progress.weeks.map(week => (
              <button key={week.startDate} type="button" aria-pressed={week === selected}
                aria-current={week.startDate <= today && today <= week.endDate ? "date" : undefined}
                aria-controls="billing-progress-detail" onClick={() => setSelectedDate(week.startDate)}>
                <span>S{isoWeek(week.startDate).number}</span>
                <span className="billing-progress-week-value">
                  <strong>{week.startDate > today && !week.seconds ? "À venir" : hours(week.seconds)}</strong>
                  {week.targetMinutes ? <span> / {workMinutesLabel(week.targetMinutes)}</span> : null}
                </span>
              </button>
            ))}
          </div>
          <p id="billing-progress-detail" className="billing-progress-detail" aria-live="polite">
            {selected ? <><strong>{weekFormat.formatRange(date(selected.startDate), date(selected.endDate))}</strong> · {weekDetail(selected, today)}</> : null}
          </p>
        </>
      ) : shown && "error" in shown ? (
        <p className="billing-progress-detail" role="status">Suivi de facturation indisponible. <button type="button" onClick={() => setRetry(value => value + 1)}>Réessayer</button></p>
      ) : <p className="billing-progress-detail" role="status">Chargement des heures facturées…</p>}
    </section>
  );
});
