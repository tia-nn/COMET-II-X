# COMET II/X 仕様書（作成中）

COMET II を OS 学習向けに拡張したシステム COMET II/X（名前は全体の仕様 1.3 節）の仕様書。パーツの外から見える決まりを書く。1 つの実装の内部の作りは、設計書（[docs/design/](../design/)）に書く。

## 文書の一覧

仕様書は、次の 5 つの文書に分ける。文書ごとにディレクトリを分け、章ごとにファイルを分ける。

| 文書 | 置き場所 | 内容 |
|---|---|---|
| 全体の仕様 | [overview/](overview/) | 前提、IPA 仕様の要約、段階ごとに決めること、将来の展望 |
| CPU 仕様 | [cpu/](cpu/) | COMET II/X Core。トラップ、特権、仮想メモリ、周辺機器、命令 |
| シミュレータ仕様 | [sim/](sim/) | シミュレータの言語とターゲット、テストプログラム、トレース |
| カーネル仕様 | [kernel/](kernel/) | カーネル（COS）。前提、ハンドラ、保存フレームとプロセス切り替え、ユーザープログラムの起動と終了、システムコール |
| CASL II/X 仕様 | [casl2x/](casl2x/) | アセンブラ（CASL II/X）、リンカ、オブジェクトファイル形式（CXO）、実行ファイル形式（CXF） |

各文書の章:

| 文書 | 章 | ファイル | 内容 |
|---|---|---|---|
| 全体の仕様 | 1 | [overview/1-about.md](overview/1-about.md) | 前提。到達目標と段階の計画、IPA 仕様との互換、名前 |
| | 2 | [overview/2-ipa.md](overview/2-ipa.md) | IPA の COMET II / CASL II 仕様の要約。COMET II、CASL II、プログラムの実行（OS の役割）、参考資料、COMET II/X との関係 |
| | 3 | [overview/3-stages.md](overview/3-stages.md) | 段階ごとに決めること（仮置きの確認と未決事項） |
| | 4 | [overview/4-future.md](overview/4-future.md) | 将来の展望。段階の計画の外で、いずれ扱いたい概念 |
| CPU 仕様 | 1 | [cpu/1-about.md](cpu/1-about.md) | 前提。設計の手本、実装の前提 |
| | 2 | [cpu/2-trap.md](cpu/2-trap.md) | トラップ。FR の拡張、制御レジスタ、ベクタ番号、進入、`IRET`、割り込み、`SVC`、ダブルフォルト、追加命令 |
| | 3 | [cpu/3-privilege.md](cpu/3-privilege.md) | 特権。モード、特権命令、制御レジスタの読み書き、スタック上のデータの読み方、保護されないもの |
| | 4 | [cpu/4-virtual-memory.md](cpu/4-virtual-memory.md) | 仮想メモリ |
| | 5 | [cpu/5-devices.md](cpu/5-devices.md) | 周辺機器。メモリマップ、ディスプレイ、タイマー、割り込みの要求、停止、起動 |
| | 6 | [cpu/6-instructions.md](cpu/6-instructions.md) | 命令とレジスタの割り当て。オペコード、命令ワードの検査、シフト命令の定義 |
| シミュレータ仕様 | 1 | [sim/1-simulator.md](sim/1-simulator.md) | 言語とターゲット、ターゲットに依存しないための決まり、テストプログラム |
| | 2 | [sim/2-trace.md](sim/2-trace.md) | トレース。命令の行、停止の行、トラップの行 |
| カーネル仕様 | 1 | [kernel/1-about.md](kernel/1-about.md) | 前提。IPA 仕様との互換、IPA 仕様で決まっていないこと、変えないもの、書く範囲、入力を待つこと |
| | 2 | [kernel/2-process.md](kernel/2-process.md) | トラップの扱いとプロセス。ハンドラの例、プロセス切り替え、ユーザープログラムの起動と終了 |
| | 3 | [kernel/3-syscall.md](kernel/3-syscall.md) | システムコール。呼び出し規約、番号、`IN` / `OUT`、`EXIT` |
| CASL II/X 仕様 | 1 | [casl2x/1-assembler.md](casl2x/1-assembler.md) | アセンブラ。道具の分け方、CASL II との違い、字句、追加命令、`ORG`、リテラル、マクロ、ラベル、エラー |
| | 2 | [casl2x/2-linker.md](casl2x/2-linker.md) | リンカ。配置、連係、イメージの出力、エラー |
| | 3 | [casl2x/3-cxo.md](casl2x/3-cxo.md) | オブジェクトファイル（CXO）。名前と書き方、中身、文の記録、並び、リンカの読み込み |
| | 4 | [casl2x/4-cxf.md](casl2x/4-cxf.md) | CXF（未着手） |

## 参照の書き方

節番号は、文書ごとに 1 章から振る。

- 同じ文書の中は「2.4 節」「3 章」と書く。
- ほかの文書の節は、文書の名前を付けて「CPU 仕様 2.4 節」「シミュレータ仕様 2 章」と書く。
- 表の中では「CPU 2.4」「カーネル 2.2」のように短く書いてよい。
- 文書の外（設計書、ソースコード、テスト）から参照するときも、文書の名前を付ける。

## 表記

- **決定**: 合意済み。
- **仮置き**: 章を書き下すために置いた案。未確認。
- **未決**: まだ案もない、または後の章で決める。

仮置きの確認と未決事項は、決める段階ごとに全体の仕様 3 章にまとめる。決めたら本文の該当する節に書き、全体の仕様 3 章の表からは消す。
