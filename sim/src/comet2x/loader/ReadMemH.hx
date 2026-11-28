package comet2x.loader;

import haxe.Exception;

/** イメージの 1 ワード。 **/
typedef ImageWord = {
	final addr:Int;
	final value:Int;

	/** そのワードを書いた行。1 から数える（`ImageFormatError.line` と同じ）。 **/
	final line:Int;
}

/** イメージの形式の誤り。どの行かを持つ。 **/
class ImageFormatError extends Exception {
	/** 1 から数えた行番号。 **/
	public final line:Int;

	public function new(line:Int, message:String) {
		super('line $line: $message');
		this.line = line;
	}
}

/**
	`$readmemh` 形式のイメージの解析（CPU 仕様 5.7 節）。

	- 1 行に 1 ワードを、16 進数 4 桁で書く（大文字と小文字のどちらでもよい）。
	- `@hhhh` の行で、次のワードの番地を指定する。
	- `//` から行末まではコメント。空の行と、前後の空白は無視する。
**/
class ReadMemH {
	/**
		@param size 読み込める番地の上限（この番地は含まない）
		@return 書かれたワード。書かれた順
		@throws ImageFormatError 形式の誤り、または `size` 以上の番地にワードがあるとき
	**/
	public static function parse(text:String, size:Int):Array<ImageWord> {
		final words:Array<ImageWord> = [];
		var addr = 0;
		final lines = text.split("\n");
		for (i in 0...lines.length) {
			final lineNo = i + 1;
			var line = lines[i];
			final comment = line.indexOf("//");
			if (comment >= 0) {
				line = line.substr(0, comment);
			}
			line = StringTools.trim(line);
			if (line == "") {
				continue;
			}
			if (line.charAt(0) == "@") {
				addr = hex4(line.substr(1), lineNo);
				continue;
			}
			final value = hex4(line, lineNo);
			if (addr >= size) {
				throw new ImageFormatError(lineNo, 'address 0x${StringTools.hex(addr, 4)} is outside memory');
			}
			words.push({addr: addr, value: value, line: lineNo});
			addr++;
		}
		return words;
	}

	/** 16 進数 4 桁を読む。 **/
	static function hex4(s:String, lineNo:Int):Int {
		if (s.length != 4) {
			throw new ImageFormatError(lineNo, 'expected 4 hex digits, got "$s"');
		}
		var value = 0;
		for (i in 0...4) {
			final digit = "0123456789ABCDEF".indexOf(s.charAt(i).toUpperCase());
			if (digit < 0) {
				throw new ImageFormatError(lineNo, 'expected 4 hex digits, got "$s"');
			}
			value = value * 16 + digit;
		}
		return value;
	}
}
