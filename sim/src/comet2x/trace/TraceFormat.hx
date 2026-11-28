package comet2x.trace;

import comet2x.core.Effects.MemEffect;
import comet2x.core.register.Flags;
import comet2x.utils.Word;

/** トレースの 1 行の組み立て（シミュレータ仕様 2.1 節）。数値は 16 進数の大文字。ワードは 4 桁、FR は 2 桁。 **/
class TraceFormat {
	public static inline final POWER_OFF = "POWEROFF";
	public static inline final ILLEGAL = "ILLEGAL";

	/**
		命令の行。`#<n> PR=<pppp> IW=<iiii>[,<iiii>] GR=<g0>,…,<g7> SP=<ssss> FR=<ff> MW=<aaaa>:<dddd>`
		@param pr その命令の番地（実行前の PR）
		@param gr、sp、fr 命令が完了した後の値
		@param memWrite 書かなければ null（`MW=-`）
	**/
	public static function instruction(n:Int, pr:Word, iw:Array<Word>, gr:Array<Word>, sp:Word, fr:Flags, memWrite:Null<MemEffect>):String {
		final mw = memWrite == null ? "-" : '${hex(memWrite.adr)}:${hex(memWrite.value)}';
		final frText = StringTools.hex(fr.toWord().toUnsigned(), 2);
		return '#$n PR=${hex(pr)} IW=${iw.map(hex).join(",")} GR=${gr.map(hex).join(",")} SP=${hex(sp)} FR=$frText MW=$mw';
	}

	/** 停止の行。`#<n>` は付けない。 **/
	public static function halt(reason:String):String {
		return 'HALT $reason';
	}

	static function hex(w:Word):String {
		return w.toString("");
	}
}
