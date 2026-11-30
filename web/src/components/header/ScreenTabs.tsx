import { type KeyboardEvent, type ReactNode, useRef } from "react";
import { twMerge } from "tailwind-merge";
import { EditorScreenIcon } from "#/components/icon/EditorScreenIcon";
import { RunScreenIcon } from "#/components/icon/RunScreenIcon";

// 画面の切り替え（画面のデザインの「コンポーネント集: エディタの画面」のヘッダー）。高さ 44px。
// 実行とエディタの 2 つのタブを gray-100 の地にまとめ、選んでいるタブは白い地に影を付ける。
// ヘッダーの名前の右に、どちらの画面でも置く。

/** 画面のモード。`run` は実行の画面、`editor` はエディタの画面。 */
export type AppMode = "run" | "editor";

const tabs: readonly { mode: AppMode; label: string; icon: ReactNode }[] = [
  { mode: "run", label: "実行", icon: <RunScreenIcon /> },
  { mode: "editor", label: "エディタ", icon: <EditorScreenIcon /> },
];

export type ScreenTabsProps = {
  mode: AppMode;
  onChange: (mode: AppMode) => void;
};

export function ScreenTabs({ mode, onChange }: ScreenTabsProps) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  // タブの並びの決まり（WAI-ARIA の tabs）: Tab で入るのは選んでいるタブだけで、左右の矢印、Home、End で選び直す
  function onKeyDown(e: KeyboardEvent, index: number) {
    let next: number;
    switch (e.key) {
      case "ArrowLeft":
        next = (index + tabs.length - 1) % tabs.length;
        break;
      case "ArrowRight":
        next = (index + 1) % tabs.length;
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = tabs.length - 1;
        break;
      default:
        return;
    }
    e.preventDefault();
    const tab = tabs[next];
    if (tab === undefined) return;
    onChange(tab.mode);
    refs.current[next]?.focus();
  }

  return (
    <div role="tablist" aria-label="画面" className="inline-flex h-11 gap-0.5 rounded-lg bg-gray-100 p-0.75">
      {tabs.map((tab, i) => {
        const selected = tab.mode === mode;
        return (
          <button
            key={tab.mode}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="tab"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(tab.mode)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={twMerge(
              // レイアウト
              "flex items-center gap-1.5",
              // 大きさ
              "px-3.5",
              // 文字
              "font-sans text-sm",
              // 見た目
              "rounded-md cursor-pointer",
              selected
                ? // 選んでいる: 白い地に薄い影
                  "bg-white font-semibold text-gray-900 shadow-[0_1px_2px_--theme(--color-gray-900/12%)]"
                : // 選んでいない: 地なし。ホバーで文字を濃くする
                  "bg-transparent font-medium text-gray-500 hover:text-gray-900",
              // フォーカス
              "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600",
            )}
          >
            {tab.icon}
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
