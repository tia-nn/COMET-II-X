import CpuRig.hex;
import CpuRig.inst;
import comet2x.core.StepResult;
import haxe.PosInfos;
import utest.Assert;
import utest.Test;

/**
	段階 3 の割り込みのテスト。偽の `Signals`（`FakeSignals`）を渡して `comet2x.core.Cpu` だけを試す。

	期待値の基準:
	- 1 ステップの流れ: docs/design/detail/simulator.md 2.5 節（段階 3 の `Cpu.step()`）。
	  命令を実行したら、反映より先に `tick` する。フォールトでは `tick` しない。`SVC` は `tick` の後に進入する。
	  割り込みはステップの頭で判定する。IF が 1 で、シャドウがなく、要求が出ていれば、命令を読まずに進入し、そのステップは進入だけ（`{null, trap}`）で `tick` しない。
	  命令の後に要求が出ても、そのステップでは進入せず、次のステップの頭で進入する。
	  `HLT` で待っている間のステップは、`tick` するだけで `{null, null}`。tick で要求が出ても、進入は次のステップの頭。
	- 進入: CPU 仕様 2.5 節（積む順、SP の切り替え、IF ← 0・PL ← 0）。割り込みの付随情報は 0（2.4 節）。
	  受領通知は、トラップフレームの書き込みとベクタ表の読み出しの後（2.5 節の受領通知の順序、detail/simulator.md 2.7 節）。
	- 受け付けの条件と同期トラップの優先: CPU 仕様 2.7 節。
	- シャドウ、`EI`、`DI`、`HLT`: CPU 仕様 2.10 節。
	- tick の数え方: CPU 仕様 5.4 節。
**/
class InterruptTest extends Test {
	static inline final PL = 0x10;
	static inline final IF = 0x08;
	static inline final OF = 0x04;
	static inline final ZF = 0x01;

	static inline final NOP = 0x0000;
	static final EI = inst(0xA1, 0, 0);
	static final DI = inst(0xA2, 0, 0);
	static final HLT = inst(0xA3, 0, 0);
	static final IRET = inst(0xA0, 0, 0);
	static final ILLEGAL = inst(0x01, 0, 0);

	/** ベクタ表を置く番地（`VTB` に入れる値）。 **/
	static inline final TABLE = 0x0100;

	/** ハンドラの番地。ベクタ番号 v のハンドラは HANDLER + 0x10 * v。 **/
	static inline final HANDLER = 0x0400;

	static inline final STACK = 0xC000;
	static inline final DATA = 0x0800;

	static function handler(vector:Int):Int {
		return HANDLER + 0x10 * vector;
	}

	/** ベクタ表を置き、特権モードで、SP を STACK にした `CpuRig`。ハンドラの中身は 0（`NOP`）。 **/
	static function rig(signals:FakeSignals, fr:Int):CpuRig {
		final r = new CpuRig(signals);
		r.setVTB(TABLE);
		r.load(TABLE, [for (v in 0...16) handler(v)]);
		r.setSP(STACK);
		r.setFR(fr);
		return r;
	}

	// --- tick ---

	/** tick は、命令の書き込み（メモリ、GR、PR）を反映するより先に呼ばれる。 **/
	function testTickBeforeWrites() {
		final s = new FakeSignals();
		final r = rig(s, 0);
		r.setGR(1, 0x1234);
		r.load(CpuRig.ORIGIN, [inst(0x11, 1, 0), DATA]); // ST GR1,DATA
		var seen:Array<Int> = [];
		s.onTick = () -> seen = [r.mem(DATA), r.pr()];
		r.step();
		Assert.same([hex(0), hex(CpuRig.ORIGIN)], seen.map(hex));
		Assert.equals(hex(0x1234), hex(r.mem(DATA)));

		r.load(r.pr(), [inst(0x12, 2, 0), 0x0055]); // LAD GR2,#0055
		s.onTick = () -> seen = [r.gr(2)];
		r.step();
		Assert.same([hex(0)], seen.map(hex));
		Assert.equals(hex(0x0055), hex(r.gr(2)));
	}

