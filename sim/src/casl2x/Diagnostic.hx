package casl2x;

import haxe.ds.ArraySort;

/** アセンブルとリンクのエラー 1 つ（docs/design/basic/casl2x.md 4 章）。 **/
typedef Diagnostic = {
	final file:String;

	/** 1 から数えた行番号。ファイルに結び付かないエラーは 0。 **/
	final line:Int;

	/** 問題のある項の先頭の列。1 から、Unicode の符号位置で数える（タブも 1 文字）。分からなければ 0。 **/
	final column:Int;

	/** 日本語の文。 **/
	final message:String;
}

/** エラーを集める。例外は投げず、見つけたものをすべて溜めて返す（docs/design/basic/casl2x.md 1 章）。 **/
class Diagnostics {
	final list:Array<Diagnostic>;

	public function new() {
		list = [];
	}

	public function add(file:String, line:Int, column:Int, message:String):Void {
		list.push({
			file: file,
			line: line,
			column: column,
			message: message
		});
	}

	public function hasErrors():Bool {
		return list.length > 0;
	}

	/**
		ファイルの順、行、列の順に並べたもの（docs/design/basic/casl2x.md 4 章）。同じ位置のエラーは見つけた順。
		@param files ファイルの名前の並び。ここにないファイルは最後に回す
	**/
	public function sorted(files:Array<String>):Array<Diagnostic> {
		final result = list.copy();
		function fileIndex(name:String):Int {
			final i = files.indexOf(name);
			return i < 0 ? files.length : i;
		}
		ArraySort.sort(result, function(a, b) {
			final byFile = fileIndex(a.file) - fileIndex(b.file);
			if (byFile != 0) {
				return byFile;
			}
			final byLine = a.line - b.line;
			return byLine != 0 ? byLine : a.column - b.column;
		});
		return result;
	}
}
