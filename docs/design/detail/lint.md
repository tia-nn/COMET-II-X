# フォーマッタ・リンターの設定の意図

`hxformat.json`・`checkstyle.json`・`biome.jsonc`（ルートおよび `web/biome.jsonc`）の設定意図をまとめる。

## Haxe（`hxformat.json`・`checkstyle.json`）

`hxformat.json` と `checkstyle.json` は JSON でコメントを書けないため、意図をここに残す。

- `hxformat.json` は空（haxe-formatter の既定どおり。タブインデント・1 行 160 文字）。ファイルを置くのは、親ディレクトリへの設定探索をここで止めるため。
- 整形（空白・空行・インデント・波括弧の位置・行の長さ）は formatter だけが決める。checkstyle の同種のチェックは、判定の食い違いを避けるため外している。
- checkstyle の既定の重大度は `ERROR`。`--exitcode` は ERROR の違反しか数えないので、有効にしたチェックはすべて CI を落とす。警告にとどめたいチェックだけ個別に `severity` を下げる。
- 外しているチェック: 型注釈を求めるもの（`Return`・`VarTypeHint`・`Type`）、ドキュメントコメントを求めるもの（`FieldDocComment`・`TypeDocComment`・`DocCommentStyle`）、誤検出の多いもの（`MagicNumber`・`CyclomaticComplexity`・`ReturnCount`・`TODOComment`・`AvoidTernaryOperator`・`MultipleStringLiterals`・`CodeSimilarity`・`CommentedOutCode`）。命令のデコードのような大きな `switch` や、ビット値の定数が普通に出てくるため。
- `Trace` は警告（`WARNING`）に下げている。実装中のデバッグ出力で CI を落とさないため。
- 命名: 普通のフィールドは camelCase と UPPER_CASE のどちらも許す（`GR`・`SP`・`PR` のようなレジスタ名を仕様どおりに書くため）。enum のコンストラクタは PascalCase。abstract のフィールドはどちらも許す。`static inline` の定数は UPPER_CASE、`static final` は UPPER_CASE と camelCase のどちらも許す。
- VS Code の haxe-checkstyle 拡張が同梱する checkstyle は、lix で固定した版より古いことがある。結果が食い違ったら `npm run lint` を正とする。

## フロントエンド・VS Code 拡張機能（`biome.jsonc`・`web/biome.jsonc`・`vscode/biome.jsonc`）

- ルートの `biome.jsonc` は、リポジトリのルートを開いた VS Code の Biome 拡張が設定を見つけられるよう配置している。対象を `web/**` と `vscode/**` に限定し（`.gitignore` 連携、スペース 2 インデント・1 行 160 文字）、ルートの JSON や Haxe 側の `.d.ts` には触れない。
- 細かいリントルール（`recommended`）、`organizeImports`、文字列のクォート設定は `web/biome.jsonc` と `vscode/biome.jsonc` に置く（`web/` 側は加えて Tailwind CSS の構文設定を持つ）。
