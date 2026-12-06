#if macro
import haxe.io.Path;
import haxe.macro.Compiler;
import haxe.macro.Context;
import haxe.macro.ExprTools;
import haxe.macro.Type.ClassType;
import sys.FileSystem;
import sys.io.File;

/**
	Haxe の JS の出力を ES モジュールで包むマクロ（docs/design/basic/simulator.md 3 章）。`web.hxml` から呼ぶ。

	- `@:expose` の付いたクラスを集め、包んだファイルの最後に `export const 名前 = ...;` を 1 行ずつ出す。名前はパスの最後の部分。
	- 各クラスの `.hx` の横にある手書きの `.d.ts` をつなげて、型定義のファイルを作る。
**/
class EsModule {
	/**
		出力の後に包む処理を登録する。
		@param modulePath 包んだファイルの出力先（`dist/comet2x.mjs`）
		@param declarationPath つなげた型定義の出力先（`dist/comet2x.d.mts`）
	**/
	public static function register(modulePath:String, declarationPath:String):Void {
		var exposed:Array<Exposed> = [];

		Context.onGenerate(function(types) {
			for (type in types) {
				switch type {
					case TInst(_.get() => cl, _) if (cl.meta.has(":expose")):
						exposed.push(collect(cl));
					default:
				}
			}
			exposed.sort((a, b) -> Reflect.compare(a.path.join("."), b.path.join(".")));
			var names = new Map<String, String>();
			for (e in exposed) {
				var name = exportName(e);
				var other = names.get(name);
				if (other != null) {
					Context.error('export の名前 $name が ${e.path.join(".")} と $other で重なる', e.pos);
				}
				names.set(name, e.path.join("."));
			}
		});

		Context.onAfterGenerate(function() {
			var source = File.getContent(Compiler.getOutput());
			var module = new StringBuf();
			module.add("// EsModule.hx が Haxe の出力を ES モジュールで包んだもの（docs/design/basic/simulator.md 3 章）。手で直さない。\n");
			module.add("const __hx = (function () { var exports = {};\n");
			module.add(source);
			module.add("return exports; })();\n");
			for (e in exposed) {
				var access = [for (part in e.path) '["$part"]'].join("");
				module.add('export const ${exportName(e)} = __hx$access;\n');
			}

			var declarations = new StringBuf();
			declarations.add("// EsModule.hx が手書きの .d.ts をつなげたもの（docs/design/basic/simulator.md 3 章）。手で直さない。\n");
			for (e in exposed) {
				declarations.add('\n// ---- ${e.declaration} ----\n');
				declarations.add(File.getContent(e.declaration));
			}

			write(modulePath, module.toString());
			write(declarationPath, declarations.toString());
		});
	}

	static function collect(cl:ClassType):Exposed {
		var path = cl.pack.concat([cl.name]);
		for (meta in cl.meta.extract(":expose")) {
			if (meta.params != null && meta.params.length > 0) {
				path = (ExprTools.getValue(meta.params[0]) : String).split(".");
			}
		}
		var source = Context.getPosInfos(cl.pos).file;
		var declaration = Path.withExtension(Path.withoutExtension(source), "d.ts");
		if (!FileSystem.exists(declaration)) {
			Context.error('@:expose した ${path.join(".")} の型定義 $declaration がない', cl.pos);
		}
		return {path: path, declaration: declaration, pos: cl.pos};
	}

	static function exportName(e:Exposed):String {
		return e.path[e.path.length - 1];
	}

	static function write(path:String, content:String):Void {
		var dir = Path.directory(path);
		if (dir != "" && !FileSystem.exists(dir)) {
			FileSystem.createDirectory(dir);
		}
		File.saveContent(path, content);
	}
}

private typedef Exposed = {
	/** `@:expose` の名前を `.` で分けたもの（`["comet2x", "Machine"]`）。 **/
	var path:Array<String>;

	/** 手書きの型定義のパス。 **/
	var declaration:String;

	var pos:haxe.macro.Expr.Position;
}
#end
