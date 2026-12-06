// エラー（ソースのエラーの行の左の列と、問題の一覧の行の頭。docs/design/basic/frontend.md 3.5 節）。
// ほかのアイコンと違い、塗った丸に白い「!」を描く。色は red-600 に決めてある（文字の色には従わない）。
// 大きさは、エディタの左の列では 14px、問題の一覧では 16px。
// CodeMirror の印（React の外で DOM を作る）にも使うので、同じ形を DOM で作る関数も置く。

import { twMerge } from "tailwind-merge";

export type ErrorIconProps = {
  /** 一辺の px。既定は 16。 */
  size?: 14 | 16;
  className?: string;
};

const SVG_NS = "http://www.w3.org/2000/svg";
const CIRCLE = { cx: "12", cy: "12", r: "11" };
const PATHS = ["M12 7v6", "M12 17h.01"];

export function ErrorIcon({ size = 16, className }: ErrorIconProps) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      strokeWidth="2.5"
      strokeLinecap="round"
      className={twMerge("fill-red-600 stroke-white", className)}
    >
      <circle {...CIRCLE} stroke="none" />
      {PATHS.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

/** ErrorIcon と同じ形の SVG を DOM で作る（CodeMirror の印に使う）。 */
export function createErrorIconElement(size: 14 | 16 = 16): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("stroke-width", "2.5");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("class", "fill-red-600 stroke-white");
  const circle = document.createElementNS(SVG_NS, "circle");
  for (const [k, v] of Object.entries(CIRCLE)) circle.setAttribute(k, v);
  circle.setAttribute("stroke", "none");
  svg.appendChild(circle);
  for (const d of PATHS) {
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", d);
    svg.appendChild(path);
  }
  return svg;
}
