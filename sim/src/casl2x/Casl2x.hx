package casl2x;

import casl2x.Diagnostic.Diagnostics;
import casl2x.asm.Assembler;
import casl2x.link.Linker;
import casl2x.output.ImageWriter;

/** ソースファイル 1 つ。 **/
typedef SourceFile = {
	/** ファイルの名前。エラーの報告とイメージのコメントにだけ使う。 **/
	final name:String;

	final text:String;
}

/** `Casl2x.build` の結果（docs/design/casl2x.md 4.1 節）。 **/
typedef BuildResult = {
	/** `$readmemh` の形式のイメージ。エラーがあれば null。 **/
	final image:Null<String>;

	/** エラーがあれば空。 **/
	final labels:Array<LabelEntry>;

	/** エラーがあれば空。 **/
	final lines:Array<LineEntry>;

	/** ファイルの順、行、列の順。 **/
	final errors:Array<Diagnostic>;
}

/**
	外側の層（フロントエンド、テストの実行器）に見せる CASL II/X の API（docs/design/casl2x.md 4 章）。
	状態を持たない static の関数だけ。ファイルは読まず、文字列を受け取って返す。受け渡しはプレーンな値に限る。
**/
@:expose
class Casl2x {
	/**
		アセンブルし、ファイルの中のプログラムを並べて連係して、イメージにする。
		段階 4a では、ソースは 1 つだけ。2 つ以上ならアセンブルせずにエラーを返す（CASL II/X 仕様 1.1 節）。
		エラーは例外で投げず、すべて集めて返す。
	**/
	public static function build(sources:Array<SourceFile>):BuildResult {
		final diagnostics = new Diagnostics();
		final files = [for (s in sources) s.name];
		if (sources.length != 1) {
			if (sources.length == 0) {
				diagnostics.add("", 0, 0, "ソースがない");
			} else {
				diagnostics.add(sources[1].name, 0, 0, "段階 4a では、ソースは 1 つだけ");
			}
			return failed(diagnostics, files);
		}

		final source = sources[0];
		final programs = Assembler.assemble(source.name, source.text, diagnostics);
		final linked = Linker.link(programs, diagnostics, !diagnostics.hasErrors());
		if (diagnostics.hasErrors()) {
			return failed(diagnostics, files);
		}
		return {
			image: ImageWriter.image(source.name, linked),
			labels: ImageWriter.labels(linked),
			lines: ImageWriter.lines(linked),
			errors: []
		};
	}

	static function failed(diagnostics:Diagnostics, files:Array<String>):BuildResult {
		return {
			image: null,
			labels: [],
			lines: [],
			errors: diagnostics.sorted(files)
		};
	}
}
