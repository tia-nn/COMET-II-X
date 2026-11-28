import CpuRig.hex;
import CpuRig.inst;
import comet2x.Machine;
import haxe.Exception;
import utest.Assert;
import utest.Test;

/**
	`comet2x.Machine`（外側の層に見せる API。docs/design/simulator.md 2 章）のテスト。

	期待値の基準:
	- リセット時の状態: CPU 仕様 5.7 節。電源オフと終了コード: CPU 仕様 5.6 節。
	- 段階 2 では不正命令は停止せず、ベクタ 0 番のトラップになる（CPU 仕様 2.4 節、5.6 節）。停止は電源オフだけ（シミュレータ仕様 2.2 節）。
	- `step()` と `run()` はステップで数える。1 ステップは命令 1 つ（`SVC` は進入まで含む）か、フォールトでの進入 1 回（docs/design/simulator.md 5.8.2 節）。
	- API の約束（戻り値、停止の理由の番号、`getVTB` などの範囲）: `Machine` のドキュメントコメントと docs/design/simulator.md 5.8.5 節。

	メモリには `Bus` へ直接書く（`loadImage` のテストは LoadImageTest）。
	`getInstructionCount`、`setTraceListener` のテストは、実装されてから足す。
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
			[inst(0xA3, 0, 0)]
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

	// --- 道具 ---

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