	/** 完了した命令ごとに 1 回 tick する。2 ワード長でも 1 回。 **/
	function testTickOncePerInstruction() {
		final s = new FakeSignals();
		final r = rig(s, 0);
		r.load(CpuRig.ORIGIN, [NOP, inst(0x12, 1, 0), 0x0001, DI]);
		r.step();
		Assert.equals(1, s.tickCount());
		r.step();
		Assert.equals(2, s.tickCount());
		r.step();
		Assert.equals(3, s.tickCount());
	}

	/** フォールトした命令は tick しない（不正命令、特権違反、命令を読めない番地）。 **/
	function testFaultDoesNotTick() {
		final cases:Array<{
			label:String,
			fr:Int,
			pr:Int,
			words:Array<Int>
		}> = [
			{
				label: "illegal",
				fr: 0,
				pr: CpuRig.ORIGIN,
				words: [ILLEGAL]
			},
			{
				label: "privilege",
				fr: PL,
				pr: CpuRig.ORIGIN,
				words: [EI]
			},
			{
				label: "fetch 0xE000",
				fr: 0,
				pr: 0xE000,
				words: []
			},
		];
		for (c in cases) {
			final s = new FakeSignals();
			final r = rig(s, c.fr);
			r.setKSP(0xD000);
			r.setPR(c.pr);
			r.load(c.pr, c.words);
			Assert.isFalse(r.step(), c.label);
			Assert.equals(0, s.tickCount(), c.label);
		}
	}

	/** `SVC` は tick した後に進入する。tick の時点では、トラップフレームはまだ書かれていない。 **/
	function testSvcTicksBeforeEntry() {
		final s = new FakeSignals();
		final r = rig(s, 0);
		r.load(STACK - 1, [0xAAAA]);
		r.load(CpuRig.ORIGIN, [inst(0xF0, 0, 0), 0x0007]);
		var seen = -1;
		s.onTick = () -> seen = r.mem(STACK - 1);
		r.step();
		Assert.equals(1, s.tickCount());
		Assert.equals(hex(0xAAAA), hex(seen));
		final trap = r.last?.trap;
		Assert.notNull(trap);
		Assert.equals(4, trap?.vector);
		Assert.equals(hex(STACK), hex(r.mem(STACK - 1)));
	}

	// --- 受け付け ---

	/**
		命令の後に要求が出たら、そのステップでは進入せず、次のステップの頭で進入する。進入のステップは `{null, trap}` で tick しない。
		付随情報は 0、積む PR は次の命令。
	**/
	function testInterruptAfterInstruction() {
		final s = new FakeSignals();
		final r = rig(s, IF | OF | ZF);
		r.load(CpuRig.ORIGIN, [NOP, inst(0x12, 1, 0), 0x0001]);
		s.onTick = () -> s.requests = [8];
		Assert.isTrue(r.step(), "NOP");
		Assert.isNull(r.last?.trap, "NOP: not in the same step");
		Assert.equals(1, s.tickCount());
		s.onTick = null;
		Assert.isFalse(r.step(), "entry");
		Assert.isNull(r.last?.instruction, "entry only");
		Assert.equals(1, s.tickCount(), "entry does not tick");
		Assert.equals(hex(0), hex(r.gr(1)), "next instruction not executed");
		expectInterrupt(r, 8, {
			base: STACK,
			SP: STACK,
			FR: IF | OF | ZF,
			PR: CpuRig.ORIGIN + 1
		});
		Assert.same(["ack 8"], s.acks());
		Assert.same([], s.requests);
	}

	/** 要求が出ていれば、ステップの頭で命令を読まずに進入する。積む PR はまだ実行していない命令。 **/
	function testInterruptAtStepHead() {
		final s = new FakeSignals();
		s.requests = [8];
		final r = rig(s, IF);
		r.load(CpuRig.ORIGIN, [inst(0x12, 1, 0), 0x0001]);
		Assert.isFalse(r.step());
		Assert.isNull(r.last?.instruction);
		Assert.equals(0, s.tickCount());
		Assert.equals(hex(0), hex(r.gr(1)));
		expectInterrupt(r, 8, {
			base: STACK,
			SP: STACK,
			FR: IF,
			PR: CpuRig.ORIGIN
		});
	}

