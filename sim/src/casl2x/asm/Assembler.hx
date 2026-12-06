package casl2x.asm;

import casl2x.Diagnostic.Diagnostics;
import casl2x.ProgramObject;
import casl2x.asm.Encoder.Encoded;
import casl2x.asm.ProgramBuilder.FixupTarget;
import casl2x.asm.ProgramBuilder.WordSpec;
import casl2x.syntax.Parser;
import casl2x.syntax.Statement;

/**
	ソースファイル 1 つをアセンブルして、プログラム（START〜END）ごとのオブジェクトにする（docs/design/detail/casl2x.md 2.2 節）。
	文を 1 回だけなめてワードを置き、番地の決まっていないところは `END` で後埋めする。
	プログラムの外の状態（今どのプログラムの中か）をここで持ち、プログラムの中の状態は `ProgramBuilder` が持つ。
**/
class Assembler {
	final file:String;
	final diagnostics:Diagnostics;
	final programs:Array<ProgramObject>;
	var current:Null<ProgramBuilder>;

	/** 今のプログラムの `START` の行（`END` のないままファイルが終わったときのエラー用）。 **/
	var currentStartLine:Int;

	/** @return ファイルに書いた順のプログラム。エラーは `diagnostics` に足す **/
	public static function assemble(file:String, text:String, diagnostics:Diagnostics):Array<ProgramObject> {
		final assembler = new Assembler(file, diagnostics);
		final lines = text.split("\n");
		for (i in 0...lines.length) {
			final line = i + 1;
			final st = Parser.parseLine(line, lines[i], (column, message) -> diagnostics.add(file, line, column, message));
			if (st != null) {
				assembler.statement(st);
			}
		}
		assembler.endOfFile();
		return assembler.programs;
	}

	function new(file:String, diagnostics:Diagnostics) {
		this.file = file;
		this.diagnostics = diagnostics;
		programs = [];
		current = null;
		currentStartLine = 0;
	}

	function statement(st:Statement):Void {
		if (st.op == "START") {
			start(st);
			return;
		}
		if (st.op == "END") {
			end(st);
			return;
		}
		final builder = current;
		if (builder == null) {
			final column = st.label != null ? st.labelColumn : st.opColumn;
			error(st.line, column, "START〜END の外に文は書けない");
			return;
		}
		body(builder, st);
	}

	/** `ラベル START [実行開始番地]`。`START` の中の `START` は、前のプログラムをそこで閉じてから始める。 **/
	function start(st:Statement):Void {
		if (current != null) {
			error(st.line, st.opColumn, "前のプログラムの END がない");
			close();
		}
		if (st.label == null) {
			error(st.line, st.opColumn, "START にはラベル（入口名）が要る");
		}
		var entryLabel:Null<String> = null;
		var entryColumn = 0;
		if (st.operands.length > 0) {
			final first = st.operands[0];
			switch (first.operand) {
				case Label(name):
					entryLabel = name;
					entryColumn = first.column;
				case Invalid:
				case _:
					error(st.line, first.column, "実行開始番地には、プログラムの中のラベルを書く");
			}
		}
		if (st.operands.length > 1) {
			error(st.line, st.operands[1].column, "START のオペランドは、実行開始番地の 1 つだけ");
		}
		current = new ProgramBuilder(file, st.label, st, entryLabel, entryColumn, diagnostics);
		currentStartLine = st.line;
	}

	/** `END`。ラベルもオペランドも書けない。 **/
	function end(st:Statement):Void {
		if (current == null) {
			error(st.line, st.opColumn, "END に対応する START がない");
			return;
		}
		if (st.label != null) {
			error(st.line, st.labelColumn, "END にラベルは書けない");
		}
		if (st.operands.length > 0) {
			error(st.line, st.operands[0].column, "END にオペランドは書けない");
		}
		close();
	}

	function endOfFile():Void {
		if (current != null) {
			error(currentStartLine, 0, "END がないまま、ファイルが終わった");
			close();
		}
		if (programs.length == 0) {
			error(0, 0, "プログラム（START〜END）がない");
		}
	}

