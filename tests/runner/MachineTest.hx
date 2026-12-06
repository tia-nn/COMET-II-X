import CpuRig.hex;
import CpuRig.inst;
import comet2x.Machine;
import haxe.Exception;
import utest.Assert;
import utest.Test;

/**
	`comet2x.Machine`（外側の層に見せる API。docs/design/basic/simulator.md 1 章）のテスト。

	期待値の基準:
	- リセット時の状態: CPU 仕様 5.7 節。電源オフと終了コード: CPU 仕様 5.6 節。
	- 段階 2 では不正命令は停止せず、ベクタ 0 番のトラップになる（CPU 仕様 2.4 節、5.6 節）。
	- 段階 3 の停止は電源オフ（理由 1）と、IF が 0 のままの `HLT`（理由 2、トレースの `HALT DEADLOCK`。`HLT` の命令の行の後に出す）
	  （シミュレータ仕様 2.2 節、docs/design/basic/simulator.md 1 章）。IF が 1 のまま `HLT` で待っているのは停止ではない。
	- `step()` と `run()` はステップで数える。1 ステップは命令 1 つ（`SVC` と受け付けた割り込みは進入まで含む）か、フォールトでの進入 1 回か、
	  `HLT` で待っている間の 1 回分（docs/design/detail/simulator.md 2.5 節）。待っている間のステップでは、割り込みを受け付けるまで行を出さない。
	- タイマー（`0xFF00`、ベクタ 8 番）: CPU 仕様 5.4 節。電源オフの後は割り込みへ進入しない（5.6 節）。
	- `isWaiting()`、`getIrqRequests()`（ビット n がベクタ n。電源オフでも隠さない）: docs/design/basic/simulator.md 1 章。
	- API の約束（戻り値、停止の理由の番号、`getVTB` などの範囲）: `Machine` のドキュメントコメントと docs/design/basic/simulator.md 1 章。

	メモリには `Bus` へ直接書く（`loadImage` のテストは LoadImageTest）。
	トレースの行の形そのものは TraceTest で確かめる。
**/
class MachineTest extends Test {
	static inline final ORIGIN = 0x0010;

	function testInitialState() {
		final m = new Machine();
		checkResetState(m);
		Assert.isFalse(m.isHalted());
		Assert.equals(0, m.getHaltReason());
		Assert.equals(0, m.getExitCode());
	}

	function testStepExecutesOneInstruction() {
		final m = new Machine();
		load(m, ORIGIN, [inst(0x12, 1, 0), 0x1234, inst(0x00, 0, 0)]);
		Assert.isTrue(m.step());
		Assert.equals(hex(0x1234), hex(m.getGR(1)));
		Assert.equals(hex(ORIGIN + 2), hex(m.getPR()));
		Assert.isTrue(m.step());
		Assert.equals(hex(ORIGIN + 3), hex(m.getPR()));
		Assert.isFalse(m.isHalted());
	}

	/** 止まらなければ、ちょうど `maxSteps` ステップ進める。 **/
	function testRunExecutesExactlyMaxInstructions() {
		final m = new Machine();
		// メモリは 0（NOP）なので、PR が 1 ずつ進む
		Assert.equals(3, m.run(3));
		Assert.equals(hex(ORIGIN + 3), hex(m.getPR()));
		Assert.equals(0, m.run(0));
		Assert.equals(hex(ORIGIN + 3), hex(m.getPR()));
		Assert.equals(5, m.run(5));
		Assert.equals(hex(ORIGIN + 8), hex(m.getPR()));
	}

	/** 電源への書き込みで止まる。書き込んだ命令は完了して数えられ、以後は何も実行しない。 **/
	function testRunStopsAtPowerOff() {
		final m = new Machine();
		program(m, [
			[inst(0x12, 1, 0), 0x0107], // LAD GR1,#0107
			[inst(0x11, 1, 0), 0xFF01], // ST  GR1,#FF01
			[inst(0x12, 2, 0), 0x0001], // LAD GR2,1（実行されない）
		]);
		Assert.equals(2, m.run(100));
		Assert.isTrue(m.isHalted());
		Assert.equals(1, m.getHaltReason());
		Assert.equals(0x07, m.getExitCode());
		Assert.equals(hex(ORIGIN + 4), hex(m.getPR()));
		Assert.equals(hex(0x0000), hex(m.getGR(2)));

		// 止まった後は何もしない
		Assert.isFalse(m.step());
		Assert.equals(0, m.run(10));
		Assert.equals(hex(ORIGIN + 4), hex(m.getPR()));
		Assert.equals(hex(0x0000), hex(m.getGR(2)));
	}

