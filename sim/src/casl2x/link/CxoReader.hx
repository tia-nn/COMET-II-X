package casl2x.link;

import casl2x.ProgramObject;
import haxe.Json;

/** CXO を 1 つ読んだ結果。 **/
typedef CxoFile = {
	/** アセンブルしたソースファイルの名前（CXO の `source`）。 **/
	final source:String;

	final programs:Array<ProgramObject>;
}

/** CXO として読めないことを表す。`path` は誤りのある欄（`programs[0].words[3].at` など）。 **/
private class CxoFormatError {
	public final path:String;
	public final reason:String;

	public function new(path:String, reason:String) {
		this.path = path;
		this.reason = reason;
	}
}

/**
	CXO（CASL II/X 仕様 3 章）の JSON を読んで、`ProgramObject` の配列にする（`Casl2x.link`）。
	形だけを検査する: JSON として読めるか、`format` が `"cxo"` か、`version` が 1 か、欄がそろって型が合うか、数が範囲に入るか。
	ワードの重なりなど、中身の食い違いは見ない（全体の仕様 3.4 節の「CXO の検査」）。
**/
class CxoReader {
	static inline final FORMAT = "cxo";
	static inline final VERSION = 1;

	/** ワードの値と、ワードを置ける相対番地の上限。 **/
	static inline final WORD_MAX = 0xFFFF;

	/** 番地を指す欄（ラベル、`DS` の領域、文の記録など）の上限。`DS 0` やラベルは、置いたワードの次の番地（65536）を指しうる。 **/
	static inline final POSITION_MAX = 0x10000;

	static final KINDS = ["start", "ds", "org", "instruction", "dc", "macro", "expansion", "literal"];

	/** @return 読めなければ、`fail` に理由の文を渡して null（最初の誤りだけ） **/
	public static function read(text:String, fail:(message:String) -> Void):Null<CxoFile> {
		final root:Any = try Json.parse(text) catch (e:haxe.Exception) {
			fail("CXO として読めない（JSON でない）");
			return null;
		}
		try {
			return readRoot(root);
		} catch (e:CxoFormatError) {
			fail(e.path == "" ? 'CXO として読めない（${e.reason}）' : 'CXO として読めない（${e.path}: ${e.reason}）');
			return null;
		}
	}

	static function readRoot(root:Any):CxoFile {
		object(root, "");
		final format = string(root, "format", "");
		if (format != FORMAT) {
			throw new CxoFormatError("format", 'format が "$FORMAT" でない');
		}
		final version = int(root, "version", "", 0, 0x7FFFFFFF);
		if (version != VERSION) {
			throw new CxoFormatError("version", '版 $version は読めない（読めるのは $VERSION）');
		}
		final source = string(root, "source", "");
		return {
			source: source,
			programs: list(root, "programs", "", (p, at) -> readProgram(p, source, at))
		};
	}

	static function readProgram(p:Any, source:String, path:String):ProgramObject {
		object(p, path);
		final statements = list(p, "statements", path, readStatement);
		// リンカは START の行を先頭の記録から取る（CASL II/X 仕様 3.3 節）
		if (statements.length == 0 || statements[0].kind != Start) {
			throw new CxoFormatError('$path.statements', "先頭が start でない");
		}
		return {
			name: string(p, "name", path),
			file: source,
			entry: int(p, "entry", path, 0, POSITION_MAX),
			size: int(p, "size", path, 0, POSITION_MAX),
			words: list(p, "words", path, readWord),
			spaces: list(p, "spaces", path, readSpace),
			statements: statements,
			relocations: list(p, "relocations", path, (v, at) -> intValue(v, at, 0, WORD_MAX)),
			externals: list(p, "externals", path, readExternal),
			globals: list(p, "globals", path, readGlobal),
			labels: list(p, "labels", path, readLabel)
		};
	}

	static function readWord(w:Any, path:String):PlacedWord {
		object(w, path);
		return {at: int(w, "at", path, 0, WORD_MAX), value: int(w, "value", path, 0, WORD_MAX)};
	}

	static function readSpace(sp:Any, path:String):Space {
		object(sp, path);
		return {at: int(sp, "at", path, 0, POSITION_MAX), size: int(sp, "size", path, 0, POSITION_MAX)};
	}

