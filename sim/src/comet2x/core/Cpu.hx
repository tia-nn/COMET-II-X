package comet2x.core;

import comet2x.bus.Bus;
import comet2x.core.Instruction.AluKind;
import comet2x.core.Instruction.BranchKind;
import comet2x.core.Instruction.CompareKind;
import comet2x.core.Instruction.Ea;
import comet2x.core.Instruction.GrIndex;
import comet2x.core.Instruction.RegOrMem;
import comet2x.core.Instruction.ShiftKind;
import comet2x.core.register.Flags;
import comet2x.utils.Word;
import haxe.Exception;

/** レジスタと、1 命令の実行と反映（docs/design/simulator.md 5.3 節）。 **/
class Cpu {
	var GR:Array<Word>;

	public var SP(default, null):Word;
	public var PR(default, null):Word;
	public var FR(default, null):Flags;

	final bus:Bus;

	/** 実行中の命令が起こす変更。`step()` の最後にまとめて反映する。 **/
	var effects:Effects;

	/** 実行中の命令の命令ワード。`decode()` が読んだ順に入れる。 **/
	var fetched:Array<Word>;

	/** リセット時の状態で作る。 **/
	public function new(bus:Bus) {
		GR = [for (_ in 0...8) new Word(0)];
		SP = new Word(0xE000);
		PR = new Word(0x0010);
		FR = new Flags(0);
		effects = {nextPr: 0};
		fetched = [];

		this.bus = bus;
	}

	/** リセット時の状態（spec.md 5.7 節）にする。 **/
	public function reset() {
		GR = [for (_ in 0...8) new Word(0)];
		SP = new Word(0xE000);
		PR = new Word(0x0010);
		FR = new Flags(0);
	}

	/**
		`GR[i]`。
		@throws haxe.Exception i が 0〜7 でないとき
	**/
	public function getGR(i:Int):Word {
		if (i < 0 || 7 < i) {
			throw new Exception('GR index must be 0-7, got $i');
		}
		return GR[i];
	}

	/** 1 命令を実行し、変更をまとめて反映する。 **/
	public function step():StepResult {
		// initialize
		effects = {nextPr: PR};
		fetched = [];

		final inst = decode();
		if (inst == null) {
			return Illegal;
		}

		exec(inst);

		// effect
		PR = effects.nextPr;
		if (effects.SP != null) {
			SP = effects.SP;
		}
		if (effects.FR != null) {
			FR = effects.FR;
		}
		if (effects.grWrite != null) {
			GR[effects.grWrite.index] = effects.grWrite.value;
		}
		if (effects.memWrite != null) {
			bus.write(effects.memWrite.adr, effects.memWrite.value);
		}

		return Completed(fetched, effects.memWrite);
	}

	/**
		PR から命令を読んでデコードし、`effects.nextPr` を次の命令の番地にする。
		@return 不正命令なら null
	**/
	function decode():Null<Instruction> {
		if (!bus.isFetchable(PR)) {
			return null;
		}

		final instWord = bus.read(PR);
		fetched.push(instWord);
		final decoded = Decoder.decode(instWord);

		switch (decoded) {
			case Complete(inst):
				effects.nextPr = PR + 1;
				return inst;
			case NeedAdr(build):
				if (!bus.isFetchable(PR + 1)) {
					return null;
				}
				effects.nextPr = PR + 2;
				final adr = bus.read(PR + 1);
				fetched.push(adr);
				return build(adr);
			case Illegal:
				return null;
		}
	}

