package casl2x.output;

import casl2x.ProgramObject;
import casl2x.link.Linker;
import casl2x.link.Linker.LinkedProgram;
import casl2x.syntax.Parser;
import haxe.ds.ArraySort;

/** ラベルの表の 1 行（docs/design/basic/casl2x.md 2 章）。 **/
typedef LabelEntry = {
	/** そのラベルを定義したプログラムの入口名。 **/
	final program:String;

	final name:String;
	final address:Int;

	/** 定義したファイルと行。入口名は `START` の行。 **/
	final file:String;

	final line:Int;

	/** 入口名か、`GLOBAL` で公開したラベルか、ほかか。 **/
	final kind:LabelKind;
}

/** ラベルの種類（docs/design/basic/casl2x.md 2 章）。JS からは文字列に見える。 **/
enum abstract LabelKind(String) to String {
	var Entry = "entry";
	var Global = "global";
	var Local = "local";
}

/** プログラムの表の 1 行（docs/design/basic/casl2x.md 1 章）。イメージの先頭のコメントの表と同じ中身。 **/
typedef ProgramEntry = {
	/** 入口名。 **/
	final name:String;

	/** 定義したファイル。 **/
	final file:String;

	/** `START` の行。 **/
	final line:Int;

	/** 先頭の番地。 **/
	final base:Int;

	/** 大きさ（ワード数。`DS` の領域も含む）。 **/
	final size:Int;

	/** 実行開始番地。 **/
	final entry:Int;
}

/** 行の表の 1 行（docs/design/basic/casl2x.md 3 章）。 **/
typedef LineEntry = {
	final address:Int;
	final file:String;
	final line:Int;
}

/** 書く順に並べる 1 行。 **/
private typedef Item = {
	final address:Int;

	/** 同じ番地では 1 行のコメント（0）を先に、ワード（1）を後に。 **/
	final kind:Int;

	/** 同じ番地、同じ種類の中で、現れた順。 **/
	final seq:Int;

	/** ワードの値。1 行のコメントは -1。 **/
	final value:Int;

	final text:Null<String>;
	final withAddress:Bool;
}

/**
	`$readmemh` の形式でイメージを書く（docs/design/detail/casl2x.md 2.4 節、CASL II/X 仕様 2.3 節）。
	コメントは、オブジェクトの文の記録（`statements`）から種類ごとに組み立てる。
**/
class ImageWriter {
	/** 先頭のコメントの表で、入口名の欄の幅（「プログラム  」の見た目の幅。ラベルは 8 文字まで）。 **/
	static inline final NAME_WIDTH = 12;

	/** @param fileNames アセンブルしたファイルの名前。リンカに渡した順（CASL II/X 仕様 2.3 節） **/
	public static function image(fileNames:Array<String>, linked:Array<LinkedProgram>):String {
		final out:Array<String> = [];
		out.push('// CASL II/X: ${fileNames.join(", ")}');
		out.push("//");
		out.push("// プログラム  先頭  大きさ  実行開始");
		for (p in linked) {
			out.push("// " + StringTools.rpad(nameOf(p), " ", NAME_WIDTH) + hex(p.base) + "  " + hex(p.object.size) + "    " + hex(p.entry));
		}
		for (p in linked) {
			out.push("");
			out.push('// ---- ${nameOf(p)}（${p.object.file}:${Linker.startLine(p.object)}）----');
			writeProgram(p, out);
		}
		return out.join("\n") + "\n";
	}

	/** プログラムの先頭の `@番地` と、ワードと 1 行のコメントを番地の順に。続かない番地のワードの前にだけ `@番地` を書く。 **/
	static function writeProgram(p:LinkedProgram, out:Array<String>):Void {
		out.push("@" + hex(p.base));
		var next = p.base;
		for (item in items(p)) {
			final text = item.text;
			if (item.kind == 0) {
				out.push(item.withAddress ? '// ${hex(item.address)}: $text' : '// $text');
				continue;
			}
			if (item.address != next) {
				out.push("@" + hex(item.address));
			}
			out.push(text != null ? '${hex(item.value)} // ${hex(item.address)}: $text' : hex(item.value));
			next = item.address + 1;
		}
	}