	/** 不正命令では止まらず、ベクタ 0 番のハンドラへ進む。フォールトした命令は数えないが、ステップには数える。 **/
	function testIllegalInstructionTraps() {
		for (words in [
			[inst(0x01, 0, 0)],
			[inst(0xF0, 0, 8), 0x0000],
			[inst(0x10, 8, 0), 0x0000],
			[inst(0xA4, 0, 0)]
		]) {
			final label = hex(words[0]);
			final m = new Machine();
			load(m, 0x0000, [0x0040]); // ベクタ 0 番のハンドラ
			load(m, 0x0040, [inst(0x11, 0, 0), 0xFF01]); // ST GR0,#FF01
			load(m, ORIGIN, [inst(0x12, 3, 0), 0x0055].concat(words));
			Assert.equals(3, m.run(100), label);
			Assert.isTrue(m.isHalted(), label);
			Assert.equals(1, m.getHaltReason(), label);
			Assert.equals(2, m.getInstructionCount(), label);
			Assert.equals(hex(0x0055), hex(m.getGR(3)), label);
			Assert.equals(hex(0xDFFC), hex(m.getSP()), label);
			// 積んだ PR はフォールトした命令、付随情報は第 1 ワード
			Assert.equals(hex(ORIGIN + 2), hex(m.peekMemory(0xDFFD)), label);
			Assert.equals(hex(words[0]), hex(m.peekMemory(0xDFFC)), label);
		}
	}

	/** 実行が装置の領域へ進むと、不正命令のトラップになる（付随情報は 0）。暴走したプログラムもハンドラへ届く（CPU 仕様 5.2 節）。 **/
	function testRunningIntoDeviceAreaTraps() {
		final m = new Machine();
		load(m, 0x0000, [0x0040]);
		load(m, 0x0040, [inst(0x11, 0, 0), 0xFF01]);
		load(m, ORIGIN, [inst(0x64, 0, 0), 0xDFFE]); // JUMP #DFFE
		m.run(100);
		Assert.isTrue(m.isHalted());
		Assert.equals(1, m.getHaltReason());
		Assert.equals(hex(0xE000), hex(m.peekMemory(0xDFFD)));
		Assert.equals(hex(0x0000), hex(m.peekMemory(0xDFFC)));
	}

	/** フォールトが続いて命令が 1 つも完了しなくても、`run()` は `maxSteps` で戻る。 **/
	function testRunReturnsWhileFaultsRepeat() {
		final m = new Machine();
		load(m, 0x0000, [0x0040]);
		load(m, 0x0040, [inst(0x01, 0, 0)]); // ハンドラそのものが不正命令
		load(m, ORIGIN, [inst(0x01, 0, 0)]);
		Assert.equals(10, m.run(10));
		Assert.equals(0, m.getInstructionCount());
		Assert.isFalse(m.isHalted());
		Assert.isTrue(m.step());
	}

	/** `SVC` は 1 ステップで、命令の完了と進入をする。 **/
	function testSvcIsOneStep() {
		final m = new Machine();
		load(m, 0x0004, [0x0040]);
		load(m, ORIGIN, [inst(0xF0, 0, 0), 0x0003]);
		Assert.isTrue(m.step());
		Assert.equals(1, m.getInstructionCount());
		Assert.equals(hex(0x0040), hex(m.getPR()));
		Assert.equals(hex(0xDFFC), hex(m.getSP()));
		Assert.equals(hex(0x0003), hex(m.peekMemory(0xDFFC)));
	}

