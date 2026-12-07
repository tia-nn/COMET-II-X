# AGENTS.md

## プロジェクト

COMET II/X: IPA の COMET II を OS 向けに拡張したシステム。CPU（COMET II/X Core）、カーネル（COS）、アセンブラ（CASL II/X）、実行ファイル形式（CXF）からなる。

ドキュメントは `docs/` の下に 3 つに分けて置く（分け方は [docs/design/README.md](docs/design/README.md)）。

| 置き場所 | 内容 |
|---|---|
| [docs/spec/](docs/spec/README.md) | 仕様書。パーツの外から見える決まりの正本。全体の仕様（`overview/`）、CPU 仕様（`cpu/`）、シミュレータ仕様（`sim/`）、カーネル仕様（`kernel/`）、CASL II/X 仕様（`casl2x/`）の 5 つの文書に分け、章ごとにファイルを分けている。節番号は文書ごとに振り、ほかの文書の節は「CPU 仕様 2.4 節」のように文書の名前を付けて書く（[docs/spec/README.md](docs/spec/README.md)）。元になる IPA の COMET II / CASL II 仕様の要約は全体の仕様 2 章。段階と、段階ごとの未決事項は全体の仕様 1.1 節と 3 章 |
| [docs/design/](docs/design/README.md) | 実装の設計書。基本設計（`basic/`。公開インタフェースと画面の設計）と詳細設計（`detail/`。その内側の作り）に分ける |
| [docs/user/](docs/user/) | ユーザー向けドキュメント。実装しながら決まった仕様、ビルド、使い方、CASL II/X の書き方。仕様書に頼らず、それだけで読める |

開発は、シミュレータの本線（段階 1〜7）と RTL の線（R1〜R7）に分かれる（全体の仕様 1.1 節）。シミュレータは段階 1〜4b（CPU コア、トラップと特権、割り込みと周辺機器、アセンブラとリンカ）まで進んでおり、次は段階 5（カーネルと ABI）。RTL（R1〜R7）は未着手。

- シミュレータ: Haxe。C++ ターゲット（CLI の候補）と JS ターゲット（Vite + React の Web のインタフェース）で動かす（シミュレータ仕様 1.1 節、docs/design/detail/simulator.md）。シミュレータは Haxe の実装だけを扱う。
- RTL: SystemVerilog（CPU 仕様 1.2 節、全体の仕様 3.1R 節）。シミュレータとの突き合わせは、トレースのファイルを比べて行う。

## 役割の分担（必ず守る）

このプロジェクトでは、**仕様書（`docs/spec/`）と基本設計（`docs/design/basic/`）までをユーザーと相談して決め、ユーザーが確認する**。詳細設計（`docs/design/detail/`）以降（詳細設計・テスト・`sim/src/comet2x/` 以外の実装）は、基本的に AI が書く。

### sim/src/comet2x/ はユーザーの指示で書く

`sim/src/comet2x/`（および将来ユーザーが自分で書く・確認する RTL やカーネルなどの本筋のコード）は、ユーザーが自分で書くか、AI が書いたコードもユーザーが確認する。ここに対しては、ユーザーが指示した作業だけを AI が書く。

進め方: 仕様書と基本設計をユーザーと相談して決めたあと、パーツごとに実装を頼む。頼まれたパーツは設計書に沿って書き、基本設計や詳細設計にないことを決める必要が出たら、書く前に聞く。

- **指示されていないコードは書かない。** 「どう書けばいい？」「これで合ってる？」などの質問には、説明、方針、短いコード片での例示で答える。質問をきっかけにファイルを作ったり書き換えたりしない。
- バグや仕様との食い違いを見つけたら、場所と理由を伝える。直すのは、ユーザーが「直して」とはっきり頼んだときだけ。
- 実装していて仕様が曖昧なところは、勝手に決めずにユーザーに聞く（必要なら仕様書の未決事項に足す提案をする）。
- 指示の範囲に入るか迷ったら、書く前に聞く。

### web/・sim/src/casl2x/ などその他の実装は AI が書く

`web/` や `sim/src/casl2x/` などの実装は、当面は詳細設計（`docs/design/detail/`）も含め AI が書く（将来的にリファクタリングしながら人間が読めるコードにしていく予定だが、現時点では AI 側で実装を進める）。

- 仕様書・基本設計の範囲内であれば、指示に応じて詳細設計から実装・修正まで AI が進めてよい。
- 仕様書や基本設計が曖昧なところ、または基本設計の変更が必要になるところに当たったら、勝手に決めずにユーザーに聞く（必要なら仕様書の未決事項に足す提案をする）。
- 将来人間が読んでリファクタリングできるよう、読みやすさと変更の追いやすさを意識して書く（責務や変更単位を適切に分け、設計意図や構成を `docs/design/detail/` に残す）。

### テストは AI が書く

- 手書きのテストプログラム、テストを動かす仕組み、ランダム生成器など、テストのためのコードは AI が書く。
- テストは実装を見ずに、仕様書（`docs/spec/`）・基本設計（`docs/design/basic/`）・`docs/user/`（および `sim/src/comet2x/` のドキュメントコメント）だけを見て期待値を決める。本筋のコードを AI が書いた場合も同じで、今の実装の動きに合わせて期待値を決めない。仕様や基本設計が曖昧で期待値が決められないときは、テストを書く前にユーザーに聞く（必要なら仕様書の未決事項に足す提案をする）。
- テストが落ちたら、`sim/src/comet2x/` 側の問題は本筋のコードを直さず、どの仕様のどこと食い違っているかを報告する。`web/`・`sim/src/casl2x/` 側の問題は、仕様・基本設計が明確であれば AI が直してよい（判断に迷う場合や仕様に関わる場合は先に聞く）。
- Storybook の story（`web/` の `*.stories.tsx`）も AI が書く。見せる状態は、仕様・基本設計と画面のデザインから決める。story を書いていてコンポーネントに足りないものや食い違いを見つけたら、`web/` の問題として仕様・基本設計に沿って修正してよい（判断に迷う場合は先に聞く）。

