package casl2x.asm;

import casl2x.Diagnostic.Diagnostics;
import casl2x.ProgramObject;
import casl2x.syntax.CharCode;
import casl2x.syntax.Parser;
import casl2x.syntax.Statement;
import haxe.ds.ArraySort;

/** 番地の入るワードに、後から入れるもの。 **/
enum FixupTarget {
	ToLabel(name:String);
	ToLiteral(index:Int);
}

/** `place` に渡すワード 1 つ。 **/
typedef WordSpec = {
	final value:Int;

	/** 番地を後埋めするなら、その中身。`value` は使わない。 **/
	final fixup:Null<FixupTarget>;

	/** 後埋めのエラー（連係できないラベル）の列。 **/
	final column:Int;
}

/** 相対番地の区間 `[start, end)`。 **/
private typedef Interval = {
	final start:Int;
	var end:Int;
}

private typedef LabelDef = {
	final at:Int;
	final line:Int;
	final column:Int;
}

private typedef LiteralDef = {
	final words:Array<Int>;
	final text:String;
	final line:Int;
	final column:Int;

	/** 置いた番地のエラーの報告先。マクロを展開した命令のリテラルなら、本体の行を添えるもの。 **/
	final report:Report;
}

/** `GLOBAL` のオペランドに書いた名前 1 つ。 **/
private typedef GlobalRequest = {
	final name:String;
	final line:Int;
	final column:Int;
}

private typedef Fixup = {
	/** `words` の添字。 **/
	final word:Int;

	final target:FixupTarget;
	final line:Int;
	final column:Int;
}

/**
	プログラム 1 つ（START〜END）をアセンブルする間の状態と、END での処理（docs/design/detail/casl2x.md 2.2 節）。
	プログラムの外の状態（今どのプログラムの中か）は `Assembler` が持つ。
**/
class ProgramBuilder {
	/** 置ける相対番地の上限 + 1（CASL II/X 仕様 1.5 節。CXO の番地は 0〜65535）。 **/
	static inline final ADDRESS_LIMIT = 0x10000;

	final file:String;
	final name:Null<String>;
	final startLine:Int;
	final entryLabel:Null<String>;
	final entryColumn:Int;
	final diagnostics:Diagnostics;

	/** 次に置くワードの相対番地。16 ビットで回り込ませない（65535 を超えて置けば `occupy` がエラーにする）。 **/
	var counter:Int;

	/** ワードを置いたか `DS` で確保した区間。`DS 60000` を 1 番地ずつ持たないよう、区間で持つ。 **/
	final occupied:Array<Interval>;

	/**
		相対番地 65535 を超えたエラーを報告した `行:列`。1 つの文につき 1 回だけ報告するため
		（マクロを展開した命令は、どれも呼び出しの行と命令コードの列で置くので、まとめて 1 回になる）。
	**/
	final overflowReported:Array<String>;

	final words:Array<PlacedWord>;
	final spaces:Array<Space>;

	/** 文の記録。処理した順に積む（CASL II/X 仕様 3.3 節、3.4 節）。 **/
	final statements:Array<StatementAt>;

	final labels:Map<String, LabelDef>;
	final labelOrder:Array<String>;

	/** 現れるたびに 1 つ足し、その添字をリテラルの番号にする。値が同じでもまとめない（CASL II/X 仕様 1.6 節）。 **/
	final literals:Array<LiteralDef>;

	final fixups:Array<Fixup>;

	/** `GLOBAL` のオペランドに書いた名前。同じ名前は最初の 1 つだけ。ラベルの表は `END` で引く。 **/
	final globalRequests:Array<GlobalRequest>;

	/** `START` の次の文のラベルが指す番地。実行開始番地を書かなかったときに使う。 **/
	var implicitEntry:Null<Int>;

