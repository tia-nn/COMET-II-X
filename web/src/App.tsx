// 画面の土台。パネルは docs/design/frontend.md 4.2 節の components/ に足していく。
export function App() {
  return (
    <div className="min-h-screen">
      <header className="flex items-baseline gap-2 border-b border-gray-200 bg-white px-6 py-3">
        <span className="font-mono text-base font-semibold">COMET II/X</span>
        <span className="text-sm text-gray-500">シミュレータ</span>
      </header>
    </div>
  );
}
