import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ComponentType } from "react";
import { twMerge } from "tailwind-merge";
import { EditorScreenIcon } from "./EditorScreenIcon";
import { ErrorIcon } from "./ErrorIcon";
import { FileIcon } from "./FileIcon";
import type { IconProps } from "./Icon";
import { Icon } from "./Icon";
import { LoadFromEditorIcon } from "./LoadFromEditorIcon";
import { NewFileIcon } from "./NewFileIcon";
import { OpenIcon } from "./OpenIcon";
import { PauseIcon } from "./PauseIcon";
import { ResetIcon } from "./ResetIcon";
import { RunIcon } from "./RunIcon";
import { RunScreenIcon } from "./RunScreenIcon";
import { SaveIcon } from "./SaveIcon";
import { StepIcon } from "./StepIcon";

// icon/ のアイコンを全部並べる。アイコンを足したら、ここの icons にも足す。

const icons: { name: string; Component: ComponentType<IconProps> }[] = [
  { name: "FileIcon", Component: FileIcon },
  { name: "OpenIcon", Component: OpenIcon },
  { name: "StepIcon", Component: StepIcon },
  { name: "RunIcon", Component: RunIcon },
  { name: "PauseIcon", Component: PauseIcon },
  { name: "ResetIcon", Component: ResetIcon },
  { name: "EditorScreenIcon", Component: EditorScreenIcon },
  { name: "RunScreenIcon", Component: RunScreenIcon },
  { name: "NewFileIcon", Component: NewFileIcon },
  { name: "SaveIcon", Component: SaveIcon },
  { name: "LoadFromEditorIcon", Component: LoadFromEditorIcon },
];

const meta = {
  title: "Icon",
  component: Icon,
} satisfies Meta<typeof Icon>;

export default meta;

type Story = StoryObj<typeof meta>;

// エラーの印。塗った丸で、色は red-600 に決めてある。エディタの左の列は 14px、問題の一覧は 16px
export const ErrorMark: Story = {
  args: { children: null },
  render: () => (
    <div className="flex items-center gap-3 rounded-md border border-gray-200 bg-white p-3">
      <ErrorIcon size={14} />
      <ErrorIcon />
      <span className="font-mono text-xs text-gray-500">ErrorIcon（14px、16px）</span>
    </div>
  ),
};

// 全部のアイコンと名前
export const All: Story = {
  args: { children: null },
  render: () => (
    <div className="flex flex-wrap gap-3">
      {icons.map(({ name, Component }) => (
        <div key={name} className="flex w-28 flex-col items-center gap-2 rounded-md border border-gray-200 bg-white p-3 text-gray-900">
          <Component />
          <span className="font-mono text-xs text-gray-500">{name}</span>
        </div>
      ))}
    </div>
  ),
};

// 色は文字の色に従う。画面で使う色で並べる
export const Colors: Story = {
  args: { children: null },
  render: () => (
    <div className="flex flex-col gap-2">
      {[
        { label: "gray-900（普通のボタン）", className: "bg-white text-gray-900" },
        { label: "gray-500（ファイルの欄）", className: "bg-gray-50 text-gray-500" },
        { label: "white（主ボタン）", className: "bg-blue-600 text-white" },
        { label: "gray-400（使えないボタン）", className: "bg-gray-100 text-gray-400" },
      ].map(({ label, className }) => (
        <div key={label} className="flex items-center gap-3">
          <div className={twMerge("flex gap-3 rounded-md border border-gray-200 px-3 py-2", className)}>
            {icons.map(({ name, Component }) => <Component key={name} />)}
          </div>
          <span className="text-xs text-gray-500">{label}</span>
        </div>
      ))}
    </div>
  ),
};
