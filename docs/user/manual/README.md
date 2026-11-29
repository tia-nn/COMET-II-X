# COMET II/X マニュアル（作成中）

COMET II/X の上で動くプログラムを書く人に向けた手引き。CPU と、その周りのメモリや装置を、前から順に読めば分かるように並べる。CPU の決まりか装置の決まりかでは分けず、その仕組みが初めて必要になる章で説明する。調べるための一覧は付録にまとめる。

## 章

| 章 | ファイル | 内容 | 書く段階 |
|---|---|---|---|
| 1 | [1-overview.md](1-overview.md) | 全体像。構成、ワードと番地、記法、IPA の COMET II との関係 | 1 |
| 2 | [2-registers.md](2-registers.md) | レジスタ。GR、SP、PR、FR | 1、2 |
| 3 | [3-memory-map.md](3-memory-map.md) | メモリマップ。RAM、ディスプレイと装置レジスタの領域 | 1 |
| 4 | [4-boot.md](4-boot.md) | プログラムが動くまで。イメージの形式、読み込み、リセット時の状態 | 1 |
| 5 | [5-halt.md](5-halt.md) | 止める。電源のレジスタと終了コード、異常停止、最初のプログラム | 1 |
| 6 | [6-instructions.md](6-instructions.md) | 命令。命令ワードの形、実効アドレス、命令のグループ、不正命令 | 1 |
| 7 | [7-traps.md](7-traps.md) | トラップ。ベクタ表、制御レジスタ、進入、`IRET`、種類 | 2 |
| 8 | [8-user-mode.md](8-user-mode.md) | ユーザーモード。特権命令、スタックの切り替え、`SVC` | 2 |
| 9 | [9-interrupts.md](9-interrupts.md) | 割り込み。IF、受け付け、`HLT`、装置とベクタの対応 | 3 |
| 10 | [10-devices.md](10-devices.md) | 装置。タイマー、ディスプレイ、キーボード、ストレージ | 3、7 |
| 11 | [11-trap-details.md](11-trap-details.md) | トラップの細かい決まり。原子性、アクセスの順序、ダブルフォルト | 2、6 |
| 12 | [12-virtual-memory.md](12-virtual-memory.md) | 仮想メモリ | 6 |

## 付録

| 付録 | ファイル | 内容 |
|---|---|---|
| A | [a-instruction-reference.md](a-instruction-reference.md) | 命令のリファレンス（1 命令ずつ） |
| B | [b-opcodes.md](b-opcodes.md) | オペコード表 |
| C | [c-device-registers.md](c-device-registers.md) | 装置レジスタと番地の一覧 |
| D | [d-ipa-differences.md](d-ipa-differences.md) | IPA 仕様との違い |
| E | [e-stages.md](e-stages.md) | 段階ごとに増えるもの |

## 参照の書き方

- 節番号は章ごとに振る（「7.4 節」）。付録は「付録 A」と書く。
