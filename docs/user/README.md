# ユーザー向けドキュメント

COMET II/X を使う人に向けた説明を置く場所。仕様と実装の内部については [docs/spec/](../spec/) と [docs/design/](../design/) を参照（分け方は [docs/design/README.md](../design/README.md)）。

## ファイル（予定）

| ファイル | 内容 | 書く時期 |
|---|---|---|
| `getting-started.md` | ビルドの方法と、シミュレータでプログラムを動かすまで | 段階 1 |
| `simulator.md` | シミュレータのコマンドとオプション、トレースの読み方、Web のインタフェース | 段階 1〜3 |
| `casl2x.md` | CASL II-X の書き方。CASL II との違い、追加命令、リンク | 段階 4 |
| `programming.md` | COS の上でユーザープログラムを書くための説明。システムコール、`IN` / `OUT` | 段階 5 |

## 書き方

- 日本語で書く。
- 内容はユーザーと相談して決め、Claude が文章にする。
- 仕様の説明を書き写さず、必要なところは spec.md の節へ案内する。
