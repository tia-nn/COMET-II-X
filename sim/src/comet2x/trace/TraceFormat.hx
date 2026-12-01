package comet2x.trace;

import comet2x.core.StepResult.InstructionRecord;
import comet2x.core.StepResult.TrapRecord;
import comet2x.core.register.Flags;
import comet2x.utils.Word;

/** トレースの 1 行の組み立て（シミュレータ仕様 2 章）。数値は 16 進数の大文字。ワードは 4 桁、FR とベクタ番号は 2 桁。 **/
class TraceFormat {
	public static inline final POWER_OFF = "POWEROFF";

	/** IF が 0 のまま `HLT` を実行した（段階 3）。 **/
	public static inline final DEADLOCK = "DEADLOCK";

	/**
		命令の行（シミュレータ仕様 2.1 節）。`#<n> PR=<pppp> IW=<iiii>[,<iiii>] GR=<g0>,…,<g7> SP=<ssss> FR=<ff> MW=<aaaa>:<dddd>`
		@param n 完了した命令の通し番号（1 から）
		@param record 書いたメモリがなければ `MW=-`
	**/
	public static function instruction(n:Int, record:InstructionRecord):String {
		final memWrite = record.memWrite;
		final mw = memWrite == null ? "-" : '${hex(memWrite.adr)}:${hex(memWrite.value)}';
		final iw = record.iw.map(hex).join(",");
		final gr = record.GR.map(hex).join(",");
		return '#$n PR=${hex(record.PR)} IW=$iw GR=$gr SP=${hex(record.SP)} FR=${flags(record.FR)} MW=$mw';
	}

	/**
		トラップの行（シミュレータ仕様 2.3 節）。`TRAP V=<vv> PR=<pppp> SP=<ssss> FR=<ff> MW=<aaaa>:<dddd>,…`
		`MW` は積んだ 4 ワードを、積んだ順に並べる。
	**/
	public static function trap(record:TrapRecord):String {
		final mw = record.frame.map(w -> '${hex(w.adr)}:${hex(w.value)}').join(",");
		final v = StringTools.hex(record.vector, 2);
		return 'TRAP V=$v PR=${hex(record.PR)} SP=${hex(record.SP)} FR=${flags(record.FR)} MW=$mw';
	}

	/** 停止の行。`#<n>` は付けない。 **/
	public static function halt(reason:String):String {
		return 'HALT $reason';
	}

	static function hex(w:Word):String {
		return w.toString("");
	}

	static function flags(fr:Flags):String {
		return StringTools.hex(fr.toWord().toUnsigned(), 2);
	}
}