	/** 割り込みへ進入した後は IF が 0 なので、続けて要求が出ても受け付けない。 **/
	function testNoNestedInterrupt() {
		final s = new FakeSignals();
		s.requests = [8];
		final r = rig(s, IF);
		r.load(CpuRig.ORIGIN, [NOP]);
		r.step(); // 進入
		s.requests = [9];
		Assert.isTrue(r.step());
		Assert.isNull(r.last?.trap);
		Assert.equals(hex(handler(8) + 1), hex(r.pr()));
		Assert.same([9], s.requests);
	}

	/** `irqRequest()` の返したベクタで進入し、そのベクタの受領通知を出す。 **/
	function testVectorFromSignals() {
		for (v in [8, 9, 15]) {
			final s = new FakeSignals();
			s.requests = [v];
			final r = rig(s, IF);
			r.load(CpuRig.ORIGIN, [NOP]);
			r.step();
			expectInterrupt(r, v, {
				base: STACK,
				SP: STACK,
				FR: IF,
				PR: CpuRig.ORIGIN
			}, 'vector $v');
			Assert.same(['ack $v'], s.acks(), 'vector $v');
		}
	}

	/** IF が 0 なら、要求が出ていても受け付けない。 **/
	function testNoInterruptWhenIfClear() {
		final s = new FakeSignals();
		s.requests = [8];
		final r = rig(s, 0);
		r.load(CpuRig.ORIGIN, [NOP, NOP, NOP]);
		for (i in 0...3) {
			Assert.isTrue(r.step());
			Assert.isNull(r.last?.trap, 'step $i');
		}
		Assert.same([], s.acks());
		Assert.same([8], s.requests);
	}

	/** 要求が出ていなければ、IF が 1 でも何も起きない。 **/
	function testNoInterruptWithoutRequest() {
		final s = new FakeSignals();
		final r = rig(s, IF);
		r.load(CpuRig.ORIGIN, [NOP]);
		Assert.isTrue(r.step());
		Assert.isNull(r.last?.trap);
		Assert.same([], s.acks());
	}

	/** 受領通知は、トラップフレームの書き込みとベクタ表の読み出しの後に出る。 **/
	function testAckAfterFrameAndVectorRead() {
		final log:Array<String> = [];
		final s = new FakeSignals(log);
		s.requests = [8];
		// ベクタ表を装置の領域に置き、読み出しを記録する（0xFFF0 | 8）
		final r = new CpuRig(s, [new ProbeDevice(0xFFF8, handler(8), log)]);
		r.setVTB(0xFFF0);
		r.setSP(STACK);
		r.setFR(IF);
		r.load(CpuRig.ORIGIN, [NOP]);
		var frameAtAck:Array<Int> = [];
		s.onAck = _ -> frameAtAck = [for (i in 1...5) r.mem(STACK - i)];
		r.step(); // 進入だけ。tick しない
		Assert.same(["read FFF8", "ack 8"], log);
		Assert.same([STACK, IF, CpuRig.ORIGIN, 0].map(hex), frameAtAck.map(hex));
		Assert.equals(hex(handler(8)), hex(r.pr()));
	}

	/** 同期トラップが先: `SVC` の終わりで要求が出ていても（`SVC` の tick で出た）、`SVC` へ進入し、割り込みは保留される。 **/
	function testSvcBeforeInterrupt() {
		final s = new FakeSignals();
		final r = rig(s, IF);
		r.load(CpuRig.ORIGIN, [inst(0xF0, 0, 0), 0x0001]);
		s.onTick = () -> s.requests = [8];
		Assert.isTrue(r.step());
		s.onTick = null;
		Assert.equals(4, r.last?.trap?.vector);
		Assert.same([], s.acks());
		Assert.same([8], s.requests);
		// ハンドラの中は IF が 0 なので受け付けない
		Assert.isTrue(r.step());
		Assert.isNull(r.last?.trap);
	}

	/** フォールトした命令の終わりで要求が出ていても（`EI` のシャドウで待たされていた）、フォールトへ進入し、割り込みは保留される。 **/
	function testFaultBeforeInterrupt() {
		final s = new FakeSignals();
		s.requests = [8];
		final r = rig(s, 0);
		r.load(CpuRig.ORIGIN, [EI, ILLEGAL]);
		Assert.isTrue(r.step(), "EI");
		Assert.isNull(r.last?.trap, "EI");
		Assert.isFalse(r.step());
		Assert.equals(0, r.last?.trap?.vector);
		Assert.same([], s.acks());
		Assert.same([8], s.requests);
	}

