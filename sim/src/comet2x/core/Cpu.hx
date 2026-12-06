package comet2x.core;

import comet2x.bus.Bus;
import comet2x.core.Effects.MemEffect;
import comet2x.core.Instruction.AluKind;
import comet2x.core.Instruction.BranchKind;
import comet2x.core.Instruction.CompareKind;
import comet2x.core.Instruction.ControlRegister;
import comet2x.core.Instruction.Ea;
import comet2x.core.Instruction.GrIndex;
import comet2x.core.Instruction.RegOrMem;
import comet2x.core.Instruction.ShiftKind;
import comet2x.core.StepResult.InstructionRecord;
import comet2x.core.StepResult.TrapRecord;
import comet2x.core.register.Flags;
import comet2x.utils.Word;
import haxe.Exception;

/** トラップへ進入するときのベクタ番号と付随情報。`Cpu` の中だけで使う（docs/design/detail/simulator.md 2.7 節）。 **/
private typedef TrapRequest = {
	final vector:Int;
	final info:Word;
};

/** 命令を読んでデコードした結果。 **/
private enum Fetched {
	Decoded(inst:Instruction);
	Faulted(request:TrapRequest);
}

/** レジスタと、1 ステップの実行と反映（docs/design/detail/simulator.md 2.5〜2.8 節）。 **/
class Cpu {
	/** ベクタ番号（CPU 仕様 2.4 節）。 **/
	static inline final VECTOR_ILLEGAL = 0;

	static inline final VECTOR_PRIVILEGE = 1;
	static inline final VECTOR_SVC = 4;

	var GR:Array<Word>;

	public var SP(default, null):Word;
	public var PR(default, null):Word;
	public var FR(default, null):Flags;

	/** ベクタ表の先頭アドレス。下位 4 ビットは常に 0（CPU 仕様 2.3 節）。 **/
	public var VTB(default, null):Word;

	/** ユーザーモードからのトラップで SP に入れる値。 **/
	public var KSP(default, null):Word;

	/** ダブルフォルトへの進入で SP に入れる値。ダブルフォルトは段階 6 で作るので、段階 2 では読み書きだけ。 **/
	public var DSP(default, null):Word;

	final bus:Bus;

	/** 装置との信号（tick、割り込みの要求、受領通知。docs/design/detail/simulator.md 2.9 節）。 **/
	final signals:Signals;

	/**
		`HLT` で割り込みを待っているか（docs/design/detail/simulator.md 2.5 節）。待っている間の `step()` は、命令を読まずに tick し、割り込みを受け付けられれば進入する。
		IF が 0 のままでも立ったままになる（`DEADLOCK` の判定は `Machine` が行う）。
	**/
	public var isWaiting(default, null):Bool;

	/** 割り込みシャドウ（CPU 仕様 2.10 節）。`EI` の直後の 1 命令の間、割り込みを受け付けない。 **/
	var shadow:Bool;

	/** 実行中の命令が起こす変更。`step()` の最後にまとめて反映する。 **/
	var effects:Effects;

	/** 実行中の命令の命令ワード。`decode()` が読んだ順に入れる。 **/
	var fetched:Array<Word>;

	/** リセット時の状態で作る。 **/
	public function new(bus:Bus, signals:Signals) {
		GR = [for (_ in 0...8) new Word(0)];
		SP = new Word(0xE000);
		PR = new Word(0x0010);
		FR = new Flags(0);
		VTB = new Word(0);
		KSP = new Word(0);
		DSP = new Word(0);
		isWaiting = false;
		shadow = false;
		effects = {nextPr: 0};
		fetched = [];

		this.bus = bus;
		this.signals = signals;
	}

