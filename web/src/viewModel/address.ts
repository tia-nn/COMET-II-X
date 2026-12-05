// 番地の計算。番地は 16 ビットで、FFFF の次は 0000 に回り込む。React に依存しない。

/** 番地が start から count ワードの中にあるか（16 ビットで回り込む）。 */
export function inRange(address: number, start: number, count: number): boolean {
  return ((address - start) & 0xffff) < count;
}
