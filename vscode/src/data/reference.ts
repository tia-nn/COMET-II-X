// CASL II/X の命令・アセンブラ命令・マクロ・レジスタの静的リファレンス定義。
// 仕様書（docs/spec/cpu/6-instructions.md, 3-privilege.md, 2-trap.md, docs/spec/casl2x/1-assembler.md）に基づく。

export type OperandForm = "RAdrX" | "R1R2" | "AdrX" | "R" | "RCr" | "None";

export interface InstructionVariant {
  readonly form: OperandForm;
  readonly syntax: string;
  readonly words: 1 | 2;
  readonly operation: string;
}

export interface InstructionSpec {
  readonly mnemonic: string;
  readonly privileged: boolean;
  readonly summary: string;
  readonly variants: readonly InstructionVariant[];
  readonly flags: string;
}

export interface DirectiveSpec {
  readonly name: string;
  readonly syntax: string;
  readonly role: string;
  readonly constraints: string;
}

export interface StandardMacroSpec {
  readonly name: string;
  readonly syntax: string;
  readonly words: number;
  readonly summary: string;
  readonly expansion: string;
}

export interface RegisterSpec {
  readonly name: string;
  readonly description: string;
}

export interface ControlRegisterSpec {
  readonly name: string;
  readonly number: number;
  readonly bits: string;
  readonly description: string;
}

