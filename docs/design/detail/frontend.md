# フロントエンドの詳細設計（作成中）

シミュレータの Web のフロントエンド（Vite + React）の内部の作り。画面の見た目と動きは[基本設計](../basic/frontend.md)に、コア（Haxe）の API は [basic/simulator.md](../basic/simulator.md) に、コアの内部の作りは [simulator.md](simulator.md) に書く。

- 表記は仕様書と同じ（決定、仮置き、未決）。章や節の見出しに付けたものは、その中の項目に別の表記がない限り、すべてに掛かる。

章の分け方:

| 章 | 内容 |
|---|---|
| 1 | 全体。決まっていること、未決事項 |
| 2 | アーキテクチャ。層の分け方、ディレクトリ、状態の持ち主、viewModel |
| 3 | 実行の制御。`SimController` と中の部品、実行のループ、操作、ブレークポイント、トレースの持ち方、描画の重さ |
| 4 | 画面の部品。パネルとコア、エディタのソースのつなぎ方、クラスの書き方 |
| 5 | テストと Storybook |

---

## 1. 全体

### 1.1 決まっていること

- Vite + React で作る（決定）。シミュレータはブラウザの中だけで動き、サーバー側の処理は持たない。静的なファイルとして置ける。
- 言語は TypeScript（決定）。コアの API が小さいので、型定義（`.d.ts`）は手で書く。
- コアは Haxe の JS ターゲットの出力を読み込んで使う。標準の出力と `@:expose` を使い、ES モジュールで包んで `import` する（決定。[basic/simulator.md](../basic/simulator.md) 3 章）。
- 画面に見せるものは、[基本設計](../basic/frontend.md)の 1.1 節の表と 2 章、3 章に書く。段階ごとに足すものは「段階 2 から」のように書く。
- 段階 1 では Web Worker を使わない（決定。3.2 節）。

### 1.2 未決事項

段階の順に並べる。

| 段階 | 項目 | 内容 | 案 |
|---|---|---|---|
| 段階 1 より後 | Web Worker | コアを Worker で動かすか | 長く動かして画面が固まるようになったら、Worker に移し、画面は一定間隔で状態のスナップショットを受け取る。パネルは同期の `peekMemory` で読む（3.1 節）ので、スナップショットには 64K ワード（`Uint16Array` で 128KB）を丸ごと入れ、`SimView` の読み方は変えない |
| 段階 3 以降 | ディスプレイ（80 × 25）の表示 | Worker に移したときのディスプレイの読み方 | ディスプレイの領域（CPU 仕様 5.3 節）をスナップショットに含める |

---

## 2. アーキテクチャ（決定）

`web/` は Vite 8、React 19、TypeScript 7、Tailwind CSS 4、Storybook 10 で作る。

### 2.1 層の分け方

```
components/  React のパネル        ← 見た目と、画面だけの状態。viewModel の結果を中の部品に props で渡す
hooks/       useSim、useEditor     ← React とのつなぎ（useSyncExternalStore）
viewModel/   パネルごとの関数       ← React に依存しない TS。SimView と画面だけの状態から、表示するものを作る（2.4 節）
sim/         SimController など    ← React に依存しない TS。実行の制御、ブレークポイント、トレースの記録（3 章）
core/        Haxe の出力の入口      ← sim/dist/ の包んだファイルの再輸出

*.stories.tsx  Storybook の story   ← 層の外。components/ を、作り物の SimView と SimActions で描く（5.2 節）
```

- 依存は上から下への一方向だけにする。例外は 1 つで、`viewModel/` は、返す値の型として中の部品の props の型（`DumpRow`、`Status` など）を `components/` から `import type` してよい。型だけなので、動くときの依存はない。
- 画面と `sim/` の間の約束は、`sim/types.ts` の型（`SimView`、`SimActions`、`MachineState` など）だけにする。`components/`、`hooks/`、`viewModel/`、story は、`SimController` ではなく `sim/types.ts` から型を import する。
- `components/` は `core/` も `SimController` も直接使わない。読むのは `SimView` を通し、操作は `SimActions` を通す。
- `sim/` と `viewModel/` は React を import しない。Node.js でテストできるようにするため。
- `viewModel/` は `SimView` を読むだけで、操作（`SimActions`）は扱わない。
- story（`*.stories.tsx`）は、描くコンポーネントの横に置くが、層には入らない。本筋のコードからは import しない。
  - story が import するのは、`components/` と、`sim/types.ts` の型だけ。`core/` と `SimController` は使わない。コアを動かさずに、決まった状態を描くため。
  - 読むものは、決まった値を返す作り物の `SimView` を渡す。作り物は story から使う共通のものとして `src/stories/` に置く（例: 一時停止中、ブレークポイント、電源オフ、異常停止の状態を返すもの）。
  - 操作は、何もしないか Storybook の actions に記録する、作り物の `SimActions` を渡す。
- 今は、`SimView` と `SimActions` のどちらも `SimController` がそのまま実装する。後で Worker に移したら（1.2 節）、`SimView` はスナップショットから、`SimActions` は Worker へのメッセージで実装し直し、`viewModel/` とパネルは変えない。
- エディタのソースも同じ形にする。`editor/` の `EditorController` を、`EditorView` と `EditorActions` として `useEditor` でつなぐ（基本設計 3.3 節）。

### 2.2 ディレクトリ

```
web/
  package.json        React と Vite の依存（ルートの package.json とは分ける）
  vite.config.ts      @core の alias → ../sim/dist/
  .storybook/         Storybook の設定（5.2 節）
  index.html
  src/
    main.tsx, App.tsx
    core/        コアの入口（再輸出）
    sim/         実行の制御（3 章）。画面との約束の型（types.ts）、SimController と中の部品
    viewModel/   パネルごとの表示の関数（2.4 節）と、表示のための TS（トレースの解析とトレースの表の行、値の形、番地の計算、メモリのダンプの強調、命令、イメージの行、ディスプレイの文字）
    editor/      エディタのプロジェクト（EditorController。基本設計 3.3 節）、プロジェクトの木とパスと zip の計算、CASL II/X の色分けとエラーの位置の計算（基本設計 3.5 節）
    hooks/       React とのつなぎ（useSim、useEditor）
    components/  画面の部品。下の分け方で、パネルごとか役割ごとのディレクトリに置く
    styles/      CSS の入口（index.css）
    stories/     story から使う作り物の SimView、SimActions、EditorView、EditorActions（2.1 節）
```