	/**
		@param name 入口名。ラベルのない `START` なら null
		@param entryLabel `START` のオペランドに書いた実行開始番地のラベル。書かなければ null
	**/
	public function new(file:String, name:Null<String>, start:Statement, entryLabel:Null<String>, entryColumn:Int, diagnostics:Diagnostics) {
		this.file = file;
		this.name = name;
		this.startLine = start.line;
		this.entryLabel = entryLabel;
		this.entryColumn = entryColumn;
		this.diagnostics = diagnostics;
		counter = 0;
		occupied = [];
		overflowReported = [];
		words = [];
		spaces = [];
		statements = [
			{
				kind: StatementKind.Start,
				line: start.line,
				at: 0,
				text: start.source
			}
		];
		labels = new Map();
		labelOrder = [];
		literals = [];
		fixups = [];
		globalRequests = [];
		implicitEntry = null;
	}

	/**
		`GLOBAL` のオペランドの名前を、公開の表に積む。定義より前に書いてよいので、ここではラベルの表を引かない。
		同じ名前を 2 回以上書いたら、最初の 1 つだけを持つ（CASL II/X 仕様 1.8 節）。
	**/
	public function requestGlobal(name:String, line:Int, column:Int):Void {
		for (request in globalRequests) {
			if (request.name == name) {
				return;
			}
		}
		globalRequests.push({name: name, line: line, column: column});
	}

	public function location():Int {
		return counter;
	}

	/**
		文の始まり。ラベルがあれば `at` で定義する。`START` の次の文なら、`at` を実行開始番地の候補にする。
		`GLOBAL` の文は番地に意味がないので数えず、その次の文を見る（CASL II/X 仕様 1.8 節）。
		エラーのある文でも呼ぶ（ラベルが表にないと、参照する行のエラーが連鎖するため）。
	**/
	public function beginStatement(st:Statement, at:Int):Void {
		if (implicitEntry == null && st.op != "GLOBAL") {
			implicitEntry = at;
		}
		final label = st.label;
		if (label != null) {
			defineLabel(label, at, st.line, st.labelColumn);
		}
	}

	function defineLabel(label:String, at:Int, line:Int, column:Int):Void {
		final existing = labels.get(label);
		if (existing != null) {
			error(line, column, 'ラベル $label は二重に定義されている（${existing.line} 行目）');
			return;
		}
		labels.set(label, {at: at, line: line, column: column});
		labelOrder.push(label);
	}

	/**
		今の番地から、ワードを続けて置く。番地の入るワードは後埋めの表に積む。
		@param report 置いた番地のエラー（重なり、65535 超え）の報告先。マクロを展開した命令なら、本体の行を添えるもの
	**/
	public function place(line:Int, column:Int, specs:Array<WordSpec>, report:Report):Void {
		final start = counter;
		occupy(start, specs.length, line, column, report);
		for (i in 0...specs.length) {
			final spec = specs[i];
			final fixup = spec.fixup;
			if (fixup != null) {
				final target:FixupTarget = fixup;
				fixups.push({
					word: words.length,
					target: target,
					line: line,
					column: spec.column
				});
			}
			words.push({
				at: start + i,
				value: fixup != null ? 0 : spec.value & 0xFFFF
			});
		}
		counter = start + specs.length;
	}

	/** `DS`。ワードを置かずに番地を占める。`DS 0` も領域と記録を残す。 **/
	public function reserve(count:Int, st:Statement):Void {
		spaces.push({at: counter, size: count});
		record(StatementKind.Ds, st.line, counter, st.source);
		occupy(counter, count, st.line, st.opColumn, (c, m) -> error(st.line, c, m));
		counter += count;
	}

	/** `ORG`。番地は呼ぶ側で確かめておく（0〜65535）。 **/
	public function org(address:Int, st:Statement):Void {
		counter = address;
		record(StatementKind.Org, st.line, address, st.source);
	}

	/** エラーのある文の長さだけ、ワードを置かずに位置の計数を進める。 **/
	public function skip(length:Int):Void {
		counter += length;
	}

	/** 文の記録を積む（CASL II/X 仕様 3.3 節）。 **/
	public function record(kind:StatementKind, line:Int, at:Int, text:String):Void {
		statements.push({
			kind: kind,
			line: line,
			at: at,
			text: text
		});
	}

