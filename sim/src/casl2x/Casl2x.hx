package casl2x;

import casl2x.Diagnostic.Diagnostics;
import casl2x.asm.Assembler;
import casl2x.link.CxoReader;
import casl2x.link.Linker;
import casl2x.output.CxoWriter;
import casl2x.output.ImageWriter;
import casl2x.output.ImageWriter.ProgramEntry;

/** ソースファイル 1 つ。 **/
typedef SourceFile = {
	/** ファイルの名前。エラーの報告とイメージのコメントにだけ使う。 **/
	final name:String;

	final text:String;
}

/** CXO（オブジェクトファイル）1 つ。 **/
typedef ObjectFile = {
	/** CXO のファイルの名前。CXO として読めないときのエラーの `file` にだけ使う。ほかのファイル名は、CXO の中の `source` を使う。 **/
	final name:String;

	/** CXO の JSON。 **/
	final text:String;
}

/** `Casl2x.build` と `Casl2x.link` の結果（docs/design/basic/casl2x.md 1 章）。 **/
typedef BuildResult = {
	/** `$readmemh` の形式のイメージ。エラーがあれば null。 **/
	final image:Null<String>;

	/** プログラムの表。リンクで並べた順。エラーがあれば空。 **/
	final programs:Array<ProgramEntry>;

	/** エラーがあれば空。 **/
	final labels:Array<LabelEntry>;

	/** エラーがあれば空。 **/
	final lines:Array<LineEntry>;

	/** ファイルの順、行、列の順。 **/
	final errors:Array<Diagnostic>;
}

/** `Casl2x.assemble` の結果（docs/design/basic/casl2x.md 1 章）。 **/
typedef AssembleResult = {
	/** CXO の JSON（CASL II/X 仕様 3 章）。エラーがあれば null。 **/
	final object:Null<String>;

	/** 行、列の順。 **/
	final errors:Array<Diagnostic>;
}

/**
	外側の層（フロントエンド、テストの実行器）に見せる CASL II/X の API（docs/design/basic/casl2x.md）。
	状態を持たない static の関数だけ。ファイルは読まず、文字列を受け取って返す。受け渡しはプレーンな値に限る。
**/
@:expose
class Casl2x {
	/**
		ソースを渡された順にアセンブルし、プログラムを並べて連係して、イメージにする（docs/design/basic/casl2x.md 1 章）。
		アセンブルしたものは、CXO の文字列に書かずにそのままリンクに渡す。エラーは例外で投げず、すべて集めて返す。
	**/
	public static function build(sources:Array<SourceFile>):BuildResult {
		final diagnostics = new Diagnostics();
		final files = [for (s in sources) s.name];
		final programs:Array<ProgramObject> = [];
		for (source in sources) {
			for (p in Assembler.assemble(source.name, source.text, diagnostics)) {
				programs.push(p);
			}
		}
		return linkAll(files, programs, diagnostics);
	}

	/**
		ソースファイル 1 つをアセンブルして、CXO の JSON にする（段階 4b のアセンブラ。CASL II/X 仕様 1.1 節）。
		連係とプログラムの番地の決定はしない（リンクで行う）。エラーは例外で投げず、すべて集めて返す。
	**/
	public static function assemble(source:SourceFile):AssembleResult {
		final diagnostics = new Diagnostics();
		final programs = Assembler.assemble(source.name, source.text, diagnostics);
		if (diagnostics.hasErrors()) {
			return {object: null, errors: diagnostics.sorted([source.name])};
		}
		return {object: CxoWriter.write(source.name, programs), errors: []};
	}

	/**
		CXO を渡された順に並べて連係し、イメージにする（段階 4b のリンカ。CASL II/X 仕様 2 章）。結果の形は `build` と同じ。
		CXO の形を検査し（`CxoReader`）、読めないものが 1 つでもあれば連係しない。エラーは例外で投げず、すべて集めて返す。
	**/
	public static function link(objects:Array<ObjectFile>):BuildResult {
		final diagnostics = new Diagnostics();
		final files:Array<String> = [];
		final programs:Array<ProgramObject> = [];
		for (o in objects) {
			final cxo = CxoReader.read(o.text, message -> diagnostics.addLink(o.name, 0, 0, message));
			if (cxo == null) {
				files.push(o.name);
				continue;
			}
			files.push(cxo.source);
			for (p in cxo.programs) {
				programs.push(p);
			}
		}
		if (diagnostics.hasErrors()) {
			return failed(diagnostics, files);
		}
		return linkAll(files, programs, diagnostics);
	}

	/**
		並べて連係し、結果にまとめる。`build` と `link` の共通の後半。
		@param files エラーを並べるファイルの順と、イメージの先頭のコメントに書くファイルの名前
	**/
	static function linkAll(files:Array<String>, programs:Array<ProgramObject>, diagnostics:Diagnostics):BuildResult {
		final linked = Linker.link(programs, diagnostics, !diagnostics.hasErrors());
		if (diagnostics.hasErrors()) {
			return failed(diagnostics, files);
		}
		return {
			image: ImageWriter.image(files, linked),
			programs: ImageWriter.programs(linked),
			labels: ImageWriter.labels(linked),
			lines: ImageWriter.lines(linked),
			errors: []
		};
	}

	static function failed(diagnostics:Diagnostics, files:Array<String>):BuildResult {
		return {
			image: null,
			programs: [],
			labels: [],
			lines: [],
			errors: diagnostics.sorted(files)
		};
	}
}
