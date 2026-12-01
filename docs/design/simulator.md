# シミュレータの設計（作成中）

COMET II/X Core のシミュレータ（Haxe）の設計。それを画面に見せるフロントエンドの内部の作りは [frontend.md](frontend.md) に書く。外から見える動き（命令の意味、トレースの形式など）は[仕様書](../spec/README.md)（主に CPU 仕様とシミュレータ仕様）に従い、ここには内部の作りだけを書く。

表記は仕様書と同じ（決定、仮置き、未決）。

| 章 | 内容 |
|---|---|
| 1 | 全体の構成。コアと外側の層の分け方 |
| 2 | コアの API。外側の層から見える `Machine` と `WebTools` |
| 3 | コアの内部の作り。クラスの分け方、1 ステップの処理の流れ、トラップ |
| 4 | ディレクトリ構成とビルド |
| 5 | 未決 |

---

## 1. 全体の構成

### 1.1 層の分け方（決定。シミュレータ仕様 1.2 節）

```
┌──────────────────────────────────────────────┐
│ フロントエンド（Vite + React）        CLI              │  ← 外側の層（ターゲットごと）
├──────────────────────────────────────────────┤
│ コア（Haxe。ホストの入出力を持たない）                    │  ← どのターゲットでも同じ
│   CPU、メモリ、装置、$readmemh の解析、トレースの組み立て     │
└──────────────────────────────────────────────┘
```

- コアは、ファイル、画面、標準入出力などのホストの入出力を持たない。外側の層から文字列や関数を受け取って動く。
- 16 ビットの値は、演算のたびに `& 0xFFFF` で切り詰める。桁あふれに頼らない（シミュレータ仕様 1.2 節）。
- シミュレータは Haxe の実装だけを扱う。RTL（Verilog）をシミュレータに組み込んだり、同じ画面で動かしたりはしない（決定）。RTL との突き合わせは、CLI が出力するトレース（シミュレータ仕様 2 章）を RTL の線の側で比べる。

### 1.2 外側の層（決定）

| 外側の層 | ターゲット | 用途 | 状態 |
|---|---|---|---|
| フロントエンド | JS | ブラウザで動かして、状態を見せる | 決定: Vite + React。内部の作りは [frontend.md](frontend.md) |
| テストの実行器 | JS（Node.js で動かす） | 手書きテストを動かし、合否を出す | 決定。フロントエンドと同じ JS の出力をテストするので、ターゲットによる `Int` の違いを見逃さない。Haxe で書く（4.3 節）。テストの道具なので Claude が書く。詳しくは [test.md](test.md) |
| CLI | — | 利用者がコマンドラインからプログラムを動かす | 当面は作らない（決定）。RTL との突き合わせでトレースのファイルが要るとき（R1）に、改めて考える |

- CLI を作らないので、テストは、コアを直接呼び出すテストの実行器で動かす。トレースのファイルへの出力も、R1 までは要らない。

---

## 2. コアの API（決定）

外側の層（フロントエンドとテストの実行器。後で CLI も）から同じ形で使えるよう、受け渡しはプレーンな値（数値、文字列、数値の配列）に限る。Haxe の enum や独自の型は、外側の層に見せない。

`comet2x.Machine`（`@:expose`）として実装済み。「段階 3」と書いたところは、段階 3 で足す・変える分（決定。未実装）。

| API | 動作 |
|---|---|
| `new Machine()` | 電源（3.9 節）だけをつないだマシンを、リセット時の状態で作る。段階 3: 電源とタイマーをつなぐ |
| `reset()` | リセット時の状態にする（CPU 仕様 5.7 節）。レジスタ、電源、停止の状態、命令の数を戻す。メモリは消さない。段階 3: タイマー（カウンタ 0、要求なし）、割り込みシャドウ、待っている状態も戻す |
| `loadImage(text)` | `$readmemh` 形式の文字列をメモリに読み込む。RAM とディスプレイの領域を 0 にしてから書くので、書かれていない番地は 0 になる。レジスタは変えない。形式の誤りは `ImageFormatError`（3.1 節）を投げ、そのときメモリは変えない |
| `step()` | 1 ステップ（3.5 節）進める。進めたら `true`。停止していたら何もせず `false`。段階 3: `HLT` で待っている間も 1 ステップとして進め、`true` を返す |
| `run(maxSteps)` | 停止するか、`maxSteps` ステップ進めるまで動かす。進めたステップの数を返す |
| `isHalted()` | 停止しているか。段階 3: `HLT` で待っているだけなら停止ではない |
| `getHaltReason()` | 停止の理由。0 が停止していない、1 が電源オフ。段階 3: 2 が IF が 0 のままの `HLT`（トレースの `HALT DEADLOCK`） |
| `isWaiting()` | 段階 3。`HLT` で割り込みを待っているか。IF が 0 のままの `HLT` で停止したときも `true` のまま |
| `getIrqRequests()` | 段階 3。装置が出している割り込みの要求を、ビット n がベクタ n（8〜15）になるビット列で返す。電源オフの後も、装置が保っている要求をそのまま返す |
| `getExitCode()` | 電源オフのときの終了コード（0〜255） |
| `getPR()`、`getGR(i)`、`getSP()`、`getFR()` | レジスタを読む。PR、GR、SP は 0〜`0xFFFF`、FR は bit4〜0。`getGR` は `i` が 0〜7 でなければ例外を投げる |
| `getVTB()`、`getKSP()`、`getDSP()` | 制御レジスタを読む。`VTB` は 0〜`0xFFF0`（下位 4 ビットは常に 0）、`KSP`、`DSP` は 0〜`0xFFFF` |
| `peekMemory(addr)` | メモリを読む。`addr` は下位 16 ビットだけを使う。装置レジスタも、命令が読むのと同じ値を返す。副作用は起こさない |
| `getInstructionCount()` | 完了した命令の数（トレースの通し番号と同じ）。フォールトした命令は数えない |
| `setTraceListener(f)` | トレースの行（シミュレータ仕様 2 章の形の文字列）を `f` に渡す。命令が完了したら命令の行、トラップへ進入したらトラップの行を渡す（`SVC` は命令の行の後にトラップの行）。電源オフで止まったときは、最後に `HALT POWEROFF` の行を渡す。段階 3: IF が 0 のままの `HLT` で止まったときは、`HLT` の命令の行の後に `HALT DEADLOCK` を渡す。`HLT` で待っている間のステップでは、割り込みを受け付けるまで行を渡さない。`null` で外し、外している間は組み立てない。途中で設定・差し替えしてよく、通し番号はリセットからの命令の数のまま |