	/**
		リテラルを表に足す。ワードは `END` で置く。
		@param report 定数のエラー（書けない文字）と、`END` で置いた番地のエラーの報告先。マクロを展開した命令なら、本体の行を添えるもの
		@return リテラルの番号（`ToLiteral` に渡す）
	**/
	public function addLiteral(inner:Operand, text:String, line:Int, column:Int, report:Report):Int {
		final words = constantWords(inner, column, report);
		literals.push({
			words: words,
			text: text,
			line: line,
			column: column,
			report: report
		});
		return literals.length - 1;
	}

	/** `END` での処理。リテラルを置き、実行開始番地を決め、プログラムの中のラベルとリテラルを後埋めする。 **/
	public function finish():ProgramObject {
		final literalAt = placeLiterals();
		final entry = resolveEntry();
		defineEntryName(entry);
		final relocations:Array<Int> = [];
		final externals:Array<External> = [];
		for (fixup in fixups) {
			final word = words[fixup.word];
			switch (fixup.target) {
				case ToLiteral(index):
					word.value = literalAt[index] & 0xFFFF;
					relocations.push(word.at);
				case ToLabel(label):
					final def = labels.get(label);
					if (def != null) {
						word.value = def.at & 0xFFFF;
						relocations.push(word.at);
					} else {
						externals.push({
							at: word.at,
							name: label,
							line: fixup.line,
							column: fixup.column
						});
					}
			}
		}
		final globals = resolveGlobals();
		final labelList = labelsByAddress();
		// 同じソースから同じものを出すよう、words と statements と globals のほかは番地の順にする（CASL II/X 仕様 3.4 節）。
		// ArraySort は安定なので、同じ番地なら現れた順のまま
		ArraySort.sort(spaces, (a, b) -> a.at - b.at);
		ArraySort.sort(relocations, (a, b) -> a - b);
		ArraySort.sort(externals, (a, b) -> a.at - b.at);
		return {
			name: name,
			file: file,
			entry: entry,
			size: size(),
			words: words,
			spaces: spaces,
			statements: statements,
			relocations: relocations,
			externals: externals,
			globals: globals,
			labels: labelList
		};
	}

	/** リテラルを、今の番地から番号の順に置く（CASL II/X 仕様 1.6 節）。 **/
	function placeLiterals():Array<Int> {
		final result:Array<Int> = [];
		for (literal in literals) {
			result.push(counter);
			record(StatementKind.Literal, literal.line, counter, literal.text);
			place(literal.line, literal.column, [
				for (value in literal.words)
					{
						value: value,
						fixup: null,
						column: literal.column
					}
			], literal.report);
		}
		return result;
	}

	/**
		実行開始番地。書いていれば、プログラムの中のラベル（入口名はまだ表にないので書けない）。
		書いていなければ、`START` の次の文のラベルが指す番地。`START` の直後が `END` なら 0。
	**/
	function resolveEntry():Int {
		final label = entryLabel;
		if (label == null) {
			final implicit = implicitEntry;
			return implicit != null ? implicit : 0;
		}
		final def = labels.get(label);
		if (def == null) {
			error(startLine, entryColumn, "実行開始番地には、プログラムの中のラベルを書く");
			return 0;
		}
		return def.at;
	}

	/** 入口名を、実行開始番地でラベルの表に入れる。後埋めより先に行い、自分の入口名を参照するワードも中で埋める。 **/
	function defineEntryName(entry:Int):Void {
		final entryName = name;
		if (entryName == null) {
			return;
		}
		final existing = labels.get(entryName);
		if (existing != null) {
			error(existing.line, existing.column, 'ラベル $entryName は、このプログラムの入口名（START のラベル）と重なっている');
			return;
		}
		labels.set(entryName, {at: entry, line: startLine, column: 1});
		labelOrder.unshift(entryName);
	}

