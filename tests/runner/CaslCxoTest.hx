import casl2x.Casl2x;
import utest.Assert;
import utest.Test;

/**
	`Casl2x.assemble` が出す CXO（CASL II/X 仕様 3 章、docs/design/detail/casl2x.md 2.5 節、basic/casl2x.md 1 章）。
	期待値は仕様と設計書から決める。番地はプログラムの先頭からの相対番地で、補正と連係の前の値。
**/
/** 読み戻した CXO のうち、テストで見る欄。 **/
private typedef CxoFile = {
	final programs:Array<CxoProgram>;
}

private typedef CxoProgram = {
	final name:String;
	final entry:Int;
	final size:Int;
	final words:Array<{at:Int, value:Int}>;
	final statements:Array<{kind:String, text:String}>;
	final relocations:Array<Int>;
	final externals:Array<{
		at:Int,
		name:String,
		line:Int,
		column:Int
	}>;
	final labels:Array<{name:String, at:Int}>;
}

class CaslCxoTest extends Test {
	static inline final FILE = "main.cas";

	/** testWholeFile の期待値。 **/
	static final WHOLE_FILE = [
		"{",
		'  "format": "cxo",',
		'  "version": 1,',
		'  "source": "main.cas",',
		'  "programs": [',
		"    {",
		'      "name": "MAIN",',
		'      "entry": 16,',
		'      "size": 42,',
		'      "words": [',
		'        { "at": 16, "value": 4112 },',
		'        { "at": 17, "value": 41 },',
		'        { "at": 18, "value": 28673 },',
		'        { "at": 19, "value": 0 },',
		'        { "at": 20, "value": 28674 },',
		'        { "at": 21, "value": 0 },',
		'        { "at": 22, "value": 28675 },',
		'        { "at": 23, "value": 0 },',
		'        { "at": 24, "value": 28676 },',
		'        { "at": 25, "value": 0 },',
		'        { "at": 26, "value": 28677 },',
		'        { "at": 27, "value": 0 },',
		'        { "at": 28, "value": 28678 },',
		'        { "at": 29, "value": 0 },',
		'        { "at": 30, "value": 28679 },',
		'        { "at": 31, "value": 0 },',
		'        { "at": 32, "value": 32768 },',
		'        { "at": 33, "value": 0 },',
		'        { "at": 34, "value": 3 },',
		'        { "at": 35, "value": 65 },',
		'        { "at": 36, "value": 66 },',
		'        { "at": 40, "value": 33024 },',
		'        { "at": 41, "value": 1 }',
		"      ],",
		'      "spaces": [{ "at": 0, "size": 16 }],',
		'      "statements": [',
		'        { "kind": "start", "line": 1, "at": 0, "text": "MAIN    START BOOT" },',
		'        { "kind": "ds", "line": 2, "at": 0, "text": "        DS    16" },',
		'        { "kind": "instruction", "line": 3, "at": 16, "text": "BOOT    LD    GR1,=#0001" },',
		'        { "kind": "macro", "line": 4, "at": 18, "text": "        RPUSH" },',
		'        { "kind": "expansion", "line": 4, "at": 18, "text": "PUSH 0,GR1", "macro": "RPUSH" },',
		'        { "kind": "expansion", "line": 4, "at": 20, "text": "PUSH 0,GR2", "macro": "RPUSH" },',
		'        { "kind": "expansion", "line": 4, "at": 22, "text": "PUSH 0,GR3", "macro": "RPUSH" },',
		'        { "kind": "expansion", "line": 4, "at": 24, "text": "PUSH 0,GR4", "macro": "RPUSH" },',
		'        { "kind": "expansion", "line": 4, "at": 26, "text": "PUSH 0,GR5", "macro": "RPUSH" },',
		'        { "kind": "expansion", "line": 4, "at": 28, "text": "PUSH 0,GR6", "macro": "RPUSH" },',
		'        { "kind": "expansion", "line": 4, "at": 30, "text": "PUSH 0,GR7", "macro": "RPUSH" },',
		'        { "kind": "instruction", "line": 5, "at": 32, "text": "        CALL  PRINT" },',
		'        { "kind": "dc", "line": 7, "at": 34, "text": "DATA    DC    3,\'AB\'", "constants": [34, 35] },',
		'        { "kind": "org", "line": 8, "at": 40, "text": "        ORG   40" },',
		'        { "kind": "instruction", "line": 9, "at": 40, "text": "        RET" },',
		'        { "kind": "literal", "line": 3, "at": 41, "text": "=#0001" }',
		"      ],",
		'      "relocations": [17],',
		'      "externals": [{ "at": 33, "name": "PRINT", "line": 5, "column": 15 }],',
		'      "globals": [{ "name": "DATA", "at": 34, "line": 6, "column": 16 }],',
		'      "labels": [',
		'        { "name": "MAIN", "at": 16, "line": 1 },',
		'        { "name": "BOOT", "at": 16, "line": 3 },',
		'        { "name": "DATA", "at": 34, "line": 7 }',
		"      ]",
		"    }",
		"  ]",
		"}",
		""
	];

	static function assemble(lines:Array<String>):AssembleResult {
		return Casl2x.assemble({name: FILE, text: lines.join("\n") + "\n"});
	}

