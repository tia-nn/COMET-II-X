package casl2x.asm;

import casl2x.asm.InstructionTable.Form;
import casl2x.asm.InstructionTable.InstructionDef;
import casl2x.syntax.Parser.Report;
import casl2x.syntax.Statement;

/** `adr` に入れるもの。番地の決まっていないもの（ラベル、リテラル）は `ProgramBuilder` が後埋めする。 **/
enum AdrValue {
	Fixed(value:Int);
	LabelRef(name:String);
	LiteralRef(inner:Operand, text:String);
}

/** 機械語命令 1 つをエンコードした結果。 **/
typedef Encoded = {
	/** エラーがなければ true。 **/
	final ok:Bool;

	/** 命令の長さ。エラーのある文でも、形が決まればその長さ（docs/design/detail/casl2x.md 2.2 節）。決まらなければ 0。 **/
	final length:Int;

	final first:Int;

	/** 2 ワード命令の第 2 ワード。1 ワード命令とエラーのときは null。 **/
	final adr:Null<AdrValue>;

	/** `adr` のオペランドの列（後埋めのエラー用）。 **/
	final adrColumn:Int;
}

private typedef Checked = {
	final values:Array<Int>;
	var adr:Null<AdrValue>;
	var adrColumn:Int;
}

/** オペランドの位置ごとに受け付けるもの。 **/
private enum Slot {
	SReg; // GR0〜GR7
	SIndex; // GR1〜GR7
	SAdr; // 10 進定数、16 進定数、ラベル、リテラル
	SCr; // 制御レジスタの名前
}

/**
	形を選び、オペランドを確かめて、機械語命令をワードにする（docs/design/detail/casl2x.md 3.2〜3.4 節）。
	第 1 ワードは `OP << 8 | A << 4 | B`、第 2 ワードは `adr`。使わないフィールドは 0。
**/
class Encoder {
	public static function encode(st:Statement, defs:Array<InstructionDef>, report:Report):Encoded {
		final def = chooseForm(st, defs);
		if (def == null) {
			report(st.opColumn, formMessage(st.op, defs));
			return failed(0);
		}
		final length = InstructionTable.length(def.form);
		final checked = checkOperands(st, def.form, defs, report);
		if (checked == null) {
			return failed(length);
		}
		final values = checked.values;
		final first = (def.opcode << 8) | (fieldA(def.form, values) << 4) | fieldB(def.form, values);
		return {
			ok: true,
			length: length,
			first: first,
			adr: checked.adr,
			adrColumn: checked.adrColumn
		};
	}

	/**
		オペランドを位置ごとに確かめる。最初に合わなかったところでエラーにする。
		足りなければ命令コードの列、多すぎれば余分なオペランドの列（3.4 節）。
		@return 合わなければ null。`values` は位置ごとの GR や制御レジスタの番号（`adr` の位置は 0）
	**/
	static function checkOperands(st:Statement, form:Form, defs:Array<InstructionDef>, report:Report):Null<Checked> {
		final slots = slotsOf(form);
		final checked:Checked = {values: [], adr: null, adrColumn: 0};
		final n = st.operands.length;
		for (i in 0...Std.int(Math.max(n, requiredCount(form)))) {
			if (i >= n) {
				report(st.opColumn, formMessage(st.op, defs));
				return null;
			}
			final item = st.operands[i];
			if (item.operand == Invalid) {
				return null; // 字句の段で報告済み。余分な項でも、同じ項のエラーを重ねない
			}
			if (i >= slots.length) {
				report(item.column, formMessage(st.op, defs));
				return null;
			}
			final slot = slots[i];
			if (slot == SAdr) {
				final value = adrValue(item.operand);
				if (value == null) {
					report(item.column, formMessage(st.op, defs));
					return null;
				}
				checked.adr = value;
				checked.adrColumn = item.column;
				checked.values.push(0);
				continue;
			}
			final message = checkRegister(slot, item.operand, st.op, defs);
			if (message != null) {
				report(item.column, message);
				return null;
			}
			checked.values.push(registerValue(item.operand));
		}
		return checked;
	}

