package comet2x.core;

import comet2x.core.Instruction.GrIndex;
import comet2x.core.register.Flags;
import comet2x.utils.Word;

/** 1 命令が起こす状態の変更。`null` の欄は変えない。 **/
typedef Effects = {
	/** 次の PR。分岐しなければ次の命令の番地。 **/
	var nextPr:Word;

	var ?SP:Null<Word>;
	var ?FR:Null<Flags>;
	var ?grWrite:Null<GrEffect>;
	var ?memWrite:Null<MemEffect>;
}

typedef GrEffect = {
	var index:GrIndex;
	var value:Word;
}

typedef MemEffect = {
	var adr:Word;
	var value:Word;
}