	static function object(lines:Array<String>, ?pos:haxe.PosInfos):String {
		final r = assemble(lines);
		Assert.same([], [for (e in r.errors) '${e.line}:${e.column} ${e.message}'], pos);
		final o = r.object;
		Assert.notNull(o, pos);
		return o != null ? o : "";
	}

	static function parse(lines:Array<String>, ?pos:haxe.PosInfos):CxoFile {
		return haxe.Json.parse(object(lines, pos));
	}

	/** DS、マクロ、リテラル、外部の参照、GLOBAL、ラベルのある DC、ORG を含むプログラムの、ファイル全体。 **/
	function testWholeFile() {
		final source = [
			"MAIN    START BOOT", // 1
			"        DS    16", // 2: 0〜15
			"BOOT    LD    GR1,=#0001", // 3: 16, 17（リテラルの相対番地 41 を補正する）
			"        RPUSH", // 4: 18〜31
			"        CALL  PRINT", // 5: 32, 33（連係する。列 15）
			"        GLOBAL DATA", // 6: 列 16
			"DATA    DC    3,'AB'", // 7: 34, 35, 36
			"        ORG   40", // 8
			"        RET", // 9: 40
			"        END" // 10: リテラルを 41 に置く
		];
		Assert.same(WHOLE_FILE, object(source).split("\n"));
	}

	/** 「元の行」は、タブも行末の空白もそのまま入れる（CASL II/X 仕様 3.3 節）。 **/
	function testTextIsTheRawLine() {
		final cxo = parse(["MAIN\tSTART  ", "\tORG\t16\t", "\tRET ", "\tEND"]);
		final statements = cxo.programs[0].statements;
		Assert.same(["MAIN\tSTART  ", "\tORG\t16\t", "\tRET "], [for (s in statements) s.text]);
	}

	/** 欄はすべて書く。空の配列は `[]`（CASL II/X 仕様 3.2 節）。DS 0 も spaces と statements に入る。 **/
	function testEmptyArraysAndDsZero() {
		final text = object([
			"MAIN    START",
			"        ORG   16",
			"        RET",
			"        DS    0",
			"        END"
		]);
		Assert.isTrue(text.indexOf('      "relocations": [],\n') >= 0, text);
		Assert.isTrue(text.indexOf('      "externals": [],\n') >= 0, text);
		Assert.isTrue(text.indexOf('      "globals": [],\n') >= 0, text);
		Assert.isTrue(text.indexOf('      "spaces": [{ "at": 17, "size": 0 }],\n') >= 0, text);
		final statements = (haxe.Json.parse(text) : CxoFile).programs[0].statements;
		Assert.same(["start", "org", "instruction", "ds"], [for (s in statements) s.kind]);
	}

	/** 1 つのソースから 1 つの CXO。プログラムはファイルに書いた順で、番地はそれぞれの先頭からの相対番地。 **/
	function testProgramsInFileOrder() {
		final cxo = parse([
			"MAIN    START",
			"        ORG   16",
			"        CALL  SUB",
			"        RET",
			"        END",
			"SUB     START",
			"        RET",
			"        END"
		]);
		final programs = cxo.programs;
		Assert.same(["MAIN", "SUB"], [for (p in programs) p.name]);
		Assert.equals(19, programs[0].size);
		Assert.equals(0, programs[1].entry);
		Assert.equals(1, programs[1].size);
		// SUB はほかのプログラムの入口名なので、アセンブルでは連係しない
		Assert.same([
			{
				at: 17,
				name: "SUB",
				line: 3,
				column: 15
			}
		], programs[0].externals);
	}

	/** 番地の順に並べる配列（CASL II/X 仕様 3.4 節）。ORG で戻っても relocations と labels は番地の順。 **/
	function testAddressOrder() {
		final cxo = parse([
			"MAIN    START",
			"        ORG   30",
			"B       LD    GR1,A",
			"        ORG   16",
			"A       LD    GR2,B",
			"        END"
		]);
		final p = cxo.programs[0];
		Assert.same([17, 31], p.relocations);
		final labels = p.labels;
		// 入口名は実行開始番地（START の次の ORG が指定した 30）。同じ番地なら現れた順で、入口名が先
		Assert.same(["A", "MAIN", "B"], [for (l in labels) l.name]);
		// words は置いた順
		final words = p.words;
		Assert.same([30, 31, 16, 17], [for (w in words) w.at]);
	}

	/** 同じソースからは同じ文字列（CASL II/X 仕様 3.4 節）。 **/
	function testDeterministic() {
		final source = [
			"MAIN    START",
			"        ORG   16",
			"        LD    GR1,=1",
			"        RPOP",
			"        END"
		];
		Assert.equals(object(source), object(source));
	}

	/** エラーがあれば CXO を出さない。 **/
	function testErrorsGiveNoObject() {
		final r = assemble(["MAIN    START", "        LD    GR9,0", "        END"]);
		Assert.isNull(r.object);
		Assert.same([2], [for (e in r.errors) e.line]);
		for (e in r.errors) {
			Assert.equals(FILE, e.file);
		}
	}

	/** 文字列の欄は JSON のエスケープをする。 **/
	function testStringEscape() {
		final cxo = parse(["MAIN    START", "        ORG   16", "        DC    '\"\\'", "        END"]);
		final statements = cxo.programs[0].statements;
		Assert.equals("        DC    '\"\\'", statements[2].text);
	}
}
