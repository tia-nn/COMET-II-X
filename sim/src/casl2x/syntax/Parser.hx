package casl2x.syntax;

import casl2x.syntax.Statement.Operand;
import casl2x.syntax.Statement.OperandAt;
import haxe.iterators.StringIteratorUnicode;

/** エラーを報告する先。列は 1 から数え、分からなければ 0。 **/
typedef Report = (column:Int, message:String) -> Void;

/**
	1 行を `Statement` にする（docs/design/detail/casl2x.md 2.1 節）。
	1 文字ずつ読む手書きの走査で切り、正規表現は使わない。文字は Unicode の符号位置で数える。
**/
class Parser {
	static inline final SPACE = 0x20;
	static inline final TAB = 0x09;
	static inline final QUOTE = 0x27;
	static inline final SEMICOLON = 0x3B;
	static inline final COMMA = 0x2C;

	static inline final LABEL_RULE = "ラベルは 1〜8 文字で、先頭は英大文字、2 文字目以降は英大文字か数字";
	static inline final PARAM_RULE = "仮引数は & の後に、ラベルと同じ規則の名前（GR0〜GR7 を除く）を書く";

	/**
		@param line 1 から数えた行番号
		@param text 行の中身（改行を含まない）。行末の `\r` は落とす
		@return 空行と注釈行は null
	**/
	public static function parseLine(line:Int, text:String, report:Report):Null<Statement> {
		final cps = codePoints(text);
		if (cps.length > 0 && cps[cps.length - 1] == 0x0D) {
			cps.pop();
		}
		final source = slice(cps, 0, cps.length);

		var i = 0;
		var label:Null<String> = null;
		final hasLabel = cps.length > 0 && !isBlank(cps[0]);
		if (hasLabel) {
			if (cps[0] == SEMICOLON) {
				return null; // 注釈行
			}
			i = skipWord(cps, 0);
			label = parseLabel(slice(cps, 0, i), report);
		}
		i = skipBlanks(cps, i);
		if (i >= cps.length || cps[i] == SEMICOLON) {
			if (!hasLabel) {
				return null; // 空行か、空白の後に ; で始まる注釈行
			}
			report(i + 1, "命令コードがない");
			return statement(line, source, label, "", i + 1, []);
		}

		final opStart = i;
		i = skipWord(cps, i);
		final op = slice(cps, opStart, i);
		i = skipBlanks(cps, i);

		// 命令コードの後の空白の次の語がオペランド。; で始まる語はコメント
		var operands:Array<OperandAt> = [];
		if (i < cps.length && cps[i] != SEMICOLON) {
			final fieldStart = i;
			i = skipOperandField(cps, i);
			operands = parseOperands(cps, fieldStart, i, report);
		}
		return statement(line, source, label, op, opStart + 1, operands);
	}

	static function statement(line:Int, source:String, label:Null<String>, op:String, opColumn:Int, operands:Array<OperandAt>):Statement {
		return {
			line: line,
			source: source,
			label: label,
			labelColumn: 1,
			op: op,
			opColumn: opColumn,
			operands: operands
		};
	}

	/** ラベルの欄。綴りが誤っていればエラーを報告して null。 **/
	static function parseLabel(name:String, report:Report):Null<String> {
		if (isReserved(name)) {
			report(1, "GR0〜GR7 は予約語なので、ラベルにできない");
			return null;
		}
		if (!isLabel(name)) {
			report(1, LABEL_RULE);
			return null;
		}
		return name;
	}

	/** オペランドの欄（`[start, end)`）を `,` で項に切る。文字定数の中の `,` では切らない。 **/
	static function parseOperands(cps:Array<Int>, start:Int, end:Int, report:Report):Array<OperandAt> {
		final result:Array<OperandAt> = [];
		var termStart = start;
		var inQuote = false;
		for (i in start...end + 1) {
			final c = i < end ? cps[i] : COMMA;
			if (c == QUOTE) {
				inQuote = !inQuote;
			}
			if (c != COMMA || (inQuote && i < end)) {
				continue;
			}
			final text = slice(cps, termStart, i);
			result.push({
				operand: parseTerm(text, termStart + 1, report),
				column: termStart + 1,
				text: text
			});
			termStart = i + 1;
		}
		return result;
	}

