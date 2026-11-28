# はじめに（作成中）

COMET II/X のシミュレータをビルドし、プログラムを動かすまで。今あるのはシミュレータのコア（Haxe）だけで、コマンドラインの道具（CLI）と Web のインタフェースはまだない。プログラムは、ビルドした JavaScript を Node.js から呼んで動かす。

プログラムの書き方は [cpu.md](cpu.md)、トレースの読み方は [simulator.md](simulator.md) にある。

---

## 1. 準備

必要なもの: Node.js と npm。Haxe は lix が決まった版（4.3.7）を取ってくるので、別に入れなくてよい。

リポジトリの直下で、初回に 1 度だけ次を実行する。

```bash
npm install
```

```bash
npx lix download
```

`npm install` は、コミットの前にフォーマットと lint を検査する仕掛けも有効にする。

## 2. ビルドとテスト

| コマンド | 内容 |
|---|---|
| `npx task build` | シミュレータのコアを型検査し、`sim/dist/comet2x.js` に出力する |
| `npm test` | テストを Node.js で動かす。手書きのテストプログラム（`tests/programs/*.hex`）もここで動く |
| `npm run lint` | フォーマットと checkstyle の検査 |
| `npx task format` | Haxe のソースを整形する |

## 3. プログラムを動かす

プログラムはイメージの形式（cpu.md 4.1 節）で書き、ファイルに保存する。例として、cpu.md 7 章の例を `add.hex` に保存したとする。

`npx task build` の後、次のスクリプトを `run.cjs` としてリポジトリの直下に置く。

```js
const fs = require("fs");
const { Machine } = require("./sim/dist/comet2x.js").comet2x;

const m = new Machine();
m.loadImage(fs.readFileSync(process.argv[2], "utf8"));
m.setTraceListener(line => console.log(line)); // トレースが要らなければこの行を消す
m.run(100000);

console.log(`halt reason: ${m.getHaltReason()}, exit code: ${m.getExitCode()}`);
```

```bash
node run.cjs add.hex
```

最後の行は、電源オフで止まったなら `halt reason: 1`、不正命令で止まったなら `halt reason: 2` になる。`run` に渡した数の命令を実行しても止まらなければ `0`（止まっていない）になる。

### 3.1 シミュレータの API

`Machine` が持つ関数。番地と値は、どれも 0〜65535 の数で受け渡す。

| 関数 | 内容 |
|---|---|
| `new Machine()` | リセット直後の状態のマシンを作る |
| `loadImage(text)` | イメージの文字列をメモリに読み込む。形式の誤りは例外になり、そのときメモリは変わらない |
| `reset()` | レジスタをリセット時の状態に戻し、停止を解く。メモリは消さない |
| `step()` | 1 命令を実行する。実行したら `true`。止まっている、または不正命令で止まったら `false` |
| `run(n)` | 止まるか、`n` 個の命令を実行するまで動かす。完了した命令の数を返す |
| `isHalted()` | 止まっているか |
| `getHaltReason()` | 止まった理由。0 は止まっていない、1 は電源オフ、2 は不正命令 |
| `getExitCode()` | 電源オフのときの終了コード（0〜255） |
| `getPR()`、`getGR(i)`、`getSP()`、`getFR()` | レジスタを読む。`i` は 0〜7 |
| `peekMemory(addr)` | メモリを読む。装置レジスタも、命令が読むのと同じ値を返す |
| `getInstructionCount()` | リセットから完了した命令の数 |
| `setTraceListener(f)` | トレースの 1 行を受け取る関数を設定する。`null` で外す（simulator.md） |
