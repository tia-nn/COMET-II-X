package comet2x.core;

import comet2x.utils.Word;

/** GR の番号（0〜7）。 **/
typedef GrIndex = Int;

/**
	`adr,x` の形のオペランド。実効アドレスは `adr` に GR`x` の値を足したもの（`x` = 0 は指標なし）。
	実効アドレスの番地を読み書きするか、実効アドレスそのものを値として使うかは、`Instruction` のコンストラクタで決まる。
**/
typedef Ea = {final adr:Word; final x:GrIndex;};

/** 演算の相手。`r1,r2` の形なら `Reg`、`r,adr,x` の形なら `Mem`（実効アドレスの番地の内容）。 **/
enum RegOrMem {
	Reg(r:GrIndex);
	Mem(ea:Ea);
}

/** デコードした命令。形式ではなく意味で分ける（docs/design/detail/simulator.md 2.4 節）。 **/
enum Instruction {
	Nop; // 00
	Ld(r:GrIndex, src:RegOrMem); // 10, 14
	St(r:GrIndex, ea:Ea); // 11
	Lad(r:GrIndex, ea:Ea); // 12
	Alu(kind:AluKind, r:GrIndex, src:RegOrMem); // 20–27, 30–36
	Compare(kind:CompareKind, r:GrIndex, src:RegOrMem); // 40–45
	Shift(kind:ShiftKind, r:GrIndex, ea:Ea); // 50–53
	Branch(kind:BranchKind, ea:Ea); // 61–66
	Push(ea:Ea); // 70
	Pop(r:GrIndex); // 71
	Call(ea:Ea); // 80
	Ret; // 81
	Svc(ea:Ea); // F0
	Ldc(r:GrIndex, cr:ControlRegister); // 90
	Stc(r:GrIndex, cr:ControlRegister); // 91
	Iret; // A0
	Ei; // A1
	Di; // A2
	Hlt; // A3
}

/** 制御レジスタ（CPU 仕様 3.3 節）。コメントは番号。 **/
enum ControlRegister {
	Sp; // 0
	Vtb; // 1
	Ksp; // 2
	Dsp; // 3
}

/** 結果を GR に書く演算（加減算と論理演算）の種類。 **/
enum AluKind {
	Adda;
	Suba;
	Addl;
	Subl;
	And;
	Or;
	Xor;
}

/** 比較命令の種類。GR は変えず、SF と ZF を設定し、OF を 0 にする。 **/
enum CompareKind {
	/** `CPA`（40、44）。符号付きで比べる。 **/
	Cpa;

	/** `CPL`（41、45）。符号なしで比べる。 **/
	Cpl;
}

/** シフト命令の種類。シフト数は EA の値（CPU 仕様 6.4 節）。 **/
enum ShiftKind {
	/** `SLA`（50）。bit15 を保ち、bit14〜0 を左へ。 **/
	Sla;

	/** `SRA`（51）。bit15 を保ち、bit14〜0 を右へ。空いたところには bit15 と同じ値を入れる。 **/
	Sra;

	/** `SLL`（52）。全体を左へ。 **/
	Sll;

	/** `SRL`（53）。全体を右へ。 **/
	Srl;
}

/** 分岐命令の種類。分岐の条件を表す。 **/
enum BranchKind {
	/** `JMI`（61）。SF = 1。 **/
	Jmi;

	/** `JNZ`（62）。ZF = 0。 **/
	Jnz;

	/** `JZE`（63）。ZF = 1。 **/
	Jze;

	/** `JUMP`（64）。無条件。 **/
	Jump;

	/** `JPL`（65）。SF = 0 かつ ZF = 0。 **/
	Jpl;

	/** `JOV`（66）。OF = 1。 **/
	Jov;
}