	/** ユーザーモードからの割り込みは `KSP` に切り替えて積む。進入した後は特権モード。 **/
	function testInterruptFromUserMode() {
		final s = new FakeSignals();
		s.requests = [8];
		final r = rig(s, PL | IF);
		r.setKSP(0xD000);
		r.load(CpuRig.ORIGIN, [NOP]);
		r.step();
		expectInterrupt(r, 8, {
			base: 0xD000,
			SP: STACK,
			FR: PL | IF,
			PR: CpuRig.ORIGIN
		});
	}

	// --- シャドウ（CPU 仕様 2.10 節） ---

	/** `EI` の直後の 1 命令の間は受け付けず、その命令の後（次のステップの頭）に受け付ける。積む FR の IF は 1。 **/
	function testEiShadow() {
		final s = new FakeSignals();
		s.requests = [8];
		final r = rig(s, 0);
		r.load(CpuRig.ORIGIN, [EI, NOP, NOP]);
		Assert.isTrue(r.step());
		Assert.isNull(r.last?.trap, "EI");
		Assert.equals(hex(IF), hex(r.fr()), "EI sets IF");
		Assert.isTrue(r.step(), "the next instruction runs");
		Assert.isNull(r.last?.trap, "shadow");
		Assert.isFalse(r.step());
		expectInterrupt(r, 8, {
			base: STACK,
			SP: STACK,
			FR: IF,
			PR: CpuRig.ORIGIN + 2
		}, "after the next instruction");
	}

	/** `EI` → `EI` ではシャドウを延長しない。2 つ目の `EI` の後に受け付ける。 **/
	function testEiEiDoesNotExtend() {
		final s = new FakeSignals();
		s.requests = [8];
		final r = rig(s, 0);
		r.load(CpuRig.ORIGIN, [EI, EI, NOP]);
		r.step();
		Assert.isNull(r.last?.trap);
		Assert.isTrue(r.step(), "the second EI runs");
		Assert.isNull(r.last?.trap);
		r.step();
		expectInterrupt(r, 8, {
			base: STACK,
			SP: STACK,
			FR: IF,
			PR: CpuRig.ORIGIN + 2
		});
	}

	/** `EI` → `DI` では、`DI` が IF を 0 に戻すので受け付けない。 **/
	function testEiDi() {
		final s = new FakeSignals();
		s.requests = [8];
		final r = rig(s, OF);
		r.load(CpuRig.ORIGIN, [EI, DI, NOP]);
		for (i in 0...3) {
			Assert.isTrue(r.step());
			Assert.isNull(r.last?.trap, 'step $i');
		}
		Assert.equals(hex(OF), hex(r.fr()), "DI clears only IF");
	}

	/** `EI`、`DI` は IF だけを変え、ほかのビットは保つ。 **/
	function testEiDiKeepOtherFlags() {
		final s = new FakeSignals();
		final r = rig(s, OF | ZF);
		r.load(CpuRig.ORIGIN, [EI, DI]);
		r.step();
		Assert.equals(hex(IF | OF | ZF), hex(r.fr()));
		r.step();
		Assert.equals(hex(OF | ZF), hex(r.fr()));
	}

	/** `IRET` で IF が 1 に戻るときはシャドウを付けない。`IRET` の次のステップの頭で受け付ける。 **/
	function testIretHasNoShadow() {
		final s = new FakeSignals();
		s.requests = [8];
		final r = rig(s, 0);
		final sp = STACK - 4;
		r.setSP(sp);
		r.load(sp, [0x0000, 0x0300, IF, STACK]); // 付随情報、PR、FR、SP
		r.load(CpuRig.ORIGIN, [IRET]);
		Assert.isTrue(r.step());
		Assert.isNull(r.last?.trap);
		Assert.isFalse(r.step());
		expectInterrupt(r, 8, {
			base: STACK,
			SP: STACK,
			FR: IF,
			PR: 0x0300
		});
	}

