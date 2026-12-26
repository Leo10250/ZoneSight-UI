import { useState } from "react";
import { Download, RefreshCw } from "lucide-react";
import { dayOf, localDate, timeOf, duration } from "../format";
import { useResource } from "../hooks/useResource";
import { csv, reportSchema, type Report, type Bucket } from "../types/report";
import type { Zone } from "../types/zone";
import { Heatmap } from "./Heatmap";
import "./Analytics.css";

const metrics = {
  entries: "Zone entries",
  peak: "Peak occupancy",
  cross_in: "Crossings in",
  cross_out: "Crossings out",
  alerts: "Capacity alerts",
};
type Metric = keyof typeof metrics;
function hour(ts: number, series: Bucket[]) {
  const short = timeOf(ts).slice(0, 5);
  if (!series.some((b) => b.ts !== ts && timeOf(b.ts).slice(0, 5) === short))
    return short;
  return new Intl.DateTimeFormat(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZoneName: "shortOffset",
  }).format(new Date(ts * 1000));
}
function hasData(b: Bucket) {
  return (
    b.samples > 0 ||
    b.entries + b.exits + b.lost + b.cross_in + b.cross_out + b.alerts > 0
  );
}
function Trends({
  report,
  daily,
  line,
  area,
}: {
  report: Report;
  daily: boolean;
  line: boolean;
  area: boolean;
}) {
  const [key, setKey] = useState<Metric>(line ? "cross_in" : "entries");
  const [hover, setHover] = useState<number | null>(null);
  const maxima = Math.max(1, ...report.series.map((b) => b[key] ?? 0));
  function time(t: number) {
    return daily
      ? new Date(t * 1000).toLocaleDateString(undefined, {
          day: "numeric",
          month: "short",
        })
      : hour(t, report.series);
  }
  const labelEvery = Math.ceil(report.series.length / 6);
  const point = hover == null ? null : report.series[hover];
  return (
    <section className="trends">
      <div className="section-title">
        <h2>{daily ? "Daily trend" : "Hourly trend"}</h2>
        <select
          aria-label="Chart measure"
          value={key}
          onChange={(e) => setKey(e.target.value as Metric)}
        >
          {Object.entries(metrics)
            .filter(([id]) => (id.startsWith("cross") ? !area : !line))
            .map(([id, label]) => (
              <option value={id} key={id}>
                {label}
              </option>
            ))}
        </select>
      </div>
      <div className="chart-readout">
        {point &&
          time(point.ts) +
            " · " +
            (hasData(point) && point[key] != null ? point[key] : "No data")}
      </div>
      <div
        className="plot"
        aria-hidden="true"
        onPointerLeave={() => setHover(null)}
      >
        <span className="max">{maxima}</span>
        <span className="min">0</span>
        {report.series.map((b, i) => {
          const value = hasData(b) ? b[key] : null;
          return (
            <div
              className="bar-wrap"
              key={b.ts}
              onPointerEnter={() => setHover(i)}
            >
              <i
                className={value == null ? "gap" : value === 0 ? "zero" : "bar"}
                style={{ height: value ? (value / maxima) * 100 + "%" : 3 }}
              />
              {i % labelEvery === 0 && (
                <small>{daily ? time(b.ts) : timeOf(b.ts).slice(0, 5)}</small>
              )}
            </div>
          );
        })}
      </div>
      <p className="help">
        Gray marks show missing observations. Totals include only recorded
        events.
      </p>
    </section>
  );
}

