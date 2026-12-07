package casl2x.link;

import casl2x.Diagnostic.Diagnostics;
import casl2x.ProgramObject;

/** 番地を決めたプログラム 1 つ。 **/
typedef LinkedProgram = {
	final object:ProgramObject;

	/** プログラムの先頭の番地。 **/
	final base:Int;

	/** 実行開始番地（先頭 + 相対の実行開始番地）。 **/
	final entry:Int;

	/** 補正と連係を済ませたワードの値。添字は `object.words` と同じ。 **/
	final values:Array<Int>;
}

/**
	プログラムを並べて連係する（docs/design/detail/casl2x.md 2.3 節、CASL II/X 仕様 2.1 節、2.2 節）。
	`Casl2x.build` はソースを渡された順に、`Casl2x.link` は CXO を渡された順に、その中はファイルに書いた順にプログラムを渡す。
**/
class Linker {
	/** リセット後の PR（CPU 仕様 5.7 節）。最初のプログラムの実行開始番地はここ。 **/
	static inline final RESET_PR = 0x0010;

	/** 装置の領域の先頭（CPU 仕様 5.2 節）。 **/
	static inline final DEVICE_AREA = 0xE000;

	/**
		@param checkPlacement 実行開始番地と装置の領域の検査をするか。アセンブルのエラーがあれば飛ばす
		（エラーのある文で番地がずれうるので、ずれた番地で誤ったエラーを出さないため）
	**/
	public static function link(programs:Array<ProgramObject>, diagnostics:Diagnostics, checkPlacement:Bool):Array<LinkedProgram> {
		if (programs.length == 0) {
			// ソースや CXO を 1 つも渡さないときと、渡したファイルがどれも START のないファイルのとき（CASL II/X 仕様 1.1 節）
			diagnostics.addLink("", 0, 0, "プログラム（START〜END）が 1 つもない");
			return [];
		}
		final bases = placeAll(programs);
		final publics = publicTable(programs, bases, diagnostics);
		final linked:Array<LinkedProgram> = [];
		for (i in 0...programs.length) {
			linked.push(resolve(programs[i], bases[i], publics, diagnostics));
		}
		if (checkPlacement) {
			check(linked, diagnostics);
		}
		return linked;
	}

	/** 渡された順に、`0x0000` から間を空けずに並べる。 **/
	static function placeAll(programs:Array<ProgramObject>):Array<Int> {
		final bases:Array<Int> = [];
		var next = 0;
		for (p in programs) {
			bases.push(next);
			next += p.size;
		}
		return bases;
	}

	/**
		公開名 → 番地（CASL II/X 仕様 2.2 節）。入口名は実行開始番地、`GLOBAL` で公開したラベルはそのラベルの番地。
		プログラムを並べた順に、プログラムの中では入口名、`globals` の順に入れる。
		すでに同じ名前があれば、後から入れようとしたほうをエラーにする（どの組み合わせでも同じ）。
	**/
	static function publicTable(programs:Array<ProgramObject>, bases:Array<Int>, diagnostics:Diagnostics):Map<String, Int> {
		final table = new Map<String, Int>();
		for (i in 0...programs.length) {
			final p = programs[i];
			final name = p.name;
			if (name != null) {
				if (table.exists(name)) {
					diagnostics.addLink(p.file, startLine(p), 1, '入口名 $name が、ほかのプログラムの公開名と重なっている');
				} else {
					table.set(name, bases[i] + p.entry);
				}
			}
			for (g in p.globals) {
				if (table.exists(g.name)) {
					diagnostics.addLink(p.file, g.line, g.column, 'GLOBAL で公開したラベル ${g.name} が、ほかのプログラムの公開名と重なっている');
				} else {
					table.set(g.name, bases[i] + g.at);
				}
			}
		}
		return table;
	}

	/** 補正するワードに先頭の番地を足し、連係するワードを公開名の番地に置き換える。 **/
	static function resolve(p:ProgramObject, base:Int, publics:Map<String, Int>, diagnostics:Diagnostics):LinkedProgram {
		final values = [for (w in p.words) w.value];
		final indexAt = new Map<Int, Int>();
		for (i in 0...p.words.length) {
			indexAt.set(p.words[i].at, i);
		}
		function set(at:Int, f:Int->Int):Void {
			final i = indexAt.get(at);
			if (i != null) {
				values[i] = f(values[i]) & 0xFFFF;
			}
		}
		for (at in p.relocations) {
			set(at, v -> v + base);
		}
		for (ext in p.externals) {
			final address = publics.get(ext.name);
			if (address == null) {
				diagnostics.addLink(p.file, ext.line, ext.column, 'ラベル ${ext.name} は、プログラムの中にも、どのプログラムの公開名にもない');
				continue;
			}
			final value:Int = address;
			set(ext.at, _ -> value);
		}
		return {
			object: p,
			base: base,
			entry: base + p.entry,
			values: values
		};
	}

	/** 最初のプログラムの実行開始番地と、装置の領域（CASL II/X 仕様 2.1 節）。 **/
	static function check(linked:Array<LinkedProgram>, diagnostics:Diagnostics):Void {
		if (linked.length > 0) {
			final first = linked[0];
			if (first.entry != RESET_PR) {
				diagnostics.addLink(first.object.file, startLine(first.object), 0, '最初のプログラムの実行開始番地が ${hex(first.entry)} になっている（${hex(RESET_PR)} にする）');
			}
		}
		for (p in linked) {
			if (p.base + p.object.size > DEVICE_AREA) {
				diagnostics.addLink(p.object.file, startLine(p.object), 0,
					'プログラム ${p.object.name} が装置の領域（${hex(DEVICE_AREA)} 以降）にかかる（${hex(p.base)}〜${hex(p.base + p.object.size - 1)}）');
			}
		}
	}

	/** `START` の行。`statements` の先頭は必ず `Start`（CASL II/X 仕様 3.3 節）。 **/
	public static function startLine(p:ProgramObject):Int {
		return p.statements[0].line;
	}

	static function hex(value:Int):String {
		return StringTools.hex(value, 4);
	}
}
