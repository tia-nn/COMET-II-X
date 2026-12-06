package casl2x.asm;

import casl2x.asm.Macro.MacroDef;

/**
	標準のマクロファイル（CASL II/X 仕様 1.7 節）。アセンブラが、ソースファイルより前に暗黙に読む。
	中身はマクロの定義だけ。段階 4 では `RPUSH` と `RPOP` だけを書き、段階 5 で `IN` と `OUT` を足す。
**/
class StandardMacros {
	public static final TEXT = [
		"RPUSH   MACRO",
		"        PUSH  0,GR1",
		"        PUSH  0,GR2",
		"        PUSH  0,GR3",
		"        PUSH  0,GR4",
		"        PUSH  0,GR5",
		"        PUSH  0,GR6",
		"        PUSH  0,GR7",
		"        END",
		"RPOP    MACRO",
		"        POP   GR7",
		"        POP   GR6",
		"        POP   GR5",
		"        POP   GR4",
		"        POP   GR3",
		"        POP   GR2",
		"        POP   GR1",
		"        END",
	].join("\n");

	static var cache:Null<Map<String, MacroDef>> = null;

	/** 標準のマクロファイルを読んだマクロの表。最初に使うときに 1 回だけ読む。呼ぶ側は写してから足す。 **/
	public static function table():Map<String, MacroDef> {
		var result = cache;
		if (result == null) {
			result = Assembler.readStandardMacros(TEXT);
			cache = result;
		}
		return result;
	}
}