	/** `EI` の直後の命令がフォールトすると、その進入でシャドウは消える。ハンドラの `EI` は新しいシャドウを作る。 **/
	function testFaultAfterEiClearsShadow() {
		for (second in [[ILLEGAL], [inst(0xF0, 0, 0), 0x0001]]) {
			final label = hex(second[0]);
			final s = new FakeSignals();
			s.requests = [8];
			final r = rig(s, 0);
			r.load(CpuRig.ORIGIN, [EI].concat(second));
			r.load(handler(0), [EI, NOP]);
			r.load(handler(4), [EI, NOP]);
			r.step(); // EI
			r.step(); // フォールトか SVC で進入する
			final entered = r.last?.trap;
			Assert.notNull(entered, label);
			// 積んだ FR の IF は 1
			Assert.equals(hex(IF), hex(r.mem(STACK - 2)), label);
			r.step(); // ハンドラの EI: シャドウが消えていれば、新しいシャドウが立つ
			Assert.isNull(r.last?.trap, '$label: handler EI');
			r.step(); // NOP（シャドウの間）
			Assert.isNull(r.last?.trap, '$label: NOP');
			r.step(); // NOP の後に受け付ける
			Assert.equals(8, r.last?.trap?.vector, '$label: after NOP');
		}
	}

	// --- HLT ---

	/** `EI` → `HLT` では、`HLT` のステップでは進入せず、次のステップの頭で進入する。積む PR は `HLT` の次。 **/
	function testEiHltWakesNextStep() {
		final s = new FakeSignals();
		s.requests = [8];
		final r = rig(s, 0);
		r.load(CpuRig.ORIGIN, [EI, HLT]);
		r.step();
		Assert.isNull(r.last?.trap);
		Assert.isTrue(r.step(), "HLT completes");
		Assert.isNull(r.last?.trap, "HLT");
		Assert.isTrue(r.cpu.isWaiting);
		Assert.equals(2, s.tickCount());
		Assert.isFalse(r.step());
		Assert.isNull(r.last?.instruction);
		Assert.equals(2, s.tickCount(), "entry does not tick");
		expectInterrupt(r, 8, {
			base: STACK,
			SP: STACK,
			FR: IF,
			PR: CpuRig.ORIGIN + 2
		});
	}

	/**
		`HLT` は完了し、その後は待っている。待っている間のステップは tick するだけで、結果は `{null, null}`、PR は `HLT` の次のまま。
		要求が出ていたら、ステップの頭で進入する（`{null, trap}`。tick しない）。積む PR は `HLT` の次。その後はハンドラを実行する。
	**/
	function testHltWaitsThenWakes() {
		final s = new FakeSignals();
		final r = rig(s, IF);
		r.load(CpuRig.ORIGIN, [HLT, inst(0x12, 1, 0), 0x0001]);
		Assert.isTrue(r.step(), "HLT completes");
		Assert.isNull(r.last?.trap);
		Assert.equals(hex(CpuRig.ORIGIN + 1), hex(r.pr()));
		Assert.equals(1, s.tickCount());

		for (i in 0...3) {
			Assert.isFalse(r.step(), 'waiting $i');
			Assert.isNull(r.last?.instruction, 'waiting $i');
			Assert.isNull(r.last?.trap, 'waiting $i');
			Assert.equals(hex(CpuRig.ORIGIN + 1), hex(r.pr()), 'waiting $i: PR');
			Assert.equals(hex(0), hex(r.gr(1)), 'waiting $i: next instruction not executed');
			Assert.equals(2 + i, s.tickCount(), 'waiting $i: tick');
		}

		s.requests = [8];
		Assert.isFalse(r.step(), "wake");
		Assert.isNull(r.last?.instruction, "wake");
		expectInterrupt(r, 8, {
			base: STACK,
			SP: STACK,
			FR: IF,
			PR: CpuRig.ORIGIN + 1
		}, "wake");
		Assert.equals(4, s.tickCount(), "wake: no tick");
		Assert.same(["ack 8"], s.acks());

		// 目覚めた後は、ハンドラの命令を実行する
		Assert.isTrue(r.step(), "handler");
		Assert.equals(hex(handler(8) + 1), hex(r.pr()));
	}

	/** 待っている間の tick で要求が出ても、そのステップでは進入せず、次のステップの頭で進入する。 **/
	function testWaitingTickRequestWakesNextStep() {
		final s = new FakeSignals();
		final r = rig(s, IF);
		r.load(CpuRig.ORIGIN, [HLT]);
		r.step();
		s.onTick = () -> s.requests = [8];
		Assert.isFalse(r.step());
		Assert.isNull(r.last?.trap, "the tick step");
		Assert.equals(2, s.tickCount());
		s.onTick = null;
		Assert.isFalse(r.step());
		Assert.equals(8, r.last?.trap?.vector);
		Assert.equals(2, s.tickCount(), "entry does not tick");
	}

