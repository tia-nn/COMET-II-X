// React とのつなぎ（docs/design/frontend.md 3.1 節、4.3 節）。
// SimView と SimActions を Context で配り、版の番号を useSyncExternalStore で購読させる。

import { createContext, useContext, useSyncExternalStore } from "react";
import type { SimActions, SimView } from "../sim/SimController";

export type Sim = { view: SimView; actions: SimActions };

/** App で SimController を 1 つ作って入れる。story では作り物を入れる。 */
export const SimContext = createContext<Sim | null>(null);

/** SimView と SimActions を返す。状態が変わる（版が上がる）たびに描き直される。 */
export function useSim(): Sim {
  const sim = useContext(SimContext);
  if (sim === null) {
    throw new Error("useSim は SimContext の中で使う");
  }
  useSyncExternalStore(sim.view.subscribe, sim.view.getVersion);
  return sim;
}
