import { eventTypes } from "../eventTypes";
import type { ZoneEvent } from "../types/metrics";
import type { Zone } from "../types/zone";
import { duration, timeOf, dayOf } from "../format";

export function Events({
  events,
  zones,
  dates = false,
}: {
  events: ZoneEvent[];
  zones: Zone[];
  dates?: boolean;
}) {
  const name = (id: string | null) =>
    zones.find((z) => z.id === id)?.name ?? id;
  if (!events.length)
    return (
      <div className="empty">
        No events {dates ? "in this selection" : "yet"}
      </div>
    );
  return (
    <table className="events">
      <thead>
        <tr>
          <th>Time</th>
          <th>Event</th>
          <th>Zone</th>
          <th>Track</th>
          <th>Dwell</th>
        </tr>
      </thead>
      <tbody>
        {events.map((e, i) => {
          const { label, icon: Icon } = eventTypes[e.type];
          return (
            <tr key={e.id ?? e.ts + "-" + i}>
              <td>
                <time dateTime={new Date(e.ts * 1000).toISOString()}>
                  {dates && <span className="subtle">{dayOf(e.ts)} </span>}
                  {timeOf(e.ts)}
                </time>
              </td>
              <td>
                <span className="inline">
                  <Icon />
                  {label}
                </span>
              </td>
              <td>
                {e.type === "transfer" && (e.from_name ?? name(e.from)) + " → "}
                {e.zone_name ?? name(e.zone)}
                {e.value != null && " (" + e.value + " / " + e.capacity + ")"}
              </td>
              <td>{e.track_id != null ? "#" + e.track_id : "—"}</td>
              <td>{duration(e.dwell_s)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
