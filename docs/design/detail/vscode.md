# VS Code 拡張機能の詳細設計

CASL II/X 用 VS Code 拡張機能（`vscode/`）の内部の作り、ビルド、パッケージング、テストをまとめる。使う人から見える仕様と振る舞いは[基本設計](../basic/vscode.md)に、アセンブラ・リンカの API は [basic/casl2x.md](../basic/casl2x.md) に書く。

- 表記は仕様書と同じ（決定、仮置き、未決）。章や節の見出しに付けたものは、その中の項目に別の表記がない限り、すべてに掛かる。

| 章 | 内容 |
|---|---|
| 1 | 全体方針とディレクトリ構成 |
| 2 | 層の分け方と依存方向 |
| 3 | `project.json` の探索とファイル解決 |
| 4 | 診断と解析スナップショットの管理 |
| 5 | ビルド・パッケージング・テスト・リント |

---

## 1. 全体方針とディレクトリ構成

### 1.1 実装方針（決定）

- 言語は TypeScript とし、静的定義（`language-configuration.json`、TextMate 文法、スニペット）と拡張機能本体（`src/extension.ts`）で構成する。
- アセンブルとリンクの判定には、`sim/dist/comet2x.mjs` が公開する `Casl2x` API を直接インポートして利用する。
- VS Code API（`vscode` モジュール）に依存しない純粋な解析層・言語機能層と、VS Code API に接続する薄いアダプタ層に分離し、コア機能全体を Node.js（Vitest）でテスト可能にする。

### 1.2 ディレクトリ構成（決定）

