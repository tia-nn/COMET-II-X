// EditorController（docs/design/basic/frontend.md 3.3 節）: エディタのソース、ファイルの名前、保存していない変更。
// 確認の窓とダウンロードは作り物に差し替える。
import { describe, expect, it, vi } from "vitest";
import { EditorController, UNTITLED_FILE_NAME } from "#/editor/EditorController";

function make(confirmAnswer = true) {
  const confirmDiscard = vi.fn(() => confirmAnswer);
  const download = vi.fn<(fileName: string, text: string) => void>();
  const editor = new EditorController({ confirmDiscard, download, loadSaved: () => null, storeSaved: () => {} });
  const listener = vi.fn();
  editor.subscribe(listener);
  return { editor, confirmDiscard, download, listener };
}

describe("開いた直後", () => {
  it("untitled.cas の空のソースで、保存していない変更はない", () => {
    const { editor } = make();
    expect(UNTITLED_FILE_NAME).toBe("untitled.cas");
    expect(editor.getFileName()).toBe("untitled.cas");
    expect(editor.getSource()).toBe("");
    expect(editor.isDirty()).toBe(false);
  });
});

describe("setSource", () => {
  it("中身を変えると、保存していない変更があることになり、版が上がって知らせる", () => {
    const { editor, listener } = make();
    const before = editor.getVersion();
    editor.setSource("START\n");
    expect(editor.getSource()).toBe("START\n");
    expect(editor.isDirty()).toBe(true);
    expect(editor.getVersion()).toBeGreaterThan(before);
    expect(listener).toHaveBeenCalled();
  });

  it("同じ中身なら何も変えない", () => {
    const { editor, listener } = make();
    editor.setSource("");
    expect(editor.isDirty()).toBe(false);
    expect(listener).not.toHaveBeenCalled();
  });
});

describe("open", () => {
  it("変更がなければ確かめずに、名前と中身を置き換える", () => {
    const { editor, confirmDiscard, listener } = make();
    editor.open("tick.cas", "TICK START\n");
    expect(confirmDiscard).not.toHaveBeenCalled();
    expect(editor.getFileName()).toBe("tick.cas");
    expect(editor.getSource()).toBe("TICK START\n");
    expect(editor.isDirty()).toBe(false);
    expect(listener).toHaveBeenCalled();
  });

  it("保存していない変更があれば確かめ、捨ててよければ置き換える", () => {
    const { editor, confirmDiscard } = make(true);
    editor.setSource("A");
    editor.open("tick.cas", "B");
    expect(confirmDiscard).toHaveBeenCalledTimes(1);
    expect(editor.getFileName()).toBe("tick.cas");
    expect(editor.getSource()).toBe("B");
    expect(editor.isDirty()).toBe(false);
  });

  it("捨てないと答えたら、何も変えない", () => {
    const { editor, confirmDiscard } = make(false);
    editor.setSource("A");
    editor.open("tick.cas", "B");
    expect(confirmDiscard).toHaveBeenCalledTimes(1);
    expect(editor.getFileName()).toBe("untitled.cas");
    expect(editor.getSource()).toBe("A");
    expect(editor.isDirty()).toBe(true);
  });
});

describe("newFile", () => {
  it("変更がなければ確かめずに、untitled.cas の空のソースにする", () => {
    const { editor, confirmDiscard } = make();
    editor.open("tick.cas", "B");
    editor.newFile();
    expect(confirmDiscard).not.toHaveBeenCalled();
    expect(editor.getFileName()).toBe("untitled.cas");
    expect(editor.getSource()).toBe("");
    expect(editor.isDirty()).toBe(false);
  });

  it("保存していない変更があれば確かめ、捨ててよければ空にする", () => {
    const { editor, confirmDiscard } = make(true);
    editor.open("tick.cas", "B");
    editor.setSource("C");
    editor.newFile();
    expect(confirmDiscard).toHaveBeenCalledTimes(1);
    expect(editor.getFileName()).toBe("untitled.cas");
    expect(editor.getSource()).toBe("");
    expect(editor.isDirty()).toBe(false);
  });

  it("捨てないと答えたら、何も変えない", () => {
    const { editor } = make(false);
    editor.open("tick.cas", "B");
    editor.setSource("C");
    editor.newFile();
    expect(editor.getFileName()).toBe("tick.cas");
    expect(editor.getSource()).toBe("C");
    expect(editor.isDirty()).toBe(true);
  });
});

describe("save", () => {
  it("今の名前と中身でダウンロードさせ、保存していない変更をなくす", () => {
    const { editor, download, listener } = make();
    editor.open("tick.cas", "B");
    editor.setSource("C");
    listener.mockClear();
    editor.save();
    expect(download).toHaveBeenCalledWith("tick.cas", "C");
    expect(editor.isDirty()).toBe(false);
    expect(listener).toHaveBeenCalled();
  });

  it("新規のソースは untitled.cas でダウンロードさせる", () => {
    const { editor, download } = make();
    editor.setSource("X");
    editor.save();
    expect(download).toHaveBeenCalledWith("untitled.cas", "X");
  });

  it("変更がなくてもダウンロードさせる", () => {
    const { editor, download } = make();
    editor.save();
    expect(download).toHaveBeenCalledWith("untitled.cas", "");
  });

  it("保存したあとは、確かめずに開ける", () => {
    const { editor, confirmDiscard } = make();
    editor.setSource("X");
    editor.save();
    editor.open("tick.cas", "B");
    expect(confirmDiscard).not.toHaveBeenCalled();
  });
});

describe("subscribe", () => {
  it("返した関数で購読をやめると、もう知らせない", () => {
    const { editor } = make();
    const other = vi.fn();
    const unsubscribe = editor.subscribe(other);
    unsubscribe();
    editor.setSource("X");
    expect(other).not.toHaveBeenCalled();
  });
});
