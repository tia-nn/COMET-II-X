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

	/** アセンブルのエラーか、リンクのエラーか（docs/design/basic/casl2x.md 4 章）。 **/
	final stage:DiagnosticStage;
}

/** エラーを見つけた段（docs/design/basic/casl2x.md 4 章）。JS からは文字列に見える。 **/
enum abstract DiagnosticStage(String) to String {
	var Assemble = "assemble";

	/** リンクのエラー。CXO として読めないエラーも含む。 **/
	var Link = "link";
}

/** エラーを集める。例外は投げず、見つけたものをすべて溜めて返す（docs/design/basic/casl2x.md 1 章）。 **/
class Diagnostics {
	final list:Array<Diagnostic>;

	public function new() {
		list = [];
	}

	/** アセンブルのエラーを足す。 **/
	public function add(file:String, line:Int, column:Int, message:String):Void {
		push(file, line, column, message, Assemble);
	}

	/** リンクのエラーを足す（docs/design/basic/casl2x.md 5.5 節。CXO として読めないエラーも）。 **/
	public function addLink(file:String, line:Int, column:Int, message:String):Void {
		push(file, line, column, message, Link);
	}

	function push(file:String, line:Int, column:Int, message:String, stage:DiagnosticStage):Void {
		list.push({
			file: file,
			line: line,
			column: column,
			message: message,
			stage: stage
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