	static function readStatement(st:Any, path:String):StatementAt {
		object(st, path);
		final kindName = string(st, "kind", path);
		final kind:StatementKind = switch (kindName) {
			case "start": Start;
			case "ds": Ds;
			case "org": Org;
			case "instruction": Instruction;
			case "dc":
				Dc(list(st, "constants", path, (v, at) -> intValue(v, at, 0, WORD_MAX)));
			case "macro": Macro;
			case "expansion": Expansion(string(st, "macro", path));
			case "literal": Literal;
			case _: throw new CxoFormatError('$path.kind', 'kind は ${KINDS.join("、")} のどれか');
		}
		return {
			kind: kind,
			line: int(st, "line", path, 1, 0x7FFFFFFF),
			at: int(st, "at", path, 0, POSITION_MAX),
			text: string(st, "text", path)
		};
	}

	static function readExternal(e:Any, path:String):External {
		object(e, path);
		return {
			at: int(e, "at", path, 0, WORD_MAX),
			name: string(e, "name", path),
			line: int(e, "line", path, 1, 0x7FFFFFFF),
			column: int(e, "column", path, 1, 0x7FFFFFFF)
		};
	}

	static function readGlobal(g:Any, path:String):GlobalAt {
		object(g, path);
		return {
			name: string(g, "name", path),
			at: int(g, "at", path, 0, POSITION_MAX),
			line: int(g, "line", path, 1, 0x7FFFFFFF),
			column: int(g, "column", path, 1, 0x7FFFFFFF)
		};
	}

	static function readLabel(l:Any, path:String):LabelAt {
		object(l, path);
		return {
			name: string(l, "name", path),
			at: int(l, "at", path, 0, POSITION_MAX),
			line: int(l, "line", path, 1, 0x7FFFFFFF)
		};
	}

	// --- 欄の取り出し。合わなければ CxoFormatError を投げる ---

	static function object(v:Any, path:String):Void {
		if (v == null || Std.isOfType(v, String) || Std.isOfType(v, Float) || Std.isOfType(v, Bool) || Std.isOfType(v, Array)) {
			throw new CxoFormatError(path, "オブジェクトでない");
		}
	}

	static function field(o:Any, name:String, path:String):Any {
		if (!Reflect.hasField(o, name)) {
			throw new CxoFormatError(join(path, name), "欄がない");
		}
		return Reflect.field(o, name);
	}

	static function string(o:Any, name:String, path:String):String {
		final v:Any = field(o, name, path);
		if (!Std.isOfType(v, String)) {
			throw new CxoFormatError(join(path, name), "文字列でない");
		}
		return cast v;
	}

	static function array(o:Any, name:String, path:String):Array<Any> {
		final v:Any = field(o, name, path);
		if (!Std.isOfType(v, Array)) {
			throw new CxoFormatError(join(path, name), "配列でない");
		}
		return cast v;
	}

	/** 配列の欄の各要素を `read` で読む。`read` には要素と、その要素の位置（`words[3]` など）を渡す。 **/
	static function list<T>(o:Any, name:String, path:String, read:(Any, String) -> T):Array<T> {
		final items = array(o, name, path);
		final at = join(path, name);
		final result:Array<T> = [];
		for (i in 0...items.length) {
			result.push(read(items[i], '$at[$i]'));
		}
		return result;
	}

	static function int(o:Any, name:String, path:String, min:Int, max:Int):Int {
		return intValue(field(o, name, path), join(path, name), min, max);
	}

	/** 整数で、`min`〜`max` に入るか。JSON の数は JS では Float なので、小数部がないことで整数と見る。 **/
	static function intValue(v:Any, path:String, min:Int, max:Int):Int {
		if (!Std.isOfType(v, Float)) {
			throw new CxoFormatError(path, "数でない");
		}
		final f:Float = cast v;
		if (Math.isNaN(f) || Math.ffloor(f) != f || f < min || f > max) {
			throw new CxoFormatError(path, '$min〜$max の整数でない');
		}
		return Std.int(f);
	}

	static function join(path:String, name:String):String {
		return path == "" ? name : '$path.$name';
	}
}