	/** リセット時の状態（CPU 仕様 5.7 節）にする。 **/
	public function reset() {
		GR = [for (_ in 0...8) new Word(0)];
		SP = new Word(0xE000);
		PR = new Word(0x0010);
		FR = new Flags(0);
		VTB = new Word(0);
		KSP = new Word(0);
		DSP = new Word(0);
		isWaiting = false;
		shadow = false;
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

	/**
		1 ステップ進める（docs/design/detail/simulator.md 2.5 節）。割り込みへ進入するか、命令を 1 つ実行して変更をまとめて反映するか、
		フォールトでトラップへ進入するか、`HLT` で待っている間の 1 回分を進める。
		割り込みはステップの頭で判定し、受け付けたらそのステップは進入だけにする（tick しない）。
		`SVC` は命令を完了させてから、同じステップで進入する（3.7 節）。
	**/
	public function step():StepResult {
		// 割り込みは命令と命令の間（ステップの頭）で受け付ける。進入だけのステップは命令ではないので tick しない（CPU 仕様 2.7 節、5.4 節）
		final interrupt = acceptInterrupt();
		if (interrupt != null) {
			return {instruction: null, trap: interrupt};
		}

		if (isWaiting) {
			// 待っている間: 命令を読まずに tick する。要求が出ても、進入は次のステップの頭。PR は HLT の次の番地のまま
			signals.tick();
			return {instruction: null, trap: null};
		}

		// initialize
		effects = {nextPr: PR};
		fetched = [];
		final pr = PR;

		final inst = switch (fetch()) {
			case Decoded(inst): inst;
			case Faulted(request):
				// フォールト: 命令としては何も変えずに、tick せずに進入する（CPU 仕様 2.4 節、5.4 節）
				return {instruction: null, trap: enterTrap(request)};
		}

		final request = exec(inst);

		// tick は書き込みの反映より先（CPU 仕様 5.4 節）
		signals.tick();

		applyEffects();

		final record:InstructionRecord = {
			PR: pr,
			iw: fetched,
			GR: GR.copy(),
			SP: SP,
			FR: FR,
			memWrite: effects.memWrite,
		};

		// HLT は停止した時点で完了する（CPU 仕様 2.10 節）
		if (inst.match(Hlt)) {
			isWaiting = true;
		}
		// シャドウは EI で立て、次の命令の完了で消す。EI → EI では延長しない（CPU 仕様 2.10 節）
		shadow = inst.match(Ei) && !shadow;

		// 完了型（SVC）は同じステップで進入する。進入で IF が 0 になるので、出ている割り込みの要求は保留される（CPU 仕様 2.7 節）
		// 割り込みは、次のステップの頭で判定する
		return {instruction: record, trap: request == null ? null : enterTrap(request)};
	}

	/** `effects` を状態に反映する。PR、SP、FR、GR、制御レジスタ、メモリの順（docs/design/detail/simulator.md 2.5 節）。 **/
	function applyEffects() {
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
		if (effects.crWrite != null) {
			writeCr(effects.crWrite.reg, effects.crWrite.value);
		}
		if (effects.memWrite != null) {
			bus.write(effects.memWrite.adr, effects.memWrite.value);
		}
	}

	/**
		命令と命令の間（ステップの頭）で、割り込みを受け付けられれば進入する（CPU 仕様 2.7 節）。
		IF が 1 で、シャドウがなく、要求が出ていれば、最も小さいベクタ番号で進入し、待っている状態を解く。
		付随情報は 0。受領通知は、トラップフレームの書き込みとベクタ表の読み出しの後に出す（CPU 仕様 2.5 節）。
		@return 進入したときのトラップの記録。受け付けなければ null
	**/
	function acceptInterrupt():Null<TrapRecord> {
		if (!FR.IF || shadow) {
			return null;
		}
		final vector = signals.irqRequest();
		if (vector < 0) {
			return null;
		}
		isWaiting = false;
		final record = enterTrap({vector: vector, info: 0});
		signals.ack(vector);
		return record;
	}

	/**
		PR から命令を読んでデコードし、`effects.nextPr` を次の命令の番地にする。
		調べる順は docs/design/detail/simulator.md 2.6 節（CPU 仕様 2.4 節のアクセスの順序、3.2 節の判定の順序、6.2 節）。
		状態は変えない。
	**/
	function fetch():Fetched {
		if (!bus.isFetchable(PR)) {
			return Faulted({vector: VECTOR_ILLEGAL, info: 0});
		}

		final first = bus.read(PR);
		fetched.push(first);

		// ユーザーモードで OP[7:4] が 9〜E なら、ほかのフィールドを見ずに特権違反（CPU 仕様 3.2 節）
		final group = first.toUnsigned() >>> 12;
		if (FR.PL && 0x9 <= group && group <= 0xE) {
			return Faulted({vector: VECTOR_PRIVILEGE, info: first});
		}

		switch (Decoder.decode(first)) {
			case Complete(inst):
				effects.nextPr = PR + 1;
				return Decoded(inst);
			case NeedAdr(build):
				if (!bus.isFetchable(PR + 1)) {
					return Faulted({vector: VECTOR_ILLEGAL, info: first});
				}
				effects.nextPr = PR + 2;
				final adr = bus.read(PR + 1);
				fetched.push(adr);
				return Decoded(build(adr));
			case Illegal:
				return Faulted({vector: VECTOR_ILLEGAL, info: first});
		}
	}

	/**
		トラップへ進入する（CPU 仕様 2.5 節）。命令ではないので `Effects` を使わず、状態とメモリを直接書き換える。
		トラップフレームを積む先が装置の領域でも普通の書き込みとして扱い、電源に書いても最後まで進入する。
		ダブルフォルト（ベクタ 2 番）は段階 6 で作る。
	**/
	function enterTrap(request:TrapRequest):TrapRecord {
		// どのトラップへ進入しても、シャドウは消える（CPU 仕様 2.10 節）
		shadow = false;

		// 1. 進入前の SP、FR、PR と付随情報を控える
		final savedSP = SP;
		final savedFR = FR;
		final savedPR = PR;

		// 2. ユーザーモードからなら、特権モード用の SP に切り替える
		var sp = savedFR.PL ? KSP : savedSP;

		// 3. 控えた SP、FR、PR、付随情報の順に積む
		final frame:Array<MemEffect> = [];
		for (value in [savedSP, savedFR.toWord(), savedPR, request.info]) {
			sp = sp - 1;
			bus.write(sp, value);
			frame.push({adr: sp, value: value});
		}
		SP = sp;

		// 4. IF ← 0、PL ← 0。OF・SF・ZF は変えない
		FR = savedFR.forTrapEntry();

		// 5. PR ← {VTB[15:4], ベクタ番号[3:0]} 番地の内容
		PR = bus.read(new Word(VTB.toUnsigned() | (request.vector & 0xF)));

		return {
			vector: request.vector,
			PR: PR,
			SP: SP,
			FR: FR,
			frame: frame,
		};
	}

	/**
		命令を実行し、状態への変更を `effects` に記録する。状態そのものは書き換えない。
		@return 完了型のトラップ（`SVC`）なら、反映した後に進入するトラップ。それ以外は null
	**/
	@SuppressWarnings("checkstyle:MethodLength") // 命令ごとの実行を switch の 1 か所にまとめるため、長さの制限を外す（Decoder.decode と同じ）
	function exec(inst:Instruction):Null<TrapRequest> {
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
			case Svc(ea):
				// 完了型。PR は次の命令の番地のまま、付随情報は実効アドレス（CPU 仕様 2.8 節）
				return {vector: VECTOR_SVC, info: effectiveAddress(ea)};
			case Ldc(r, cr):
				// FR は変えない（CPU 仕様 3.3 節）
				writeGr(r, readCr(cr));
			case Stc(r, cr):
				switch (cr) {
					case Sp: effects.SP = GR[r];
					case _: effects.crWrite = {reg: cr, value: GR[r]};
				}
			case Iret:
				// SP + 0〜SP + 3 を順に読み、最後にまとめて書き換える（CPU 仕様 2.6 節）。付随情報は捨てる
				bus.read(SP);
				final pr = bus.read(SP + 1);
				final fr = bus.read(SP + 2);
				final sp = bus.read(SP + 3);
				effects.nextPr = pr;
				effects.FR = Flags.fromWord(fr);
				effects.SP = sp;
			case Ei:
				// IF ← 1。シャドウは step() で立てる
				effects.FR = FR.withIF(true);
			case Di:
				effects.FR = FR.withIF(false);
			case Hlt:
				// 変更なし。反映した後、step() で待っている状態にする
		}
		return null;
	}

	function readCr(cr:ControlRegister):Word {
		return switch (cr) {
			case Sp: SP;
			case Vtb: VTB;
			case Ksp: KSP;
			case Dsp: DSP;
		}
	}

	/** 制御レジスタへの反映。`VTB` の下位 4 ビットは書いても無視する（CPU 仕様 2.3 節）。 **/
	function writeCr(cr:ControlRegister, value:Word) {
		switch (cr) {
			case Sp:
				SP = value;
			case Vtb:
				VTB = new Word(value.toUnsigned() & 0xFFF0);
			case Ksp:
				KSP = value;
			case Dsp:
				DSP = value;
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