`sim/` のファイル:

| ファイル | 中身 |
|---|---|
| `types.ts` | 画面との約束の型。`SimView`、`SimActions`、`MachineState`、`RegisterSnapshot`、`ControlState`、`Speed`、`LoadError`、`TraceView`、`RunErrorListener` |
| `SimController.ts` | 外への顔（3.1 節）。開いたイメージ、ブレークポイント、制御の状態、購読と版の番号、例外の知らせを持ち、ほかは中の部品に任せる |
| `RunLoop.ts` | `requestAnimationFrame` のループと、1 フレームの予算の計算（3.2 節） |
| `Stepper.ts` | ブレークポイントを見ながら、予算の分だけコアを進める（3.2 節、3.5 節） |
| `TraceRecorder.ts` | トレースのリスナー。リングバッファへの記録と、最新のステップの前のレジスタの値の控え（3.6 節、3.8 節） |
| `TraceBuffer.ts` | トレースのリングバッファ |
| `traceLine.ts` | トレースの行の種類（命令、トラップ、停止）を、行の頭だけで見分ける（3.6 節） |
| `readMachine.ts` | `Machine` の getter から `MachineState` と `RegisterSnapshot` を読む |

- 手書きの型定義は `web/` には置かない。公開するクラスの `.hx` の横（`sim/src/comet2x/Machine.d.ts`、`sim/src/comet2x/web/WebTools.d.ts`）に置き、ビルドのときに 1 つにつなげて `sim/dist/` の包んだファイルの横に置かれる（[basic/simulator.md](../basic/simulator.md) 3 章）。`@core` から import すると、その型が付く。
- `web/package.json` を分けて、ルートは Haxe とテストの道具だけにする。
- `web/Taskfile.yml` の `web:dev` と `web:build` は、どちらも先にコアのビルド（`task build`）を走らせる。
- ファイルの名前と細かい分け方は、作りながら変えてよい。

`components/` の分け方:

- パネルごとに `display/`（段階 3）、`header/`、`image/`、`memory/`、`register/`、`trace/` を置き、役割ごとに `common/`（共通の部品）と `icon/`（アイコン）を置く。
- 1 つのファイルに 1 つのコンポーネントを置き、ファイルの名前をコンポーネントの名前にする（例: `Button.tsx` に `Button`、`ToggleButton.tsx` に `ToggleButton`）。story も、コンポーネントごとに 1 つのファイルにする。
- 外側の部品（`Header`、`RegisterPanel`、`MemoryPanel`、`ImagePanel`、`TracePanel`、`DisplayPanel`）が `useSim` で `SimView` と `SimActions` につなぎ、`viewModel/` の関数で表示するものを作る（2.4 節）。中の部品は、表示するものと操作を props で受け取る。
- `common/` には、どのパネルからも使う部品を置く。特定のパネルやコアの状態を知らず、見た目だけを受け持つもの（ボタン、入力欄など）。パネルの外枠と見出しの行（`Panel`。題、説明、操作を並べる）もここに置き、どのパネルもこれで囲む。`common/` は、`components/` のうち `icon/` だけを import してよい。story の title は `Common/…` にする。
- `image/` には、イメージのパネルとその中の部品を置く。ファイルの欄（`FileInput`。基本設計 2.5 節）はイメージのパネルでしか使わないので、`common/` ではなくここに置く。story の title は `Image/…` にする。
- `memory/` には、メモリのパネルとその中の部品を置く。story の title は `Memory/…` にする。
- `components/` の直下には、画面全体の `Screen` と、その中身の `RunnerScreen`（実行の画面。基本設計 2 章）と `EditorScreen`（エディタの画面。基本設計 3 章）を置く。`Screen` はヘッダーと、モードに合わせてどちらかの中身を出す。中身はそれぞれのパネルを並べ、パネルの間で分け合う状態を持つ（2.3 節）。story の title は `Screen`、`RunnerScreen`、`EditorScreen` にする。
- `editor/` には、エディタの画面のパネル（ソース、ラベルの表、イメージ）とその中の部品を置く（基本設計 3.5 節〜3.7 節）。story の title は `Editor/…` にする。
- `icon/` には、SVG のアイコンを 1 つずつコンポーネントにして置く。どれも土台の `Icon`（16px、線の太さ 2、色は文字の色）で描き、`aria-hidden` にする。名前はアイコンの形ではなく、画面での意味で付ける（例: `OpenIcon`、`StepIcon`）。SVG はこの中にだけ書き、ほかのコンポーネントや story に直接書かない。`icon/` は `components/` のほかの場所を import しない。

### 2.3 状態の持ち主

| 状態 | 持ち主 |
|---|---|
| コアの状態、制御の状態、速さ、ブレークポイント、開いたイメージ、読み込みの誤り | `SimController` |
| トレースのリングバッファ、最新のステップの前のレジスタの値（3.8 節） | `SimController` の中の `TraceRecorder` |
| メモリのダンプのスクロールの位置、目盛りの表示など、画面だけの状態 | 各パネルの `useState`。表示に要るものは `viewModel/` の関数に引数で渡す（2.4 節） |
| エディタのプロジェクト（名前、ファイル、フォルダ、リンクの順、選んでいるファイル、保存していない変更。基本設計 3.3 節）、アセンブルとリンクの結果（基本設計 3.4 節） | `EditorController` |
| ファイルのツリーのフォルダの開閉、名前を変えている行（基本設計 3.10 節） | ファイルのツリーのパネルの `useState` |
| ファイルごとの元に戻すの履歴とカーソルの位置（基本設計 3.3 節） | `SourceEditor` の中（ファイルのパスごとの CodeMirror の `EditorState`） |
| 画面のモード（実行の画面かエディタの画面か。基本設計 3.1 節） | `Screen` の `useState`。`Screen` がヘッダーの画面の切り替えに渡す |
| フォーカスしているレジスタ（PR か SP。基本設計 2.2 節） | `RunnerScreen` の `useState`。レジスタのパネルとメモリのパネルで分け合うため |

