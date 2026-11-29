package casl2x.asm;

import casl2x.syntax.Parser.Report;
import casl2x.syntax.Statement;

/** マクロを展開した命令 1 つ。 **/
typedef Expanded = {
	final statement:Statement;

	/** イメージのコメントに書く展開形（`PUSH 0,GR1 (RPUSH)`。CASL II/X 仕様 2.4 節）。 **/
	final text:String;
}

/**
	マクロ命令の展開（docs/design/casl2x.md 3.5 節、CASL II/X 仕様 1.7 節）。
	展開した文は、機械語命令と同じ表、同じ処理に通す。`IN` / `OUT` は段階 5 まで扱わない（`Assembler` がエラーにする）。
**/
class Macro {
	public static function isMacro(op:String):Bool {
		return op == "RPUSH" || op == "RPOP";
	}

	/**
		展開した文の `line` は元の行。ラベルは付けない（マクロのラベルは、`Assembler` が展開した最初の命令の番地で定義する）。
		オペランドを書いていればエラーを報告し、展開はそのまま返す。
	**/
	public static function expand(st:Statement, report:Report):Array<Expanded> {
		if (st.operands.length > 0) {
			report(st.operands[0].column, '${st.op} にオペランドはない');
		}
		final registers = st.op == "RPUSH" ? [for (n in 1...8) n] : [for (n in 1...8) 8 - n];
		return [for (n in registers) st.op == "RPUSH" ? push(st, n) : pop(st, n)];
	}

	/** `PUSH 0,GRn` **/
	static function push(st:Statement, n:Int):Expanded {
		final operands:Array<OperandAt> = [{operand: Dec(0, 0), column: st.opColumn}, {operand: Gr(n), column: st.opColumn}];
		return {
			statement: derive(st, "PUSH", operands),
			text: 'PUSH 0,GR$n (${st.op})'
		};
	}

	/** `POP GRn` **/
	static function pop(st:Statement, n:Int):Expanded {
		final operands:Array<OperandAt> = [{operand: Gr(n), column: st.opColumn}];
		return {
			statement: derive(st, "POP", operands),
			text: 'POP GR$n (${st.op})'
		};
	}

	static function derive(st:Statement, op:String, operands:Array<OperandAt>):Statement {
		return {
			line: st.line,
			source: st.source,
			label: null,
			labelColumn: st.labelColumn,
			op: op,
			opColumn: st.opColumn,
			operands: operands
		};
	}
}