/** 基本機械語命令および追加・特権命令の一覧。 */
export const INSTRUCTIONS: readonly InstructionSpec[] = [
  {
    mnemonic: "NOP",
    privileged: false,
    summary: "何もしない（ノーオペレーション）",
    variants: [{ form: "None", syntax: "NOP", words: 1, operation: "何もしない" }],
    flags: "変化なし",
  },
  {
    mnemonic: "LD",
    privileged: false,
    summary: "メモリまたはレジスタの内容を汎用レジスタへ読み込む",
    variants: [
      { form: "RAdrX", syntax: "LD r,adr[,x]", words: 2, operation: "r ← (EA)" },
      { form: "R1R2", syntax: "LD r1,r2", words: 1, operation: "r1 ← (r2)" },
    ],
    flags: "OF = 0, SF・ZF を結果に応じて設定",
  },
  {
    mnemonic: "ST",
    privileged: false,
    summary: "汎用レジスタの内容をメモリへ格納する",
    variants: [{ form: "RAdrX", syntax: "ST r,adr[,x]", words: 2, operation: "(EA) ← (r)" }],
    flags: "変化なし",
  },
  {
    mnemonic: "LAD",
    privileged: false,
    summary: "実効アドレス EA を汎用レジスタへ設定する",
    variants: [{ form: "RAdrX", syntax: "LAD r,adr[,x]", words: 2, operation: "r ← EA" }],
    flags: "変化なし",
  },
  {
    mnemonic: "ADDA",
    privileged: false,
    summary: "符号付き（算術）加算を行う",
    variants: [
      { form: "RAdrX", syntax: "ADDA r,adr[,x]", words: 2, operation: "r ← (r) + (EA)（算術）" },
      { form: "R1R2", syntax: "ADDA r1,r2", words: 1, operation: "r1 ← (r1) + (r2)（算術）" },
    ],
    flags: "OF（-32768〜32767 を外れたら 1）・SF・ZF を設定",
  },
  {
    mnemonic: "SUBA",
    privileged: false,
    summary: "符号付き（算術）減算を行う",
    variants: [
      { form: "RAdrX", syntax: "SUBA r,adr[,x]", words: 2, operation: "r ← (r) - (EA)（算術）" },
      { form: "R1R2", syntax: "SUBA r1,r2", words: 1, operation: "r1 ← (r1) - (r2)（算術）" },
    ],
    flags: "OF（-32768〜32767 を外れたら 1）・SF・ZF を設定",
  },
  {
    mnemonic: "ADDL",
    privileged: false,
    summary: "符号なし（論理）加算を行う",
    variants: [
      { form: "RAdrX", syntax: "ADDL r,adr[,x]", words: 2, operation: "r ← (r) + (EA)（論理）" },
      { form: "R1R2", syntax: "ADDL r1,r2", words: 1, operation: "r1 ← (r1) + (r2)（論理）" },
    ],
    flags: "OF（65535 を超えたら 1）・SF・ZF を設定",
  },
  {
    mnemonic: "SUBL",
    privileged: false,
    summary: "符号なし（論理）減算を行う",
    variants: [
      { form: "RAdrX", syntax: "SUBL r,adr[,x]", words: 2, operation: "r ← (r) - (EA)（論理）" },
      { form: "R1R2", syntax: "SUBL r1,r2", words: 1, operation: "r1 ← (r1) - (r2)（論理）" },
    ],
    flags: "OF（負になったら 1）・SF・ZF を設定",
  },
  {
    mnemonic: "AND",
    privileged: false,
    summary: "ビットごとの論理積を計算する",
    variants: [
      { form: "RAdrX", syntax: "AND r,adr[,x]", words: 2, operation: "r ← (r) AND (EA)" },
      { form: "R1R2", syntax: "AND r1,r2", words: 1, operation: "r1 ← (r1) AND (r2)" },
    ],
    flags: "OF = 0, SF・ZF を結果に応じて設定",
  },
  {
    mnemonic: "OR",
    privileged: false,
    summary: "ビットごとの論理和を計算する",
    variants: [
      { form: "RAdrX", syntax: "OR r,adr[,x]", words: 2, operation: "r ← (r) OR (EA)" },
      { form: "R1R2", syntax: "OR r1,r2", words: 1, operation: "r1 ← (r1) OR (r2)" },
    ],
    flags: "OF = 0, SF・ZF を結果に応じて設定",
  },
  {
    mnemonic: "XOR",
    privileged: false,
    summary: "ビットごとの排他的論理和を計算する",
    variants: [
      { form: "RAdrX", syntax: "XOR r,adr[,x]", words: 2, operation: "r ← (r) XOR (EA)" },
      { form: "R1R2", syntax: "XOR r1,r2", words: 1, operation: "r1 ← (r1) XOR (r2)" },
    ],
    flags: "OF = 0, SF・ZF を結果に応じて設定",
  },
  {
    mnemonic: "CPA",
    privileged: false,
    summary: "符号付き（算術）比較を行う（レジスタ値は変えない）",
    variants: [
      { form: "RAdrX", syntax: "CPA r,adr[,x]", words: 2, operation: "(r) と (EA) を算術比較" },
      { form: "R1R2", syntax: "CPA r1,r2", words: 1, operation: "(r1) と (r2) を算術比較" },
    ],
    flags: "OF = 0, SF・ZF を比較結果に応じて設定",
  },
  {
    mnemonic: "CPL",
    privileged: false,
    summary: "符号なし（論理）比較を行う（レジスタ値は変えない）",
    variants: [
      { form: "RAdrX", syntax: "CPL r,adr[,x]", words: 2, operation: "(r) と (EA) を論理比較" },
      { form: "R1R2", syntax: "CPL r1,r2", words: 1, operation: "(r1) と (r2) を論理比較" },
    ],
    flags: "OF = 0, SF・ZF を比較結果に応じて設定",
  },
  {
    mnemonic: "SLA",
    privileged: false,
    summary: "符号ビットを保ったまま左へ算術シフトする",
    variants: [{ form: "RAdrX", syntax: "SLA r,adr[,x]", words: 2, operation: "r の bit14〜0 を EA ビット左シフト" }],
    flags: "OF = 最後に押し出されたビット（シフト数 0 なら 0）, SF・ZF を設定",
  },
  {
    mnemonic: "SRA",
    privileged: false,
    summary: "符号ビットを保ったまま右へ算術シフトする",
    variants: [{ form: "RAdrX", syntax: "SRA r,adr[,x]", words: 2, operation: "r を EA ビット算術右シフト（符号拡張）" }],
    flags: "OF = 最後に押し出されたビット（シフト数 0 なら 0）, SF・ZF を設定",
  },
  {
    mnemonic: "SLL",
    privileged: false,
    summary: "16 ビット全体を左へ論理シフトする",
    variants: [{ form: "RAdrX", syntax: "SLL r,adr[,x]", words: 2, operation: "r を EA ビット論理左シフト" }],
    flags: "OF = 最後に押し出されたビット（シフト数 0 なら 0）, SF・ZF を設定",
  },
  {
    mnemonic: "SRL",
    privileged: false,
    summary: "16 ビット全体を右へ論理シフトする",
    variants: [{ form: "RAdrX", syntax: "SRL r,adr[,x]", words: 2, operation: "r を EA ビット論理右シフト" }],
    flags: "OF = 最後に押し出されたビット（シフト数 0 なら 0）, SF・ZF を設定",
  },
  {
    mnemonic: "JMI",
    privileged: false,
    summary: "負（SF = 1）のとき EA へ分岐する",
    variants: [{ form: "AdrX", syntax: "JMI adr[,x]", words: 2, operation: "SF = 1 なら PR ← EA" }],
    flags: "変化なし",
  },
  {
    mnemonic: "JNZ",
    privileged: false,
    summary: "非ゼロ（ZF = 0）のとき EA へ分岐する",
    variants: [{ form: "AdrX", syntax: "JNZ adr[,x]", words: 2, operation: "ZF = 0 なら PR ← EA" }],
    flags: "変化なし",
  },
  {
    mnemonic: "JZE",
    privileged: false,
    summary: "ゼロ（ZF = 1）のとき EA へ分岐する",
    variants: [{ form: "AdrX", syntax: "JZE adr[,x]", words: 2, operation: "ZF = 1 なら PR ← EA" }],
    flags: "変化なし",
  },
  {
    mnemonic: "JUMP",
    privileged: false,
    summary: "無条件で EA へ分岐する",
    variants: [{ form: "AdrX", syntax: "JUMP adr[,x]", words: 2, operation: "PR ← EA" }],
    flags: "変化なし",
  },
  {
    mnemonic: "JPL",
    privileged: false,
    summary: "正（SF = 0 かつ ZF = 0）のとき EA へ分岐する",
    variants: [{ form: "AdrX", syntax: "JPL adr[,x]", words: 2, operation: "SF = 0 かつ ZF = 0 なら PR ← EA" }],
    flags: "変化なし",
  },
  {
    mnemonic: "JOV",
    privileged: false,
    summary: "オーバーフロー（OF = 1）のとき EA へ分岐する",
    variants: [{ form: "AdrX", syntax: "JOV adr[,x]", words: 2, operation: "OF = 1 なら PR ← EA" }],
    flags: "変化なし",
  },
  {
    mnemonic: "PUSH",
    privileged: false,
    summary: "実効アドレス EA そのものをスタックへ積む",
    variants: [{ form: "AdrX", syntax: "PUSH adr[,x]", words: 2, operation: "SP ← (SP) - 1, (SP) ← EA" }],
    flags: "変化なし",
  },
  {
    mnemonic: "POP",
    privileged: false,
    summary: "スタックの最上段から取り出してレジスタへ入れる",
    variants: [{ form: "R", syntax: "POP r", words: 1, operation: "r ← ((SP)), SP ← (SP) + 1" }],
    flags: "変化なし",
  },
  {
    mnemonic: "CALL",
    privileged: false,
    summary: "戻り番地をスタックへ積んでサブルーチンを呼び出す",
    variants: [{ form: "AdrX", syntax: "CALL adr[,x]", words: 2, operation: "SP ← (SP) - 1, (SP) ← (PR), PR ← EA" }],
    flags: "変化なし",
  },
  {
    mnemonic: "RET",
    privileged: false,
    summary: "スタックから戻り番地を取り出してサブルーチンから戻る",
    variants: [{ form: "None", syntax: "RET", words: 1, operation: "PR ← ((SP)), SP ← (SP) + 1" }],
    flags: "変化なし",
  },
  {
    mnemonic: "SVC",
    privileged: false,
    summary: "スーパバイザコール（ベクタ 4 番のトラップを発生させる）",
    variants: [{ form: "AdrX", syntax: "SVC adr[,x]", words: 2, operation: "付随情報 EA でベクタ 4 番のトラップへ進入" }],
    flags: "変化なし（トラップ進入時の値が保存される）",
  },
  {
    mnemonic: "LDC",
    privileged: true,
    summary: "制御レジスタの値を汎用レジスタへ読み出す",
    variants: [{ form: "RCr", syntax: "LDC r,cr", words: 1, operation: "r ← 制御レジスタ cr" }],
    flags: "変化なし",
  },
  {
    mnemonic: "STC",
    privileged: true,
    summary: "汎用レジスタの値を制御レジスタへ書き込む",
    variants: [{ form: "RCr", syntax: "STC r,cr", words: 1, operation: "制御レジスタ cr ← r" }],
    flags: "変化なし",
  },
  {
    mnemonic: "IRET",
    privileged: true,
    summary: "トラップフレームを取り出してトラップから復帰する",
    variants: [{ form: "None", syntax: "IRET", words: 1, operation: "トラップフレームから PR・FR・SP（ユーザーモード復帰時）を復元" }],
    flags: "トラップフレームの FR に戻る",
  },
  {
    mnemonic: "EI",
    privileged: true,
    summary: "外部割り込みを許可する（直後 1 命令の間は割り込み遅延シャドウ）",
    variants: [{ form: "None", syntax: "EI", words: 1, operation: "FR の IF ← 1" }],
    flags: "OF・SF・ZF は変化なし（IF ← 1）",
  },
  {
    mnemonic: "DI",
    privileged: true,
    summary: "外部割り込みを禁止する",
    variants: [{ form: "None", syntax: "DI", words: 1, operation: "FR の IF ← 0" }],
    flags: "OF・SF・ZF は変化なし（IF ← 0）",
  },
  {
    mnemonic: "HLT",
    privileged: true,
    summary: "次の割り込みを受け付けるまで CPU を待機させる",
    variants: [{ form: "None", syntax: "HLT", words: 1, operation: "割り込み待ち（IF = 0 の場合はデッドロック停止）" }],
    flags: "変化なし",
  },
];