決定:

- **トレースは文字列で渡す**: RTL のトレースとそのまま突き合わせられるため。
- **ブレークポイントはコアに持たない**: 外側の層で `step()` を繰り返して実現する（[frontend.md](frontend.md) 3.5 節）。
- **制御レジスタは名前で読む**: `getSP()`、`getFR()` と同じ形にする。番号で読む `getControlRegister(n)` は作らない。制御レジスタの `SP` は `getSP()` で読む。モード（PL）と IF は `getFR()` のビット（CPU 仕様 2.2 節）で分かるので、専用の API は作らない。
- **停止の理由**: 段階 2 の停止は電源オフだけ（シミュレータ仕様 2.2 節）。段階 3 で IF が 0 のままの `HLT`（`DEADLOCK`）が増えるので、2 を振る。前の段階の番号との互換は保たない（シミュレータ仕様 1.3 節の「前の段階の動作は持たない」）。コアの中でも enum にせず、番号とトレースの綴り（`TraceFormat`）を 1 対 1 に対応させる。
- **割り込みシャドウは見せない**（段階 3）: 画面のデザインに表示する場所がないため。

### 2.1 フロントエンド向けの API

フロントエンドの表示に要るものを、`Machine` とは別のクラスにまとめて `@:expose` する（決定）。クラスは `comet2x.web.WebTools`（`comet2x/web/WebTools.hx`）。

| API | 動作 | 使うもの |
|---|---|---|
| `instructionLength(first)` | 第 1 ワードから命令の長さを返す。1 か 2、不正命令なら 0。不正かどうかは第 1 ワードだけで決まる（3.4 節） | `Decoder` |
| `disassemble(first, second)` | 1 命令を文字列にする。1 ワード長なら `second` は使わない | `Decoder` |
| `imageLineAddresses(text)` | `$readmemh` の行ごとの番地の配列を返す。ワードの行はその番地、`@` の行、コメントの行、空の行は -1。形式の誤りは `loadImage` と同じ例外にする | `ReadMemH` |

決定:

- **`Machine` と分ける**: `Machine` にはフロントエンドの表示のための API を足さない。
- **コアの部品を使う**: 中では、コアの `loader`（`ReadMemH`）と `Decoder` を使う。`$readmemh` の解析とデコードの表を、それぞれ 1 つに保つため。
- **状態を持たない**: static の関数だけにする。`Machine` を包まないので、`Machine` の API はそのままフロントエンドから使う。受け渡しは、2 章と同じくプレーンな値に限る。
- **逆アセンブラはワードを受け取る**: メモリの番地ではなく、命令ワードを受け取る。トレースの「命令」欄は、トレースの行の `IW` から作るので、その後にメモリが書き換わっても、実行した命令が出る。メモリのダンプでは、フロントエンドが `peekMemory` で 2 ワード読んで渡す。
- **逆アセンブルの書き方**: `LAD GR1,#0041`、`ADDA GR1,GR2`、`LD GR1,#0060,GR2` のようにする。段階 2 の命令は `SVC #0001`、`LDC GR1,SP`、`STC GR2,VTB`、`IRET` のようにする（制御レジスタは CPU 仕様 3.3 節の名前）。番地はいつも `#` 付きの 16 進 4 桁（メモリのダンプ、トレースと同じ表記）。指標が 0 なら書かない。不正命令は `DC #FFFF` のようにデータとして書く。
- **行と番地の対応**: `ReadMemH` の `ImageWord` の行番号（`line`）から作る。番地から行への逆の対応は、フロントエンドが作る。イメージは `loadImage` とこの関数で 2 回解析することになるが、解析器は 1 つなので結果は食い違わない。
- **形式の誤りの行**: `ImageFormatError` は JS でそのまま投げられる。フロントエンドは `line` を読んで、誤りの行を示す。手書きの `.d.ts` には、`line` を持つ型として書く。

---

## 3. コアの内部の作り（決定）

コア（`comet2x` パッケージ）のクラスの分け方と、1 ステップの処理の流れ。2 章の API の内側にあたる。段階 2 までの実装を書き、段階 3 で足す分は「段階 3」と書いて示す（決定。未実装）。段階 4 以降の予定は、まだ決めていない（段階ごとの未決事項は全体の仕様 3 章）。

### 3.1 パッケージの分け方（決定）

```
comet2x/
  utils/Word.hx         16 ビットの値（Int の abstract）と、OF を伴う演算（WordResult を返す）
  core/
    Instruction.hx      デコードした命令の enum（Instruction、RegOrMem、AluKind、ControlRegister など）と Ea、GrIndex
    Decoder.hx          第 1 ワードをデコードし、長さと不正命令を決める（Decoded を返す）
    Cpu.hx              レジスタ、step()、実行と反映、トラップへの進入
    Effects.hx          1 命令で起きる変更の記録（typedef）
    StepResult.hx       Cpu.step() の結果（命令の記録とトラップの記録。3.5 節）
    Signals.hx          Cpu から見た装置との信号（tick、割り込みの要求、受領通知）の interface（段階 3。3.9 節）
    register/Flags.hx   FR（Int の abstract）
  bus/
    Bus.hx              番地のデコード（read / write / peek / 命令を読める番地か / メモリを 0 にする）
    Ram.hx              RAM とディスプレイの領域の中身（Array<Word> の abstract）
    Device.hx           装置の interface
    PowerDevice.hx      電源（0xFF01）
    TimerDevice.hx      タイマー（0xFF00。段階 3）
    DeviceSignals.hx    Signals の実装。タイマーと電源をつなぐ（段階 3）
  loader/ReadMemH.hx    $readmemh 形式の解析（ImageWord、ImageFormatError）
  trace/TraceFormat.hx  トレースの 1 行の組み立て
  Machine.hx            @:expose する API（2 章）。Cpu、Bus、PowerDevice を組み立てる（段階 3 から TimerDevice、DeviceSignals も）
  web/WebTools.hx       @:expose するフロントエンド向けの API（2.1 節）。loader と Decoder を使う
```