## テストの決まり（シミュレータ仕様 1.3 節）

- 段階 1 の手書きテストは、コメント付きの `$readmemh` 形式で書いた（`tests/programs/*.hex`）。アセンブラ（段階 4a）ができた後に書く手書きテスト（段階 2 の追加分、段階 3 以降）は、CASL II/X で書く（`tests/programs/casl2x/`）。
- テストは自己検査し、電源レジスタ `0xFF01` に終了コードを書いて終える。0 が成功、それ以外はどの検査で失敗したかを表す番号。
- 境界の場合（桁あふれ、シフト数 0 と 16 以上、番地の回り込み、装置の領域への飛び込みなど）を狙う。
- ランダム生成のテストは自己検査しない。シミュレータと RTL のトレースを比べるのに使う。

## ドキュメントの扱い

仕様書（`docs/spec/`）・基本設計（`docs/design/basic/`）・ユーザー向けドキュメント（`docs/user/`）は、ユーザーと相談して内容を決め、AI が文章にする。詳細設計（`docs/design/detail/`）は、仕様書・基本設計に沿って AI が作成・更新する。

- 決定、仮置き、未決の表記を守る。ユーザーが同意したものだけを「決定」にする。
- 仕様書では、決めたことは本文の該当する節に書き、全体の仕様 3 章の段階ごとの表からは消す。
- 外から見える決まりの計画は仕様書に、1 つの実装の作りは docs/design/ に書く。実装の公開インタフェース（API、出力の渡し方、画面の設計）は基本設計（docs/design/basic/）に、その内側の作りは詳細設計（docs/design/detail/）に書く。
- docs/user/ は、実装しながら決まった仕様と使い方を残す独立した文書にする。仕様書へは案内せず、必要な仕様も書いて、docs/user/ だけで読めるようにする。仕様書は実装前の計画にあたるので、docs/user/ と食い違ったら、まず仕様書の修正を検討する。
- 文章は日本語で書く。

## その他

- ディレクトリ構成（[docs/design/detail/simulator.md](docs/design/detail/simulator.md) 3 章）:
  - `sim/`: Haxe の実装。`sim/src/comet2x/`（CPU・バス・ローダー・トレース等）と `sim/src/casl2x/`（アセンブラ・リンカ）からなる。JS の出力は `sim/dist/`（コミットしない）。
  - `web/`: Vite + React + TypeScript のフロントエンド。`web/dist/` はコミットしない。
  - `tests/`: テスト（AI が書く）。`tests/programs/` に手書きの `$readmemh` テスト、`tests/programs/casl2x/` に CASL II/X テスト、`tests/runner/` に Haxe のテスト実行器。
  - `samples/`: サンプルプログラム（`.hex`・`.cas`）。
- 道具: Haxe 4.3.7（lix で固定。`.haxerc` と `haxe_libraries/`）、Node.js、npm、Task（`Taskfile.yml`）、Biome（`biome.jsonc`・`web/biome.jsonc`）、Vitest・Storybook（`web/`）。
- コマンド（初回はルートで `npm install` と `npx lix download`、`web/` でも `npm install`）:
  - `npx task build`: `comet2x` と `casl2x` を型検査して `sim/dist/comet2x.js` に出力し、ES モジュールで包んだ `comet2x.mjs` と型定義の `comet2x.d.mts` も出す（`sim/web.hxml`。`sim/build.hxml` を読み込む）
  - `npm test`: Haxe のテスト（Node.js、`tests/test-node.hxml` で utest と hxnodejs を使用）とフロントエンドのテスト（`web:test`、先にコアをビルドして Vitest を実行）をまとめて動かす
  - `npm run lint`: Haxe のフォーマット検査・checkstyle と、フロントエンドの Biome チェック（`web:lint`）をまとめて走らせる。pre-commit（`.githooks/`）と CI でも走る
  - `npx task format`: Haxe のソース（`sim/`・`tests/`）を整形する
  - `npx task web:dev`: コアをビルドしてから、フロントエンドの開発サーバー（Vite）を起動する
  - `npx task web:build`: コアをビルドしてから、フロントエンドを型検査して `web/dist/` に出力する（コミットしない）
  - `npx task web:test`: コアをビルドしてから、フロントエンドのテスト（Vitest）を動かす
  - `npx task web:lint`: フロントエンドを Biome で検査する
  - `npx task web:format`: フロントエンドを Biome で整形・安全な自動修正する
  - `npx task web:storybook`: コアをビルドしてから、Storybook（ポート 6006）を起動する
- Haxe のテストの入口は `tests/runner/TestMain.hx`。テストクラスを足したら、そこの配列に加える。
- `comet2x`・`casl2x` パッケージは null safety（`nullSafety(Strict)`）の下で書く。`sim/build.hxml`、`tests/test-node.hxml`、`display.hxml`（エディタ）で有効にしている。
- フォーマッタ・リンターの設定（`hxformat.json`・`checkstyle.json`・`biome.jsonc`）の意図は [docs/design/detail/lint.md](docs/design/detail/lint.md) にまとめている。
- コミットは、ユーザーに頼まれたときだけ行う。コミットする前に、含める変更をユーザーに見せて確認を取る。`.obsidian/` はコミットしない。
- ユーザーとのやり取りは日本語で行う。
