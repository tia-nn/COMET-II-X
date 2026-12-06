package casl2x.output;

import casl2x.ProgramObject;

/**
	ソースファイル 1 つ分のオブジェクトを、CXO（CASL II/X 仕様 3 章）の JSON の文字列にする（docs/design/detail/casl2x.md 2.5 節）。
	同じソースから同じ文字列を出すため、欄の順と改行を決めて手で組み立てる。文字列のエスケープだけ `haxe.Json` に任せる。
**/
class CxoWriter {
	static inline final FORMAT = "cxo";
	static inline final VERSION = 1;

	/**
		エラーがあれば呼ばない（入口名が null のプログラムを書けないため）。
		@param source アセンブルしたソースファイルの名前（アセンブラに渡したとおり）
	**/
	public static function write(source:String, programs:Array<ProgramObject>):String {
		final out:Array<String> = [];
		out.push("{");
		out.push('  "format": ${str(FORMAT)},');
		out.push('  "version": $VERSION,');
		out.push('  "source": ${str(source)},');
		if (programs.length == 0) {
			out.push('  "programs": []');
		} else {
			out.push('  "programs": [');
			for (i in 0...programs.length) {
				writeProgram(programs[i], out);
				if (i < programs.length - 1) {
					out[out.length - 1] += ",";
				}
			}
			out.push("  ]");
		}
		out.push("}");
		return out.join("\n") + "\n";
	}

	static function writeProgram(p:ProgramObject, out:Array<String>):Void {
		final name = p.name;
		if (name == null) {
			throw "CxoWriter: a program without an entry name (assembly had errors)";
		}
		final fields = [
			'"name": ${str(name)}',
			'"entry": ${p.entry}',
			'"size": ${p.size}',
			array("words", p.words.map(word)),
			array("spaces", p.spaces.map(space)),
			array("statements", p.statements.map(statement)),
			'"relocations": ${numbers(p.relocations)}',
			array("externals", p.externals.map(external)),
			array("globals", p.globals.map(global)),
			array("labels", p.labels.map(label))
		];
		out.push("    {");
		for (i in 0...fields.length) {
			out.push("      " + fields[i] + (i < fields.length - 1 ? "," : ""));
		}
		out.push("    }");
	}

	static function word(w:PlacedWord):String {
		return object(['"at": ${w.at}', '"value": ${w.value}']);
	}

	static function space(s:Space):String {
		return object(['"at": ${s.at}', '"size": ${s.size}']);
	}

	static function external(e:External):String {
		return object([
			'"at": ${e.at}',
			'"name": ${str(e.name)}',
			'"line": ${e.line}',
			'"column": ${e.column}'
		]);
	}

	static function global(g:GlobalAt):String {
		return object([
			'"name": ${str(g.name)}',
			'"at": ${g.at}',
			'"line": ${g.line}',
			'"column": ${g.column}'
		]);
	}

	static function label(l:LabelAt):String {
		return object(['"name": ${str(l.name)}', '"at": ${l.at}', '"line": ${l.line}']);
	}

	/** 文の記録 1 つ。`kind`、`line`、`at`、`text` の後に、種類ごとの欄（CASL II/X 仕様 3.3 節）。 **/
	static function statement(st:StatementAt):String {
		final fields = [
			'"kind": ${str(kindName(st.kind))}',
			'"line": ${st.line}',
			'"at": ${st.at}',
			'"text": ${str(st.text)}'
		];
		switch (st.kind) {
			case Dc(constants):
				fields.push('"constants": ${numbers(constants)}');
			case Expansion(macroName):
				fields.push('"macro": ${str(macroName)}');
			case _:
		}
		return object(fields);
	}

	static function kindName(kind:StatementKind):String {
		return switch (kind) {
			case Start: "start";
			case Ds: "ds";
			case Org: "org";
			case Instruction: "instruction";
			case Dc(_): "dc";
			case Macro: "macro";
			case Expansion(_): "expansion";
			case Literal: "literal";
		}
	}

	/**
		オブジェクトの配列の欄。空なら `[]`、要素が 1 つなら 1 行、2 つ以上なら 1 要素 1 行。
		複数行のときは、`programs` の中の欄（字下げ 6）の下に、要素を字下げ 8 で並べる。
	**/
	static function array(name:String, elements:Array<String>):String {
		if (elements.length <= 1) {
			return '"$name": [${elements.join("")}]';
		}
		return '"$name": [\n' + [for (e in elements) "        " + e].join(",\n") + "\n      ]";
	}

	/** 配列の要素のオブジェクト。1 行に書く。 **/
	static function object(fields:Array<String>):String {
		return "{ " + fields.join(", ") + " }";
	}

	/** 数の配列。いつも 1 行。 **/
	static function numbers(values:Array<Int>):String {
		return "[" + values.join(", ") + "]";
	}

	static function str(s:String):String {
		return haxe.Json.stringify(s);
	}
}