- 外側の層に見せるのは `Machine` と `WebTools` だけ。それ以外は Haxe の型を自由に使ってよい（2 章の「プレーンな値に限る」は外側の層との境界の決まり）。例外として、`loadImage` の投げる `ImageFormatError` は外側の層に届く。

### 3.2 命名（決定）

仕様の綴り（レジスタ名、ニーモニック）と Haxe の命名の慣習がぶつかるときは、名前の役割で書き方を決める。

| 種類 | 書き方 | 例 |
|---|---|---|
| 状態を表すフィールドで、名前がレジスタ名そのもの | 大文字（仕様の綴りどおり） | `GR`、`SP`、`PR`、`FR`、`OF`、`SF`、`ZF`、`effects.SP` |
| enum のコンストラクタ（ニーモニックを含む） | PascalCase | `Adda`、`Jmi`、`Sla` |
| 型の名前と、複合した名前 | 略語も 1 つの単語として扱う | `GrIndex`、`GrEffect`、`nextPr`、`grWrite` |
| 引数とローカル変数 | 小文字で始める | `sp`、`r`、`x` |
| `static inline` の定数 | UPPER_SNAKE | `POWER_ADDR` |
| コメントと文字列 | 仕様の表記どおり | `` `ADDA` ``、`GR0` |

理由:

- **レジスタ名のフィールドを大文字にする**: 仕様、トレース、RTL と同じ綴りにすると、突き合わせや検索がしやすい。フィールドは `this.` や `effects.` を通して使うので、下の Haxe の落とし穴にかからない。checkstyle の設定も、フィールドに UPPER_CASE を許している（CLAUDE.md）。
- **ニーモニックを PascalCase にする**: Haxe で全部大文字の名前は定数を表すので、`ADDA` と書くと定数に見える。checkstyle の設定も、enum のコンストラクタを PascalCase にしている。仕様との対応は、大文字と小文字を区別しなければ 1 対 1 になる。アセンブラは文字列から表を引くので、識別子の綴りとニーモニックをそろえる必要はない。
- **引数とローカル変数を小文字にする**: Haxe は、大文字で始まる識別子を型か enum のコンストラクタとして解決する。`switch` のパターンで `case Reg(R):` と書くと、`R` は値を受け取る変数ではなく、`R` という名前のコンストラクタとして探される。
- **複合した名前では略語を単語として扱う**: `GREffect` のように略語を大文字のまま続けると、単語の切れ目が分からなくなる（「GRE + ffect」とも読める）。Haxe の標準ライブラリも `Json`、`Http`、`Xml` と書く。名前がレジスタ名だけのとき（`effects.SP`）は、1 行目の決まりで大文字のままにする。

### 3.3 状態の持ち方（決定）

| 状態 | 持ち方 | 理由 |
|---|---|---|
| GR0〜GR7 | `Array<Word>`（8 個） | 内包表記で 0 を入れて作れる。`haxe.ds.Vector` は JS で中身が `undefined` のまま作られ、null safety も見逃すので使わない |
| メモリ | `Ram`（`Array<Word>` の abstract。RAM の分） | `Word` は `Int` の abstract なので、余計な費用がかからない。外からは `Word` の番地と値で読み書きし、中の型は差し替えられるようにする |
| FR | `Flags`（5 ビットの `Int` の abstract。作るときに `& 0x1F` する） | CPU 仕様 2.2 節の「予約ビットは持たない」と一致する。`IRET` で取り出した値もマスクするだけで済む |
| SP、PR | `Word` | |
| VTB、KSP、DSP | `Word` | `VTB` は反映するときに `& 0xFFF0` する（CPU 仕様 2.3 節の「下位 4 ビットは書いても無視」） |

- `Cpu` は、`SP`、`PR`、`FR`、`VTB`、`KSP`、`DSP` を読み取り専用の public のフィールドで、GR を `getGR(i)` で見せる。書き換えは `step()` の反映とトラップへの進入だけで行う。
- `Flags` は、OF、SF、ZF に加えて `IF`、`PL` の getter（bit3、bit4）を持つ。
- リセット時の値（CPU 仕様 5.7 節）: GR はすべて 0、SP は `0xE000`、PR は `0x0010`、FR は 0、`VTB`、`KSP`、`DSP` は 0。
- フロントエンドには、凍らせた写しを作らず、getter と `peekMemory` で渡す。Worker を使うとき（[frontend.md](frontend.md) 1.3 節）は、外側の層がプレーンな値の写しを作る。

### 3.4 命令の表し方とデコード（決定）

デコードした命令は、命令の形式（R 形式、I 形式）ではなく、意味で分けた enum で表す。演算の相手を `RegOrMem` にまとめ、`ADDA r1,r2` と `ADDA r,adr,x` を同じ場合で扱う。

```haxe
typedef GrIndex = Int; // 0〜7
typedef Ea = {final adr:Word; final x:GrIndex;}; // x = 0 は指標なし

enum RegOrMem {
	Reg(r:GrIndex);
	Mem(ea:Ea); // 実効アドレスの番地の内容
}

enum ControlRegister {
	Sp;  // 0
	Vtb; // 1
	Ksp; // 2
	Dsp; // 3
}

enum Instruction {
	Nop;                                                 // 00
	Ld(r:GrIndex, src:RegOrMem);                         // 10, 14
	St(r:GrIndex, ea:Ea);                                // 11
	Lad(r:GrIndex, ea:Ea);                               // 12
	Alu(kind:AluKind, r:GrIndex, src:RegOrMem);          // 20–27, 30–36（Adda、Suba、Addl、Subl、And、Or、Xor）
	Compare(kind:CompareKind, r:GrIndex, src:RegOrMem);  // 40–45（Cpa、Cpl）
	Shift(kind:ShiftKind, r:GrIndex, ea:Ea);             // 50–53（Sla、Sra、Sll、Srl）
	Branch(kind:BranchKind, ea:Ea);                      // 61–66（Jmi、Jnz、Jze、Jump、Jpl、Jov）
	Push(ea:Ea);                                         // 70
	Pop(r:GrIndex);                                      // 71
	Call(ea:Ea);                                         // 80
	Ret;                                                 // 81
	Ldc(r:GrIndex, cr:ControlRegister);                  // 90（段階 2）
	Stc(r:GrIndex, cr:ControlRegister);                  // 91（段階 2）
	Iret;                                                // A0（段階 2）
	Svc(ea:Ea);                                          // F0（段階 2）
}
```

