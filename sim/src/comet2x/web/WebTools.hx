package comet2x.web;

import comet2x.bus.Bus;
import comet2x.core.Decoder;
import comet2x.core.Instruction;
import comet2x.loader.ReadMemH;
import comet2x.utils.Word;

/**
	フロントエンドの表示に要るものをまとめた API（docs/design/basic/simulator.md 2 章）。
	状態を持たない static の関数だけ。受け渡しはプレーンな値（数値、文字列、数値の配列）に限る。
	`$readmemh` の解析は `ReadMemH`、デコードは `Decoder` を使い、表を 1 つに保つ。
**/
@:expose
class WebTools {
	/**
		第 1 ワードから命令の長さを返す。不正かどうかは第 1 ワードだけで決まる。
		@param first 下位 16 ビットだけを使う
		@return 1 か 2。不正命令なら 0
	**/
	public static function instructionLength(first:Int):Int {
		return switch (Decoder.decode(first)) {
			case Complete(_): 1;
			case NeedAdr(_): 2;
			case Illegal: 0;
		}
	}

	/**
		1 命令を文字列にする（`LAD GR1,#0041`、`ADDA GR1,GR2`、`LD GR1,#0060,GR2` の形）。
		番地は `#` 付きの 16 進 4 桁。指標が 0 なら書かない。不正命令は `DC #F000` のようにデータとして書く。
		@param first 第 1 ワード。下位 16 ビットだけを使う
		@param second 第 2 ワード。1 ワード長の命令では使わない
	**/
	public static function disassemble(first:Int, second:Int):String {
		return switch (Decoder.decode(first)) {
			case Complete(inst): format(inst);
			case NeedAdr(build): format(build(second));
			case Illegal: 'DC ${hex(first)}';
		}
	}

	/**
		`$readmemh` の行ごとの番地を返す。ワードの行はその番地、`@` の行、コメントの行、空の行は -1。
		行は `\n` で分ける（`loadImage` と同じ）ので、配列の長さは `\n` の数 + 1。
		@throws comet2x.loader.ReadMemH.ImageFormatError 形式の誤り（`Machine.loadImage` と同じ）
	**/
	public static function imageLineAddresses(text:String):Array<Int> {
		final words = ReadMemH.parse(text, Bus.MEMORY_SIZE);
		final addresses = [for (_ in 0...text.split("\n").length) -1];
		for (w in words) {
			addresses[w.line - 1] = w.addr;
		}
		return addresses;
	}

	static function format(inst:Instruction):String {
		return switch (inst) {
			case Nop: "NOP";
			case Ld(r, src): 'LD ${gr(r)},${regOrMem(src)}';
			case St(r, ea): 'ST ${gr(r)},${eaText(ea)}';
			case Lad(r, ea): 'LAD ${gr(r)},${eaText(ea)}';
			case Alu(kind, r, src): '${aluName(kind)} ${gr(r)},${regOrMem(src)}';
			case Compare(kind, r, src): '${compareName(kind)} ${gr(r)},${regOrMem(src)}';
			case Shift(kind, r, ea): '${shiftName(kind)} ${gr(r)},${eaText(ea)}';
			case Branch(kind, ea): '${branchName(kind)} ${eaText(ea)}';
			case Push(ea): 'PUSH ${eaText(ea)}';
			case Pop(r): 'POP ${gr(r)}';
			case Call(ea): 'CALL ${eaText(ea)}';
			case Ret: "RET";
			case Svc(ea): 'SVC ${eaText(ea)}';
			case Ldc(r, cr): 'LDC ${gr(r)},${crName(cr)}';
			case Stc(r, cr): 'STC ${gr(r)},${crName(cr)}';
			case Iret: "IRET";
			case Ei: "EI";
			case Di: "DI";
			case Hlt: "HLT";
		}
	}

	/** 制御レジスタの名前（CPU 仕様 3.3 節）。 **/
	static function crName(cr:ControlRegister):String {
		return switch (cr) {
			case Sp: "SP";
			case Vtb: "VTB";
			case Ksp: "KSP";
			case Dsp: "DSP";
		}
	}

	static function aluName(kind:AluKind):String {
		return switch (kind) {
			case Adda: "ADDA";
			case Suba: "SUBA";
			case Addl: "ADDL";
			case Subl: "SUBL";
			case And: "AND";
			case Or: "OR";
			case Xor: "XOR";
		}
	}

	static function compareName(kind:CompareKind):String {
		return switch (kind) {
			case Cpa: "CPA";
			case Cpl: "CPL";
		}
	}

	static function shiftName(kind:ShiftKind):String {
		return switch (kind) {
			case Sla: "SLA";
			case Sra: "SRA";
			case Sll: "SLL";
			case Srl: "SRL";
		}
	}

	static function branchName(kind:BranchKind):String {
		return switch (kind) {
			case Jmi: "JMI";
			case Jnz: "JNZ";
			case Jze: "JZE";
			case Jump: "JUMP";
			case Jpl: "JPL";
			case Jov: "JOV";
		}
	}

	static function regOrMem(src:RegOrMem):String {
		return switch (src) {
			case Reg(r): gr(r);
			case Mem(ea): eaText(ea);
		}
	}

	/** `#adr` か `#adr,GRx`。指標が 0 なら書かない。 **/
	static function eaText(ea:Ea):String {
		return ea.x == 0 ? hex(ea.adr) : '${hex(ea.adr)},${gr(ea.x)}';
	}

	static function gr(r:GrIndex):String {
		return 'GR$r';
	}

	static function hex(w:Word):String {
		return w.toString("#");
	}
}
