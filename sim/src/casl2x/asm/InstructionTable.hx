package casl2x.asm;

/** 機械語命令のオペランドの形（docs/design/detail/casl2x.md 3.2 節）。 **/
enum Form {
	/** `r,adr[,x]`。2 ワード **/
	RAdrX;

	/** `r1,r2`。1 ワード **/
	R1R2;

	/** `adr[,x]`。2 ワード **/
	AdrX;

	/** `r`。1 ワード **/
	R;

	/** `r,cr`（制御レジスタの名前）。1 ワード **/
	RCr;

	/** オペランドなし。1 ワード **/
	None;
}

typedef InstructionDef = {
	final mnemonic:String;
	final form:Form;
	final opcode:Int;
}

typedef ControlRegisterDef = {
	final name:String;
	final number:Int;
}

/**
	機械語命令の表（docs/design/detail/casl2x.md 3.1 節）。全体の仕様 2.4 節と CPU 仕様 6.1 節の表と、1 行ずつ見比べられるように並べる。
	データだけを置き、形の選び方やエンコードは `Encoder` に置く。シミュレータの `Decoder` とは表を共有しない。
**/
class InstructionTable {
	/** 同じニーモニックで 2 つの形を持つものは、2 行書く。 **/
	public static final INSTRUCTIONS:Array<InstructionDef> = [
		{mnemonic: "NOP", form: None, opcode: 0x00},
		// ロード、ストア、ロードアドレス
		{mnemonic: "LD", form: RAdrX, opcode: 0x10},
		{mnemonic: "ST", form: RAdrX, opcode: 0x11},
		{mnemonic: "LAD", form: RAdrX, opcode: 0x12},
		{mnemonic: "LD", form: R1R2, opcode: 0x14},
		// 算術、論理演算
		{mnemonic: "ADDA", form: RAdrX, opcode: 0x20},
		{mnemonic: "SUBA", form: RAdrX, opcode: 0x21},
		{mnemonic: "ADDL", form: RAdrX, opcode: 0x22},
		{mnemonic: "SUBL", form: RAdrX, opcode: 0x23},
		{mnemonic: "ADDA", form: R1R2, opcode: 0x24},
		{mnemonic: "SUBA", form: R1R2, opcode: 0x25},
		{mnemonic: "ADDL", form: R1R2, opcode: 0x26},
		{mnemonic: "SUBL", form: R1R2, opcode: 0x27},
		{mnemonic: "AND", form: RAdrX, opcode: 0x30},
		{mnemonic: "OR", form: RAdrX, opcode: 0x31},
		{mnemonic: "XOR", form: RAdrX, opcode: 0x32},
		{mnemonic: "AND", form: R1R2, opcode: 0x34},
		{mnemonic: "OR", form: R1R2, opcode: 0x35},
		{mnemonic: "XOR", form: R1R2, opcode: 0x36},
		// 比較
		{mnemonic: "CPA", form: RAdrX, opcode: 0x40},
		{mnemonic: "CPL", form: RAdrX, opcode: 0x41},
		{mnemonic: "CPA", form: R1R2, opcode: 0x44},
		{mnemonic: "CPL", form: R1R2, opcode: 0x45},
		// シフト
		{mnemonic: "SLA", form: RAdrX, opcode: 0x50},
		{mnemonic: "SRA", form: RAdrX, opcode: 0x51},
		{mnemonic: "SLL", form: RAdrX, opcode: 0x52},
		{mnemonic: "SRL", form: RAdrX, opcode: 0x53},
		// 分岐
		{mnemonic: "JMI", form: AdrX, opcode: 0x61},
		{mnemonic: "JNZ", form: AdrX, opcode: 0x62},
		{mnemonic: "JZE", form: AdrX, opcode: 0x63},
		{mnemonic: "JUMP", form: AdrX, opcode: 0x64},
		{mnemonic: "JPL", form: AdrX, opcode: 0x65},
		{mnemonic: "JOV", form: AdrX, opcode: 0x66},
		// スタック、コール、リターン
		{mnemonic: "PUSH", form: AdrX, opcode: 0x70},
		{mnemonic: "POP", form: R, opcode: 0x71},
		{mnemonic: "CALL", form: AdrX, opcode: 0x80},
		{mnemonic: "RET", form: None, opcode: 0x81},
		// 追加命令（CPU 仕様 6.1 節）
		{mnemonic: "LDC", form: RCr, opcode: 0x90},
		{mnemonic: "STC", form: RCr, opcode: 0x91},
		{mnemonic: "IRET", form: None, opcode: 0xA0},
		{mnemonic: "EI", form: None, opcode: 0xA1},
		{mnemonic: "DI", form: None, opcode: 0xA2},
		{mnemonic: "HLT", form: None, opcode: 0xA3},
		// その他
		{mnemonic: "SVC", form: AdrX, opcode: 0xF0},
	];

	/** 制御レジスタの名前と番号（CPU 仕様 3.3 節）。 **/
	public static final CONTROL_REGISTERS:Array<ControlRegisterDef> = [
		{name: "SP", number: 0},
		{name: "VTB", number: 1},
		{name: "KSP", number: 2},
		{name: "DSP", number: 3},
	];

	static var byMnemonic:Null<Map<String, Array<InstructionDef>>> = null;

	/** @return そのニーモニックの形の一覧（表に書いた順）。機械語命令でなければ null **/
	public static function lookup(mnemonic:String):Null<Array<InstructionDef>> {
		var map = byMnemonic;
		if (map == null) {
			map = new Map();
			for (def in INSTRUCTIONS) {
				final defs = map.get(def.mnemonic);
				if (defs == null) {
					map.set(def.mnemonic, [def]);
				} else {
					defs.push(def);
				}
			}
			byMnemonic = map;
		}
		return map.get(mnemonic);
	}

	/** @return 制御レジスタの番号。名前でなければ null **/
	public static function controlRegister(name:String):Null<Int> {
		for (cr in CONTROL_REGISTERS) {
			if (cr.name == name) {
				return cr.number;
			}
		}
		return null;
	}

	public static function length(form:Form):Int {
		return switch (form) {
			case RAdrX | AdrX: 2;
			case R1R2 | R | RCr | None: 1;
		}
	}
}