- 形式ごとに分けると、ALU の命令の処理が形式の数だけ重なり、片方だけ間違えやすい。
- 演算の結果と OF は `Word` の関数（`addArithmetic`、`subArithmetic`、`addLogical`、`subLogical`、`sla`、`sra`、`sll`、`srl`。`WordResult`（`value` と `overflow`）を返す）で求める。論理演算と比較は OF を 0 にする。FR は `Flags.withArith(of, sf, zf)` で作り、IF と PL は保つ。SF は結果の bit15、ZF は結果が 0 かで決める（比較では、SF は 左 < 右、ZF は 左 = 右）。

`Decoder.decode(first)` は、第 1 ワードだけを受け取り、次の `Decoded` を返す。

```haxe
enum Decoded {
	Complete(inst:Instruction);          // 1 ワード長。これで完成
	NeedAdr(build:Word->Instruction);    // 2 ワード長。第 2 ワード（adr）を渡すと完成
	Illegal;                             // 不正命令（CPU 仕様 6.2 節）
}
```

- デコードの失敗は例外にせず、値で返す。`Cpu` がベクタ 0 番のトラップにつなぐ（3.6 節）。
- 不正かどうか（未定義の OP、GR の番号のフィールドが 8 以上）は第 1 ワードだけで決まるので、2 ワード長でも第 2 ワードを読む前に `Illegal` を返す。
- r のフィールドを使わない命令（分岐、`PUSH`、`CALL`）では、r のフィールドを検査しない。
- GR の番号の検査は、`Decoder` の中だけの例外（`IllegalRegister`）で抜けて `Illegal` にする。検査は `NeedAdr` の関数の外、`decode()` の中で済ませる。
- `Decoder` はモード（FR の PL）を知らない。特権違反は `Cpu` が判定する（3.6 節）。`Decoder` は `WebTools` の逆アセンブラ（2.1 節）でも使うので、モードを持ち込まない。

段階 2 の命令のデコード:

- `F0` は `adrX` で作る。r のフィールドは検査せず、x のフィールドはほかの命令と同じく検査する（CPU 仕様 6.2 節）。
- `90`、`91` は、r/r1 のフィールドを `gr()` で検査し、x/r2 のフィールドを制御レジスタの番号にする。4 以上は `Illegal`（CPU 仕様 3.3 節）。
- `A0` は `Complete(Iret)`。使わないフィールドは検査しない。
- `A1`〜`A3`（`EI`、`DI`、`HLT`）は、段階 2 では `Illegal` のままにする（CPU 仕様 6.2 節）。行をコメントにしてある。

### 3.5 1 ステップの処理の流れ（決定）

1 ステップは、命令を 1 つ実行する（`SVC` なら、その後のトラップへの進入まで含める）か、フォールトでトラップへ 1 回進入するか。段階 3 では、割り込みへの 1 回の進入と、`HLT` で待っている間の 1 回分（タイマーを 1 減らす）も、それぞれ 1 ステップにする。割り込みはステップの頭で判定し、受け付けたらそのステップは進入だけにする。命令と同じステップで 2 つのことを行うのは、完了型の `SVC` だけになる（下記の「割り込みをステップの頭で判定する」）。`Machine` の `step()` と `run()` は、命令ではなくステップで数える。ベクタ表のエントリが不正命令を指していると、命令が 1 つも完了しないまま、フォールトへの進入が続く。命令の数で数えると、`run()` が戻らなくなるため。完了した命令の数（`getInstructionCount()`、トレースの通し番号）は、これとは別に数える。

`step()` は、`Machine.step()` と `Cpu.step()` に分かれる。トラップへの進入は `Cpu.step()` の中で済ませ、`Cpu.step()` は、そのステップで起きたことの記録（`StepResult`）だけを返す。`Machine` は記録をトレースの行に書き直すだけで、トラップの規則（どの場合に進入するか、進入で何が変わるか）を知らない。

**`StepResult`**:

```haxe
/** 完了した命令の記録。トレースの命令の行（シミュレータ仕様 2.1 節）の材料。 **/
typedef InstructionRecord = {
	final PR:Word;                  // その命令の番地（実行前の PR）
	final iw:Array<Word>;           // 命令ワード（1 ワードか 2 ワード）
	final GR:Array<Word>;           // 命令が完了した後の GR0〜GR7
	final SP:Word;                  // 命令が完了した後（トラップへ進入する前）の値
	final FR:Flags;
	final memWrite:Null<MemEffect>; // その命令が書いたメモリ。書かなければ null
};

/** トラップへの進入の記録。トレースのトラップの行（シミュレータ仕様 2.3 節）の材料。 **/
typedef TrapRecord = {
	final vector:Int;               // ベクタ番号（CPU 仕様 2.4 節）
	final PR:Word;                  // 進入した後の値。PR はハンドラの番地
	final SP:Word;
	final FR:Flags;
	final frame:Array<MemEffect>;   // 積んだ 4 ワード。積んだ順（進入前の SP、FR、PR、付随情報）
};

typedef StepResult = {
	final instruction:Null<InstructionRecord>; // 命令が完了したとき
	final trap:Null<TrapRecord>;               // トラップへ進入したとき
};
```

| 場合 | `instruction` | `trap` |
|---|---|---|
| 普通の命令 | あり | null |
| `SVC`（完了型） | あり | あり |
| フォールト（不正命令、特権違反） | null | あり |
| 段階 3: ステップの頭で割り込みを受け付けた（`HLT` で待っていたときも同じ） | null | あり |
| 段階 3: `HLT` で待っていて、受け付けなかった | null | null |