/** アセンブラ命令（擬似命令）の一覧。 */
export const DIRECTIVES: readonly DirectiveSpec[] = [
  {
    name: "START",
    syntax: "入口名 START [実行開始番地]",
    role: "プログラムの開始を宣言し、入口名を公開する。",
    constraints: "入口名（ラベル）は必須。実行開始番地には同プログラム内のラベルのみ指定可（入口名自身は不可）。ワードを配置しない。",
  },
  {
    name: "END",
    syntax: "END",
    role: "プログラムまたはマクロ定義の終了を表す。プログラム末ではリテラルをこの直前に配置する。",
    constraints: "ラベルおよびオペランドは記述不可。ワードを直接配置しない。",
  },
  {
    name: "DS",
    syntax: "[ラベル] DS 語数",
    role: "指定した語数ぶんの領域を確保する（イメージ上は 0 埋め）。",
    constraints: "語数は 0 以上の 10 進定数のみ。ラベルは先頭番地を指す。マクロ本体内では使用不可。",
  },
  {
    name: "DC",
    syntax: "[ラベル] DC 定数[,定数]...",
    role: "10 進定数・16 進定数・文字定数・アドレス定数（ラベル）を連続したワードとして配置する。",
    constraints: "リテラル（=）と汎用レジスタ名（GR0〜GR7）は指定不可。ラベル可。マクロ本体内では使用不可。",
  },
  {
    name: "ORG",
    syntax: "[ラベル] ORG 相対番地",
    role: "次に配置するワードの、プログラム先頭（START）からの相対番地を指定する。",
    constraints: "相対番地は 0〜65535 の 10 進・16 進定数（ラベル不可）。既に使用済みの番地へ重ね書きは不可。マクロ本体内では使用不可。",
  },
  {
    name: "GLOBAL",
    syntax: "GLOBAL ラベル[,ラベル]...",
    role: "同プログラム内で定義したラベルを他プログラムから参照できるよう公開する。",
    constraints: "ラベル（行頭）は記述不可。未定義ラベルは指定不可。ワード配置や番地進行を行わない。マクロ本体内では使用不可。",
  },
  {
    name: "MACRO",
    syntax: "マクロ名 MACRO [&仮引数[,&仮引数]...]",
    role: "複数命令の定型列をマクロとして定義する。",
    constraints: "マクロ名（ラベル）は必須。プログラム（START〜END）の外に記述する。本体は機械語命令のみ（ラベル・擬似命令・マクロ呼出不可）。",
  },
];