```text
vscode/
  package.json                    拡張機能マニフェスト（言語・文法・スニペット・設定・スクリプト）
  tsconfig.json                   TypeScript 型検査設定（strict、`@core/*` と `#/*` のパス解決）
  vitest.config.mts               Vitest 設定（`@core`・`#` のエイリアス）
  esbuild.mjs                     esbuild バンドルスクリプト（dist/extension.js 生成）
  biome.jsonc                     Biome 設定（ルートの biome.jsonc を継承）
  Taskfile.yml                    Task タスク（build / test / lint / format / package）
  .vscodeignore                   vsce パッケージ除外指定
  language-configuration.json     コメント・wordPattern・自動閉じ括弧の抑止
  syntaxes/
    casl2x.tmLanguage.json        TextMate 文法（source.casl2x）
  snippets/
    casl2x.json                   コードスニペット（start / kstart / macro）
  src/
    extension.ts                  activate / deactivate エントリーポイント
    core/
      index.ts                    @core/comet2x.mjs の Casl2x と関連型の再エクスポート
    data/
      reference.ts                命令・アセンブラ命令・標準マクロ・レジスタ・制御レジスタ定義表
    analysis/
      lineParser.ts               1 行の字句解析・文字定数／暗黙注釈境界・UTF-16 位置変換
      documentModel.ts            START〜END / MACRO〜END 構造・ラベル定義／参照の抽出
      projectConfig.ts            project.json の構文・スキーマ・link 相対パスと実在性検証
      diagnostics.ts              Casl2xError → DiagnosticItem 変換（[リンク] 接頭辞・列範囲算出）
      workspaceIndex.ts           単一／プロジェクトのスナップショット構築・ラベル／マクロ解決
    features/
      types.ts                    VS Code 非依存の位置・範囲・結果型
      hover.ts                    ホバー表示（命令・特権・レジスタ・ラベル・マクロ・数値換算）
      completion.ts               文脈別入力補完（ブロック種別・オペランド位置・ローカル優先・& 仮引数）
      navigation.ts               定義へ移動・参照の検索・アウトライン・折りたたみ範囲
    vscode/
      projectResolver.ts          上位ディレクトリの project.json 探索・未保存バッファ優先読み取り
      diagnosticService.ts        DiagnosticCollection とキャッシュ管理・デバウンス／イベント発火
      providers.ts                各種 VS Code Language Provider のアダプタ登録
  test/                           Vitest 単体テスト・結合テスト
  dist/                           esbuild 出力（extension.js、コミットしない）
```

---

## 2. 層の分け方と依存方向（決定）

依存は上から下への一方向のみとする。`core/`、`data/`、`analysis/`、`features/` は `vscode` モジュールをインポートしない。

```text
extension.ts  ──▶  vscode/（VS Code アダプタ層）
                       │
                       ├──▶  features/（ホバー・補完・定義移動・参照検索・アウトライン・折りたたみ）
                       │         │
                       └──▶  analysis/（行解析・構文モデル・project.json 検証・診断・インデックス）
                                 │
                                 ├──▶  data/（命令・レジスタ定義表）
                                 └──▶  core/（Casl2x 再エクスポート）
```

- `analysis/lineParser.ts` の `columnToOffset` と `termEnd` は、`web/src/editor/sourceMarks.ts` と同一の規則（Unicode 符号位置 1 始まり → UTF-16 符号単位 0 始まり、引用符 `'` 内エスケープ `''` の考慮）で実装している。
- `features/` の各関数は `AnalysisSnapshot` とエディタ非依存の `Position` を受け取り、プレーンな結果オブジェクト（`HoverResult`, `CompletionCandidate[]`, `Location`, `DocumentSymbolNode[]`, `FoldingSpan[]`）を返す。

---

## 3. `project.json` の探索とファイル解決（仮置き）

### 3.1 探索の上限

開いた `.cas` ファイル（`file` スキーム）のディレクトリから親方向へ `casl2x.project.configFile`（既定 `"project.json"`）を探索する規則（基本設計 2.2 節）は次のとおり。

- **ワークスペースフォルダ内のファイル**: そのファイルが属する `WorkspaceFolder` のルートディレクトリまで遡って探索し、最初に見つかった設定ファイルを採用する。
- **ワークスペース外のファイル**: ファイルと同じディレクトリおよび親 1 階層までを探索する。
- **`file` スキーム以外のドキュメント（無題ファイル等）**: 単一ファイルモードとして扱う。

### 3.2 バッファ優先読み取り

- `link` に記載されたファイルや設定ファイル自体が VS Code 上で開かれている場合は、ディスク上の古い内容ではなく `vscode.workspace.textDocuments` の編集バッファを優先して取得する。
- 開かれていないファイルは UTF-8 としてディスクから読み込む。

---

## 4. 診断と解析スナップショットの管理（仮置き）

`DiagnosticService`（`src/vscode/diagnosticService.ts`）が `vscode.DiagnosticCollection`（識別子 `"casl2x"`）と解析キャッシュを一元管理する。

- **プロジェクトモード**:
  - `project.json` 単位でスナップショットをキャッシュし、`link` 対象ファイル（未開ファイル含む）を `Casl2x.build` で一括解析する。
  - プロジェクト配下で開かれているが `link` に含まれない `.cas` ファイルは、個別に `Casl2x.assemble` で検査する。
  - `project.json` の構成変更やエラー解消時に古い診断が残らないよう、前回の管理対象 URI 集合との差分で `collection.delete` を行う。
- **単一ファイルモード**:
  - ファイル単位で `Casl2x.assemble` を実行し、ドキュメントを閉じたときに診断とキャッシュを削除する。
- **鮮度の保証**:
  - 編集イベントは `casl2x.diagnostics.debounceMs`（既定 300ms）でデバウンスして診断を更新する。保存・オープン時は即時更新する。
  - ホバー・補完・ナビゲーション等の言語プロバイダから `getSnapshotContext(doc)` が呼ばれた際は、デバウンス待ち中であっても最新ドキュメント内容を反映したスナップショットを返す。

---

## 5. ビルド・パッケージング・テスト・リント（決定）

### 5.1 ビルドとバンドル

- `esbuild.mjs` により `src/extension.ts` を CommonJS 形式（`dist/extension.js`、`platform: "node"`、`target: "node20"`）へバンドルする。
- `vscode` のみを `external` とし、`sim/dist/comet2x.mjs` はバンドル内にインライン化する。そのためパッケージ（`.vsix`）単体でリポジトリ外に配布しても追加のランタイムファイル配置を要しない。
- `vscode/Taskfile.yml` の `build`・`test`・`package` タスクはルートの `:build`（`sim:build`）に依存し、常に最新の `sim/dist/comet2x.mjs` を取り込む。

### 5.2 テストと検証

- `vscode/test/` に Vitest による単体テスト（字句解析・構文モデル・`project.json` 検証・診断変換・ホバー・補完・ナビゲーション・静的定義検証）および `Casl2x` と実サンプル（`samples/`）を用いた結合テストを置く。
- ルートの `npm test`（`task test`）および `npm run lint`（`task lint`）に `vscode:test` と `vscode:lint` を組み込み、CI でも型検査・ビルド・テスト・Biome チェックを実行する。

### 5.3 ローカル向け `.vsix` パッケージング

- `npx task vscode:package`（内部で `npm run build && vsce package --no-dependencies`）で `vscode/casl2x-<version>.vsix` を生成する。生成物は `.gitignore` で除外する。