- 2 つの欄の組み合わせで表すので、段階 3 の場合も型を変えずに表せる。
- 記録だけでトレースの行を作れるようにする。`TraceFormat.instruction(n, record)` が命令の行を、`TraceFormat.trap(record)` がトラップの行を作る。`Machine` は行を作るために `Cpu` のレジスタを読まない。
- トラップの記録に命令ワードは入れない。トラップの行には IW の欄がなく、フォールトの付随情報（CPU 仕様 2.4 節）と重なり、割り込みには命令がないため。

**`Effects`**: 実行の段階では状態を書き換えず、変更を `Effects` に記録する。最後に、それをまとめて状態に反映する。

```haxe
typedef Effects = {
	var nextPr:Word;               // 次の PR。分岐しなければ次の命令の番地
	var ?SP:Null<Word>;            // null の欄は変えない
	var ?FR:Null<Flags>;
	var ?grWrite:Null<GrEffect>;   // {index, value}
	var ?memWrite:Null<MemEffect>; // {adr, value}
	var ?crWrite:Null<CrEffect>;   // {reg, value}。SP を除く制御レジスタ。STC r,SP は SP の欄に入れる
}
```

**`Machine.step()`**:

1. 停止していたら、何もせず `false` を返す。
2. `Cpu.step()` を呼ぶ。
3. 結果の `instruction` があれば、完了した命令の数を 1 増やし、命令の行を出す。
4. 結果の `trap` があれば、トラップの行を出す。
5. 電源がオフになっていれば、`HALT POWEROFF` を出す。
6. 段階 3: `Cpu` が待っている状態で、FR の IF が 0 なら、`DEADLOCK` で停止し、`HALT DEADLOCK` を出す。待っている間は IF が変わらないので、IF が 0 のまま `HLT` を実行したステップで判定できる。
7. `true` を返す。

行を出すのは、トレースを受け取る関数があるときだけ。電源オフの停止は、`Machine` が `PowerDevice.isOff` を見て判定する。`DEADLOCK` も `Machine` が判定する。CPU に停止の状態は持たせない（`Cpu` が持つのは、待っているかどうかの 1 ビットだけ）。

**`Cpu.step()`**（段階 2 の実装）:

1. `Effects` を `{nextPr: PR}` で作り直し、読んだ命令ワードの記録を空にする。
2. 命令を読んでデコードする（3.6 節の順）。2 ワード長なら第 2 ワードも読む。`nextPr` を PR + 1 か PR + 2 にする。フォールトしたら、命令としては状態を変えずにトラップへ進入し（3.7 節）、`{instruction: null, trap: トラップの記録}` を返す。
3. 実行して `Effects` を組み立てる（オペランドや `POP`、`RET`、`IRET` のスタックの読み出しは、ここで `Bus` から読む。段階 2 の命令は 3.8 節）。
4. 反映する。PR、SP、FR、GR、制御レジスタ、メモリの順。メモリへの書き込みは `Bus.write()` を通すので、電源への書き込みはここで電源をオフにする。
5. 命令の記録を作る。`SVC` なら、続けてトラップへ進入する（3.7 節）。
6. `StepResult` を返す。

この形にする理由:

- **第 2 ワードは長さを決めてから読む**: 1 ワード長の命令が `0xDFFF` にあるとき、第 2 ワードの番地 `0xE000` は装置の領域になる。いつも 2 ワード読むと、正しい命令をフォールトにしてしまう（CPU 仕様 6.2 節）。
- **反映を分ける**: CPU 仕様 2.4 節のフォールトの原子性は「反映しない」ことで実現できる。トレースの `MW` 欄は `memWrite` をそのまま書けばよい。RTL の「最後のサイクルにまとめて書く」とも形がそろう。
**`Cpu.step()`**（段階 3。決定）:

1. FR の IF が 1 で、シャドウがなく、`signals.irqRequest()` が 0 以上なら、そのベクタで割り込みに進入する（3.7 節）。進入したら待っている状態を解き、`tick` せずに `{instruction: null, trap: トラップの記録}` を返す。待っているときも、待っていないときも同じ。
2. 待っていれば、`signals.tick()` を呼び、`{instruction: null, trap: null}` を返す。
3. 段階 2 の 1〜3 のとおり命令を読み、実行して `Effects` を組み立てる。フォールトしたら、`tick` せずに進入して返す。
4. `signals.tick()` を呼ぶ。
5. 反映して命令の記録を作る（段階 2 の 4、5）。`HLT` なら待っている状態にする。
6. シャドウを更新する。完了した命令が `EI` で、それまでシャドウがなければ立て、それ以外は消す（CPU 仕様 2.10 節。`EI` → `EI` で延長しない）。
7. `SVC` なら、ベクタ 4 番で進入する（3.7 節）。
8. `StepResult` を返す。