	/** 項 1 つ。誤っていればエラーを報告して `Invalid`。 **/
	static function parseTerm(text:String, column:Int, report:Report):Operand {
		final cps = codePoints(text);
		if (cps.length == 0) {
			report(column, "オペランドが空");
			return Invalid;
		}
		final c = cps[0];
		if (c == "=".code) {
			return parseLiteral(text, column, report);
		}
		if (c == "#".code) {
			return parseHex(cps, column, report);
		}
		if (c == QUOTE) {
			return parseString(cps, column, report);
		}
		if (isDigit(c) || c == "-".code || c == "+".code) {
			return parseDecimal(cps, column, report);
		}
		if (isUpper(c)) {
			return parseName(text, column, report);
		}
		if (c == "&".code) {
			return parseParam(text, column, report);
		}
		report(column, "オペランドの書き方が分からない");
		return Invalid;
	}

	/** リテラルに書けるのは、10 進定数、16 進定数、文字定数だけ（全体の仕様 2.2.5 節）。 **/
	static function parseLiteral(text:String, column:Int, report:Report):Operand {
		if (text.length == 1) {
			// 問題のある項（= から始まるリテラル）の先頭を指す
			report(column, "リテラル（=）の後ろに定数がない");
			return Invalid;
		}
		final inner = parseTerm(text.substr(1), column + 1, report);
		return switch (inner) {
			case Dec(_, _) | Hex(_) | Str(_): Literal(inner, text);
			case Invalid: Invalid;
			case _:
				report(column, "リテラル（=）に書けるのは、10 進定数、16 進定数、文字定数だけ");
				Invalid;
		}
	}

	/** `#` の後に 16 進数 4 桁ちょうど。英字は大文字だけ（CASL II/X 仕様 1.3 節）。 **/
	static function parseHex(cps:Array<Int>, column:Int, report:Report):Operand {
		var value = 0;
		var ok = cps.length == 5;
		for (i in 1...cps.length) {
			final d = hexDigit(cps[i]);
			if (d < 0) {
				ok = false;
				break;
			}
			value = value * 16 + d;
		}
		if (!ok) {
			report(column, "16 進定数は、# の後に 16 進数（0〜9、A〜F）を 4 桁ちょうど書く");
			return Invalid;
		}
		return Hex(value);
	}

	/** `'` で囲む。`''` は `'` 1 文字。中身は 1 文字以上。 **/
	static function parseString(cps:Array<Int>, column:Int, report:Report):Operand {
		final buf = new StringBuf();
		var count = 0;
		var i = 1;
		while (i < cps.length) {
			final c = cps[i];
			if (c == QUOTE && i + 1 < cps.length && cps[i + 1] == QUOTE) {
				buf.addChar(QUOTE);
				count++;
				i += 2;
				continue;
			}
			if (c == QUOTE) {
				break;
			}
			buf.addChar(c);
			count++;
			i++;
		}
		if (i >= cps.length) {
			report(column, "文字定数が ' で閉じていない");
			return Invalid;
		}
		if (i != cps.length - 1) {
			report(column + i + 1, "文字定数の後ろに余計な文字がある");
			return Invalid;
		}
		if (count == 0) {
			report(column, "文字定数には 1 文字以上を書く");
			return Invalid;
		}
		return Str(buf.toString());
	}

	/**
		符号（`+` か `-`）つきの 10 進数。範囲は決めない。
		下位 16 ビットと、−65537〜65537 に切り詰めた値を、1 桁ごとに作り直す（`Int` があふれないように）。
	**/
	static function parseDecimal(cps:Array<Int>, column:Int, report:Report):Operand {
		final negative = cps[0] == "-".code;
		final first = (cps[0] == "-".code || cps[0] == "+".code) ? 1 : 0;
		var low = 0;
		var magnitude = 0; // 65537 で打ち切る
		var ok = cps.length > first;
		for (i in first...cps.length) {
			final c = cps[i];
			if (!isDigit(c)) {
				ok = false;
				break;
			}
			final d = c - "0".code;
			low = (low * 10 + d) & 0xFFFF;
			magnitude = Std.int(Math.min(magnitude * 10 + d, 65537));
		}
		if (!ok) {
			report(column, "10 進定数は、符号（+ か -）と数字（0〜9）で書く");
			return Invalid;
		}
		if (negative) {
			return Dec((-low) & 0xFFFF, -magnitude);
		}
		return Dec(low, magnitude);
	}