/** 標準マクロの一覧（段階 4）。 */
export const STANDARD_MACROS: readonly StandardMacroSpec[] = [
  {
    name: "RPUSH",
    syntax: "RPUSH",
    words: 14,
    summary: "汎用レジスタ GR1〜GR7 を順にスタックへ退避する（FR は変化なし）。",
    expansion: "PUSH 0,GR1 / PUSH 0,GR2 / PUSH 0,GR3 / PUSH 0,GR4 / PUSH 0,GR5 / PUSH 0,GR6 / PUSH 0,GR7",
  },
  {
    name: "RPOP",
    syntax: "RPOP",
    words: 7,
    summary: "スタックから汎用レジスタ GR7〜GR1 を逆順に復元する（FR は変化なし）。",
    expansion: "POP GR7 / POP GR6 / POP GR5 / POP GR4 / POP GR3 / POP GR2 / POP GR1",
  },
];

/** 汎用レジスタの一覧。 */
export const GENERAL_REGISTERS: readonly RegisterSpec[] = [
  { name: "GR0", description: "16 ビット汎用レジスタ 0（指標レジスタ `x` には使えない）" },
  { name: "GR1", description: "16 ビット汎用レジスタ 1（指標レジスタにも使用可能）" },
  { name: "GR2", description: "16 ビット汎用レジスタ 2（指標レジスタにも使用可能）" },
  { name: "GR3", description: "16 ビット汎用レジスタ 3（指標レジスタにも使用可能）" },
  { name: "GR4", description: "16 ビット汎用レジスタ 4（指標レジスタにも使用可能）" },
  { name: "GR5", description: "16 ビット汎用レジスタ 5（指標レジスタにも使用可能）" },
  { name: "GR6", description: "16 ビット汎用レジスタ 6（指標レジスタにも使用可能）" },
  { name: "GR7", description: "16 ビット汎用レジスタ 7（指標レジスタにも使用可能）" },
];