- **`tick` は反映より先**: CPU 仕様 5.4 節の「tick が先、書き込みが後」をそのまま書いた順。カウンタへ書いた命令でも `tick` を飛ばす仕掛けは要らない。電源に書いた命令も数える。
- **`SVC` の進入は `tick` の後**: トラップフレームがタイマーに当たっても、RTL と同じく書き込みが最後になる。
- **割り込みをステップの頭で判定する**: 1 ステップが「割り込みへの進入だけ」「命令（`SVC` ならその進入まで）」「フォールトでの進入だけ」「待っている間の 1 回分」のどれか 1 つになり、ステップ実行で命令の結果を見てから、次のステップでハンドラへ入るのを見られる。フロントエンドがステップの前後を比べるとき（[frontend.md](frontend.md) 3.8 節）も、`SVC` のほかは 1 つの行が 1 つのステップになる。受け付けるのは命令と命令の間（CPU 仕様 2.7 節）のままで、アーキテクチャの状態とトレースの行の並び（シミュレータ仕様 2 章。割り込みのトラップの行は、受け付けた命令の行の後）は変わらない。RTL でも、命令を読み出す状態の頭で割り込みを見る形になる。
- **進入だけのステップでは `tick` しない**: カウンタは割り込みまでの残りの命令数（CPU 仕様 5.4 節）なので、命令ではない進入では数えない。フォールトでの進入と同じ。
- **シャドウ**: 頭で見るシャドウは、前のステップの 6 で更新した値。`EI` のステップで立ち、次のステップの頭では受け付けず、その命令の 6 で消えるので、`EI` の直後の 1 命令が終わるまで受け付けない（CPU 仕様 2.10 節）のと同じになる。
- **`EI` → `HLT`**: `HLT` の完了でシャドウが消える。要求が出ていれば、待っている状態に入った後、次のステップの頭で割り込みへ進入する。
- **`HLT` で待っている間に目覚めるとき**: カウンタが 1 → 0 になって要求が出たステップ（2）では、まだ進入しない。進入は次のステップの頭（1）になる。目覚めるまでのステップは、頭で判定しない形より 1 つ多いが、停止している長さは実装によって違ってよい（CPU 仕様 5.4 節）。
- **電源オフの後**: `Cpu` は電源を知らない。電源オフの後は `DeviceSignals.irqRequest()` が -1 を返すので、進入しない（3.9 節）。電源に書いた命令の後に、`Machine` が停止と判定し、以後 `Cpu.step()` を呼ばない。

### 3.6 命令の読み出しとフォールトの判定（決定）

`Cpu.step()` の 2（3.5 節）では、命令を次の順に読んでデコードする（CPU 仕様 2.4 節のアクセスの順序、3.2 節の判定の順序、6.2 節）。

| 順 | 調べること | 結果 |
|---|---|---|
| 1 | PR が命令を読めない番地（`Bus.isFetchable()`） | ベクタ 0 番、付随情報 0 で進入する |
| 2 | 第 1 ワードを読む。PL が 1 で、OP[7:4] が 9〜E | ベクタ 1 番、付随情報は第 1 ワードで進入する。ほかのフィールドは見ない |
| 3 | `Decoder.decode()` が `Illegal` | ベクタ 0 番、付随情報は第 1 ワードで進入する |
| 4 | 2 ワード長で、PR + 1 が命令を読めない番地 | ベクタ 0 番、付随情報は第 1 ワードで進入する |
| 5 | 2 ワード長なら第 2 ワードを読む | |

- 2 の判定（特権違反）は、PL と OP[7:4] の比較だけで済む（CPU 仕様 3.2 節）。
- どこで抜けても、命令としては状態を何も変えずに進入する（フォールトの原子性。CPU 仕様 2.4 節）。命令の記録は作らない。

### 3.7 トラップへの進入（決定）

- 進入するときのベクタ番号と付随情報（`TrapRequest`）は、`Cpu` の中だけで使う。
- フォールトしたら（3.6 節）、命令の記録を作らずに進入する。
- `SVC` は、命令を反映して命令の記録を作った後、`{vector: 4, info: 実効アドレス}` で進入する。
- 進入は CPU 仕様 2.5 節の順に行い、トラップの記録を作る。進入は命令ではないので `Effects` を使わず、4 ワードを `bus.write` で直接書く。途中で電源に書いても、残りの書き込みとベクタ表の読み出しを続けて、進入を終える（CPU 仕様 2.5 節）。
- 進入のときの FR は `Flags.forTrapEntry()` で作る。IF ← 0、PL ← 0 にし、OF・SF・ZF は保つ（CPU 仕様 2.5 節の手順 4）。元の値は変えず、新しい `Flags` を返す（`withArith` と同じ）。
- 段階 3: 割り込みは、`{vector: irqRequest() の値, info: 0}` で進入する。積む PR は、次に実行する命令の番地（`HLT` で待っていたときは `HLT` の次の番地）。ステップの頭で進入するので、その時点の PR をそのまま積めばよい。
- 段階 3: 割り込みの進入では、4 ワードを書いてベクタ表を読んだ後に `signals.ack(vector)` を呼ぶ（CPU 仕様 2.5 節の受領通知の順序）。
- 段階 3: どのトラップへ進入しても、シャドウを消す（CPU 仕様 2.10 節）。
- 段階 2 の進入では、SP を切り替える先は `KSP`（控えた FR の PL が 1 のとき）だけ。ダブルフォルト（ベクタ 2 番。SP を `DSP` に切り替える、進入中の 1 ビット）は段階 6 で作る（全体の仕様 3.2 節、3.6 節）。`DSP` は、`LDC` / `STC` で読み書きできる制御レジスタとして段階 2 から持つ。

### 3.8 段階 2 の命令の実行（決定）

| 命令 | `Effects` |
|---|---|
| `LDC r,cr` | `grWrite` に cr の値。cr が `Sp` なら今の SP。FR は変えない |
| `STC r,cr` | cr が `Sp` なら `SP` に GR[r]。それ以外は `crWrite`。FR は変えない |
| `IRET` | SP + 0〜SP + 3 の 4 ワードを順に `bus.read` で読む（`POP` と同じく、読むのは `exec` の中）。付随情報は捨て、`nextPr` に PR、`FR` に `Flags.fromWord(FR のワード)`（bit4〜0 だけが残る）、`SP` に進入前の SP を入れる |
| `SVC adr,x` | 変更なし（`nextPr` は PR + 2 のまま）。反映した後、ベクタ 4 番、付随情報は実効アドレスで進入する（3.7 節） |

- `IRET` で取り出した FR は、マスクするだけで IF と PL も戻る（CPU 仕様 2.6 節）。段階 2 の `IRET` はフォールトしないので、4 回の読み出しの途中で抜けることはない。`IRET` で IF が 1 に戻っても、シャドウは付けない。

段階 3 の命令（決定）:

| 命令 | `Effects` |
|---|---|
| `EI` | `FR` に IF を 1 にした値。シャドウは `Cpu.step()` の 4 で立てる |
| `DI` | `FR` に IF を 0 にした値 |
| `HLT` | 変更なし（`nextPr` は PR + 1）。反映した後、`Cpu.step()` の 3 で待っている状態にする |

- Decoder は、`A1`〜`A3` を `Ei`、`Di`、`Hlt` としてデコードする（CPU 仕様 6.2 節。使わないフィールドは検査しない）。

