package casl2x.asm;

import casl2x.syntax.Parser.Report;
import casl2x.syntax.Statement;

/** マクロの本体の 1 行。 **/
typedef MacroLine = {
	/** `MACRO` の次の行を 1 とした行番号。注釈行と空行も数える（エラーの「本体の n 行目」）。 **/
	final offset:Int;

	final statement:Statement;
}

/** 定義したマクロ 1 つ（CASL II/X 仕様 1.7 節）。 **/
typedef MacroDef = {
	final name:String;

	/** 仮引数の名前（`&` を除く）。書いた順。 **/
	final params:Array<String>;

	final body:Array<MacroLine>;

	/** `MACRO` の行。標準のマクロファイルのマクロは、ユーザーから見えないので 0。 **/
	final line:Int;

	/** 標準のマクロファイルのマクロか。 **/
	final standard:Bool;

	/** 定義にエラーがあったか。呼び出しは展開しない（同じエラーを呼び出しごとに重ねないため）。 **/
	final broken:Bool;
}

/** 定義の途中のマクロ。`MACRO` から、それを閉じる `END` まで。 **/
class MacroBuilder {
	/** 登録する名前。名前がないか、ほかの名前と重なれば null（エラーは報告済み）。 **/
	public final name:Null<String>;

	public final params:Array<String>;
	public final body:Array<MacroLine>;
	public final line:Int;
	public final opColumn:Int;
	public var broken:Bool;

	public function new(name:Null<String>, params:Array<String>, line:Int, opColumn:Int, broken:Bool) {
		this.name = name;
		this.params = params;
		this.body = [];
		this.line = line;
		this.opColumn = opColumn;
		this.broken = broken;
	}
}

/** マクロを展開した命令 1 つ。 **/
typedef Expanded = {
	final statement:Statement;

	/** 展開した命令（`PUSH 0,GR1`）。文の記録の `Expansion` に入れる（CASL II/X 仕様 3.3 節）。 **/
	final text:String;

	/** この命令のエラーを、呼び出しの行に、本体のどの行かを添えて報告する（docs/design/basic/casl2x.md 4 章）。 **/
	final report:Report;
}

/**
	マクロの呼び出しの展開（CASL II/X 仕様 1.7 節）。
	展開した文は、機械語命令と同じ表、同じ処理に通す。
**/
class Macro {
	/**
		本体の各行の仮引数を実引数に置き換える。展開した文の行と命令コードの列は、呼び出しの行とその命令コード。
		仮引数を置き換えた項の列は実引数の列、本体に書いた項の列は呼び出しの命令コードの列にする（エラーは呼び出しの行を指すため）。
		ラベルは付けない（呼び出しのラベルは、`Assembler` が展開した最初の命令の番地で定義する）。
		@return 実引数の数が合わなければ、エラーを報告して null
	**/
	public static function expand(def:MacroDef, call:Statement, report:Report):Null<Array<Expanded>> {
		final args = call.operands;
		final count = def.params.length;
		if (args.length != count) {
			final message = count == 0 ? '${def.name} にオペランドはない' : 'マクロ ${def.name} の実引数は $count 個';
			report(args.length < count ? call.opColumn : args[count].column, message);
			return null;
		}
		return [for (line in def.body) expandLine(def, line, call, report)];
	}

	/** 仮引数なら呼び出しの実引数（列も実引数のもの）、そうでなければ本体の項のまま（列は呼び出しの命令コード）。 **/
	static function substitute(def:MacroDef, item:OperandAt, call:Statement):OperandAt {
		return switch (item.operand) {
			case Param(name):
				final arg = call.operands[def.params.indexOf(name)];
				{operand: arg.operand, column: arg.column, text: arg.text};
			case _:
				{operand: item.operand, column: call.opColumn, text: item.text};
		}
	}

	static function expandLine(def:MacroDef, line:MacroLine, call:Statement, report:Report):Expanded {
		final body = line.statement;
		final operands = body.operands.map(item -> substitute(def, item, call));
		final text = operands.length > 0 ? body.op + " " + [for (o in operands) o.text].join(",") : body.op;
		return {
			statement: {
				line: call.line,
				source: call.source,
				label: null,
				labelColumn: call.labelColumn,
				op: body.op,
				opColumn: call.opColumn,
				operands: operands
			},
			text: text,
			report: (column, message) -> report(column, '$message（マクロ ${def.name} の本体の ${line.offset} 行目）')
		};
	}
}
