# CLAUDE.md

## プロジェクト

COMET II/X: IPA の COMET II を OS 向けに拡張したシステム。CPU（COMET II/X Core）、カーネル（COS）、アセンブラ（CASL II/X）、実行ファイル形式（CXF）からなる。

ドキュメントは `docs/` の下に 3 つに分けて置く（分け方は [docs/design/README.md](docs/design/README.md)）。

| 置き場所 | 内容 |
|---|---|
| [docs/spec/](docs/spec/README.md) | 仕様書。パーツの外から見える決まりの正本。全体の仕様（`overview/`）、CPU 仕様（`cpu/`）、シミュレータ仕様（`sim/`）、カーネル仕様（`kernel/`）、CASL II/X 仕様（`casl2x/`）の 5 つの文書に分け、章ごとにファイルを分けている。節番号は文書ごとに振り、ほかの文書の節は「CPU 仕様 2.4 節」のように文書の名前を付けて書く（[docs/spec/README.md](docs/spec/README.md)）。元になる IPA の COMET II / CASL II 仕様の要約は全体の仕様 2 章。段階と、段階ごとの未決事項は全体の仕様 1.1 節と 3 章 |
| [docs/design/](docs/design/README.md) | 実装の設計書。基本設計（`basic/`。公開インタフェースと画面の設計）と詳細設計（`detail/`。その内側の作り）に分ける |
| [docs/user/](docs/user/) | ユーザー向けドキュメント。実装しながら決まった仕様、ビルド、使い方、CASL II/X の書き方。仕様書に頼らず、それだけで読める |

開発は、シミュレータの本線（段階 1〜7）と RTL の線（R1〜R7）に分かれる（全体の仕様 1.1 節）。今は段階 1（COMET II/X Core の CPU コア、シミュレータ）。

- シミュレータ: Haxe。C++ ターゲット（CLI の候補）と JS ターゲット（Vite + React の Web のインタフェース）で動かす（シミュレータ仕様 1.1 節、docs/design/detail/simulator.md）。シミュレータは Haxe の実装だけを扱う。
- RTL: SystemVerilog（CPU 仕様 1.2 節、全体の仕様 3.1R 節）。シミュレータとの突き合わせは、トレースのファイルを比べて行う。

## 役割の分担（必ず守る）

### 本筋のソースコードはユーザーの指示で書く

シミュレータ、RTL、アセンブラ、カーネルなど、テストとドキュメント以外のソースコードは、ユーザーが指示した作業だけを Claude が書く。誰がどこを書くかは決めておらず、ユーザーが自分で書く部分もある。

進め方: 先に設計（docs/design/）をユーザーと相談して起こし、そのあとユーザーがパーツごとに実装を頼む。頼まれたパーツは設計書に沿って書き、設計書にないことを決める必要が出たら、書く前に聞く。

- **指示されていない本筋のコードは書かない。** 「どう書けばいい？」「これで合ってる？」などの質問には、説明、方針、短いコード片での例示で答える。質問をきっかけに本筋のファイルを作ったり書き換えたりしない。
- 本筋のコードにバグや仕様との食い違いを見つけたら、場所と理由を伝える。直すのは、ユーザーが「直して」とはっきり頼んだときだけ。
- 実装していて仕様が曖昧なところは、勝手に決めずにユーザーに聞く（必要なら仕様書の未決事項に足す提案をする）。
- 指示の範囲に入るか迷ったら、書く前に聞く。

### テストは Claude が書く

- 手書きのテストプログラム、テストを動かす仕組み、ランダム生成器など、テストのためのコードは Claude が書く。
- テストは実装を見ずに、ドキュメント（docs/spec/、docs/design/、docs/user/）とドキュメントコメントだけを見て書く。本筋のコードを Claude が書いた場合も同じ。本筋のコードの今の動きに合わせて期待値を決めない。仕様が曖昧で期待値が決められないときは、テストを書く前にユーザーに聞く（必要なら仕様書の未決事項に足す提案をする）。
- テストが落ちたら、本筋のコードは直さず、どの仕様のどこと食い違っているかを報告する。
- Storybook の story（`web/` の `*.stories.tsx`）も Claude が書く。見せる状態は、ドキュメントと画面のデザインから決める。story を書いていてコンポーネントに足りないものや食い違いを見つけたら、本筋のコードは直さずに報告する。

## テストの決まり（シミュレータ仕様 1.3 節）

- 段階 1 の手書きテストは、コメント付きの `$readmemh` 形式で書いた（`tests/programs/*.hex`）。アセンブラ（段階 4a）ができた後に書く手書きテスト（段階 2 の追加分、段階 3 以降）は、CASL II/X で書く（`tests/programs/casl2x/`）。
- テストは自己検査し、電源レジスタ `0xFF01` に終了コードを書いて終える。0 が成功、それ以外はどの検査で失敗したかを表す番号。
- 境界の場合（桁あふれ、シフト数 0 と 16 以上、番地の回り込み、装置の領域への飛び込みなど）を狙う。
- ランダム生成のテストは自己検査しない。シミュレータと RTL のトレースを比べるのに使う。