### 3.9 メモリと装置（決定）

- `Bus` は番地の上位 4 ビットで、RAM（`0x0000`〜`0xDFFF`）、ディスプレイ（`0xE000`〜`0xEFFF`）、装置レジスタ（`0xF000`〜`0xFFFF`）に振り分ける（CPU 仕様 5.2 節）。段階 1、2 では、ディスプレイの領域も RAM として扱う。`Ram` は `0x0000`〜`0xEFFF`（`Bus.MEMORY_SIZE = 0xF000` ワード）を持つ。
- 命令を読める番地かは、`Bus.isFetchable()` が上位 3 ビットで判定する（`0xE000`〜`0xFFFF` は読めない）。
- `Bus.clearMemory()` は RAM とディスプレイの領域を 0 にする。装置には触れない（`loadImage` が使う）。
- 装置は継承ではなく合成でつなぐ。`Bus` に `Device` の配列を渡す（省略すると装置なし）。テストで装置を選んで組み立てられる。`Machine` は、今は `PowerDevice` だけをつなぐ（段階 3 から `TimerDevice` も）。
- 段階 3: ディスプレイの領域は、振る舞いが段階 2 と同じ（読み書きできるメモリ。CPU 仕様 5.3 節）なので、`Ram` のままにする。`DisplayDevice` は作らない。外側の層は `peekMemory` で読む。
- `PowerDevice` は、書き込まれると `isOff` を立て、書いた値の下位 8 ビットを `exitCode` にする。読むと 0。`reset()` で電源を入れた状態に戻す。

```haxe
interface Device {
	function owns(addr:Word):Bool;   // この番地のレジスタを持つか。Bus は持つと答えた最初の装置に渡す
	function read(addr:Word):Word;
	function peek(addr:Word):Word;   // read と同じ値を、副作用を起こさずに返す（2 章の peekMemory）
	function write(addr:Word, value:Word):Void;
}
```

- `read` と `peek` は、読むと状態が変わる装置（段階 7 のキーボードなど）に備えて、はじめから分けておく。
- 予約の番地は、読むと 0、書き込みは捨てる。
- `Device` は読み書きだけにする。tick と割り込みの要求は、`Device` ではなく `Signals` で扱う（段階 3）。

**装置との信号（段階 3。決定）**: `Cpu` は、装置との信号（CPU 仕様 5.4〜5.5 節の tick、`irq_req`、`irq_ack`）を、コンストラクタで受け取る `Signals` を通して扱う。`Cpu` は装置の型も電源の状態も知らない。

```haxe
interface Signals {
	function tick():Void;           // 命令の完了、または HLT で待っている間の 1 ステップ。命令の書き込みより先に呼ぶ
	function irqRequest():Int;      // 出ている要求のうち、最も小さいベクタ番号（CPU 仕様 2.7 節）。なければ -1
	function ack(vector:Int):Void;  // 受領通知。進入の書き込みとベクタ表の読み出しの後に呼ぶ
}

new Cpu(bus, signals)
```

- `DeviceSignals` が `Signals` を実装し、`TimerDevice` と `PowerDevice` を持つ。`tick` はタイマーへ、`ack(8)` はタイマーの要求の取り下げへ渡す。段階 7 の装置（ベクタ 9〜15）は、ここに足す。
- `DeviceSignals.irqRequest()` は、電源がオフなら -1 を返す。電源オフの後に割り込みへ進入しない（CPU 仕様 5.6 節）ことを、`Cpu` に電源を知らせずに表すため。RTL で `halt` が `irq_req` を落とすのと同じ形。
- `Machine.getIrqRequests()` は、電源で隠さない要求のビット列を `DeviceSignals` から読む。
- テストでは、何もしない `Signals` や、要求を自由に出せる偽の `Signals` を渡して、`Cpu` だけを試せる。
- 一つにまとめた理由: `Cpu` が外に問い合わせるもの（tick、要求、受領通知）を 1 か所にまとめ、コールバックを個別に渡すより口をばらけさせないため。

**`TimerDevice`（段階 3。決定）**: CPU 仕様 5.4 節のとおり。

| 操作 | 動作 |
|---|---|
| `tick()` | カウンタが 0 でなければ 1 減らす。1 から 0 になったら要求を立てる |
| `write(0xFF00, v)` | カウンタを v にする。v が 0 なら要求も下ろす |
| `read` / `peek` | カウンタ |
| `ack()` | 要求を下ろす |
| `reset()` | カウンタを 0、要求なしにする |

- 同じ命令の中では `tick()` が先に呼ばれ、その後に書き込みが来る（3.5 節）ので、`TimerDevice` は書き込みと tick の競合を気にしない。

### 3.10 時間の扱い（決定）

- コアは thread も実時間も使わない。外側の層が `run(n)` を繰り返し呼んで進める。
- タイマーは命令の数で数える（CPU 仕様 5.4 節）ので、C++ と JS のどちらでも、何度動かしても同じ動きになる。thread は JS ターゲットで使えず、実時間で数えると動きが決定的にならない。
- コアの中で `trace()` などの出力はしない。デバッグの出力も、外側の層から渡した関数を通す（シミュレータ仕様 1.2 節）。

---

## 4. ディレクトリ構成とビルド

### 4.1 ディレクトリ（決定）

```
sim/                 Haxe のコア（ユーザーが書くか、ユーザーの指示で Claude が書く）
  src/comet2x/       ソース（3.1 節）。手書きの型定義も、公開するクラスの .hx の横に置く（4.3 節）
  src/casl2x/        アセンブラとリンカ（段階 4。ファイルの分け方は casl2x.md 1.3 節）。comet2x と一緒にビルドする
  build.hxml         ビルドの設定（型検査と JS の出力）
  web.hxml           フロントエンド向けのビルド（build.hxml に、ES モジュールで包む手順を足す。4.3 節）
  macro/             ビルドで使うマクロ（EsModule.hx。4.3 節）
  Taskfile.yml       sim:build（ルートの Taskfile.yml から include する）
  dist/              JS の出力（コミットしない）
web/                 Vite + React のフロントエンド（ユーザーが書くか、ユーザーの指示で Claude が書く。frontend.md）
tests/               テスト（Claude が書く。test.md）
  programs/          手書きのテストプログラム（$readmemh 形式）
    casl2x/          CASL II/X で書いたテストプログラム（.cas。casl2x.md 5.1 節）
  runner/            テストの実行器（Haxe）
```

