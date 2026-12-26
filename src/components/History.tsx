import { RefreshCw, ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { z } from "zod";
import { Events } from "./Events";
import { eventTypes } from "../eventTypes";
import { useResource } from "../hooks/useResource";
import { eventSchema } from "../types/metrics";
import type { Zone } from "../types/zone";
import { dayStart, localDate } from "../format";

const eventsSchema = eventSchema.array();
const oldZones = z.record(z.string(), z.string());
const pageSize = 30;

export function History({ zones }: { zones: Zone[] }) {
  const archived = useResource("/events/zones", oldZones);
  const [filters, setFilters] = useState({ zone: "", kind: "", date: "" });
  const [pages, setPages] = useState<number[]>([]);
  function update(change: Partial<typeof filters>) {
    setFilters({ ...filters, ...change });
    setPages([]);
  }
  const params = new URLSearchParams({ limit: String(pageSize + 1) });
  if (pages.length) params.set("before_id", String(pages.at(-1)));
  if (filters.kind) params.set("kind", filters.kind);
  if (filters.zone) params.set("zone", filters.zone);
  if (filters.date) {
    params.set("start", String(dayStart(filters.date)));
    params.set("end", String(dayStart(filters.date, 1)));
  }
  const { data, error, reload } = useResource(
    "/events?" + params,
    eventsSchema,
  );
  return (
    <>
      <div className="page-heading">
        <h1>Event history</h1>
        <button
          onClick={() => {
            setPages([]);
            reload();
            archived.reload();
          }}
        >
          <RefreshCw />
          Refresh
        </button>
      </div>
      <div className="tools filters">
        <label>
          Date
          <input
            type="date"
            min="1970-01-01"
            max={localDate()}
            value={filters.date}
            onChange={(e) => update({ date: e.target.value })}
          />
        </label>
        <label>
          Zone
          <select
            value={filters.zone}
            onChange={(e) => update({ zone: e.target.value })}
          >
            <option value="">All zones</option>
            {zones.map((z) => (
              <option key={z.id} value={z.id}>
                {z.name}
              </option>
            ))}
            {Object.entries(archived.data ?? {})
              .filter(([id]) => !zones.some((z) => z.id === id))
              .map(([id, name]) => (
                <option key={id} value={id}>
                  {name} (removed)
                </option>
              ))}
          </select>
        </label>
        <label>
          Event
          <select
            value={filters.kind}
            onChange={(e) => update({ kind: e.target.value })}
          >
            <option value="">All events</option>
            {Object.entries(eventTypes).map(([id, { label }]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {Object.values(filters).some(Boolean) && (
          <button
            className="ghost"
            onClick={() => update({ zone: "", kind: "", date: "" })}
          >
            Clear filters
          </button>
        )}
      </div>
      {error ? (
        <div role="alert">{error}</div>
      ) : data ? (
        <Events dates events={data.slice(0, pageSize)} zones={zones} />
      ) : (
        <div className="empty" role="status">
          Loading events…
        </div>
      )}
      {(pages.length > 0 || (data && data.length > pageSize)) && (
        <div className="pager">
          <button
            disabled={!pages.length}
            onClick={() => setPages(pages.slice(0, -1))}
          >
            <ChevronLeft />
            Newer
          </button>
          <span>Page {pages.length + 1}</span>
          <button
            disabled={!data || data.length <= pageSize}
            onClick={() => {
              const id = data?.[pageSize - 1].id;
              if (id) setPages([...pages, id]);
            }}
          >
            Older
            <ChevronRight />
          </button>
        </div>
      )}
    </>
  );
}