	/** 制御レジスタの getter。`VTB` は下位 4 ビットが 0。リセットで 0 に戻る。 **/
	function testControlRegisterGetters() {
		final m = new Machine();
		program(m, [
			[inst(0x12, 1, 0), 0x0123], // LAD GR1,#0123
			[inst(0x91, 1, 1)], // STC GR1,VTB
			[inst(0x12, 2, 0), 0xD000], // LAD GR2,#D000
			[inst(0x91, 2, 2)], // STC GR2,KSP
			[inst(0x12, 3, 0), 0xFFFF], // LAD GR3,#FFFF
			[inst(0x91, 3, 3)], // STC GR3,DSP
		]);
		Assert.equals(6, m.run(6));
		Assert.equals(0x0120, m.getVTB());
		Assert.equals(0xD000, m.getKSP());
		Assert.equals(0xFFFF, m.getDSP());
		m.reset();
		checkResetState(m);
	}

	/** FR の getter は PL と IF も返す（bit4、bit3）。 **/
	function testFrGetterShowsPlAndIf() {
		final m = new Machine();
		load(m, 0x0200, [0x0000, 0x0300, 0x0018, 0xC000]);
		program(m, [
			[inst(0x12, 1, 0), 0x0200], // LAD GR1,#0200
			[inst(0x91, 1, 0)], // STC GR1,SP
			[inst(0xA0, 0, 0)], // IRET
		]);
		Assert.equals(3, m.run(3));
		Assert.equals(0x18, m.getFR());
		Assert.equals(0x0300, m.getPR());
		Assert.equals(0xC000, m.getSP());
	}

	/** `reset()` は停止を解き、レジスタをリセット時の値に戻す。メモリは消さない。 **/
	function testResetClearsHaltButKeepsMemory() {
		final m = new Machine();
		load(m, ORIGIN, [inst(0x12, 1, 0), 0x0109, inst(0x11, 1, 0), 0xFF01]);
		m.run(100);
		Assert.isTrue(m.isHalted());

		m.reset();
		checkResetState(m);
		Assert.isFalse(m.isHalted());
		Assert.equals(0, m.getHaltReason());
		Assert.equals(0, m.getExitCode());
		Assert.equals(hex(inst(0x12, 1, 0)), hex(m.peekMemory(ORIGIN)));

		// 同じプログラムをもう一度動かせる
		Assert.equals(2, m.run(100));
		Assert.equals(0x09, m.getExitCode());
	}

	/** レジスタの getter は 0〜0xFFFF の値を返す。FR は bit4〜0。 **/
	function testRegisterGetters() {
		final m = new Machine();
		program(m, [
			[inst(0x12, 7, 0), 0xFFFF], // LAD  GR7,#FFFF
			[inst(0x14, 6, 7)], // LD   GR6,GR7 → SF
			[inst(0x70, 0, 0), 0x8000], // PUSH #8000
		]);
		Assert.equals(3, m.run(3));
		Assert.equals(0xFFFF, m.getGR(7));
		Assert.equals(0xFFFF, m.getGR(6));
		Assert.equals(0x02, m.getFR());
		Assert.equals(0xDFFF, m.getSP());
		Assert.equals(0x8000, m.peekMemory(0xDFFF));
	}

	function testGetGrRejectsOutOfRange() {
		final m = new Machine();
		Assert.raises(() -> m.getGR(-1), Exception);
		Assert.raises(() -> m.getGR(8), Exception);
	}

	/** `peekMemory` は命令が読むのと同じ値を返し、副作用を起こさない。番地は下位 16 ビットだけを使う。 **/
	function testPeekMemory() {
		final m = new Machine();
		load(m, 0x0200, [0xBEEF]);
		load(m, 0xE000, [0x1234]);
		Assert.equals(0xBEEF, m.peekMemory(0x0200));
		Assert.equals(0x1234, m.peekMemory(0xE000));
		Assert.equals(0xBEEF, m.peekMemory(0x10200));
		Assert.equals(0x0000, m.peekMemory(0xFF01));
		Assert.equals(0x0000, m.peekMemory(0xF000));
		Assert.isFalse(m.isHalted());
	}

	// --- 段階 3: HLT と停止 ---