	/** 命令を実行し、状態への変更を `effects` に記録する。状態そのものは書き換えない。 **/
	function exec(inst:Instruction) {
		switch (inst) {
			case Nop:
			case Ld(r, src):
				// FR は ○*1（OF は 0）
				final value = operand(src);
				writeGr(r, value);
				setFlags(value, false);
			case St(r, ea):
				effects.memWrite = {adr: effectiveAddress(ea), value: GR[r]};
			case Lad(r, ea):
				writeGr(r, effectiveAddress(ea));
			case Alu(kind, r, src):
				final result = alu(kind, GR[r], operand(src));
				writeGr(r, result.value);
				setFlags(result.value, result.overflow);
			case Compare(kind, r, src):
				effects.FR = compare(kind, GR[r], operand(src));
			case Shift(kind, r, ea):
				// シフト数は実効アドレスの値（番地の内容ではない）。FR は ○*2
				final result = shift(kind, GR[r], effectiveAddress(ea));
				writeGr(r, result.value);
				setFlags(result.value, result.overflow);
			case Branch(kind, ea):
				if (branchTaken(kind)) {
					effects.nextPr = effectiveAddress(ea);
				}
			case Push(ea):
				// 積むのは実効アドレスそのもの
				final sp = SP - 1;
				effects.SP = sp;
				effects.memWrite = {adr: sp, value: effectiveAddress(ea)};
			case Pop(r):
				writeGr(r, bus.read(SP));
				effects.SP = SP + 1;
			case Call(ea):
				// 積むのは次の命令の番地（effects.nextPr はデコードで PR + 2 になっている）
				final sp = SP - 1;
				effects.SP = sp;
				effects.memWrite = {adr: sp, value: effects.nextPr};
				effects.nextPr = effectiveAddress(ea);
			case Ret:
				effects.nextPr = bus.read(SP);
				effects.SP = SP + 1;
			case Svc(_):
		}
	}

	/** 実効アドレス。adr と GR[x] の論理加算。x = 0 は指標なしで、GR0 は足さない。 **/
	function effectiveAddress(ea:Ea):Word {
		return ea.x == 0 ? ea.adr : ea.adr + GR[ea.x];
	}

	/** 演算の相手の値。`r1,r2` なら GR[r2]、`r,adr,x` なら実効アドレスの番地の内容。 **/
	function operand(src:RegOrMem):Word {
		return switch (src) {
			case Reg(r): GR[r];
			case Mem(ea): bus.read(effectiveAddress(ea));
		}
	}

	function writeGr(r:GrIndex, value:Word) {
		effects.grWrite = {index: r, value: value};
	}

	/** OF は引数のとおり、SF は結果の bit15、ZF は結果が 0 なら 1。IF と PL は保つ。 **/
	function setFlags(result:Word, overflow:Bool) {
		effects.FR = FR.withArith(overflow, result.bit(15), result == 0);
	}

	/** 結果と OF。 **/
	static function alu(kind:AluKind, lhs:Word, rhs:Word):WordResult {
		return switch (kind) {
			case Adda: lhs.addArithmetic(rhs);
			case Suba: lhs.subArithmetic(rhs);
			case Addl: lhs.addLogical(rhs);
			case Subl: lhs.subLogical(rhs);
			// 論理演算の FR は ○*1（OF は 0）
			case And: {value: lhs & rhs, overflow: false};
			case Or: {value: lhs | rhs, overflow: false};
			case Xor: {value: lhs ^ rhs, overflow: false};
		}
	}

	/** 比較。FR は ○*1（OF は 0）。SF は 左 < 右、ZF は 左 = 右。 **/
	function compare(kind:CompareKind, lhs:Word, rhs:Word):Flags {
		final less = switch (kind) {
			case Cpa: lhs.toSigned() < rhs.toSigned();
			case Cpl: lhs < rhs; // Word の比較は符号なし
		}
		return FR.withArith(false, less, lhs == rhs);
	}

	static function shift(kind:ShiftKind, value:Word, count:Word):WordResult {
		return switch (kind) {
			case Sla: value.sla(count);
			case Sra: value.sra(count);
			case Sll: value.sll(count);
			case Srl: value.srl(count);
		}
	}

	/** 今の FR で分岐が成り立つか。 **/
	function branchTaken(kind:BranchKind):Bool {
		return switch (kind) {
			case Jmi: FR.SF;
			case Jnz: !FR.ZF;
			case Jze: FR.ZF;
			case Jump: true;
			case Jpl: !FR.SF && !FR.ZF;
			case Jov: FR.OF;
		}
	}
}
