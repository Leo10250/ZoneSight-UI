import { useState } from "react";
import type { Zone } from "../types/zone";

type Draft = { zones: Zone[]; active: string | null };
type State = { past: Draft[]; current: Draft; future: Draft[] };

export function useDraft(initial: Zone[]) {
  const [state, setState] = useState<State>({
    past: [],
    current: { zones: initial, active: initial[0]?.id ?? null },
    future: [],
  });
  const { past, current, future } = state;
  function commit(next: Draft) {
    setState({
      past: [...past.slice(-79), current],
      current: next,
      future: [],
    });
  }
  const zone = current.zones.find((z) => z.id === current.active);
  return {
    ...current,
    zone,
    dirty: initial !== current.zones,
    select: (id: string) =>
      setState({ ...state, current: { ...current, active: id } }),
    update: (changes: Partial<Zone>) =>
      commit({
        ...current,
        zones: current.zones.map((z) =>
          z === zone ? { ...z, ...changes } : z,
        ),
      }),
    add: (item: Zone) =>
      commit({ active: item.id, zones: [...current.zones, item] }),
    remove: () => {
      const zones = current.zones.filter((z) => z !== zone);
      commit({ zones, active: zones[0]?.id ?? null });
    },
    canUndo: past.length > 0,
    canRedo: future.length > 0,
    undo: () => {
      if (past.length)
        setState({
          past: past.slice(0, -1),
          current: past[past.length - 1],
          future: [current, ...future],
        });
    },
    redo: () => {
      if (future.length)
        setState({
          past: [...past, current],
          current: future[0],
          future: future.slice(1),
        });
    },
  };
}
