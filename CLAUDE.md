# CLAUDE.md

## プロジェクト

COMET II/X: IPA の COMET II を OS 向けに拡張したシステム。CPU（COMET II/X Core）、カーネル（COS）、アセンブラ（CASL II-X）、実行ファイル形式（COF）からなる。

ドキュメントは `docs/` の下に 3 つに分けて置く（分け方は [docs/design/README.md](docs/design/README.md)）。

| 置き場所 | 内容 |
|---|---|
| [docs/spec/spec.md](docs/spec/spec.md) | 仕様書（以下 spec.md）。パーツの外から見える決まりの正本。段階と、段階ごとの未決事項は 1.1 節と 7 章 |
| [docs/spec/ipa-casl2.md](docs/spec/ipa-casl2.md) | 元になる IPA の COMET II / CASL II 仕様の要約 |
| [docs/design/](docs/design/) | 実装の設計書。各パーツの内部の作り |
| [docs/user/](docs/user/) | ユーザー向けドキュメント。実装しながら決まった仕様、ビルド、使い方、CASL II-X の書き方。spec.md に頼らず、それだけで読める |

開発は、シミュレータの本線（段階 1〜7）と RTL の線（R1〜R7）に分かれる（spec.md 1.1 節）。今は段階 1（COMET II/X Core の CPU コア、シミュレータ）。

- シミュレータ: Haxe。C++ ターゲット（CLI の候補）と JS ターゲット（Vite + React の Web のインタフェース）で動かす（spec.md 1.5 節、docs/design/simulator.md）。シミュレータは Haxe の実装だけを扱う。
- RTL: SystemVerilog（spec.md 1.4 節、7.1R 節）。シミュレータとの突き合わせは、トレースのファイルを比べて行う。

## 役割の分担（必ず守る）

### 本筋のソースコードはユーザーが書く

シミュレータ、RTL、アセンブラ、カーネルなど、テストとドキュメント以外のソースコードはユーザーが書く。

- **質問されても、実装に進まない。** 「どう書けばいい？」「これで合ってる？」などの質問には、説明、方針、短いコード片での例示で答える。本筋のファイルを作ったり書き換えたりしない。
- 本筋のコードにバグや仕様との食い違いを見つけたら、場所と理由を伝える。直すのは、ユーザーが「直して」とはっきり頼んだときだけ。
- 迷ったら（テストの道具か本筋か分からないなど）、書く前に聞く。

### テストは Claude が書く

- 手書きのテストプログラム、テストを動かす仕組み、ランダム生成器など、テストのためのコードは Claude が書く。
- テストは spec.md を基準にする。本筋のコードの今の動きに合わせて期待値を決めない。仕様が曖昧で期待値が決められないときは、テストを書く前にユーザーに聞く（必要なら spec.md の未決事項に足す提案をする）。
- テストが落ちたら、本筋のコードは直さず、どの仕様のどこと食い違っているかを報告する。

## テストの決まり（spec.md 1.5 節）

- 段階 1〜3 の手書きテストは、コメント付きの `$readmemh` 形式で書く。
- テストは自己検査し、電源レジスタ `0xFF01` に終了コードを書いて終える。0 が成功、それ以外はどの検査で失敗したかを表す番号。
- 境界の場合（桁あふれ、シフト数 0 と 16 以上、番地の回り込み、装置の領域への飛び込みなど）を狙う。
- ランダム生成のテストは自己検査しない。シミュレータと RTL のトレースを比べるのに使う。

## ドキュメントの扱い

仕様書、設計書、ユーザー向けドキュメントは、ユーザーと相談して内容を決め、Claude が文章にする。

- 決定、仮置き、未決の表記を守る。ユーザーが同意したものだけを「決定」にする。
- spec.md では、決めたことは本文の該当する節に書き、7 章の段階ごとの表からは消す。
- 外から見える決まりの計画は spec.md に、1 つの実装の内部の作りは docs/design/ に書く。
- docs/user/ は、実装しながら決まった仕様と使い方を残す独立した文書にする。spec.md へは案内せず、必要な仕様も書いて、docs/user/ だけで読めるようにする。spec.md は実装前の計画にあたるので、docs/user/ と食い違ったら、まず spec.md の修正を検討する。
- 文章は日本語で書く。

## その他

- ディレクトリ構成（docs/design/simulator.md 4 章）:
  - `sim/`: Haxe のコア（ユーザーが書く）。JS の出力は `sim/dist/`（コミットしない）。
  - `web/`: Vite + React のフロントエンド（ユーザーが書く）。
  - `tests/`: テスト（Claude が書く）。`tests/programs/` に手書きのテストプログラム、`tests/runner/` に Haxe のテストの実行器。
- 道具: Haxe 4.3.7（lix で固定。`.haxerc` と `haxe_libraries/`）、Node.js、npm、Task（`Taskfile.yml`）。構成は rawpdf から移した。
- コマンド（初回は `npm install` と `npx lix download`）:
  - `npx task build`: コアを型検査して `sim/dist/comet2x.js` に出力する（`sim/build.hxml`）
  - `npm test`: テストを Node.js で動かす（`tests/test-node.hxml`。utest と hxnodejs を使う）
  - `npm run lint`: フォーマットの検査と checkstyle。pre-commit（`.githooks/`）と CI でも走る
  - `npx task format`: Haxe のソースを整形する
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
- コミットは、ユーザーに頼まれたときだけ行う。`.obsidian/` はコミットしない。
- ユーザーとのやり取りは日本語で行う。