- 画面のモードは、使うのが `Screen` とその下だけなので、`App` ではなく `Screen` に持つ。`App` は、React の外のもの（`SimController` と `EditorController`）を作って Context で配り、実行中の例外を知らせる（3.2 節）だけにする。モードを URL や `localStorage` に残したくなったときや、React の外からモードを変えたくなったときは、`App` に上げることを考え直す。
- `viewModel/` は状態を持たない。
- 状態管理のライブラリ（Redux、zustand など）は使わない。`SimController` と `useSyncExternalStore`（3.1 節）で足りる。
- `SimController` は `App` で 1 つ作り、`SimView` と `SimActions` として Context で配る。描画のたびに作り直さないよう、`useState(() => new SimController())` で作る。コンストラクタは引数を取らない。
- `SimController` は、ループを止めてトレースのリスナーを外す `dispose()` と、動かせる状態に戻す `activate()` を持つ。作ったときにも `activate()` が呼ばれる。`App` はマウントで `activate()`、アンマウントで `dispose()` を呼ぶ。開発中の React の StrictMode は、マウント、アンマウント、マウントを続けて行うので、止めないとループが 2 つ走る。

### 2.4 viewModel

パネルが表示するもの（値、強調、ボタンを押せるか）を、`SimView` と画面だけの状態から作る関数。パネルごとに 1 つ置く。

| ファイル | 関数 | 引数（`SimView` のほか） | 返すもの |
|---|---|---|---|
| `runControls.ts` | `runControlsViewModel` | なし | 速さ、ステップ、実行、一時停止を押せないか、状態表示、実行した命令の数（基本設計 2.1 節） |
| `registerPanel.ts` | `registerPanelViewModel` | フォーカスしているレジスタ | PR、SP、GR0〜7 の行（値、フォーカスか、変わったか）、FR と変わったビット、制御レジスタ（基本設計 2.2 節） |
| `memoryPanel.ts` | `memoryPanelViewModel` | 描く行の範囲、追っているレジスタ | ダンプの行（ワードの値と強調）、スタック、装置レジスタ、割り込みの要求（基本設計 2.3 節、2.4 節） |
| `imagePanel.ts` | `imageIndex`、`imagePanelViewModel` | `imageIndex` の結果 | ファイルの欄の名前と誤りの見た目、開いているか、行ごとの強調、PR の 1 ワード目の行（基本設計 2.5 節） |
| `tracePanel.ts` | `tracePanelViewModel` | なし | 表の行（最新の 200 行）、空か（基本設計 2.6 節） |
| `displayPanel.ts` | `displayPanelViewModel` | なし | 25 行の文字（基本設計 2.7 節） |

- 返すものは、中の部品の props の形にする（例: `Toolbar` のボタンを押せないか、`StatusPill` の `status`、`RegisterRow` の一覧、`DumpRow[]`）。パネルは、それに操作の関数（`SimActions` を呼ぶもの）を足して中の部品に渡す。
- 画面だけの状態（スクロールの位置、フォーカス、目盛りの表示）は、パネルに持ったまま引数で渡す。スクロールそのもの（`useMemoryScroll`、イメージとトレースの追従）は、DOM を扱うのでパネルに残す。
- 描くたびに呼ぶ。作り置きはしない。ただしイメージは、開いたイメージの文字列から行と番地を作る部分（`imageIndex`）を分け、パネルが `useMemo` で、文字列が変わったときだけ作り直す（基本設計 2.5 節）。
- `SimView` とほかの Context を混ぜる所（イメージのパネルの「エディタから読み込む」。基本設計 3.4 節）は、パネルに残す。
- 表示のための関数（トレースの解析、表の行、値の形、番地、メモリの強調、命令、イメージの行、ディスプレイの文字）も `viewModel/` に置く。パネルごとの関数はこれを使う。値の形（`format.ts`）のように、中の部品が直接使うものもある。
- メモリのダンプの 1 行のワード数（`DUMP_COLUMNS`）とスタックのワード数（`STACK_WORDS`）は、`memoryPanel.ts` に置き、中の部品もそこから読む。

---

## 3. 実行の制御（決定）

### 3.1 SimController と React とのつなぎ

- `web/src/sim/SimController.ts` に、React に依存しないクラスを 1 つ置く。`SimView` と `SimActions`（2.1 節）を実装する、外への顔にする。
- 中は部品に分ける（2.2 節の表）。`SimController` に残すのは、`Machine`、開いたイメージの文字列とファイルの名前、読み込みの誤り、ブレークポイント、制御の状態、購読と版の番号、例外の知らせ。ループは `RunLoop`、コアの進め方は `Stepper`、トレースは `TraceRecorder` に任せる。
- React には版の番号だけを渡す。状態が変わったら番号を 1 増やし、`useSyncExternalStore` で購読させる（`useSim`）。
- 実行中に版を上げるのは、1 フレームに 1 回まで。
- **コアの状態**: `getMachine()` は、レジスタ、停止の理由、割り込み待ち、割り込みの要求、終了コード、命令の数を、素の readonly の値（`MachineState`）で返す。コアの API（`Machine` の getter）の形を、画面との約束にしないため。同じ版の間は同じ値を返し、版が上がったら読み直す。
- **メモリ**: 大きいので `MachineState` に入れず、`peekMemory(address)` で読む。写しは作らない。メモリのダンプは、見えている行だけを読む（3.7 節）。
- 最新のステップの前のレジスタの値だけは、比べるために控える（3.8 節）。

### 3.2 実行のループ

`RunLoop` が `requestAnimationFrame` で 1 フレームごとに、そのフレームで進める量（予算）を計算し、`SimController` に渡す。`SimController` は `Stepper` で予算の分だけ進める。