	/** IF が 0 のまま `HLT` すると、要求が出ても目覚めない。待っている間も tick は続く。 **/
	function testHltWithIfClearNeverWakes() {
		final s = new FakeSignals();
		final r = rig(s, 0);
		r.load(CpuRig.ORIGIN, [HLT]);
		Assert.isTrue(r.step());
		s.requests = [8];
		for (i in 0...3) {
			Assert.isFalse(r.step(), 'step $i');
			Assert.isNull(r.last?.instruction, 'step $i');
			Assert.isNull(r.last?.trap, 'step $i');
		}
		Assert.equals(4, s.tickCount());
		Assert.equals(hex(CpuRig.ORIGIN + 1), hex(r.pr()));
		Assert.same([], s.acks());
	}

	// --- リセット（CPU 仕様 5.7 節） ---

	/** リセットすると待っている状態が解け、PR の命令を実行する。 **/
	function testResetClearsWaiting() {
		final s = new FakeSignals();
		final r = rig(s, IF);
		r.load(CpuRig.ORIGIN, [HLT]);
		r.step();
		r.step();
		r.cpu.reset();
		r.load(CpuRig.ORIGIN, [inst(0x12, 1, 0), 0x0042]);
		Assert.isTrue(r.step());
		Assert.equals(hex(0x0042), hex(r.gr(1)));
	}

	/** リセットするとシャドウも消える。 **/
	function testResetClearsShadow() {
		final s = new FakeSignals();
		final r = rig(s, 0);
		r.load(CpuRig.ORIGIN, [EI]);
		r.step();
		r.cpu.reset();
		r.setVTB(TABLE);
		r.setSP(STACK);
		r.setFR(IF);
		s.requests = [8];
		r.load(CpuRig.ORIGIN, [NOP]);
		r.step();
		expectInterrupt(r, 8, {
			base: STACK,
			SP: STACK,
			FR: IF,
			PR: CpuRig.ORIGIN
		});
	}

	// --- 道具 ---

	/**
		直前のステップで、`vector` の割り込みへ進入したこと。
		@param saved 積み始める SP（`base`。ユーザーモードからなら `KSP`）と、積む SP、FR、PR（進入前の値）
	**/
	static function expectInterrupt(r:CpuRig, vector:Int, saved:{
		base:Int,
		SP:Int,
		FR:Int,
		PR:Int
	}, ?label:String, ?pos:PosInfos) {
		final prefix = label == null ? "" : '$label: ';
		final result:Null<StepResult> = r.last;
		final trap = result?.trap;
		if (trap == null) {
			Assert.fail('${prefix}expected an interrupt', pos);
			return;
		}
		Assert.equals(vector, trap.vector, '${prefix}vector', pos);
		final base = saved.base;
		final expected = [saved.SP, saved.FR, saved.PR, 0];
		Assert.same([for (i in 0...4) '${hex(base - 1 - i)}:${hex(expected[i])}'],
			[for (w in trap.frame) '${hex(w.adr.toUnsigned())}:${hex(w.value.toUnsigned())}'], '${prefix}frame', pos);
		for (i in 0...4) {
			Assert.equals(hex(expected[i]), hex(r.mem(base - 1 - i)), '${prefix}memory', pos);
		}
		Assert.equals(hex(base - 4), hex(r.sp()), '${prefix}SP', pos);
		Assert.equals(hex(saved.FR & 0x07), hex(r.fr()), '${prefix}FR', pos);
		Assert.equals(hex(r.mem(TABLE | vector)), hex(r.pr()), '${prefix}PR', pos);
		Assert.equals(hex(r.pr()), hex(trap.PR.toUnsigned()), '${prefix}record PR', pos);
		Assert.equals(hex(r.sp()), hex(trap.SP.toUnsigned()), '${prefix}record SP', pos);
		Assert.equals(hex(r.fr()), hex(trap.FR.toWord().toUnsigned()), '${prefix}record FR', pos);
	}
}
