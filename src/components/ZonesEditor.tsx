import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type CSSProperties,
} from "react";
import { Plus, Redo2, Trash2, Undo2, X, Check } from "lucide-react";
import { useApi } from "../api";
import type { useZones } from "../hooks/useZones";
import { useDraft } from "../hooks/useDraft";
import { type Point, zoneId } from "../types/zone";
import ZonesOverlay from "./ZonesOverlay";

const palette = {
  Blue: "#6095d4",
  Green: "#4ba390",
  Amber: "#d79951",
  Purple: "#9984c7",
  Rose: "#cf7682",
};
const clamp = (n: number) =>
  Math.min(1, Math.max(0, Math.round(n * 10000) / 10000));
function relativePoint(
  e: { clientX: number; clientY: number },
  box: DOMRect,
): Point {
  return [
    clamp((e.clientX - box.left) / box.width),
    clamp((e.clientY - box.top) / box.height),
  ];
}

type Props = {
  store: ReturnType<typeof useZones>;
  size: [number, number];
  snapshot?: string;
  locked?: boolean;
  close: () => void;
};
export default function ZonesEditor({
  store,
  size,
  close,
  snapshot,
  locked = false,
}: Props) {
  const { apiUrl } = useApi();
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const draft = useDraft(store.zones);
  const { zone, zones } = draft;
  const [ratio] = useState(size[0] / size[1]);
  const [unavailable, setUnavailable] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [selected, select] = useState(0);
  const [drag, setDrag] = useState<{ index: number; point: Point } | null>(
    null,
  );
  const [coords, setCoords] = useState(["50", "50"]);
  const activeIndex = Math.max(
    0,
    Math.min(selected, (zone?.points.length ?? 1) - 1),
  );
  const point = zone?.points[activeIndex];
  const maxPoints =
    zone?.kind === "line"
      ? 2
      : Math.max(
          3,
          Math.min(100, Number(import.meta.env.VITE_MAX_ZONE_POINTS) || 20),
        );
  const canAdd = zone && zone.points.length < maxPoints;
  const incomplete = zones.some(
    (z) =>
      z.points.length < (z.kind === "line" ? 2 : 3) ||
      !z.name.trim() ||
      (z.capacity != null &&
        (!Number.isInteger(z.capacity) ||
          z.capacity < 1 ||
          z.capacity > 10000)),
  );
  const preview =
    drag && zone
      ? zones.map((z) =>
          z === zone
            ? {
                ...z,
                points: z.points.map((p, i) =>
                  i === drag.index ? drag.point : p,
                ),
              }
            : z,
        )
      : zones;
  const requestClose = () => {
    if (store.saving) return;
    if (draft.dirty) setDiscard(true);
    else close();
  };
  useEffect(() => {
    if (locked) return;
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, [locked]);
  useEffect(() => {
    if (!draft.dirty) return;
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [draft.dirty]);
  function add(kind: "area" | "line") {
    const n = zones.length;
    draft.add({
      id: zoneId(),
      name: (kind === "line" ? "Line " : "Zone ") + (n + 1),
      kind,
      capacity: null,
      color: Object.values(palette)[n % Object.keys(palette).length],
      points: [],
    });
    select(0);
  }
  function append(p: Point) {
    if (!zone || !canAdd || store.saving) return;
    draft.update({ points: [...zone.points, p] });
    select(zone.points.length);
  }
  function move(i: number, p: Point) {
    if (!zone || store.saving) return;
    draft.update({ points: zone.points.map((old, n) => (i === n ? p : old)) });
  }
  function position(e: ReactPointerEvent) {
    return relativePoint(e, canvas.current!.getBoundingClientRect());
  }
  function removePoint() {
    if (!zone || !point || store.saving) return;
    draft.update({ points: zone.points.filter((_, i) => i !== activeIndex) });
    select(Math.max(0, activeIndex - 1));
  }
  async function save() {
    if (!incomplete && (await store.save(zones))) close();
  }

  if (locked) return null;
  return (
    <dialog
      ref={dialog}
      className="editor"
      aria-labelledby="editor-heading"
      onCancel={(e) => {
        e.preventDefault();
        if (discard) setDiscard(false);
        else requestClose();
      }}
      onKeyDown={(e) => {
        if (store.saving || discard || e.target instanceof HTMLInputElement)
          return;
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
          e.preventDefault();
          if (e.shiftKey) draft.redo();
          else draft.undo();
        }
        if (e.key === "Backspace" || e.key === "Delete") {
          e.preventDefault();
          removePoint();
        }
      }}
    >
      <div className="editor-head">
        <h2 id="editor-heading">Edit zones</h2>
        <div className="tools">
          <button
            aria-label="Undo"
            title="Undo"
            className="icon"
            disabled={!draft.canUndo || store.saving || discard}
            onClick={draft.undo}
          >
            <Undo2 />
          </button>
          <button
            aria-label="Redo"
            title="Redo"
            className="icon"
            disabled={!draft.canRedo || store.saving || discard}
            onClick={draft.redo}
          >
            <Redo2 />
          </button>
          <button
            aria-label="Close editor"
            className="icon ghost"
            disabled={store.saving || discard}
            onClick={requestClose}
          >
            <X />
          </button>
        </div>
      </div>
      {discard ? (
        <div className="confirm">
          <h3>Discard unsaved changes?</h3>
          <div className="tools">
            <button onClick={() => setDiscard(false)}>Keep editing</button>
            <button className="danger" onClick={close}>
              Discard changes
            </button>
          </div>
        </div>
      ) : (
        <>
          <fieldset disabled={store.saving} className="edit-layout">
            <div className="draw">
              <div
                ref={canvas}
                className={"drawing" + (canAdd ? " add" : "")}
                style={{ "--ratio": ratio } as CSSProperties}
                onClick={(e) => {
                  if (e.target === e.currentTarget)
                    append(
                      relativePoint(e, e.currentTarget.getBoundingClientRect()),
                    );
                }}
              >
                {unavailable ? (
                  <span className="still-error">Camera frame unavailable</span>
                ) : (
                  <img
                    alt="Camera still"
                    draggable={false}
                    onError={() => setUnavailable(true)}
                    crossOrigin="use-credentials"
                    src={snapshot ?? apiUrl("/frame").href}
                  />
                )}
                <ZonesOverlay zones={preview} active={zone?.id} />
                {zone?.points.map((p, i) => {
                  const [x, y] = drag?.index === i ? drag.point : p;
                  return (
                    <button
                      key={i}
                      className={
                        "vertex" + (activeIndex === i ? " selected" : "")
                      }
                      aria-label={"Point " + (i + 1)}
                      style={
                        {
                          left: x * 100 + "%",
                          top: y * 100 + "%",
                          "--vertex": zone.color,
                        } as CSSProperties
                      }
                      onFocus={() => select(i)}
                      onPointerDown={(e) => {
                        if (e.button !== 0 || store.saving) return;
                        e.currentTarget.setPointerCapture(e.pointerId);
                        select(i);
                        setDrag({ index: i, point: p });
                      }}
                      onPointerMove={(e) => {
                        if (e.currentTarget.hasPointerCapture(e.pointerId))
                          setDrag({ index: i, point: position(e) });
                      }}
                      onPointerUp={(e) => {
                        if (!e.currentTarget.hasPointerCapture(e.pointerId))
                          return;
                        if (drag?.index === i && drag.point !== p)
                          move(i, drag.point);
                        setDrag(null);
                      }}
                      onPointerCancel={() => setDrag(null)}
                      onKeyDown={(e) => {
                        const delta: Record<string, Point> = {
                          ArrowUp: [0, -1],
                          ArrowDown: [0, 1],
                          ArrowLeft: [-1, 0],
                          ArrowRight: [1, 0],
                        };
                        if (delta[e.key]) {
                          e.preventDefault();
                          const [dx, dy] = delta[e.key];
                          move(i, [
                            clamp(x + dx * 0.005),
                            clamp(y + dy * 0.005),
                          ]);
                        }
                      }}
                    >
                      {i + 1}
                    </button>
                  );
                })}
              </div>
              <p className="help">
                {!zone
                  ? "Add a zone to start drawing."
                  : canAdd
                    ? "Click the still to add points. Move a point by dragging it or using the arrow keys."
                    : "Point limit reached. Select a point to adjust it."}
              </p>
            </div>
            <section className="edit-controls">
              <div className="tools">
                <select
                  aria-label="Active zone"
                  value={zone?.id ?? ""}
                  onChange={(e) => {
                    draft.select(e.target.value);
                    select(0);
                  }}
                  disabled={!zones.length}
                >
                  {!zones.length && <option value="">No zones</option>}
                  {zones.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.name || "Untitled zone"}
                    </option>
                  ))}
                </select>
              </div>
              <div className="tools">
                <button
                  disabled={zones.length >= 100}
                  onClick={() => add("area")}
                >
                  <Plus />
                  Add zone
                </button>
                <button
                  disabled={zones.length >= 100}
                  onClick={() => add("line")}
                >
                  <Plus />
                  Add line
                </button>
              </div>
              {zone && (
                <>
                  <label>
                    Zone name
                    <input
                      maxLength={100}
                      value={zone.name}
                      onChange={(e) => draft.update({ name: e.target.value })}
                    />
                  </label>
                  <div className="palette" role="group" aria-label="Zone color">
                    {Object.entries(palette).map(([name, color]) => (
                      <button
                        key={name}
                        className="color"
                        aria-label={name}
                        aria-pressed={color === zone.color}
                        style={{ "--chip": color } as CSSProperties}
                        onClick={() => draft.update({ color })}
                      >
                        {color === zone.color && <Check />}
                      </button>
                    ))}
                  </div>
                  {zone.kind === "area" ? (
                    <label>
                      Capacity limit
                      <input
                        type="number"
                        min={1}
                        max={10000}
                        step={1}
                        placeholder="No limit"
                        value={zone.capacity ?? ""}
                        onChange={(e) =>
                          draft.update({
                            capacity:
                              e.target.value === ""
                                ? null
                                : Number(e.target.value),
                          })
                        }
                      />
                    </label>
                  ) : (
                    <div className="tools">
                      <span className="subtle">The arrow points in.</span>
                      <button
                        disabled={zone.points.length !== 2}
                        onClick={() =>
                          draft.update({ points: [...zone.points].reverse() })
                        }
                      >
                        Reverse
                      </button>
                    </div>
                  )}
                  <div className="points-head">
                    <h3>
                      Points · {zone.points.length}/{maxPoints}
                    </h3>
                    {point && (
                      <button className="ghost" onClick={removePoint}>
                        Remove point
                      </button>
                    )}
                  </div>
                  {point && (
                    <div className="coords">
                      <label>
                        Point
                        <select
                          value={activeIndex}
                          onChange={(e) => select(Number(e.target.value))}
                        >
                          {zone.points.map((_, i) => (
                            <option key={i} value={i}>
                              {i + 1}
                            </option>
                          ))}
                        </select>
                      </label>
                      {["X", "Y"].map((axis, i) => (
                        <label key={axis}>
                          {axis} %
                          <input
                            key={activeIndex + "-" + point[i]}
                            type="number"
                            min={0}
                            max={100}
                            step=".01"
                            defaultValue={Number((point[i] * 100).toFixed(2))}
                            onBlur={(e) => {
                              const v = e.target.valueAsNumber;
                              if (!Number.isFinite(v)) {
                                e.target.value = String(point[i] * 100);
                                return;
                              }
                              const n = clamp(v / 100);
                              e.target.value = String(n * 100);
                              if (n !== point[i])
                                move(
                                  activeIndex,
                                  i === 0 ? [n, point[1]] : [point[0], n],
                                );
                            }}
                          />
                        </label>
                      ))}
                    </div>
                  )}
                  {zone.kind === "line" && zone.points.length < 2 && (
                    <span className="help">
                      Place both endpoints of the counting line.
                    </span>
                  )}
                  {zone.kind === "area" && zone.points.length < 3 && (
                    <span className="help">
                      A zone needs at least three points.
                    </span>
                  )}
                  {canAdd && (
                    <details>
                      <summary>Add by coordinates</summary>
                      <div className="coords">
                        {["X", "Y"].map((axis, i) => (
                          <label key={axis}>
                            New {axis} %
                            <input
                              type="number"
                              min="0"
                              max="100"
                              step=".01"
                              value={coords[i]}
                              onChange={(e) =>
                                setCoords(
                                  coords.map((s, j) =>
                                    j === i ? e.target.value : s,
                                  ),
                                )
                              }
                            />
                          </label>
                        ))}
                        <button
                          disabled={
                            !coords.every(
                              (s) => s && Number(s) >= 0 && Number(s) <= 100,
                            )
                          }
                          onClick={() =>
                            append([
                              Number(coords[0]) / 100,
                              Number(coords[1]) / 100,
                            ])
                          }
                        >
                          Add point
                        </button>
                      </div>
                    </details>
                  )}
                  <button className="ghost destructive" onClick={draft.remove}>
                    <Trash2 />
                    {zone.kind === "line" ? "Delete line" : "Delete zone"}
                  </button>
                </>
              )}
            </section>
          </fieldset>
          {store.error && <div role="alert">{store.error}</div>}
          <div className="editor-foot">
            <button disabled={store.saving} onClick={requestClose}>
              Cancel
            </button>
            <button
              className="primary"
              disabled={!draft.dirty || incomplete || store.saving}
              onClick={save}
            >
              {store.saving ? "Saving…" : "Save changes"}
            </button>
          </div>
        </>
      )}
    </dialog>
  );
}