export function Analytics({ zones }: { zones: Zone[] }) {
  const [day, setDay] = useState(localDate());
  const [days, setDays] = useState("1");
  const [zone, selectZone] = useState("");
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const params = new URLSearchParams({ day, days, tz });
  if (zone) params.set("zone", zone);
  const { data, error, reload } = useResource(
    "/analytics?" + params,
    reportSchema,
  );
  const line = zones.find((z) => z.id === zone)?.kind === "line";
  const area = !!zone && !line;
  const label = (ts: number) =>
    days === "1" ? hour(ts, data?.series ?? []) : dayOf(ts);
  const total = data?.total;
  const hasStats = total && hasData(total);
  const peak = data?.series.reduce<Bucket | undefined>(
    (best, b) => (b.entries > (best?.entries ?? 0) ? b : best),
    undefined,
  );
  function download() {
    if (!data) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([csv(data)], { type: "text/csv;charset=utf-8" }),
    );
    a.download = "zonesight-" + day + "-" + days + "d.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  return (
    <>
      <div className="page-heading">
        <h1>Analytics</h1>
        <div className="tools">
          <button aria-label="Refresh report" className="icon" onClick={reload}>
            <RefreshCw />
          </button>
          <button onClick={download} disabled={!data}>
            <Download />
            Export CSV
          </button>
        </div>
      </div>
      <div className="filters tools">
        <label>
          Range
          <select value={days} onChange={(e) => setDays(e.target.value)}>
            <option value="1">1 day</option>
            <option value="7">7 days</option>
            <option value="30">30 days</option>
          </select>
        </label>
        <label>
          {days === "1" ? "Date" : "Through"}
          <input
            type="date"
            value={day}
            min="1970-01-01"
            max={localDate()}
            onChange={(e) => {
              if (e.target.value) setDay(e.target.value);
            }}
          />
        </label>
        <label>
          Zone or line
          <select value={zone} onChange={(e) => selectZone(e.target.value)}>
            <option value="">All</option>
            {zones.map((z) => (
              <option key={z.id} value={z.id}>
                {z.name}
              </option>
            ))}
          </select>
        </label>
        <span className="subtle">{tz}</span>
      </div>
      {error ? (
        <p role="alert">{error}</p>
      ) : !data || !total ? (
        <p className="empty" role="status">
          Loading analytics…
        </p>
      ) : !hasStats ? (
        <p className="empty">No observations for this period.</p>
      ) : (
        <>
          <dl className="summary">
            {line ? (
              <>
                <div>
                  <dt>Crossings in</dt>
                  <dd>{total.cross_in}</dd>
                </div>
                <div>
                  <dt>Crossings out</dt>
                  <dd>{total.cross_out}</dd>
                </div>
              </>
            ) : (
              <>
                <div>
                  <dt>Zone entries</dt>
                  <dd>{total.entries}</dd>
                </div>
                <div>
                  <dt>Busiest {days === "1" ? "hour" : "day"}</dt>
                  <dd>{peak ? label(peak.ts) : "—"}</dd>
                </div>
                <div>
                  <dt>Peak occupancy</dt>
                  <dd>{total.peak ?? "—"}</dd>
                </div>
                <div>
                  <dt>Average dwell</dt>
                  <dd>{duration(total.mean_dwell)}</dd>
                </div>
              </>
            )}
          </dl>
          <div className={line ? "" : "report-grid"}>
            <Trends
              key={zone}
              line={line}
              area={area}
              report={data}
              daily={days !== "1"}
            />
            {!line && <Heatmap heatmap={data.heatmap} />}
          </div>
          <section className="breakdown">
            <h2>{days === "1" ? "Hourly" : "Daily"} breakdown</h2>
            {!line && (
              <p className="help">
                Transfers count as a new zone entry. Dwell includes confirmed
                exits and transfers. Peak occupancy is sampled.
              </p>
            )}
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    {(line
                      ? ["Period", "In", "Out"]
                      : [
                          "Period",
                          "Entries",
                          "Exits",
                          "Peak",
                          "Avg. dwell",
                          "Lost",
                          ...(!area ? ["In", "Out"] : []),
                          "Alerts",
                        ]
                    ).map((s) => (
                      <th key={s}>{s}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.series.map((b) => (
                    <tr key={b.ts}>
                      <td>{label(b.ts)}</td>
                      {hasData(b) ? (
                        (line
                          ? [b.cross_in, b.cross_out]
                          : [
                              b.entries,
                              b.exits,
                              b.peak ?? "—",
                              duration(b.mean_dwell),
                              b.lost,
                              ...(!area ? [b.cross_in, b.cross_out] : []),
                              b.alerts,
                            ]
                        ).map((v, i) => <td key={i}>{v}</td>)
                      ) : (
                        <td
                          colSpan={line ? 2 : area ? 6 : 8}
                          className="subtle"
                        >
                          No observations
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </>
  );
}
