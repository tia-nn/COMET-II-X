package comet2x.core;

import comet2x.core.Effects.MemEffect;
import comet2x.core.register.Flags;
import comet2x.utils.Word;

/**
	`Cpu.step()` の 1 ステップで起きたことの記録（docs/design/detail/simulator.md 2.5 節）。
	トラップへの進入は `Cpu` の中で済ませ、ここには結果だけを入れる。

	| 場合 | `instruction` | `trap` |
	|---|---|---|
	| 普通の命令 | あり | null |
	| `SVC`（完了型） | あり | あり |
	| フォールト（不正命令、特権違反） | null | あり |
	| 段階 3: ステップの頭で割り込みを受け付けた（`HLT` で待っていたときも同じ） | null | あり |
	| 段階 3: `HLT` で待っていて、受け付けなかった | null | null |
**/
typedef StepResult = {
	/** 命令が完了したとき。 **/
	final instruction:Null<InstructionRecord>;

	/** トラップへ進入したとき。 **/
	final trap:Null<TrapRecord>;
};

/** 完了した命令の記録。トレースの命令の行（シミュレータ仕様 2.1 節）の材料。 **/
typedef InstructionRecord = {
	/** その命令の番地（実行前の PR）。 **/
	final PR:Word;

	/** 命令ワード（1 ワードか 2 ワード）。 **/
	final iw:Array<Word>;

	/** 命令が完了した後の GR0〜GR7。 **/
	final GR:Array<Word>;

	/** 命令が完了した後（トラップへ進入する前）の値。 **/
	final SP:Word;

	final FR:Flags;

	/** その命令が書いたメモリ（装置レジスタを含む）。書かなければ null。 **/
	final memWrite:Null<MemEffect>;
};

/** トラップへの進入の記録。トレースのトラップの行（シミュレータ仕様 2.3 節）の材料。 **/
typedef TrapRecord = {
	/** ベクタ番号（CPU 仕様 2.4 節）。 **/
	final vector:Int;

	/** 進入した後の値。PR はハンドラの番地。 **/
	final PR:Word;

	final SP:Word;
	final FR:Flags;

	/** 積んだ 4 ワード。積んだ順（進入前の SP、FR、PR、付随情報）。 **/
	final frame:Array<MemEffect>;
};