	/**
		公開の表をラベルの表で引く。入口名がラベルの表に入った後（`defineEntryName` の後）に呼ぶ。
		定義していない名前はエラー。入口名はもとから公開しているので入れない（指すのは実行開始番地のまま）。
	**/
	function resolveGlobals():Array<GlobalAt> {
		final result:Array<GlobalAt> = [];
		for (request in globalRequests) {
			if (request.name == name) {
				continue;
			}
			final def = labels.get(request.name);
			if (def == null) {
				error(request.line, request.column, 'GLOBAL に書いたラベル ${request.name} は、このプログラムの中で定義していない');
				continue;
			}
			result.push({
				name: request.name,
				at: def.at,
				line: request.line,
				column: request.column
			});
		}
		return result;
	}

	/** 全ラベル。番地の順で、同じ番地なら定義した順（入口名が先）。 **/
	function labelsByAddress():Array<LabelAt> {
		final result:Array<LabelAt> = [
			for (label in labelOrder)
				{
					name: label,
					at: atOf(label),
					line: lineOf(label)
				}
		];
		ArraySort.sort(result, (a, b) -> a.at - b.at);
		return result;
	}

	function atOf(label:String):Int {
		final def = labels.get(label);
		return def != null ? def.at : 0;
	}

	function lineOf(label:String):Int {
		final def = labels.get(label);
		return def != null ? def.line : 0;
	}

	/** 占めた番地の一番後ろ + 1。何も占めていなければ 0。 **/
	function size():Int {
		var result = 0;
		for (interval in occupied) {
			result = Std.int(Math.max(result, interval.end));
		}
		return result;
	}

	/**
		番地を占める。相対番地 65535 を超えるか、すでに占めた番地と重なればエラー（CASL II/X 仕様 1.5 節）。
		65535 を超えたエラーは、1 つの文につき 1 回だけ報告する（docs/design/basic/casl2x.md 4 章）。
		重なりのエラーは、占めるたびに 1 回報告する（マクロの呼び出しでは、展開した命令ごとに出る）。
		エラーは `report` に渡す。マクロを展開した命令なら、本体のどの行かが添わる（CASL II/X 仕様 1.7 節）。
		@param line 65535 超えを 1 つの文につき 1 回にするための、文の行
	**/
	function occupy(start:Int, length:Int, line:Int, column:Int, report:Report):Void {
		if (length <= 0) {
			return;
		}
		final end = start + length;
		final key = '$line:$column';
		if (end > ADDRESS_LIMIT && !overflowReported.contains(key)) {
			report(column, 'ワードか DS の領域が、相対番地 ${hex(ADDRESS_LIMIT - 1)} を超える');
			overflowReported.push(key);
		}
		for (interval in occupied) {
			if (start < interval.end && interval.start < end) {
				final at = Std.int(Math.max(start, interval.start));
				report(column, '相対番地 ${hex(at)} には、すでにワードを置いたか DS で確保している');
				break;
			}
		}
		for (interval in occupied) {
			if (interval.end == start) {
				interval.end = end;
				return;
			}
		}
		occupied.push({start: start, end: end});
	}

	function error(line:Int, column:Int, message:String):Void {
		diagnostics.add(file, line, column, message);
	}

	/**
		`DC` の定数とリテラルのワード。10 進定数は下位 16 ビット、文字定数は 1 文字 1 ワード。
		書けない文字はエラーを報告し、そのワードは 0 にする。
		@return ラベルなど、定数でないものは空の配列
	**/
	public static function constantWords(operand:Operand, column:Int, report:Report):Array<Int> {
		return switch (operand) {
			case Dec(low, _): [low];
			case Hex(value): [value];
			case Str(text): stringWords(text, column, report);
			case _: [];
		}
	}

	static function stringWords(text:String, column:Int, report:Report):Array<Int> {
		final result:Array<Int> = [];
		var reported = false; // 1 つの文字定数につき 1 回だけ報告する
		for (c in Parser.codePoints(text)) {
			final code = CharCode.encode(c);
			if (code == null && !reported) {
				report(column, "文字定数に書けるのは、間隔と ASCII の図形文字（0x20〜0x7E）だけ");
				reported = true;
			}
			result.push(code != null ? code : 0);
		}
		return result;
	}

	static function hex(value:Int):String {
		return StringTools.hex(value, 4);
	}
}
