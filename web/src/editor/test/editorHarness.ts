// EditorController のテストの道具。ブラウザに頼る関数（confirm、alert、ダウンロード、localStorage）を作り物にする。
// アセンブラは sim/dist/ の本物の Casl2x を使う。
import { vi } from "vitest";
import { EditorController } from "#/editor/EditorController";

/**
 * START から END までのプログラム 1 つ（docs/spec/casl2x/1-assembler.md）。名前はプロジェクトの中で重ならないものにする。
 * 最初のプログラムの実行開始番地は 0010 にする決まりなので（2.1 節）、どのプログラムも DS 16 の後から始める。
 */
export function program(name: string, body: string[] = ["        RET"]): string {
  return [`${name}    START BEGIN`, "        DS    16", "BEGIN   NOP", ...body, "        END", ""].join("\n");
}

/** 2 行目に命令の名前がないエラーのあるプログラム。 */
export function broken(name: string): string {
  return [`${name}    START`, "        NOSUCH GR1,1", "        END", ""].join("\n");
}

export type HarnessOptions = {
  /** confirm の答え。省略すると OK。 */
  confirm?: boolean | ((message: string) => boolean);
  /** ブラウザに残してあるもの。 */
  saved?: string | null;
};

export function make(options: HarnessOptions = {}) {
  const answer = options.confirm ?? true;
  const confirm = vi.fn((message: string) => (typeof answer === "function" ? answer(message) : answer));
  const alert = vi.fn((_message: string) => {});
  const download = vi.fn((_name: string, _data: string | Uint8Array) => {});
  const storage = { value: options.saved ?? null };
  const storeSaved = vi.fn((text: string) => {
    storage.value = text;
  });
  const editor = new EditorController({ confirm, alert, download, loadSaved: () => storage.value, storeSaved });
  const listener = vi.fn();
  editor.subscribe(listener);
  return { editor, confirm, alert, download, storeSaved, storage, listener };
}

/** 「開く」に渡す zip を作る。 */
export { writeProjectZip as zipOf } from "#/editor/projectZip";