- **速さ**: 1 命令/秒、5 命令/秒、10 命令/秒、最大の 4 つ。初めは 5 命令/秒。
- **速さを指定したとき**: 前のフレームからの経過時間 × 速さを持ち越しの値に足し、その整数の分だけ実行する（予算は命令の数）。
- **最大**: 1 フレームに約 8ms 使える分だけ進める（予算は時刻）。`Stepper` は 10,000 命令ごとに時刻を確かめる。
- **ブレークポイントがあるとき**: `Stepper` は `step()` を 1 つずつ呼んで PR を確かめる（3.5 節）。ないときは `run(n)` を呼ぶ。
- **`Stepper` の結果**: 続ける、コアが停止した、ブレークポイントに着いた、のどれか。`SimController` は、続けるとき以外はループを止め、制御の状態を一時停止中かブレークポイントにする。
- **経過時間の上限**: 100ms。タブを隠すと `requestAnimationFrame` が止まるので、戻ったときに溜まった分をまとめて実行しないため。隠している間は実行も止まるが、それでよい。
- **持ち越しの値と時刻を戻す**: 実行を始めたとき（一時停止やブレークポイントから続けるときも含む）、速さを変えたとき、ループが止まったとき（一時停止、ブレークポイント、コアの停止）に、持ち越しの値を 0 にし、前のフレームの時刻を捨てる。最初のフレームは時刻を覚えるだけで、命令は進めない。戻さないと、再開した最初のフレームで、経過時間の上限の分がまとめて進むため。
- **例外**: `step()` や `run()` が例外を投げたら、`SimController` が捕まえ、ループを止めて状態を一時停止中にしてから、`onRunError(listener)` で購読している関数に知らせる。ステップで投げたときも同じ。捕まえないと、ループが黙って止まり、状態が実行中のまま残るため。
  - 知らせるのは購読している関数だけで、誤りは状態として持たない。コアのバグなど想定外の例外なので、画面に置き場所は作らない。
  - 誤りを見せるのは画面の役目にする。`App` が購読し、内容を `alert` で示す（`console.error` にも出す）。`SimController` が `alert` を知らないので、`sim/` を Node.js でテストできる。
- **Web Worker**: 段階 1 では使わない。このループで画面は固まらないため。後で使うかは 1.2 節。

### 3.3 状態と操作

制御の状態（`ControlState`）は `一時停止中`、`実行中`、`ブレークポイント` の 3 つ。これとは別に、コアの停止（電源オフ、異常停止）がある。

| 操作 | 動き |
|---|---|
| 開く | イメージの文字列を覚え、メモリの読み直しと CPU のリセットを行う（下記）。ブレークポイントとトレースを消す。実行中なら先に止める。形式の誤りのときは、覚えているイメージ、メモリ、CPU、ブレークポイント、トレース、制御の状態を変えず、誤り（`LoadError`）を覚える。ファイル名の欄には開けなかったファイルの名前を誤りの見た目で出す（基本設計 2.5 節）。次に開けたら誤りを消す |
| リセット（ヘッダーのボタン） | メモリの読み直しと CPU のリセットの両方を行う |
| ステップ | 1 命令を実行する。ブレークポイントは見ない。状態は一時停止中にする |
| 実行 | 状態を実行中にする。最初の 1 命令はブレークポイントを見ない（3.5 節）。実行中、コアの停止中、`dispose()` の後は何もしない |
| 一時停止 | ループを止め、状態を一時停止中にする。ブレークポイントで止まっているときも一時停止中にする |
| 速さの変更 | 実行中でも、その場で変わる |
| ブレークポイントの切り替え | 番地（下位 16 ビット）にあれば外し、なければ置く |

- コアが停止したら、ループを止め、ステップと実行を押せなくする。
- ブレークポイントに着いたら、ループを止めて、状態をブレークポイントにする。

### 3.4 CPU のリセットとメモリの読み直し（単独のボタンは未決、ほかは決定）

`Machine.reset()` はメモリを消さない（[basic/simulator.md](../basic/simulator.md) 1 章）ので、プログラムが書いた値は残る。そこで、2 つを別の機能として持つ。

| 機能 | 動き |
|---|---|
| CPU のリセット | `Machine.reset()` を呼ぶ。レジスタ、命令の数、電源の状態がリセット時に戻る。トレースと、最新のステップの前のレジスタの値の控えは消す（通し番号がリセットから数え直しになるため） |
| メモリの読み直し | 覚えているイメージの文字列で `loadImage` をやり直す。レジスタ、命令の数、トレースは変えない |

- ヘッダーのリセットのボタンは、メモリの読み直しの後に CPU のリセットを行う。開いた直後と同じ状態に戻る。
- どちらも、実行中なら先に一時停止にする。状態は一時停止中にする。ブレークポイントは残す。
- メモリの読み直しだけでは、コアの停止は解けない（電源オフのまま）。
- それぞれを単独で行うボタンは、画面のデザインを直してから足す（未決。基本設計 1.2 節）。

### 3.5 ブレークポイント

ブレークポイントは、フロントエンドが持つ。コアの `run()` も中で `step()` を繰り返しているだけなので、1 命令ごとに PR を確かめても、速さはほとんど変わらない。ブレークポイントがないときは `run(n)` をそのまま呼ぶ。確かめるのは `Stepper`（3.2 節）。

