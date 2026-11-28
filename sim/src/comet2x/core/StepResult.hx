package comet2x.core;

import comet2x.core.Effects.MemEffect;
import comet2x.utils.Word;

/** `Cpu.step()` の結果。トレースの行（シミュレータ仕様 2.1 節）の材料になる。 **/
enum StepResult {
	/**
		命令が完了した。
		@param iw 命令ワード（1 ワードか 2 ワード）
		@param memWrite その命令が書いたメモリ（装置レジスタを含む）。書かなければ null
	**/
	Completed(iw:Array<Word>, memWrite:Null<MemEffect>);

	/** 不正命令で、実行しなかった。状態は何も変えていない（段階 2 でトラップに置き換える）。 **/
	Illegal;
}