	/** IF が 0 のまま `HLT` すると、そのステップで `DEADLOCK` で停止する。`HLT` は完了して数えられ、行の後に `HALT DEADLOCK` が出る。 **/
	function testDeadlock() {
		final m = new Machine();
		final lines = record(m);
		program(m, [[DI], [HLT], [inst(0x12, 1, 0), 0x0001]]);
		Assert.equals(2, m.run(100));
		Assert.isTrue(m.isHalted());
		Assert.equals(2, m.getHaltReason());
		Assert.isTrue(m.isWaiting());
		Assert.equals(2, m.getInstructionCount());
		Assert.equals(3, lines.length);
		Assert.isTrue(StringTools.startsWith(lines[1], "#2 PR=0011 IW=A300 "), lines[1]);
		Assert.equals("HALT DEADLOCK", lines[2]);

		// 止まった後は進まず、行も増えない
		Assert.isFalse(m.step());
		Assert.equals(0, m.run(10));
		Assert.equals(3, lines.length);
		Assert.equals(hex(ORIGIN + 2), hex(m.getPR()));
		Assert.equals(hex(0), hex(m.getGR(1)));
	}

	/** リセット直後（IF = 0）の `HLT` も `DEADLOCK`。 **/
	function testDeadlockRightAfterReset() {
		final m = new Machine();
		program(m, [[HLT]]);
		Assert.isTrue(m.step());
		Assert.equals(2, m.getHaltReason());
	}

	/**
		IF が 1 のまま `HLT` して要求が来なければ、停止せずに待ち続ける。待っている間のステップも `run` が数え、行は出さない。
		PR は `HLT` の次の番地のままで、次の命令は実行しない。
	**/
	function testWaitingIsNotHalt() {
		final m = new Machine();
		final lines = record(m);
		program(m, [[EI], [HLT], [inst(0x12, 1, 0), 0x0001]]);
		Assert.isFalse(m.isWaiting());
		Assert.equals(10, m.run(10));
		Assert.isFalse(m.isHalted());
		Assert.equals(0, m.getHaltReason());
		Assert.isTrue(m.isWaiting());
		Assert.equals(2, m.getInstructionCount());
		Assert.equals(2, lines.length);
		Assert.equals(hex(ORIGIN + 2), hex(m.getPR()));
		Assert.equals(hex(0), hex(m.getGR(1)));
		Assert.isTrue(m.step());
		Assert.equals(2, lines.length);
	}

	/**
		`HLT` で待っている間もタイマーは 1 ステップごとに 1 減り、満了したら目覚めて割り込みへ進入する（CPU 仕様 5.4 節）。
		進入は満了したステップではなく、次のステップの頭（docs/design/detail/simulator.md 2.5 節）。
		進入のステップでは命令の行を出さず、トラップの行だけを出す。積む PR は `HLT` の次。
	**/
	function testTimerWakesHlt() {
		final m = new Machine();
		final lines = record(m);
		setVector(m, 8, 0x0400);
		program(m, [
			[inst(0x12, 1, 0), 0x0004], // LAD GR1,4
			[inst(0x11, 1, 0), 0xFF00], // ST  GR1,#FF00   ; カウンタ 4
			[EI], // 3
			[HLT], // 2
		]);
		// LAD、ST、EI、HLT の 4 ステップ。HLT の後のカウンタは 2
		Assert.equals(4, m.run(4));
		Assert.isTrue(m.isWaiting());
		Assert.equals(hex(2), hex(m.peekMemory(0xFF00)));
		Assert.equals(4, lines.length);

		// 待っている間の 1 ステップ目で 1、2 ステップ目で 0 になる。進入は 3 ステップ目の頭
		Assert.isTrue(m.step());
		Assert.equals(hex(1), hex(m.peekMemory(0xFF00)));
		Assert.isTrue(m.isWaiting());
		Assert.equals(4, lines.length);
		Assert.isTrue(m.step());
		Assert.equals(hex(0), hex(m.peekMemory(0xFF00)));
		Assert.isTrue(m.isWaiting());
		Assert.equals(4, lines.length);
		Assert.isTrue(m.step());
		Assert.isFalse(m.isWaiting());
		Assert.equals(5, lines.length);
		Assert.isTrue(StringTools.startsWith(lines[4], "TRAP V=08 PR=0400 SP=DFFC FR=00 MW=DFFF:E000,DFFE:0008,DFFD:0016,DFFC:0000"), lines[4]);
		Assert.equals(4, m.getInstructionCount());
		Assert.equals(hex(0x0400), hex(m.getPR()));
		Assert.equals(0, m.getIrqRequests());
	}