- ブレークポイントは番地で持つ。イメージの行に置いたときは、[basic/simulator.md](../basic/simulator.md) 2 章の対応で番地にする。
- PR がブレークポイントの番地になったら、その命令を実行する前に止める。
- ステップ（1 命令の実行）では、ブレークポイントを見ない。
- 実行を始めた最初の 1 命令は、いつもブレークポイントを見ない。ブレークポイントで止まった後に限らず、ステップでブレークポイントの番地に着いた後や、開いた直後の PR にブレークポイントがあるときも同じ。実行を押して 1 命令も進まずに止まることがないようにするため。命令を進めないフレーム（最初のフレームなど）をまたいでも、最初の 1 命令を進めるまでは見ない。
- CPU のリセットとメモリの読み直し（3.4 節）では、ブレークポイントは残す。別のイメージを開いたら消す。
- 置けるのは、ワードの行だけ。`@` の行、コメントの行、空の行（`imageLineAddresses` で -1 の行）には置けない。
- `$readmemh` は `@` で戻って同じ番地を 2 回書けるので、1 つの番地に複数の行が対応することがある。ブレークポイントは番地で持つので、どの行で置いても外しても同じブレークポイントになり、その番地のすべての行に印を出す。
- 第 2 ワードの行にも置ける。命令の先頭かどうかは、データと区別できないので判定しない（そこへ分岐しない限り止まらない）。
- ブレークポイントで止まった状態は、コアの停止（`MachineState` の `haltReason`）とは別に、制御の状態として持つ。
- 段階 3 から、`HLT` で待っている間（`waiting`）は、ブレークポイントを見ない（仮置き）。待っている間の PR は `HLT` の次の番地だが、そこの命令は実行しないため。割り込みから戻って、その命令を実行する前には止まる。
- 段階 3 から、割り込みへの進入だけのステップ（[simulator.md](simulator.md) 2.5 節）の前でも、ほかのステップと同じく PR を確かめる。進入の前の PR は次に実行する命令の番地なので、そこにブレークポイントがあると、進入の前に止まり、`IRET` で戻ったときにもう一度止まる。これでよいことにする。

### 3.6 トレース

- `TraceRecorder` をコアのトレースのリスナーとしていつも付けておき、最新の 10,000 行をリングバッファ（`TraceBuffer`）に持つ。画面には `SimView` の `getTrace()` で、行の数と i 番目の行だけを読める形（`TraceView`）で見せる。
- リングバッファには、コアから受け取った文字列のまま入れる。
- 受け取るときに見るのは、行の種類（命令の行、トラップの行、停止の行）とトラップのベクタだけ。行の頭だけで見分け、全体は解析しない（`sim/traceLine.ts`）。最新のステップの前の値の控え（3.8 節）に使う。
- 解析は、表に見えている行だけを、描画のときに行う。「最大」の速さでも、かかるのは文字列を組み立てる費用だけになる。
- 解析した 1 行は、`{kind: 'inst', n, pr, iw, gr, sp, fr, mw}`、`{kind: 'halt', reason}`、`{kind: 'trap', vector, pr, sp, fr, mw}`（`mw` は積んだ 4 ワードの配列）にする。解析は `viewModel/trace.ts` の `parseTraceLine`。どの形でもない行は `undefined` を返す。
- 「更新」欄（前の行との差）と「直前の書き込み」（`MW` 欄）は、この行から作る。「更新」欄は、1 つ前の行と比べて作る。
- リングバッファのいちばん古い行は、比べる前の行がもう残っていないので、「更新」欄を空にする。ただし、通し番号が 1 の行（リセットの後の最初の命令）は、リセット時の値（CPU 仕様 5.7 節）と比べる。
- 「最大」の速さで行を組み立てる費用が問題になったら、測ってから考える。
- トレースの表の見せ方は基本設計 2.6 節。

### 3.7 描画の重さ

- 実行中は、1 フレームに 1 回、すべてのパネルが描き直され、`viewModel/` の関数もそのたびに呼ばれる。各パネルが同じ版の番号（3.1 節）を購読するため。`memo` は親からの描き直しを止めるだけで、版が上がったときの描き直しは止めないので、軽くする手段として頼らない。軽くするのは、読む量と描く量を絞ること（下記）で行う。
- メモリのダンプは、スクロールして見えている行と前後の数行だけを描き、その番地だけを読む。隠れている行は、高さだけを持つ空の行で埋める。行の高さを決めておけるので、ライブラリは使わずに書く。
- トレースは、最新の 200 行だけを描く。
- 仮想スクロールのライブラリは、要るようになってから入れる。

### 3.8 最新のステップの前の状態

ステップの前後で値を比べて強調する場面（基本設計 2.2 節のレジスタの強調など）のために、`TraceRecorder` が最新のステップを実行する前のレジスタの値を 1 つのスナップショットとして控え、`SimView` で見せる。パネルは前の値を自分で持たず（`useRef` などで覚えず）、トレースの文字列から前の状態を組み立てることもせず、このスナップショットと今の値を比べる。

- **置き場所**: `SimController` の中の `TraceRecorder` が持ち、`SimView` の `getRegistersBeforeLatest(): RegisterSnapshot | undefined` で見せる。React の Context には入れない（Context で配るのは `SimView` と `SimActions` だけ）。story では、作り物の `SimView` が決まったスナップショットを返す（2.1 節）。後で Worker に移したら（1.2 節）、Worker から受け取るスナップショットにこれも入れる。
- **中身**（`RegisterSnapshot`。`MachineState` のうちの GR0〜7、SP、FR、VTB、KSP、DSP）: 比べて強調するレジスタだけを入れる。PR は命令ごとに変わり比べないので入れない（基本設計 2.2 節）。
- **「前」の取り方**: 最新の命令の行かトラップの行を実行する直前の値。実行中に 1 フレームで何命令も進んだときも、そのフレームを始める前ではなく、最後の 1 命令（かトラップ）の前と比べる。
  - `run(n)` はまとめて実行するので、実行の前に読むことはできない。そこで、トレースのリスナーで命令の行かトラップの行を受けるたびに、控えていた「最新の行の後の値」を「前の値」に移し、`Machine` の getter で今の値を読んで「最新の行の後の値」として控える。
  - 完了型のトラップ（`SVC`。CPU 仕様 2.4 節）は、命令の行とトラップの行を 1 つのステップとし、命令を実行する前の値と進入の後の値を比べる。トラップの行（ベクタ 4）を受けても、前の値は動かさない。
  - ほかのトラップの行（フォールト、割り込み）は、それだけで 1 つのステップになる（割り込みはステップの頭で判定する。[simulator.md](simulator.md) 2.5 節）。リスナーが行を受けた時点の値は、その行のステップの後の値なので、ほかの行と同じく控えを移すだけでよい。
  - 停止の行は飛ばす（停止はステップの結果ではないため）。
  - CPU のリセット（3.4 節）で両方の控えを消す。リセットの後、命令の行かトラップの行をまだ 2 つ受けていなければ `undefined` を返し、パネルは強調しない。メモリの読み直しだけでは消さない。
  - 「最大」の速さでは 1 命令ごとに getter を十数回呼ぶことになる。トレースの行を組み立てる費用（3.6 節）と同じく、問題になったら測ってから考える。