	function close():Void {
		final builder = current;
		if (builder != null) {
			programs.push(builder.finish());
		}
		current = null;
	}

	/** START と END の間の文。 **/
	function body(builder:ProgramBuilder, st:Statement):Void {
		switch (st.op) {
			case "": // 命令コードのない行（字句の段で報告済み）。ラベルだけ定義する
				builder.beginStatement(st, builder.location());
			case "DS":
				ds(builder, st);
			case "DC":
				dc(builder, st);
			case "ORG":
				org(builder, st);
			case "GLOBAL":
				global(builder, st);
			case "IN" | "OUT":
				builder.beginStatement(st, builder.location());
				error(st.line, st.opColumn, '${st.op} は段階 5 まで使えない');
			case op if (casl2x.asm.Macro.isMacro(op)):
				expandMacro(builder, st);
			case op:
				final defs = InstructionTable.lookup(op);
				builder.beginStatement(st, builder.location());
				if (defs == null) {
					error(st.line, st.opColumn, '命令コード $op が分からない');
					return;
				}
				instruction(builder, st, Encoder.encode(st, defs, reporter(st)), StatementKind.Instruction, st.source);
		}
	}

	/**
		機械語命令を置き、第 1 ワードの番地で記録を積む。エラーのある命令は、ワードも記録も残さない。
		@param kind `Instruction` か `Expansion`
		@param text 記録に入れる文字列。`Instruction` は元の行、`Expansion` は展開した命令
	**/
	function instruction(builder:ProgramBuilder, st:Statement, encoded:Encoded, kind:StatementKind, text:String):Void {
		if (!encoded.ok) {
			builder.skip(encoded.length);
			return;
		}
		builder.record(kind, st.line, builder.location(), text);
		final specs:Array<WordSpec> = [
			{
				value: encoded.first,
				fixup: null,
				column: st.opColumn
			}
		];
		final adr = encoded.adr;
		if (adr != null) {
			specs.push(switch (adr) {
				case Fixed(value): word(value, encoded.adrColumn);
				case LabelRef(name): fixup(ToLabel(name), encoded.adrColumn);
				case LiteralRef(inner, text): fixup(ToLiteral(builder.addLiteral(inner, text, st.line, encoded.adrColumn)), encoded.adrColumn);
			});
		}
		builder.place(st.line, st.opColumn, specs);
	}

	/** マクロは、元の行で `Macro` の記録を積み、展開した命令を 1 つずつ同じ処理に通す（3.5 節）。 **/
	function expandMacro(builder:ProgramBuilder, st:Statement):Void {
		builder.beginStatement(st, builder.location());
		builder.record(StatementKind.Macro, st.line, builder.location(), st.source);
		for (expanded in casl2x.asm.Macro.expand(st, reporter(st))) {
			final inner = expanded.statement;
			final innerDefs = InstructionTable.lookup(inner.op);
			if (innerDefs == null) {
				throw 'macro expanded to an unknown instruction ${inner.op}';
			}
			instruction(builder, inner, Encoder.encode(inner, innerDefs, reporter(inner)), StatementKind.Expansion(st.op), expanded.text);
		}
	}

	/** `[ラベル] DS 語数`。語数は 10 進定数で、0 以上（CASL II/X 仕様 1.3 節）。 **/
	function ds(builder:ProgramBuilder, st:Statement):Void {
		builder.beginStatement(st, builder.location());
		final count = singleOperand(st, "DS のオペランドは、語数（10 進定数）の 1 つだけ");
		if (count == null) {
			return;
		}
		switch (count.operand) {
			case Dec(_, clamped) if (clamped >= 0):
				builder.reserve(clamped, st);
			case Dec(_, _):
				error(st.line, count.column, "DS の語数は 0 以上");
			case Invalid:
			case _:
				error(st.line, count.column, "DS の語数は 10 進定数で書く");
		}
	}