	/** GR の名前かラベル。GR の名前とみなすのは `GR0`〜`GR7` だけ（docs/design/detail/casl2x.md 2.1 節）。 **/
	static function parseName(text:String, column:Int, report:Report):Operand {
		if (isReserved(text)) {
			return Gr(codePoints(text)[2] - "0".code);
		}
		if (!isLabel(text)) {
			report(column, LABEL_RULE);
			return Invalid;
		}
		return Label(text);
	}

	/** `&` の後の名前は、ラベルと同じ規則（CASL II/X 仕様 1.7 節）。 **/
	static function parseParam(text:String, column:Int, report:Report):Operand {
		final name = text.substr(1);
		if (isReserved(name) || !isLabel(name)) {
			report(column, PARAM_RULE);
			return Invalid;
		}
		return Param(name);
	}

	/** マクロ名と仮引数の名前に使う。ラベルの規則に合い、`GR0`〜`GR7` でないか。 **/
	public static function isName(name:String):Bool {
		return !isReserved(name) && isLabel(name);
	}

	static function isReserved(name:String):Bool {
		if (name.length != 3 || name.substr(0, 2) != "GR") {
			return false;
		}
		final n = name.charCodeAt(2);
		return n != null && n >= "0".code && n <= "7".code;
	}

	/** 1〜8 文字。先頭は英大文字、2 文字目以降は英大文字か数字（全体の仕様 2.2.1 節）。 **/
	static function isLabel(name:String):Bool {
		final cps = codePoints(name);
		if (cps.length < 1 || cps.length > 8 || !isUpper(cps[0])) {
			return false;
		}
		for (c in cps) {
			if (!isUpper(c) && !isDigit(c)) {
				return false;
			}
		}
		return true;
	}

	/** オペランドの欄の終わり（文字定数の外の空白か、行末）。 **/
	static function skipOperandField(cps:Array<Int>, start:Int):Int {
		var inQuote = false;
		var i = start;
		while (i < cps.length && (inQuote || !isBlank(cps[i]))) {
			if (cps[i] == QUOTE) {
				inQuote = !inQuote;
			}
			i++;
		}
		return i;
	}

	static function skipWord(cps:Array<Int>, start:Int):Int {
		var i = start;
		while (i < cps.length && !isBlank(cps[i])) {
			i++;
		}
		return i;
	}

	static function skipBlanks(cps:Array<Int>, start:Int):Int {
		var i = start;
		while (i < cps.length && isBlank(cps[i])) {
			i++;
		}
		return i;
	}

	static function slice(cps:Array<Int>, start:Int, end:Int):String {
		final buf = new StringBuf();
		for (i in start...end) {
			buf.addChar(cps[i]);
		}
		return buf.toString();
	}

	/** JS（UTF-16）と C++（UTF-8）で `String` の中身が違うので、符号位置の配列にしてから読む。 **/
	public static function codePoints(text:String):Array<Int> {
		final result = [];
		for (c in new StringIteratorUnicode(text)) {
			result.push(c);
		}
		return result;
	}

	static inline function isBlank(c:Int):Bool {
		return c == SPACE || c == TAB;
	}

	static inline function isDigit(c:Int):Bool {
		return c >= "0".code && c <= "9".code;
	}

	static inline function isUpper(c:Int):Bool {
		return c >= "A".code && c <= "Z".code;
	}

	/** @return 0〜15。16 進数の数字（英字は大文字）でなければ -1 **/
	static function hexDigit(c:Int):Int {
		if (isDigit(c)) {
			return c - "0".code;
		}
		return (c >= "A".code && c <= "F".code) ? c - "A".code + 10 : -1;
	}
}