- **メモリはスナップショットに入れない**: メモリの強調は、値の比較ではなく「最新のステップで命令が書いた番地」（`latestWrites`。トレースの最新の行の `MW` 欄。3.6 節）で決める。値の比較にすると、タイマーが数えて減っただけの装置レジスタまで強調してしまう（基本設計 2.3 節）うえ、64K ワードを毎命令写すことになるため。
- **トレースの「更新」欄はこれを使わない**: 「更新」欄は各行と 1 つ前の行の比較で、最新のステップの前の状態とは別のもの。これまでどおりトレースの行同士を比べる（3.6 節、基本設計 2.6 節）。

---

## 4. 画面の部品（決定）

画面の見た目と動きは[基本設計](../basic/frontend.md)に書き、ここには、パネルを `SimView`、`SimActions`、`EditorView`、`EditorActions` につなぐ作りと、部品の分け方を書く。

### 4.1 実行の画面

- **ヘッダー**（基本設計 2.1 節）: `Header` は、画面のモードと切り替えの操作を props で受け取る（基本設計 3.1 節）。実行の画面の部分は、`RegisterPanel` などのパネルと同じく、`Header.tsx` の中で `useSim` を使って `SimView` と `SimActions`（2.1 節）につなぐ（`App` ではつながない）。エディタの画面の部分は、同じく `useEditor` で `EditorView` と `EditorActions` につなぐ（4.2 節）。実行の操作と状態表示に出すものは `runControlsViewModel`（2.4 節）で作る。`Header` の中の部品（`ScreenTabs`、`Toolbar`、`SpeedSelect`、`StatusPill`、`InstructionCount`、`ProjectField`）は、表示するものと操作を props で受け取る。
- **レジスタ**（基本設計 2.2 節）: `RegisterPanel` は `useSim` で `SimView` につなぎ、値と強調（変わったか、フォーカスか）を `registerPanelViewModel`（2.4 節）で作る。中の部品（`RegisterRow`、`FlagRegister`、`ControlRegisters`）は、値と強調を props で受け取る。
- **メモリのダンプ**（基本設計 2.3 節）: `MemoryPanel` は `useSim` で `SimView` につなぎ、描く行の範囲と追っているレジスタを `memoryPanelViewModel`（2.4 節）に渡して、読んだ値と強調を作る。中の部品（`MemoryDump`、`StackView`、`DeviceRegisters`、`MemoryWord`、`MemoryLegend`）は、読んだ値と強調を props で受け取る。
- **イメージ**（基本設計 2.5 節）: 行と番地は、開いたイメージが変わったときだけ作る（`imageIndex`。2.4 節）。行ごとの強調は `imagePanelViewModel` で作る。行は `memo` にし、実行中の描き直しで変わらない行は描き直さない。

### 4.2 エディタの画面

画面のモード（`AppMode` の `run` と `editor`。基本設計 3.1 節）は、`Screen` の `useState` に持つ（2.3 節）。

段階 4b で、1 つのファイルの形（`SourceFileField`、`comet2x.editor`）を複数のファイルの形（基本設計 3 章）に置き換える。この節は置き換えた後の形で書く（仮置きと書いたもののほかは決定）。

エディタのプロジェクト（基本設計 3.3 節）:

- プロジェクト（名前、ファイル、フォルダ、リンクの順、選んでいるファイル、保存していない変更があるか）は、`EditorController`（`src/editor/`）が持つ。`SimController` と同じく React の外のクラスにし、版の番号と購読で React につなぐ（`useEditor`。3.1 節と同じ形）。`App` で 1 つ作り、`EditorView` と `EditorActions` として `EditorContext` で配る。確認の窓とダウンロードはブラウザに頼るので、関数をコンストラクタで受け取る（Node.js でテストできるようにするため）。
- ブラウザへの自動の保存も、確認の窓やダウンロードと同じく、読み書きの関数を `EditorDeps` でコンストラクタに渡す（Node.js でテストできるようにするため）。
- 段階 4b で `EditorDeps` に足すもの（仮置き）: 名前の重なりを知らせる `alert`、削除と置き換えの `confirm`（文を引数で受け取る形にし、「捨ててよいか」もこれで聞く）、バイナリのダウンロード（zip のため。`download` を `string | Uint8Array` を受け取る形にする）。
- `EditorView` と `EditorActions` の形（仮置き。名前は作りながら変えてよい）:
  - 読む: `getProjectName()`、`getFiles()`（パスと中身の組。パスの順）、`getFolders()`、`getLinkOrder()`、`getSelected()`（選んでいるファイルのパス。ファイルがなければ `undefined`）、`getSource(path)`、`isDirty()`、`getBuild()`（リンクの結果）、`getUnlinkedErrors()`（リンクしないファイルの `assemble` の `errors` をツリーの並びでつないだもの）、`isBuildStale()`。
  - 操作: プロジェクトの `newProject()`、`openProject(zipName, bytes)`、`saveProject()`、`renameProject(name)`。ファイルの `select(path)`、`setSource(path, source)`、`newFile()`、`newFolder()`、`addFiles(files)`、`rename(path, newPath)`、`remove(path)`。リンクの順の `moveUp(path)`、`moveDown(path)`、`unlink(path)`、`link(path)`。`downloadImage()`。
  - `newFile()` と `newFolder()` は作ったパスを返し、ファイルのツリーのパネルがその行の名前の変更を始める。
