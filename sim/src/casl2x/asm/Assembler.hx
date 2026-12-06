package casl2x.asm;

import casl2x.Diagnostic.Diagnostics;
import casl2x.ProgramObject;
import casl2x.asm.Encoder.Encoded;
import casl2x.asm.Macro.MacroBuilder;
import casl2x.asm.Macro.MacroDef;
import casl2x.asm.ProgramBuilder.FixupTarget;
import casl2x.asm.ProgramBuilder.WordSpec;
import casl2x.syntax.Parser;
import casl2x.syntax.Statement;

/**
	ソースファイル 1 つをアセンブルして、プログラム（START〜END）ごとのオブジェクトにする（docs/design/detail/casl2x.md 2.2 節）。
	文を 1 回だけなめてワードを置き、番地の決まっていないところは `END` で後埋めする。
	プログラムの外の状態（今どのプログラムの中か、どのマクロを定義しているか、定義したマクロの表）をここで持ち、
	プログラムの中の状態は `ProgramBuilder` が持つ。
**/
class Assembler {
	final file:String;
	final diagnostics:Diagnostics;
	final programs:Array<ProgramObject>;
	var current:Null<ProgramBuilder>;

	/** 今のプログラムの `START` の行（`END` のないままファイルが終わったときのエラー用）。 **/
	var currentStartLine:Int;

	/** 使えるマクロ。標準のマクロファイルのものと、このファイルでここまでに定義したもの（CASL II/X 仕様 1.7 節）。 **/
	final macros:Map<String, MacroDef>;

	/** 定義の途中のマクロ（`MACRO` から、それを閉じる `END` まで）。 **/
	var defining:Null<MacroBuilder>;

	/** 標準のマクロファイルを読んでいるか。 **/
	final standard:Bool;

	/** 今の行の字句にエラーがあったか（マクロの本体の行なら、そのマクロを展開しない）。 **/
	var lineHadErrors:Bool;

	/** ワードを置かないアセンブラ命令。マクロ名にできず、マクロの本体にも書けない。 **/
	static final DIRECTIVES = ["START", "END", "DS", "DC", "ORG", "GLOBAL", "MACRO"];

	/** @return ファイルに書いた順のプログラム。エラーは `diagnostics` に足す **/
	public static function assemble(file:String, text:String, diagnostics:Diagnostics):Array<ProgramObject> {
		final assembler = new Assembler(file, diagnostics, StandardMacros.table().copy(), false);
		assembler.run(text);
		return assembler.programs;
	}

	/**
		標準のマクロファイルを読み、マクロの表にする（`StandardMacros`）。
		中身はアセンブラと一緒に書いたものなので、エラーやプログラムがあれば、アセンブラの誤りとして例外にする。
	**/
	public static function readStandardMacros(text:String):Map<String, MacroDef> {
		final diagnostics = new Diagnostics();
		final assembler = new Assembler("", diagnostics, new Map(), true);
		assembler.run(text);
		if (diagnostics.hasErrors() || assembler.programs.length > 0) {
			throw "the standard macro file has errors or programs";
		}
		return assembler.macros;
	}

	function new(file:String, diagnostics:Diagnostics, macros:Map<String, MacroDef>, standard:Bool) {
		this.file = file;
		this.diagnostics = diagnostics;
		this.macros = macros;
		this.standard = standard;
		programs = [];
		current = null;
		currentStartLine = 0;
		defining = null;
		lineHadErrors = false;
	}

	function run(text:String):Void {
		final lines = text.split("\n");
		for (i in 0...lines.length) {
			final line = i + 1;
			lineHadErrors = false;
			function report(column:Int, message:String):Void {
				lineHadErrors = true;
				diagnostics.add(file, line, column, message);
			}
			final st = Parser.parseLine(line, lines[i], report);
			if (st != null) {
				statement(st);
			}
		}
		endOfFile();
	}

	function statement(st:Statement):Void {
		final def = defining;
		if (def != null) {
			if (st.op == "END") {
				endMacro(st);
				return;
			}
			if (st.op != "START" && st.op != "MACRO") {
				macroBody(def, st);
				return;
			}
			error(st.line, st.opColumn, "前のマクロの END がない");
			closeMacro();
		}
		if (st.op == "MACRO") {
			beginMacro(st);
			return;
		}
		statementOutsideMacro(withoutParams(st));
	}