	/** `[ラベル] ORG 相対番地`。相対番地は 0〜65535 の 10 進定数か 16 進定数（CASL II/X 仕様 1.5 節）。 **/
	function org(builder:ProgramBuilder, st:Statement):Void {
		final operand = singleOperand(st, "ORG のオペランドは、相対番地の 1 つだけ");
		final address:Null<Int> = operand == null ? null : switch (operand.operand) {
			case Dec(_, clamped) if (clamped >= 0 && clamped <= 0xFFFF): clamped;
			case Hex(value): value;
			case Dec(_, _):
				error(st.line, operand.column, "ORG の相対番地は 0〜65535");
				null;
			case Invalid: null;
			case _:
				error(st.line, operand.column, "ORG の相対番地は、10 進定数か 16 進定数で書く");
				null;
		}
		if (address == null) {
			builder.beginStatement(st, builder.location());
			return;
		}
		// ORG に付けたラベルは、指定した番地を指す
		builder.beginStatement(st, address);
		builder.org(address, st);
	}

	/**
		`GLOBAL ラベル[,ラベル]…`（CASL II/X 仕様 1.8 節）。ワードもコメントも残さず、位置の計数も進めない。
		ラベルがあればエラーにするが、エラーのある文と同じく定義はする（参照する行のエラーが連鎖しないように）。
	**/
	function global(builder:ProgramBuilder, st:Statement):Void {
		builder.beginStatement(st, builder.location());
		if (st.label != null) {
			error(st.line, st.labelColumn, "GLOBAL にラベルは書けない");
		}
		if (st.operands.length == 0) {
			error(st.line, st.opColumn, "GLOBAL には公開するラベルを 1 つ以上書く");
			return;
		}
		for (item in st.operands) {
			switch (item.operand) {
				case Label(name):
					builder.requestGlobal(name, st.line, item.column);
				case Invalid:
				case _:
					error(st.line, item.column, "GLOBAL のオペランドには、プログラムの中のラベルを書く");
			}
		}
	}

	/** `[ラベル] DC 定数[,定数]…`。各定数の最初のワードの番地を持たせて、`Dc` の記録を積む。 **/
	function dc(builder:ProgramBuilder, st:Statement):Void {
		builder.beginStatement(st, builder.location());
		if (st.operands.length == 0) {
			error(st.line, st.opColumn, "DC には定数を 1 つ以上書く");
			return;
		}
		final at = builder.location();
		final specs:Array<WordSpec> = [];
		final constants:Array<Int> = [];
		final report = reporter(st);
		for (item in st.operands) {
			final constant:Array<WordSpec> = switch (item.operand) {
				case Label(name): [fixup(ToLabel(name), item.column)];
				case Dec(_, _) | Hex(_) | Str(_):
					ProgramBuilder.constantWords(item.operand, item.column, report).map(value -> word(value, item.column));
				case Invalid: [];
				case Gr(_) | Literal(_, _):
					error(st.line, item.column, "DC の定数は、10 進定数、16 進定数、文字定数、ラベルのどれか");
					[];
			}
			if (constant.length > 0) {
				constants.push(at + specs.length);
			}
			for (spec in constant) {
				specs.push(spec);
			}
		}
		builder.record(StatementKind.Dc(constants), st.line, at, st.source);
		builder.place(st.line, st.opColumn, specs);
	}

	/** @return オペランドが 1 つだけならそれ。そうでなければエラーを報告して null **/
	function singleOperand(st:Statement, message:String):Null<OperandAt> {
		if (st.operands.length == 1) {
			return st.operands[0];
		}
		final column = st.operands.length == 0 ? st.opColumn : st.operands[1].column;
		error(st.line, column, message);
		return null;
	}

	function reporter(st:Statement):Report {
		return (column, message) -> error(st.line, column, message);
	}

	function error(line:Int, column:Int, message:String):Void {
		diagnostics.add(file, line, column, message);
	}

	static function word(value:Int, column:Int):WordSpec {
		return {
			value: value,
			fixup: null,
			column: column
		};
	}

	static function fixup(target:FixupTarget, column:Int):WordSpec {
		return {
			value: 0,
			fixup: target,
			column: column
		};
	}
}
