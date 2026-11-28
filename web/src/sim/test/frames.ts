// テストの道具: requestAnimationFrame と performance.now() を差し替え、フレームを手で進める。
import { vi } from "vitest";

export type Frames = {
  /** 頼まれているフレームの数。 */
  readonly pending: number;
  /** 時刻 t のフレームを 1 つ進める（頼まれていた関数をすべて呼ぶ）。 */
  frame(t: number): void;
  /** performance.now() を呼ぶたびに進める時間（ms）。既定は 0（時刻 t のまま）。 */
  setNowStep(ms: number): void;
};

export function installFrames(): Frames {
  let nextId = 1;
  const callbacks = new Map<number, FrameRequestCallback>();
  let now = 0;
  let nowStep = 0;
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback): number => {
    const id = nextId++;
    callbacks.set(id, cb);
    return id;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number): void => {
    callbacks.delete(id);
  });
  vi.spyOn(performance, "now").mockImplementation(() => {
    const t = now;
    now += nowStep;
    return t;
  });
  return {
    get pending() {
      return callbacks.size;
    },
    frame(t: number) {
      now = t;
      const list = [...callbacks.values()];
      callbacks.clear();
      for (const cb of list) {
        cb(t);
      }
    },
    setNowStep(ms: number) {
      nowStep = ms;
    },
  };
}