	/** マクロの定義の外の文。 **/
	function statementOutsideMacro(st:Statement):Void {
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
		final def = defining;
		if (def != null) {
			error(def.line, 0, "END がないまま、ファイルが終わった");
			closeMacro();
		}
		if (current != null) {
			error(currentStartLine, 0, "END がないまま、ファイルが終わった");
			close();
		}
		// START のないファイルはエラーにしない。プログラムが 1 つもなければリンクのエラーにする（CASL II/X 仕様 1.1 節）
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
			case op if (macros.exists(op)):
				final def = macros.get(op);
				if (def != null) {
					expandMacro(builder, st, def);
				}
			case "IN" | "OUT":
				// 段階 4 の標準のマクロファイルにはない。同じ名前のマクロを定義していれば、上でそのマクロとして展開する
				builder.beginStatement(st, builder.location());
				error(st.line, st.opColumn, '${st.op} は段階 5 まで使えない');
			case op:
				final defs = InstructionTable.lookup(op);
				builder.beginStatement(st, builder.location());
				if (defs == null) {
					error(st.line, st.opColumn, '命令コード $op が分からない');
					return;
				}
				final report = reporter(st);
				instruction(builder, st, Encoder.encode(st, defs, report), report, StatementKind.Instruction, st.source);
		}
	}

	/**
		機械語命令を置き、第 1 ワードの番地で記録を積む。エラーのある命令は、ワードも記録も残さない。
		@param report 置いた番地とリテラルのエラーの報告先（マクロを展開した命令なら、本体の行を添えるもの）
		@param kind `Instruction` か `Expansion`
		@param text 記録に入れる文字列。`Instruction` は元の行、`Expansion` は展開した命令
	**/
	function instruction(builder:ProgramBuilder, st:Statement, encoded:Encoded, report:Report, kind:StatementKind, text:String):Void {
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
				case LiteralRef(inner, text): fixup(ToLiteral(builder.addLiteral(inner, text, st.line, encoded.adrColumn, report)), encoded.adrColumn);
			});
		}
		builder.place(st.line, st.opColumn, specs, report);
	}

	/**
		マクロの呼び出し。元の行で `Macro` の記録を積み、展開した命令を 1 つずつ同じ処理に通す（CASL II/X 仕様 1.7 節）。
		呼び出しのラベルは、展開した最初の命令を指す。定義にエラーのあるマクロと、実引数の数が合わない呼び出しは展開しない。
	**/
	function expandMacro(builder:ProgramBuilder, st:Statement, def:MacroDef):Void {
		builder.beginStatement(st, builder.location());
		if (def.broken) {
			return;
		}
		final expanded = casl2x.asm.Macro.expand(def, st, reporter(st));
		if (expanded == null) {
			return;
		}
		builder.record(StatementKind.Macro, st.line, builder.location(), st.source);
		for (e in expanded) {
			final inner = e.statement;
			final innerDefs = InstructionTable.lookup(inner.op);
			if (innerDefs == null) {
				throw 'macro expanded to an unknown instruction ${inner.op}'; // 本体は定義のときに確かめてある
			}
			instruction(builder, inner, Encoder.encode(inner, innerDefs, e.report), e.report, StatementKind.Expansion(def.name), e.text);
		}
	}

	/**
		`マクロ名 MACRO [&仮引数[,&仮引数]…]`（CASL II/X 仕様 1.7 節）。プログラムの中に書いたらエラーにするが、定義としては読む。
		名前がないか、命令コードや定義済みのマクロと重なれば、本体を読むだけで登録しない。
	**/
	function beginMacro(st:Statement):Void {
		if (current != null) {
			error(st.line, st.opColumn, "マクロの定義は、プログラム（START〜END）の中に書けない");
		}
		var broken = lineHadErrors;
		var name = st.label;
		if (name == null) {
			if (!hasLabelField(st)) {
				error(st.line, st.opColumn, "MACRO にはマクロ名（ラベル）が要る");
			}
			broken = true;
		} else if (InstructionTable.lookup(name) != null || DIRECTIVES.contains(name)) {
			error(st.line, st.labelColumn, '$name は命令コードなので、マクロ名にできない');
			name = null;
			broken = true;
		} else {
			final existing = macros.get(name);
			if (existing != null) {
				error(st.line, st.labelColumn, existing.standard ? 'マクロ $name は標準のマクロファイルで定義している' : 'マクロ $name は二重に定義されている（${existing.line} 行目）');
				name = null;
				broken = true;
			}
		}
		final params:Array<String> = [];
		for (item in st.operands) {
			switch (item.operand) {
				case Param(p) if (params.contains(p)):
					error(st.line, item.column, '仮引数 &$p が重なっている');
					broken = true;
				case Param(p):
					params.push(p);
				case Invalid:
					broken = true;
				case _:
					error(st.line, item.column, "MACRO のオペランドには、仮引数（& の後に名前）を書く");
					broken = true;
			}
		}
		defining = new MacroBuilder(name, params, st.line, st.opColumn, broken);
	}

	/** マクロの本体の 1 行。機械語命令だけを書け、ラベルは付けられない。仮引数は定義したものだけ（CASL II/X 仕様 1.7 節）。 **/
	function macroBody(def:MacroBuilder, st:Statement):Void {
		var ok = !lineHadErrors;
		if (st.label != null) {
			error(st.line, st.labelColumn, "マクロの本体の行にラベルは書けない");
			ok = false;
		}
		if (st.op == "") {
			ok = false; // 命令コードのない行（字句の段で報告済み）
		} else {
			final message = bodyOpError(def, st.op);
			if (message != null) {
				error(st.line, st.opColumn, message);
				ok = false;
			}
		}
		for (item in st.operands) {
			final p = paramName(item.operand);
			if (p != null && !def.params.contains(p)) {
				error(st.line, item.column, '仮引数 &$p は、このマクロで定義していない');
				ok = false;
			}
		}
		if (!ok) {
			def.broken = true;
		}
		def.body.push({offset: st.line - def.line, statement: st});
	}

	/**
		@param def 定義の途中のマクロ。まだ表にないので、自分を呼ぶ行はその名前で見分ける
		@return マクロの本体に書けない命令コードなら、エラーの文。機械語命令なら null
	**/
	function bodyOpError(def:MacroBuilder, op:String):Null<String> {
		if (DIRECTIVES.contains(op)) {
			return "マクロの本体には、アセンブラ命令は書けない（機械語命令だけ）";
		}
		if (macros.exists(op) || op == def.name) {
			return "マクロの本体から、マクロは呼べない";
		}
		if (InstructionTable.lookup(op) == null) {
			return op == "IN" || op == "OUT" ? '$op は段階 5 まで使えない' : '命令コード $op が分からない';
		}
		return null;
	}

	/** マクロを閉じる `END`。ラベルもオペランドも書けない。 **/
	function endMacro(st:Statement):Void {
		if (st.label != null) {
			error(st.line, st.labelColumn, "マクロを閉じる END にラベルは書けない");
		}
		if (st.operands.length > 0) {
			error(st.line, st.operands[0].column, "END にオペランドは書けない");
		}
		closeMacro();
	}

	/** 定義を終えて、名前があれば表に入れる。定義にエラーがあっても入れる（呼び出しを「分からない命令コード」にしないため）。 **/
	function closeMacro():Void {
		final def = defining;
		defining = null;
		if (def == null) {
			return;
		}
		if (def.body.length == 0) {
			error(def.line, def.opColumn, "マクロの本体が空");
			def.broken = true;
		}
		final name = def.name;
		if (name == null) {
			return;
		}
		macros.set(name, {
			name: (name : String),
			params: def.params,
			body: def.body,
			line: standard ? 0 : def.line,
			standard: standard,
			broken: def.broken
		});
	}

	/** 仮引数はマクロの本体の中でだけ書ける。外に書いた仮引数はエラーにし、`Invalid` に置き換える。 **/
	function withoutParams(st:Statement):Statement {
		var found = false;
		final operands:Array<OperandAt> = [];
		for (item in st.operands) {
			if (paramName(item.operand) == null) {
				operands.push(item);
				continue;
			}
			error(st.line, item.column, "仮引数（&）は、マクロの本体の中でだけ書ける");
			found = true;
			operands.push({operand: Invalid, column: item.column, text: item.text});
		}
		if (!found) {
			return st;
		}
		return {
			line: st.line,
			source: st.source,
			label: st.label,
			labelColumn: st.labelColumn,
			op: st.op,
			opColumn: st.opColumn,
			operands: operands
		};
	}

	/** @return 仮引数なら、その名前（`&` を除く）。仮引数でなければ null **/
	static function paramName(operand:Operand):Null<String> {
		return switch (operand) {
			case Param(name): name;
			case _: null;
		}
	}

	/** 行の先頭が空白でない（ラベルの欄に何か書いた）か。綴りの誤ったラベルは `label` が null になるので、元の行で見る。 **/
	static function hasLabelField(st:Statement):Bool {
		final c = st.source.charCodeAt(0);
		return c != null && c != " ".code && c != "\t".code;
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
				case Gr(_) | Literal(_, _) | Param(_):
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
		builder.place(st.line, st.opColumn, specs, report);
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