	/**
		形が 2 つあるニーモニックは、第 2 オペランドが GR の名前なら `R1R2`、そうでなければ `RAdrX`（3.3 節）。
		@return 決まらなければ（オペランドが 1 つ以下）null
	**/
	static function chooseForm(st:Statement, defs:Array<InstructionDef>):Null<InstructionDef> {
		if (defs.length == 1) {
			return defs[0];
		}
		if (st.operands.length < 2) {
			return null;
		}
		final wanted = switch (st.operands[1].operand) {
			case Gr(_): R1R2;
			case _: RAdrX;
		}
		for (def in defs) {
			if (def.form == wanted) {
				return def;
			}
		}
		return null;
	}

	static function slotsOf(form:Form):Array<Slot> {
		return switch (form) {
			case RAdrX: [SReg, SAdr, SIndex];
			case R1R2: [SReg, SReg];
			case AdrX: [SAdr, SIndex];
			case R: [SReg];
			case RCr: [SReg, SCr];
			case None: [];
		}
	}

	/** 省略できない位置の数。`x` だけが省略できる。 **/
	static function requiredCount(form:Form):Int {
		return switch (form) {
			case RAdrX | R1R2 | RCr: 2;
			case AdrX | R: 1;
			case None: 0;
		}
	}

	static function adrValue(operand:Operand):Null<AdrValue> {
		return switch (operand) {
			case Dec(low, _): Fixed(low);
			case Hex(value): Fixed(value);
			case Label(name): LabelRef(name);
			case Literal(inner, text): LiteralRef(inner, text);
			case _: null;
		}
	}

	/** @return 合わなければエラーの文。合えば null **/
	static function checkRegister(slot:Slot, operand:Operand, op:String, defs:Array<InstructionDef>):Null<String> {
		return switch [slot, operand] {
			case [SIndex, Gr(0)]: "指標レジスタには GR1〜GR7 を書く（GR0 は書けない）";
			case [SReg | SIndex, Gr(_)]: null;
			case [SCr, Label(name)] if (InstructionTable.controlRegister(name) != null): null;
			case [SCr, Label(_)]: "制御レジスタの名前は " + [for (cr in InstructionTable.CONTROL_REGISTERS) cr.name].join("、") + " のどれか";
			case _: formMessage(op, defs);
		}
	}

	static function registerValue(operand:Operand):Int {
		return switch (operand) {
			case Gr(n): n;
			case Label(name):
				final number = InstructionTable.controlRegister(name);
				number != null ? number : 0;
			case _: 0;
		}
	}

	static function fieldA(form:Form, values:Array<Int>):Int {
		return switch (form) {
			case RAdrX | R1R2 | R | RCr: values[0];
			case AdrX | None: 0;
		}
	}

	static function fieldB(form:Form, values:Array<Int>):Int {
		return switch (form) {
			case RAdrX: values.length > 2 ? values[2] : 0;
			case R1R2 | RCr: values[1];
			case AdrX: values.length > 1 ? values[1] : 0;
			case R | None: 0;
		}
	}

	/** そのニーモニックが受け付ける形を、表から作って示す（3.4 節）。例: 「LD のオペランドは r,adr[,x] か r1,r2」 **/
	public static function formMessage(op:String, defs:Array<InstructionDef>):String {
		if (defs.length == 1 && defs[0].form == None) {
			return '$op にオペランドはない';
		}
		final forms = [for (def in defs) formText(def.form)];
		return '$op のオペランドは ${forms.join(" か ")}';
	}

	static function formText(form:Form):String {
		return switch (form) {
			case RAdrX: "r,adr[,x]";
			case R1R2: "r1,r2";
			case AdrX: "adr[,x]";
			case R: "r";
			case RCr: "r,cr";
			case None: "なし";
		}
	}

	static function failed(length:Int):Encoded {
		return {
			ok: false,
			length: length,
			first: 0,
			adr: null,
			adrColumn: 0
		};
	}
}