- テストプログラムを `sim/` の外に置くのは、段階 4 のアセンブラや RTL の線でも同じテストを使うため。
- ファイルの細かい置き方（`tests/programs/` の下を段階ごとに分けるかなど）は、作りながら決めて、ここに書き足す。
- 今は段階 1 のプログラムを `tests/programs/` に直接置く（`NN_名前.hex`。番号は簡単な命令から順）。`tests/runner/ProgramTest.hx` が、この下の `.hex` をすべて名前の順に動かし、電源オフで止まって終了コードが 0 なら合格とする。

### 4.2 道具（決定）

| 道具 | 版、選択 |
|---|---|
| Haxe | 4.3.7。lix で版とライブラリを固定する（`.haxerc`、`haxe_libraries/`） |
| Node.js | テストの実行器とフロントエンドの開発に使う（今は v26） |
| JS のパッケージマネージャ | npm |
| タスクランナー | Task（`Taskfile.yml`。ルートから `sim/` と `tests/` の Taskfile を include する） |
| Haxe のライブラリ | utest（テスト）、hxnodejs（テストの実行器から Node.js の API を使う）、formatter、checkstyle |

コマンドの一覧と、フォーマッタ・リンターの設定の意図は CLAUDE.md に書く。

### 4.3 Haxe の出力の渡し方（決定）

- コアは、追加のライブラリを使わず、Haxe の標準の JS 出力でビルドする。公開する API に `@:expose` を付ける。
- フロントエンドは、`sim/dist/` の出力を読み込んで使う。TypeScript の型定義（`.d.ts`）は、2 章の API に合わせて手で書く。
- テストの実行器は Haxe で書き、コアのソースと一緒に 1 つの JS にビルドして、Node.js で動かす。コアのクラスを直接呼ぶので、モジュールのつなぎは要らない。
- `sim/build.hxml` は、`comet2x` パッケージ全体を `include` して型検査し、`--dce full` で `sim/dist/comet2x.js` に出力する。null safety（`Strict`）を `comet2x` に掛ける。
- `sim/web.hxml` は、`build.hxml` を読み込み、下の ES モジュールで包む手順を足したもの。`task build`（`sim:build`）はこちらを使う。

**ES モジュールで包む（決定）**: Haxe の標準の出力は ES モジュールではない（`exports` か `window` に書き出す即時関数）。そこで、ビルドの後に、出力を次のように包んだファイルを `sim/dist/` に作り、フロントエンドはそれを相対パスで `import` する。

```js
const __hx = (function () { var exports = {};
/* Haxe の出力をそのまま入れる */
return exports; })();
export const Machine = __hx.Machine;   // @:expose したものを 1 行ずつ出し直す
```

- Haxe の出力は、`exports` という変数があればそこに書き出す。関数の中に `exports` を用意して受け取り、ES モジュールの `export` で出し直す。
- `export const` の行は、手書きの `.d.ts` と 1 対 1 に対応させる。
- 手書きの `.d.ts` は、`@:expose` するクラスごとに、その `.hx` の横に置いてコミットする（決定）。`Machine` は `sim/src/comet2x/Machine.d.ts`、`WebTools`（2.1 節）は `sim/src/comet2x/web/WebTools.d.ts`。公開する API を変えたときに、Haxe のソースと同じ場所で型定義も直せるようにして、追従を迷わないようにするため。
- ビルドのときに、これらの `.d.ts` をつなげて 1 つのファイルにし、包んだファイルの横に、TypeScript がそのファイルの型定義として見つける名前で置く（包んだファイルが `comet2x.mjs` なら `comet2x.d.mts`）。ファイルを分けたまま互いに参照させると、コピー先での相対パスの解決に気を使うため（決定）。この手順は、包む手順と同じ場所に置く（下記）。

**包む手順の置き場所（決定）**: Haxe のマクロ `sim/macro/EsModule.hx` に置き、`sim/web.hxml` から `--macro EsModule.register("dist/comet2x.mjs", "dist/comet2x.d.mts")` で呼ぶ。`haxe web.hxml` の 1 回で、`comet2x.js`、`comet2x.mjs`、`comet2x.d.mts` までできる。Node.js のスクリプトや npm のスクリプトを挟まない。

- `Context.onGenerate` で `@:expose` の付いたクラスを集め、`Context.onAfterGenerate` で Haxe の出力を読んで包む。
- `export const` の行は、集めたクラスから作る（手で並べない）。名前は、`@:expose` の名前（指定がなければクラスのパス）の最後の部分。`comet2x.web.WebTools` なら `WebTools`。名前が重なったらビルドを止める。並びはパスの順。
- 型定義は、集めた各クラスの `.hx` の横の `.d.ts`（拡張子を置き換えたもの）を、同じ順につなげる。`.d.ts` がなければビルドを止める。`@:expose` を足したのに型定義を書き忘れることを防ぐため。
- マクロは `comet2x` パッケージの外（`sim/macro/`、パッケージなし）に置く。`include("comet2x")` で JS の出力に入らないようにするため。
- 確認したこと（Haxe 4.3.7、Vite 6.4.6）: 開発サーバーは、このファイルを（`web/` の外にあっても）そのまま配り、Haxe を再ビルドした内容がすぐ反映される。`vite build` の結果も動く。Node.js からも ES モジュールとして直接 `import` できる。

---

## 5. 未決

| 項目 | 内容 |
|---|---|
| 書き換えの API | デバッガ用に、レジスタやメモリを書き換える API（`setGR` など）を `Machine` に持つか（2 章） |
| `Effects` の形 | 今の実装は、省略できる欄を持つ typedef（匿名の構造体）で、毎命令作り直す（3.5 節）。クラスや `@:structInit` の値にするか、1 つを使い回すかは、速さを測ってから決める |