/** 制御レジスタの一覧（CPU 仕様 3.3 節）。 */
export const CONTROL_REGISTERS: readonly ControlRegisterSpec[] = [
  { name: "SP", number: 0, bits: "16 ビット（bit15〜0）", description: "スタックポインタ（現在のモードのスタック最上段）" },
  { name: "VTB", number: 1, bits: "12 ビット（bit15〜4、下位 4 ビットは常に 0）", description: "ベクタ表の先頭番地" },
  { name: "KSP", number: 2, bits: "16 ビット（bit15〜0）", description: "ユーザーモードからのトラップ進入時に SP へ設定するカーネルスタックポインタ" },
  { name: "DSP", number: 3, bits: "16 ビット（bit15〜0）", description: "ダブルフォルト進入時に SP へ設定する専用スタックポインタ" },
];

export const INSTRUCTION_MAP = new Map<string, InstructionSpec>(INSTRUCTIONS.map((item) => [item.mnemonic, item]));
export const DIRECTIVE_MAP = new Map<string, DirectiveSpec>(DIRECTIVES.map((item) => [item.name, item]));
export const STANDARD_MACRO_MAP = new Map<string, StandardMacroSpec>(STANDARD_MACROS.map((item) => [item.name, item]));
export const GENERAL_REGISTER_MAP = new Map<string, RegisterSpec>(GENERAL_REGISTERS.map((item) => [item.name, item]));
export const CONTROL_REGISTER_MAP = new Map<string, ControlRegisterSpec>(CONTROL_REGISTERS.map((item) => [item.name, item]));

/** オペランドを取らない命令・擬似命令・標準マクロ（`;` 以降のみをコメントとみなす）。 */
export const NO_OPERAND_OPS = new Set<string>(["NOP", "RET", "IRET", "EI", "DI", "HLT", "END", "RPUSH", "RPOP"]);

/** 第 2 オペランドに制御レジスタを取る命令。 */
export const CONTROL_REG_OPS = new Set<string>(["LDC", "STC"]);

/** `r1,r2` と `r,adr[,x]` の両方を取る命令（第 2 オペランドで GR とアドレス候補を提示する）。 */
export const R1R2_OR_RADRX_OPS = new Set<string>(["LD", "ADDA", "SUBA", "ADDL", "SUBL", "AND", "OR", "XOR", "CPA", "CPL"]);

/** アセンブラ命令のうちプログラム（START〜END）内でのみ使える命令（補完用）。 */
export const IN_PROGRAM_DIRECTIVES = ["END", "DS", "DC", "ORG", "GLOBAL"] as const;

/** プログラム外（ブロック外）で書ける命令。 */
export const OUTSIDE_BLOCK_DIRECTIVES = ["START", "MACRO"] as const;

/** 汎用レジスタ名かどうか。 */
export function isGeneralRegisterName(name: string): boolean {
  return GENERAL_REGISTER_MAP.has(name);
}