## ドキュメントの扱い

仕様書、設計書、ユーザー向けドキュメントは、ユーザーと相談して内容を決め、Claude が文章にする。

- 決定、仮置き、未決の表記を守る。ユーザーが同意したものだけを「決定」にする。
- 仕様書では、決めたことは本文の該当する節に書き、全体の仕様 3 章の段階ごとの表からは消す。
- 外から見える決まりの計画は仕様書に、1 つの実装の作りは docs/design/ に書く。実装の公開インタフェース（API、出力の渡し方、画面の設計）は基本設計（docs/design/basic/）に、その内側の作りは詳細設計（docs/design/detail/）に書く。
- docs/user/ は、実装しながら決まった仕様と使い方を残す独立した文書にする。仕様書へは案内せず、必要な仕様も書いて、docs/user/ だけで読めるようにする。仕様書は実装前の計画にあたるので、docs/user/ と食い違ったら、まず仕様書の修正を検討する。
- 文章は日本語で書く。

## その他

- ディレクトリ構成（docs/design/detail/simulator.md 3 章）:
  - `sim/`: Haxe のコア。JS の出力は `sim/dist/`（コミットしない）。
  - `web/`: Vite + React のフロントエンド。
  - `tests/`: テスト（Claude が書く）。`tests/programs/` に手書きのテストプログラム、`tests/runner/` に Haxe のテストの実行器。
- 道具: Haxe 4.3.7（lix で固定。`.haxerc` と `haxe_libraries/`）、Node.js、npm、Task（`Taskfile.yml`）。構成は rawpdf から移した。
- コマンド（初回は `npm install` と `npx lix download`。フロントエンドを動かすなら `web/` でも `npm install`）:
  - `npx task build`: コアを型検査して `sim/dist/comet2x.js` に出力し、ES モジュールで包んだ `comet2x.mjs` と型定義の `comet2x.d.mts` も出す（`sim/web.hxml`。`sim/build.hxml` を読み込む）
  - `npm test`: テストを Node.js で動かす（`tests/test-node.hxml`。utest と hxnodejs を使う）
  - `npm run lint`: フォーマットの検査と checkstyle。pre-commit（`.githooks/`）と CI でも走る
  - `npx task format`: Haxe のソースを整形する
  - `npx task web:dev`: コアをビルドしてから、フロントエンドの開発サーバー（Vite）を起動する
  - `npx task web:build`: コアをビルドしてから、フロントエンドを型検査して `web/dist/` に出力する（コミットしない）
  - `npx task web:storybook`: コアをビルドしてから、Storybook（ポート 6006）を起動する
- テストの入口は `tests/runner/TestMain.hx`。テストクラスを足したら、そこの配列に加える。
- コア（`comet2x` パッケージ）は null safety（`nullSafety(Strict)`）の下で書く。`sim/build.hxml`、`tests/test-node.hxml`、`display.hxml`（エディタ）で有効にしている。

### フォーマッタ・リンターの設定の意図

`hxformat.json`・`checkstyle.json`（ルート）は JSON でコメントを書けないため、意図をここに書く。rawpdf と同じ設定。

- `hxformat.json` は空（haxe-formatter の既定どおり。タブインデント・1 行 160 文字）。ファイルを置くのは、親ディレクトリへの設定探索をここで止めるため。
- 整形（空白・空行・インデント・波括弧の位置・行の長さ）は formatter だけが決める。checkstyle の同種のチェックは、判定の食い違いを避けるため外している。
- checkstyle の既定の重大度は `ERROR`。`--exitcode` は ERROR の違反しか数えないので、有効にしたチェックはすべて CI を落とす。警告にとどめたいチェックだけ個別に `severity` を下げる。
- 外しているチェック: 型注釈を求めるもの（`Return`・`VarTypeHint`・`Type`）、ドキュメントコメントを求めるもの（`FieldDocComment`・`TypeDocComment`・`DocCommentStyle`）、誤検出の多いもの（`MagicNumber`・`CyclomaticComplexity`・`ReturnCount`・`TODOComment`・`AvoidTernaryOperator`・`MultipleStringLiterals`・`CodeSimilarity`・`CommentedOutCode`）。命令のデコードのような大きな `switch` や、ビット値の定数が普通に出てくるため。
- `Trace` は警告（`WARNING`）に下げている。実装中のデバッグ出力で CI を落とさないため。
- 命名: 普通のフィールドは camelCase と UPPER_CASE のどちらも許す（`GR`・`SP`・`PR` のようなレジスタ名を仕様どおりに書くため）。enum のコンストラクタは PascalCase。abstract のフィールドはどちらも許す。`static inline` の定数は UPPER_CASE、`static final` は UPPER_CASE と camelCase のどちらも許す。
- VS Code の haxe-checkstyle 拡張が同梱する checkstyle は、lix で固定した版より古いことがある。結果が食い違ったら `npm run lint` を正とする。
- コミットは、ユーザーに頼まれたときだけ行う。コミットする前に、含める変更をユーザーに見せて確認を取る。`.obsidian/` はコミットしない。
- ユーザーとのやり取りは日本語で行う。
0000