	static function items(p:LinkedProgram):Array<Item> {
		final result:Array<Item> = [];
		final comments = new Map<Int, String>();
		final object = p.object;
		for (i in 0...object.statements.length) {
			final st = object.statements[i];
			function note(withAddress:Bool):Void {
				result.push({
					address: p.base + st.at,
					kind: 0,
					seq: i,
					value: -1,
					text: displayText(st.text),
					withAddress: withAddress
				});
			}
			switch (st.kind) {
				case Start | Ds | Org:
					note(true);
				case Macro:
					note(false);
				case _:
					final comment = wordComment(object, st);
					if (comment != null) {
						comments.set(st.at, comment);
					}
			}
		}
		for (i in 0...object.words.length) {
			final word = object.words[i];
			result.push({
				address: p.base + word.at,
				kind: 1,
				seq: i,
				value: p.values[i],
				text: comments.get(word.at),
				withAddress: true
			});
		}
		ArraySort.sort(result, function(a, b) {
			if (a.address != b.address) {
				return a.address - b.address;
			}
			return a.kind != b.kind ? a.kind - b.kind : a.seq - b.seq;
		});
		return result;
	}

	/** 記録の番地のワードに付けるコメント。付けなければ null（docs/design/detail/casl2x.md 2.4 節）。 **/
	static function wordComment(object:ProgramObject, st:StatementAt):Null<String> {
		return switch (st.kind) {
			case Instruction: displayText(st.text);
			case Dc(_): hasLabelOn(object, st.line) ? displayText(st.text) : null;
			case Expansion(macroName): '${st.text} ($macroName)';
			case Literal: st.text;
			case _: null;
		}
	}

	/** その行で定義したラベルがあるか（ラベルのある `DC` の行。CASL II/X 仕様 3.3 節）。 **/
	static function hasLabelOn(object:ProgramObject, line:Int):Bool {
		for (label in object.labels) {
			if (label.line == line) {
				return true;
			}
		}
		return false;
	}

	/** 元の行のタブを間隔 1 つにし、行末の空白を落とす（CASL II/X 仕様 2.3 節）。 **/
	static function displayText(text:String):String {
		final cps = Parser.codePoints(text);
		var end = cps.length;
		while (end > 0 && (cps[end - 1] == " ".code || cps[end - 1] == "\t".code)) {
			end--;
		}
		final buf = new StringBuf();
		for (i in 0...end) {
			buf.addChar(cps[i] == "\t".code ? " ".code : cps[i]);
		}
		return buf.toString();
	}

	/** 全ラベルとその番地。入口名は実行開始番地。番地の順。 **/
	public static function labels(linked:Array<LinkedProgram>):Array<LabelEntry> {
		final result:Array<LabelEntry> = [];
		for (p in linked) {
			final entryName = p.object.name;
			final globals = [for (g in p.object.globals) g.name];
			for (label in p.object.labels) {
				result.push({
					program: nameOf(p),
					name: label.name,
					address: (p.base + label.at) & 0xFFFF,
					file: p.object.file,
					line: label.line,
					kind: label.name == entryName ? Entry : (globals.contains(label.name) ? Global : Local)
				});
			}
		}
		ArraySort.sort(result, (a, b) -> a.address - b.address);
		return result;
	}

	/** プログラムの表。リンクで並べた順（docs/design/basic/casl2x.md 1 章）。 **/
	public static function programs(linked:Array<LinkedProgram>):Array<ProgramEntry> {
		return [
			for (p in linked)
				{
					name: nameOf(p),
					file: p.object.file,
					line: Linker.startLine(p.object),
					base: p.base,
					size: p.object.size,
					entry: p.entry
				}
		];
	}

	/** 命令の第 1 ワードと `DC` の各定数の最初のワードの、ソースの行。番地の順。 **/
	public static function lines(linked:Array<LinkedProgram>):Array<LineEntry> {
		final result:Array<LineEntry> = [];
		for (p in linked) {
			for (st in p.object.statements) {
				addLines(result, p, st);
			}
		}
		ArraySort.sort(result, (a, b) -> a.address - b.address);
		return result;
	}

	/** 命令の第 1 ワードと、`DC` の各定数の最初のワード。マクロを展開した命令は元の行を指す。 **/
	static function addLines(result:Array<LineEntry>, p:LinkedProgram, st:StatementAt):Void {
		final listed:Array<Int> = switch (st.kind) {
			case Instruction | Expansion(_): [st.at];
			case Dc(constants): constants;
			case _: [];
		}
		for (at in listed) {
			result.push({address: p.base + at, file: p.object.file, line: st.line});
		}
	}

	static function nameOf(p:LinkedProgram):String {
		final name = p.object.name;
		return name != null ? name : "";
	}

	static function hex(value:Int):String {
		return StringTools.hex(value, 4);
	}
}
