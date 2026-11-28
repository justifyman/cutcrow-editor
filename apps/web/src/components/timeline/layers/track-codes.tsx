/* Copyright 2026 Cutcrow. Licensed under the Functional Source License,
 * Version 1.1, ALv2 Future License (FSL-1.1-ALv2). See LICENSE-FSL.md. */

import { createContext, createMemo, useContext, type Accessor, type JSX } from "solid-js";
import { useWorld } from "@diffusionstudio/koota-solid";

import { getTrackKind } from "@/engine/timeline/style";

import type { Entity } from "koota";
import type { TimelineNode } from "@diffusionstudio/runtime";

const TrackCodeContext = createContext<Accessor<Map<Entity, string>>>();

function* geometryEntities(nodes: TimelineNode[]): Generator<Entity> {
  for (const node of nodes) {
    if (node.kind === "geometry") yield node.entity;
    yield* geometryEntities(node.children);
  }
}

/** Numbers the rows by kind, top to bottom: V1, V2, P1, T1, A1, C1. */
export function TrackCodeProvider(props: { layers: TimelineNode[]; children: JSX.Element }) {
  const world = useWorld();
  const codes = createMemo(() => {
    const counts: Record<string, number> = {};
    const map = new Map<Entity, string>();
    for (const entity of geometryEntities(props.layers)) {
      const kind = getTrackKind(world, entity);
      if (!kind) continue;
      counts[kind] = (counts[kind] ?? 0) + 1;
      map.set(entity, `${kind}${counts[kind]}`);
    }
    return map;
  });
  return <TrackCodeContext.Provider value={codes}>{props.children}</TrackCodeContext.Provider>;
}

/** The row's track code ("V1"), or undefined for rows without one. */
export function useTrackCode(entity: () => Entity): Accessor<string | undefined> {
  const codes = useContext(TrackCodeContext);
  return () => codes?.().get(entity());
}

/**
 * Each kind's chip colours (Cutcrow): light, never dark, with dark text to match: video blue,
 * pictures red, text violet, audio green, captions amber.
 */
const CODE_COLORS: Record<string, { background: string; color: string }> = {
  V: { background: "#bfdbfe", color: "#1e3a8a" },
  P: { background: "#fecdd3", color: "#881337" },
  T: { background: "#ddd6fe", color: "#4c1d95" },
  A: { background: "#bbf7d0", color: "#14532d" },
  C: { background: "#fde68a", color: "#78350f" },
};

export function trackCodeStyle(code: string): { background: string; color: string } | undefined {
  return CODE_COLORS[code.charAt(0)];
}