	/** 割り込みを受け付けると、命令の行の後にトラップの行が出る。進入は、要求が出た命令の次のステップ（docs/design/detail/simulator.md 2.5 節）。 **/
	function testInterruptIsItsOwnStep() {
		final m = new Machine();
		final lines = record(m);
		setVector(m, 8, 0x0400);
		program(m, [
			[EI],
			[NOP], // シャドウ
			[inst(0x12, 1, 0), 0x0002], // LAD GR1,2
			[inst(0x11, 1, 0), 0xFF00], // ST  GR1,#FF00
			[NOP], // 1
			[NOP], // 0 → 要求
			[NOP], // 進入した後のハンドラで実行されない
		]);
		Assert.equals(6, m.run(6));
		Assert.equals(6, m.getInstructionCount());
		Assert.equals(6, lines.length);
		Assert.equals(hex(0x0018), hex(m.getPR()));
		Assert.equals(1, m.run(1));
		Assert.equals(6, m.getInstructionCount());
		Assert.equals(7, lines.length);
		Assert.isTrue(StringTools.startsWith(lines[5], "#6 PR=0017 "), lines[5]);
		Assert.isTrue(StringTools.startsWith(lines[6], "TRAP V=08 PR=0400 "), lines[6]);
		Assert.equals(hex(0x0018), hex(m.peekMemory(0xDFFD)));
		Assert.equals(hex(0x0000), hex(m.peekMemory(0xDFFC)));
	}

	// --- 段階 3: 割り込みの要求 ---

	/** IF が 0 なら、満了したタイマーの要求は受け付けられずに残る。0 を書くと下りる。 **/
	function testIrqRequestsHeldWhileDisabled() {
		final m = new Machine();
		Assert.equals(0, m.getIrqRequests());
		program(m, [
			[inst(0x12, 1, 0), 0x0001], // LAD GR1,1
			[inst(0x11, 1, 0), 0xFF00], // ST  GR1,#FF00
			[NOP], // 0 → 要求
			[NOP],
			[inst(0x11, 0, 0), 0xFF00], // ST  GR0,#FF00  ; 0 を書いて取り下げる
		]);
		Assert.equals(2, m.run(2));
		Assert.equals(0, m.getIrqRequests());
		Assert.equals(1, m.run(1));
		Assert.equals(1 << 8, m.getIrqRequests());
		Assert.equals(1, m.run(1));
		Assert.equals(1 << 8, m.getIrqRequests());
		Assert.equals(hex(ORIGIN + 6), hex(m.getPR()));
		Assert.equals(1, m.run(1));
		Assert.equals(0, m.getIrqRequests());
	}

	/**
		電源に書いた命令でタイマーが満了しても、割り込みへ進入しない（CPU 仕様 5.6 節）。
		電源に書いた命令も tick するので、要求は出ていて、`getIrqRequests()` には残る。
	**/
	function testPowerOffAndExpiryInSameInstruction() {
		final m = new Machine();
		final lines = record(m);
		setVector(m, 8, 0x0400);
		program(m, [
			[inst(0x12, 1, 0), 0x0003], // LAD GR1,3
			[inst(0x11, 1, 0), 0xFF00], // ST  GR1,#FF00  ; 3
			[EI], // 2
			[NOP], // 1（シャドウはここで消える）
			[inst(0x11, 0, 0), 0xFF01], // ST  GR0,#FF01  ; 0 → 要求。電源オフ
		]);
		Assert.equals(5, m.run(100));
		Assert.isTrue(m.isHalted());
		Assert.equals(1, m.getHaltReason());
		Assert.equals(0, m.getExitCode());
		Assert.equals(1 << 8, m.getIrqRequests());
		Assert.equals(hex(ORIGIN + 8), hex(m.getPR()));
		Assert.equals(hex(0xE000), hex(m.getSP()));
		Assert.equals("HALT POWEROFF", lines[lines.length - 1]);
		Assert.equals(0, lines.filter(l -> StringTools.startsWith(l, "TRAP")).length);
	}