- アセンブルとリンク（基本設計 3.4 節）: リンクの順のファイルを `Casl2x.build` に渡す。リンクしないファイルは、それぞれ `Casl2x.assemble` に渡し、`errors` だけを使う（`object` は捨てる）。リンクしないファイルの結果は、パスと中身が同じなら前の結果を使い回す（仮置き。リンクの順の変更だけでアセンブルし直さないため）。
- zip（基本設計 3.3 節）: 読み書きに `fflate` を使う（仮置き。小さく、依存がなく、同期の API で Node.js でもテストできるため）。zip とプロジェクトの間の直し（`project.json` の読み書き、頭のフォルダを外す、`.cas` だけを読む）は、`editor/projectZip.ts` の React を知らない関数にして、Node.js でテストする。
- パスの計算（名前の決まり、重ならない名前（`untitled-2.cas`）、木の行の並び、フォルダの名前の変更で中のパスを直す）は、`editor/projectPath.ts` と `editor/projectTree.ts` の React を知らない関数にして、Node.js でテストする（仮置き）。

エディタからの読み込み（基本設計 3.4 節）:

- アセンブルの結果（`Casl2x.build` の結果）は `EditorController` が持ち、`EditorView` で見せる（決定。2.3 節）。実行の画面のイメージのパネルは、`EditorContext` から `useEditor` で受け取り、ボタンを押せるかを決め、押したらイメージを `SimActions.open` に渡す（決定）。`SimController` と `EditorController` は互いを知らない。
- 渡すのは、名前（プロジェクトの名前に `.hex` を付けたもの。基本設計 3.4 節）とイメージの文字列だけ。`SimActions.open` をそのまま使い、`SimActions` は変えない（仮置き）。ラベルの表と行の表（[basic/casl2x.md](../basic/casl2x.md) 2 章、3 章）は、実行の画面での使い道を決めるまで渡さない。

ソースのパネル（基本設計 3.5 節）:

- 編集の部分は CodeMirror 6 で作る。使うのは `@codemirror/state`、`@codemirror/view`、`@codemirror/language`、`@codemirror/commands`。`@codemirror/lint` は使わない。見た目がデザインと違い、エラーの持ち方は基本設計 3.4 節で決めているため。
- CodeMirror の `EditorView` は、`SourceEditor` が最初の描画のあとに 1 つ作り、アンマウントで壊す。書き換えるたびに `EditorActions.setSource` に渡す。ソースの持ち主は `EditorController` のまま（上記）。
- `SourceEditor` は、ファイルのパスごとに CodeMirror の `EditorState` を `Map` に持ち、選び直したら `EditorView.setState` で入れ替える（元に戻すの履歴とカーソルの位置を残すため。基本設計 3.3 節）。初めて選んだファイルは、その中身で `EditorState` を作る。
- プロジェクトの「新規」「開く」でファイルが外から変わったら（`EditorView.getSource(path)` が持っている `EditorState` の中身と違ったら）、そのファイルの `EditorState` を作り直す（履歴を消し、カーソルを先頭に置く）。消したファイルの `EditorState` は捨てる。名前を変えたファイルは、新しいパスへ移す（仮置き）。`EditorController` は名前の変更を知らせないので、なくなったパスと新しく現れたパス（`EditorState` を持っていないもの）を中身で突き合わせ、中身が同じものが 1 組だけなら移す。2 組以上あれば（空のファイルがいくつもあるなど）移さずに捨てる（仮置き。`editor/editorStates.ts` の React を知らない関数にして、Node.js でテストする）。
- 問題の一覧とラベルの表で行と桁へ移る操作は、`SourceEditor` が「ファイルと行と桁へ移る」関数（`goTo(path, line, column)`）を ref で出し、エディタの画面の中身（`EditorScreen`）が問題の一覧とラベルの表に渡す。カーソルの位置は画面だけの状態なので、`EditorController` は通さない。ほかのファイルへ移るときは、`EditorActions.select(path)` で選び直し、`SourceEditor` が次に `EditorState` を入れ替えたときに、その行と桁へ移る（仮置き）。
- ラベルの表の「行」と定義の行へ移る動きのため、`Casl2x.build` の `labels` に、定義したファイルと行（`file`、`line`）を足す（basic/casl2x.md 2 章）。Web の側でソースから探し直さない。
- 部品とファイル（2.2 節。名前は作りながら変えてよい）:
  - `components/editor/`: `SourcePanel`（パネル。`useEditor` でつなぐ）、`SourceEditor`（CodeMirror を包む）、`AssembleBadge`（結果の印）、`ProblemList`、`SourceStatusBar`。story の title は `Editor/…`。
  - `editor/`: CASL II/X の色分け（`StreamLanguage` の定義）と、エラーの位置の計算（符号位置から UTF-16 への直し、項の終わり、番地の列の表）。計算の部分は React と CodeMirror を知らない関数にして、Node.js でテストする。

ラベルの表とイメージのパネル（基本設計 3.6 節、3.7 節）:

- イメージのダウンロードは `EditorActions.downloadImage()` にする。`EditorController` が、コンストラクタで受け取ったダウンロードの関数（上記）で落とす。押せないとき（`image` が `null`、アセンブルし直す前）に呼ばれたら何もしない。保存していない変更があるかは変えない（ソースは保存していないため）。
- 部品とファイル（名前は作りながら変えてよい）:
  - `components/editor/`: `LabelPanel`（ラベルの表のパネル。`useEditor` でつなぐ）、`LabelTable`（表）、`AssembledImagePanel`（イメージのパネル。`useEditor` でつなぐ）、`AssembledImage`（イメージの行）。
  - `components/icon/`: `DownloadIcon`（下向きの矢印）。
  - `editor/`: ラベルの表の行（番地の 16 進、補足）を作る関数。React を知らない関数にして、Node.js でテストする。
- 「行と桁へ移る」関数は、`EditorScreen` が `SourcePanel` と `LabelPanel` に同じ ref を渡して分け合う（上記）。

プロジェクトの欄、ファイルのツリー、リンクの順（基本設計 3.2 節、3.10 節、3.11 節。部品の名前は作りながら変えてよい）:

- `components/header/`: `ProjectField`（プロジェクトの欄。`SourceFileField` を置き換える。形は同じで、「開く」の `accept` と読み上げの名前が違う）。`Header` が `useEditor` でつなぐ。
- `components/editor/`: `FileTreePanel`（パネル。`useEditor` でつなぎ、開閉と名前を変えている行を `useState` に持つ）、`FileTreeRow`（フォルダとファイルの行、名前の変更の入力欄）、`LinkOrderPanel`（パネル。`useEditor` でつなぐ）、`LinkOrderRow`、`UnlinkedFileRow`。story の title は `Editor/…`。
- `components/icon/`: `ChevronIcon`、`FolderIcon`、`NewFolderIcon`、`AddFileIcon`、`RenameIcon`、`DeleteIcon`、`MoveUpIcon`、`MoveDownIcon`、`UnlinkIcon`、`LinkIcon`（2.2 節の決まりどおり、画面での意味で名前を付ける）。
- `editor/`: 木の行（段、開閉、エラーの数、リンクしない印）、リンクの順の行（先頭の番地）、ラベルの表のプログラムごとのまとまりを作る関数。React を知らない関数にして、Node.js でテストする。
- `EditorScreen` は、左の列（`FileTreePanel`、`LinkOrderPanel`）、`SourcePanel`、右の列（`LabelPanel`、`AssembledImagePanel`）を並べる（基本設計 3.8 節）。

### 4.3 クラスの書き方

- Tailwind CSS 4（`@tailwindcss/vite`）のクラスで書く。CSS Modules は使わない。
- クラスは tailwind-merge の `twMerge` で組み立てる。読みやすくするため、次の意味ごとに 1 つの文字列に分けて 1 行に書き、行の上にコメントで意味を書く。並びもこの順にする。
  - レイアウト（`flex`、`items-center`、`gap-1.5`、`grow` など）
  - 大きさ（`h-11`、`px-4` など）
  - 文字（書体、大きさ、太さ）
  - 見た目（角の丸み、枠、地の色、文字の色、カーソル）
  - 各状態（ホバー、押したとき、使えないとき、フォーカス）。状態ごとに 1 行にする
- ただし、まとまり（1 つの要素のクラス全体や、条件で分かれた先の 1 つ）が 1 行（160 文字まで）に収まるなら、行を分けず、意味のコメントも書かない。コメントが多いと、かえって見通しが悪くなるため。条件のない 1 行のクラスは、`twMerge` を通さず `className="…"` と書く。
- 条件で変わるクラス（選んでいるかどうかなど）は `cond && "…"` や三項演算子で渡し、テンプレート文字列でつながない。分かれた先も、1 行に収まらなければ上の意味ごとに行を分ける。同じ性質のクラスがぶつかったときは、`twMerge` の後ろの引数が勝つ。
- UI のライブラリは使わない。デザインの部品が少ないため。tailwind-merge はクラスを組み立てる道具で、部品は持たないので、これに当たらない。
- CSS の入口は `styles/index.css`（Tailwind の読み込み、書体の上書き、body の地の色）。`main.tsx` と `.storybook/preview.ts` から読む。

---

## 5. テストと Storybook（決定）

### 5.1 テスト

- `sim/`、`viewModel/`、`editor/` の層のテストは、Claude が書く。
- 道具は Vitest。Vite と設定を共有できる。Vitest は `web/package.json` に入れる。
- テストは `web/src/sim/test/`、`web/src/viewModel/test/`、`web/src/editor/test/` に `*.test.ts` として置く。
  - `sim/test/`: `SimController`、`RunLoop`、`TraceBuffer`、`traceLine`、`readMachine` など。`requestAnimationFrame` と `performance.now()` は差し替えて（`frames.ts`）、フレームを手で進める。コアは `sim/dist/` の本物の `Machine` を使う。コアの例外は、`Machine.prototype` の `step` と `run` を差し替えて起こす。
  - `viewModel/test/`: パネルごとの関数と、表示のための関数（`trace`、`traceRows`、`memoryMarks`、`address`、`instruction`、`display`）。パネルごとの関数には、story と同じ作り物の `SimView`（`stories/fakeSim.ts` の `fakeView`）を渡す。
  - `editor/test/`: `EditorController` など。
- 入口はルートの `npm test`（`task test`）にまとめる。`task test` は、Haxe のテスト（utest）と `web:test` を並べて呼ぶ。`web:test` は、先にコアのビルド（`task build`）を走らせる。テストが `sim/dist/` の出力を import するため。
- CI は `npm test` を呼ぶ。その前に、`web/` の依存も入れる（`npm ci --prefix web`）。

### 5.2 Storybook

- パネルを、ほかのパネルや実行の制御から切り離して見るために使う。Storybook 10 の `@storybook/react-vite` で、Vite の設定（`vite.config.ts`）をそのまま使う。
- story は `*.stories.tsx` として、描くコンポーネントの横に置く。story は Claude が書く（CLAUDE.md の役割の分担）。見せる状態は、この文書と画面のデザイン（基本設計 1.1 節）から決める。
- 書体と色は、`.storybook/preview-head.html`（Google Fonts）と `.storybook/preview.ts`（`index.css`）で、`index.html` と同じにする。
- 使用状況の送信（telemetry）は切る（`.storybook/main.ts` の `core.disableTelemetry`）。
- `@storybook/addon-docs` の autodocs を、すべての story ファイルで有効にする（`.storybook/preview.ts` の `tags: ["autodocs"]`）。story ファイルごとに、その story を全部並べた Docs のページができ、状態を見比べられる。
- パネルは `SimView` と `SimActions`（2.1 節）を通して使うので、story では、決まった状態を返す `SimView` と、作り物の `SimActions` を渡して描く。コアを動かさずに、ブレークポイント、電源オフ、異常停止などの状態を並べて見られる。エディタの画面の部品も、作り物の `EditorView` と `EditorActions`（`fakeEditor.ts`）で描く。
- `npx task web:storybook` で開発サーバー（ポート 6006）を起動する。静的な出力（`web/storybook-static/`）はコミットしない。
