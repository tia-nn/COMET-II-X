package casl2x.output;

import casl2x.link.Linker.LinkedProgram;
import haxe.ds.ArraySort;

/** ラベルの表の 1 行（docs/design/casl2x.md 4.2 節）。 **/
typedef LabelEntry = {
	/** そのラベルを定義したプログラムの入口名。 **/
	final program:String;

	final name:String;
	final address:Int;

	/** 定義したファイルと行。入口名は `START` の行。 **/
	final file:String;

	final line:Int;
}

/** 行の表の 1 行（docs/design/casl2x.md 4.3 節）。 **/
typedef LineEntry = {
	final address:Int;
	final file:String;
	final line:Int;
}

/** 書く順に並べる 1 行。 **/
private typedef Item = {
	final address:Int;

	/** 同じ番地では `Note`（0）を先に、ワード（1）を後に。 **/
	final kind:Int;

	/** 同じ番地、同じ種類の中で、現れた順。 **/
	final seq:Int;

	/** ワードの値。`Note` は -1。 **/
	final value:Int;

	final text:Null<String>;
	final withAddress:Bool;
}

/**
	`$readmemh` の形式でイメージを書く（docs/design/casl2x.md 2.4 節、CASL II/X 仕様 2.3 節）。
	コメントの中身はアセンブルで作ってあるので、ここでは番地を前に付けて並べるだけ。
**/
class ImageWriter {
	/** 先頭のコメントの表で、入口名の欄の幅（「プログラム  」の見た目の幅。ラベルは 8 文字まで）。 **/
	static inline final NAME_WIDTH = 12;

	/** @param fileName アセンブルしたファイルの名前 **/
	public static function image(fileName:String, linked:Array<LinkedProgram>):String {
		final out:Array<String> = [];
		out.push('// CASL II/X: $fileName');
		out.push("//");
		out.push("// プログラム  先頭  大きさ  実行開始");
		for (p in linked) {
			out.push("// " + StringTools.rpad(nameOf(p), " ", NAME_WIDTH) + hex(p.base) + "  " + hex(p.object.size) + "    " + hex(p.entry));
		}
		for (p in linked) {
			out.push("");
			out.push('// ---- ${nameOf(p)}（${p.object.file}:${p.object.startLine}）----');
			writeProgram(p, out);
		}
		return out.join("\n") + "\n";
	}

	/** プログラムの先頭の `@番地` と、ワードと `Note` を番地の順に。続かない番地のワードの前にだけ `@番地` を書く。 **/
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
		for (i in 0...p.object.notes.length) {
			final note = p.object.notes[i];
			result.push({
				address: p.base + note.at,
				kind: 0,
				seq: i,
				value: -1,
				text: note.text,
				withAddress: note.withAddress
			});
		}
		for (i in 0...p.object.words.length) {
			final word = p.object.words[i];
			result.push({
				address: p.base + word.at,
				kind: 1,
				seq: i,
				value: p.values[i],
				text: word.comment,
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

	/** 全ラベルとその番地。入口名は実行開始番地。番地の順。 **/
	public static function labels(linked:Array<LinkedProgram>):Array<LabelEntry> {
		final result:Array<LabelEntry> = [];
		for (p in linked) {
			for (label in p.object.labels) {
				result.push({
					program: nameOf(p),
					name: label.name,
					address: (p.base + label.at) & 0xFFFF,
					file: p.object.file,
					line: label.line
				});
			}
		}
		ArraySort.sort(result, (a, b) -> a.address - b.address);
		return result;
	}

	/** 命令の第 1 ワードと `DC` の各定数の最初のワードの、ソースの行。番地の順。 **/
	public static function lines(linked:Array<LinkedProgram>):Array<LineEntry> {
		final result:Array<LineEntry> = [];
		for (p in linked) {
			for (word in p.object.words) {
				if (word.listed) {
					result.push({address: p.base + word.at, file: p.object.file, line: word.line});
				}
			}
		}
		ArraySort.sort(result, (a, b) -> a.address - b.address);
		return result;
	}

	static function nameOf(p:LinkedProgram):String {
		final name = p.object.name;
		return name != null ? name : "";
	}

	static function hex(value:Int):String {
		return StringTools.hex(value, 4);
	}
}