	// --- 段階 3: リセット ---

	/** `reset()` でタイマー（カウンタ 0、要求なし）が戻る。 **/
	function testResetClearsTimer() {
		final m = new Machine();
		program(m, [
			[inst(0x12, 1, 0), 0x0001], // LAD GR1,1
			[inst(0x11, 1, 0), 0xFF00], // ST  GR1,#FF00
			[NOP], // 要求
			[inst(0x12, 1, 0), 0x0005], // LAD GR1,5
			[inst(0x11, 1, 0), 0xFF00], // ST  GR1,#FF00  ; 要求は残ったまま 5
		]);
		Assert.equals(5, m.run(5));
		Assert.equals(1 << 8, m.getIrqRequests());
		Assert.equals(hex(5), hex(m.peekMemory(0xFF00)));
		m.reset();
		Assert.equals(0, m.getIrqRequests());
		Assert.equals(hex(0), hex(m.peekMemory(0xFF00)));
		// 止まったタイマーは、命令を進めても満了しない
		load(m, ORIGIN, [NOP, NOP, NOP, NOP, NOP, NOP]);
		m.run(6);
		Assert.equals(0, m.getIrqRequests());
	}

	/** `reset()` で待っている状態が解け、PR の命令から実行する。 **/
	function testResetClearsWaiting() {
		final m = new Machine();
		program(m, [[EI], [HLT]]);
		m.run(5);
		Assert.isTrue(m.isWaiting());
		m.reset();
		Assert.isFalse(m.isWaiting());
		load(m, ORIGIN, [inst(0x12, 1, 0), 0x0042]);
		Assert.isTrue(m.step());
		Assert.equals(1, m.getInstructionCount());
		Assert.equals(hex(0x0042), hex(m.getGR(1)));
	}

	/** `reset()` で `DEADLOCK` の停止が解ける。 **/
	function testResetClearsDeadlock() {
		final m = new Machine();
		program(m, [[HLT]]);
		m.run(5);
		Assert.equals(2, m.getHaltReason());
		m.reset();
		Assert.isFalse(m.isHalted());
		Assert.equals(0, m.getHaltReason());
		Assert.isFalse(m.isWaiting());
		checkResetState(m);
	}

	// --- 道具 ---
	static final NOP = 0x0000;
	static final EI = inst(0xA1, 0, 0);
	static final DI = inst(0xA2, 0, 0);
	static final HLT = inst(0xA3, 0, 0);

	/** トレースの行を集める。 **/
	static function record(m:Machine):Array<String> {
		final lines:Array<String> = [];
		m.setTraceListener(l -> lines.push(l));
		return lines;
	}

	/** `VTB` = 0 のベクタ表に、ベクタ `vector` のハンドラの番地を置く。 **/
	static function setVector(m:Machine, vector:Int, handler:Int) {
		load(m, vector, [handler]);
	}

	/** 命令（1 つずつ配列にしたもの）を ORIGIN から並べて置く。 **/
	static function program(m:Machine, instructions:Array<Array<Int>>) {
		load(m, ORIGIN, [for (i in instructions) for (w in i) w]);
	}

	static function load(m:Machine, addr:Int, words:Array<Int>) {
		for (i in 0...words.length) {
			@:privateAccess m.bus.write(addr + i, words[i]);
		}
	}

	static function checkResetState(m:Machine, ?pos:haxe.PosInfos) {
		Assert.equals(hex(0x0010), hex(m.getPR()), "PR", pos);
		Assert.equals(hex(0xE000), hex(m.getSP()), "SP", pos);
		Assert.equals(hex(0x0000), hex(m.getFR()), "FR", pos);
		Assert.equals(hex(0x0000), hex(m.getVTB()), "VTB", pos);
		Assert.equals(hex(0x0000), hex(m.getKSP()), "KSP", pos);
		Assert.equals(hex(0x0000), hex(m.getDSP()), "DSP", pos);
		for (i in 0...8) {
			Assert.equals(hex(0x0000), hex(m.getGR(i)), 'GR$i', pos);
		}
	}
}
