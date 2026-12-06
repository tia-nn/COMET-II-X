import CpuRig.hex;
import CpuRig.inst;
import utest.Assert;
import utest.Test;

/**
	段階 2 のトラップと特権のテスト（`comet2x.core.Cpu` を 1 ステップずつ動かす）。

	期待値の基準:
	- FR の IF と PL: CPU 仕様 2.2 節（bit3 = IF、bit4 = PL。PL = 1 がユーザーモード）。
	- 制御レジスタと `LDC` / `STC`: CPU 仕様 2.3 節、3.3 節（0 = `SP`、1 = `VTB`、2 = `KSP`、3 = `DSP`。FR を変えない。`VTB` の下位 4 ビットは常に 0）。
	- ベクタ番号と付随情報、フォールトと完了型: CPU 仕様 2.4 節。
	- 進入: CPU 仕様 2.5 節（SP の切り替え、積む順、IF ← 0・PL ← 0、`{VTB[15:4], ベクタ番号}` 番地からの PR）。
	  装置の領域へ積んでも普通の書き込みで、電源に書いても最後まで進入する。
	- `IRET`: CPU 仕様 2.6 節（SP + 0〜SP + 3 を読み、PR、FR（bit4〜0）、SP を戻す。メモリは書かない）。
	- `SVC`: CPU 仕様 2.8 節（ベクタ 4 番、付随情報は実効アドレス。積む PR は次の命令）。
	- 特権違反: CPU 仕様 3.2 節（ユーザーモードで OP[7:4] が 9〜E なら、ほかのフィールドを見ずにベクタ 1 番）。
	- 命令の記録とトラップの記録: docs/design/detail/simulator.md 2.5 節。ダブルフォルトは段階 6 なので扱わない。
**/
class TrapTest extends Test {
	static inline final PL = 0x10;
	static inline final IF = 0x08;
	static inline final OF = 0x04;
	static inline final SF = 0x02;
	static inline final ZF = 0x01;

	/** ベクタ表を置く番地（`VTB` に入れる値）。 **/
	static inline final TABLE = 0x0100;

	/** ハンドラの番地。ベクタ番号 v のハンドラは HANDLER + v。 **/
	static inline final HANDLER = 0x0400;

	// --- LDC、STC ---

	/** `LDC r,cr` は GR に制御レジスタの値を入れる。FR は変えない。 **/
	function testLdcReadsControlRegisters() {
		final rig = new CpuRig();
		rig.setFR(OF | SF | ZF | IF);
		rig.setSP(0xC123);
		rig.setVTB(0x0F00);
		rig.setKSP(0xD000);
		rig.setDSP(0xB000);
		rig.load(CpuRig.ORIGIN, [inst(0x90, 1, 0), inst(0x90, 2, 1), inst(0x90, 3, 2), inst(0x90, 7, 3)]);
		for (_ in 0...4) {
			Assert.isTrue(rig.step());
		}
		Assert.equals(hex(0xC123), hex(rig.gr(1)));
		Assert.equals(hex(0x0F00), hex(rig.gr(2)));
		Assert.equals(hex(0xD000), hex(rig.gr(3)));
		Assert.equals(hex(0xB000), hex(rig.gr(7)));
		Assert.equals(hex(OF | SF | ZF | IF), hex(rig.fr()));
		Assert.equals(hex(CpuRig.ORIGIN + 4), hex(rig.pr()));
		Assert.equals(hex(0xC123), hex(rig.sp()));
	}

	/** `LDC` で 0 を読んでも、`LD` と違って ZF は立たない（FR を変えない）。GR0 にも読める。 **/
	function testLdcDoesNotSetFlags() {
		final rig = new CpuRig();
		Assert.isTrue(rig.exec([inst(0x90, 0, 2)]));
		Assert.equals(hex(0x0000), hex(rig.gr(0)));
		Assert.equals(hex(0x0000), hex(rig.fr()));
	}

	/** `STC r,cr` は制御レジスタに GR の値を入れる。FR は変えず、メモリも書かない。 **/
	function testStcWritesControlRegisters() {
		final rig = new CpuRig();
		rig.setFR(SF | IF);
		rig.setGR(1, 0xD000);
		rig.setGR(2, 0xB000);
		rig.setGR(3, 0x0200);
		rig.load(CpuRig.ORIGIN, [inst(0x91, 1, 2), inst(0x91, 2, 3), inst(0x91, 3, 1)]);
		for (_ in 0...3) {
			Assert.isTrue(rig.step());
			checkNoMemoryWrite(rig);
		}
		Assert.equals(hex(0xD000), hex(rig.ksp()));
		Assert.equals(hex(0xB000), hex(rig.dsp()));
		Assert.equals(hex(0x0200), hex(rig.vtb()));
		Assert.equals(hex(SF | IF), hex(rig.fr()));
		Assert.equals(hex(0xE000), hex(rig.sp()));
	}

	/** `STC r,SP` は SP を書き換える。`LDC r,SP` で読み戻せる。 **/
	function testStcSpAndLdcSp() {
		final rig = new CpuRig();
		rig.setGR(4, 0x1234);
		rig.load(CpuRig.ORIGIN, [inst(0x91, 4, 0), inst(0x90, 5, 0)]);
		Assert.isTrue(rig.step());
		Assert.equals(hex(0x1234), hex(rig.sp()));
		Assert.isTrue(rig.step());
		Assert.equals(hex(0x1234), hex(rig.gr(5)));
	}

	/** `VTB` の下位 4 ビットは、書いても無視する。読むと 0。 **/
	function testVtbIgnoresLowBits() {
		for (value in [0x0123, 0xFFFF, 0x000F, 0x8001]) {
			final rig = new CpuRig();
			rig.setGR(1, value);
			rig.load(CpuRig.ORIGIN, [inst(0x91, 1, 1), inst(0x90, 2, 1)]);
			Assert.isTrue(rig.step());
			Assert.equals(hex(value & 0xFFF0), hex(rig.vtb()), hex(value));
			Assert.isTrue(rig.step());
			Assert.equals(hex(value & 0xFFF0), hex(rig.gr(2)), hex(value));
		}
	}

	/** `KSP`、`DSP` は 16 ビットすべてを持つ。 **/
	function testKspAndDspKeepAllBits() {
		final rig = new CpuRig();
		rig.setGR(1, 0xFFFF);
		rig.setGR(2, 0x0001);
		rig.load(CpuRig.ORIGIN, [inst(0x91, 1, 2), inst(0x91, 2, 3)]);
		rig.step();
		rig.step();
		Assert.equals(hex(0xFFFF), hex(rig.ksp()));
		Assert.equals(hex(0x0001), hex(rig.dsp()));
	}

	// --- IRET ---

	/** `IRET` は SP + 1〜SP + 3 から PR、FR、SP を取り出す。付随情報（SP + 0）は捨てる。メモリは書かない。 **/
	function testIretRestoresFromFrame() {
		final rig = new CpuRig();
		rig.setSP(0xD000);
		rig.load(0xD000, [0xAAAA, 0x0300, OF | ZF, 0xC000]);
		Assert.isTrue(rig.exec([inst(0xA0, 0, 0)]));
		checkNoMemoryWrite(rig);
		Assert.equals(hex(0x0300), hex(rig.pr()));
		Assert.equals(hex(OF | ZF), hex(rig.fr()));
		Assert.equals(hex(0xC000), hex(rig.sp()));
	}

	/** FR は bit4〜0 だけを取り出す。IF と PL も戻る。 **/
	function testIretMasksReservedBitsOfFr() {
		final rig = new CpuRig();
		rig.setSP(0xD000);
		rig.load(0xD000, [0x0000, 0x0300, 0xFFFF, 0xE000]);
		rig.exec([inst(0xA0, 0, 0)]);
		Assert.equals(hex(0x001F), hex(rig.fr()));

		final rig2 = new CpuRig();
		rig2.setSP(0xD000);
		rig2.load(0xD000, [0x0000, 0x0300, 0xFFE0 | IF, 0xE000]);
		rig2.exec([inst(0xA0, 0, 0)]);
		Assert.equals(hex(IF), hex(rig2.fr()));
	}

	/** トラップフレームを読む番地は 16 ビットで回り込む。GR は変えない。 **/
	function testIretWrapsAddresses() {
		final rig = new CpuRig();
		rig.setSP(0xDFFE);
		rig.load(0xDFFE, [0x0000, 0x0250]);
		// SP + 2 = 0xE000、SP + 3 = 0xE001（ディスプレイの領域は段階 2 では RAM と同じ）
		rig.load(0xE000, [SF, 0x1111]);
		for (i in 0...8) {
			rig.setGR(i, 0x0101 * i);
		}
		final before = rig.grs();
		Assert.isTrue(rig.exec([inst(0xA0, 0, 0)]));
		Assert.equals(hex(0x0250), hex(rig.pr()));
		Assert.equals(hex(SF), hex(rig.fr()));
		Assert.equals(hex(0x1111), hex(rig.sp()));
		Assert.same(before.map(hex), rig.grs().map(hex));
	}

	/** `IRET` の使わないフィールドは無視する。 **/
	function testIretIgnoresFields() {
		final rig = new CpuRig();
		rig.setSP(0xD000);
		rig.load(0xD000, [0x0000, 0x0300, 0x0000, 0xE000]);
		Assert.isTrue(rig.exec([inst(0xA0, 0xF, 0xF)]));
		Assert.equals(hex(0x0300), hex(rig.pr()));
	}

	// --- SVC ---

	/** `SVC` は命令として完了し（PR は次の命令）、そのあとベクタ 4 番へ進入する。付随情報は実効アドレス。 **/
	function testSvcCompletesThenTraps() {
		final rig = trapRig();
		rig.setFR(OF | IF);
		rig.setGR(3, 0x0010);
		rig.load(CpuRig.ORIGIN, [inst(0xF0, 0, 3), 0x0005]); // SVC 5,GR3
		Assert.isTrue(rig.step());
		final result = rig.last;
		if (result == null || result.instruction == null || result.trap == null) {
			Assert.fail("expected both an instruction record and a trap record");
			return;
		}
		// 命令の記録: 進入する前の SP と FR
		final record = result.instruction;
		Assert.equals(hex(CpuRig.ORIGIN), hex(record.PR.toUnsigned()));
		Assert.same([hex(inst(0xF0, 0, 3)), hex(0x0005)], record.iw.map(w -> hex(w.toUnsigned())));
		Assert.equals(hex(0xE000), hex(record.SP.toUnsigned()));
		Assert.equals(hex(OF | IF), hex(record.FR.toWord().toUnsigned()));
		Assert.isNull(record.memWrite);

		// トラップの記録: 積む PR は SVC の次の命令
		final trap = result.trap;
		Assert.equals(4, trap.vector);
		checkFrame(trap, 0xE000, [0xE000, OF | IF, CpuRig.ORIGIN + 2, 0x0015]);
		Assert.equals(hex(HANDLER + 4), hex(rig.pr()));
		Assert.equals(hex(0xDFFC), hex(rig.sp()));
		Assert.equals(hex(OF), hex(rig.fr()));
		Assert.equals(hex(0x0010), hex(rig.gr(3)));
	}

	/** 実効アドレスは 16 ビットで回り込む。r のフィールドは使わない。 **/
	function testSvcInfoWrapsAndIgnoresR() {
		final rig = trapRig();
		rig.setGR(7, 0x0003);
		rig.load(CpuRig.ORIGIN, [inst(0xF0, 0xF, 7), 0xFFFF]);
		Assert.isTrue(rig.step());
		final trap = rig.last?.trap;
		if (trap == null) {
			Assert.fail("expected a trap");
			return;
		}
		Assert.equals(hex(0x0002), hex(trap.frame[3].value.toUnsigned()));
	}

	/** ユーザーモードでも `SVC` を実行できる。SP は `KSP` に切り替わり、積む FR は PL = 1 のまま。 **/
	function testSvcFromUserModeSwitchesToKsp() {
		final rig = trapRig();
		rig.setKSP(0xD000);
		rig.setFR(PL | IF | ZF);
		rig.setSP(0xC800);
		rig.setPR(0x0102);
		rig.load(0x0102, [inst(0xF0, 0, 0), 0x0001]); // SVC 1
		Assert.isTrue(rig.step());
		final trap = rig.last?.trap;
		if (trap == null) {
			Assert.fail("expected a trap");
			return;
		}
		checkFrame(trap, 0xD000, [0xC800, PL | IF | ZF, 0x0104, 0x0001]);
		Assert.equals(hex(0xCFFC), hex(rig.sp()));
		Assert.equals(hex(ZF), hex(rig.fr()));
		Assert.equals(hex(HANDLER + 4), hex(rig.pr()));
	}

	/** 特権モードからの `SVC` は SP を切り替えない（`KSP` が設定されていても）。 **/
	function testSvcFromPrivilegedModeKeepsSp() {
		final rig = trapRig();
		rig.setKSP(0xD000);
		rig.setSP(0xB000);
		rig.load(CpuRig.ORIGIN, [inst(0xF0, 0, 0), 0x0000]);
		rig.step();
		Assert.equals(hex(0xAFFC), hex(rig.sp()));
	}

	// --- 特権違反（CPU 仕様 3.2 節） ---

	/** ユーザーモードで OP[7:4] が 9〜E なら、ほかのフィールドを見ずに特権違反（ベクタ 1 番）。付随情報は第 1 ワード。 **/
	function testPrivilegedRangeInUserModeIsPrivilegeViolation() {
		final firsts = [
			inst(0x90, 1, 0), // LDC GR1,SP（追加命令としてデコードできる）
			inst(0x91, 1, 1), // STC GR1,VTB
			inst(0xA0, 0, 0), // IRET
			inst(0xA1, 0, 0), // EI
			inst(0xA2, 0, 0), // DI
			inst(0xA3, 0, 0), // HLT
			inst(0xA4, 0, 0), // 表にない（段階 3 でもデコードできない）
			inst(0x90, 8, 4), // GR と制御レジスタの番号がどちらも不正
			inst(0x92, 0, 0), // 表にない
			inst(0xBF, 0xF, 0xF),
			inst(0xEF, 0, 0),
		];
		for (first in firsts) {
			final rig = trapRig();
			rig.setKSP(0xD000);
			rig.setFR(PL | IF | SF);
			rig.setSP(0xC000);
			rig.load(CpuRig.ORIGIN, [first]);
			rig.expectFault(1, first, hex(first));
			Assert.equals(hex(HANDLER + 1), hex(rig.pr()), hex(first));
			Assert.equals(hex(0xCFFC), hex(rig.sp()), hex(first));
			Assert.equals(hex(0x0000), hex(rig.vtb() & 0x000F), hex(first));
		}
	}

	/** ユーザーモードでも、範囲の外の不正命令は不正命令（ベクタ 0 番）。 **/
	function testIllegalOutsidePrivilegedRangeInUserMode() {
		for (first in [
			inst(0x01, 0, 0),
			inst(0xF1, 0, 0),
			inst(0x10, 8, 0),
			inst(0x8F, 0, 0),
			inst(0xF0, 0, 8)
		]) {
			final rig = trapRig();
			rig.setKSP(0xD000);
			rig.setFR(PL);
			rig.load(CpuRig.ORIGIN, [first, 0x0000]);
			rig.expectFault(0, first, hex(first));
		}
	}

	/** ユーザーモードでも IPA 仕様の命令は実行できる。FR の IF と PL は保つ。 **/
	function testIpaInstructionsRunInUserMode() {
		final rig = new CpuRig();
		rig.setFR(PL | IF);
		rig.load(CpuRig.ORIGIN, [inst(0x12, 1, 0), 0x8000, inst(0x14, 2, 1)]);
		Assert.isTrue(rig.step());
		Assert.isTrue(rig.step());
		Assert.equals(hex(PL | IF | SF), hex(rig.fr()));
	}

	/** 特権違反は、命令として何も変えない（`STC` で `VTB` を書き換えない、`IRET` で SP を戻さない）。 **/
	function testPrivilegeViolationChangesNothing() {
		final rig = trapRig();
		rig.setKSP(0xD000);
		rig.setFR(PL);
		rig.setGR(1, 0x0F00);
		rig.load(CpuRig.ORIGIN, [inst(0x91, 1, 1)]);
		rig.expectFault(1, inst(0x91, 1, 1));
		Assert.equals(hex(TABLE), hex(rig.vtb()));
	}

	/** 命令を読めない番地では、特権違反より先に不正命令（付随情報は 0）。 **/
	function testFetchFromDeviceAreaInUserMode() {
		final rig = trapRig();
		rig.setKSP(0xD000);
		rig.setFR(PL);
		rig.setPR(0xE000);
		rig.load(0xE000, [inst(0xA0, 0, 0)]);
		rig.expectFault(0, 0);
	}

	// --- 進入（CPU 仕様 2.5 節） ---

	/** ベクタ表は `{VTB[15:4], ベクタ番号}` 番地から読む。 **/
	function testVectorTableAddress() {
		final rig = new CpuRig();
		rig.setVTB(0x0FF0);
		rig.load(0x0FF0, [0x0500]);
		rig.load(0x0FF4, [0x0544]);
		rig.load(CpuRig.ORIGIN, [inst(0x01, 0, 0)]);
		rig.expectFault(0, inst(0x01, 0, 0));
		Assert.equals(hex(0x0500), hex(rig.pr()));

		rig.load(0x0500, [inst(0xF0, 0, 0), 0x0000]);
		rig.step();
		Assert.equals(hex(0x0544), hex(rig.pr()));
	}

	/** リセット直後は `VTB` = 0 なので、イメージの先頭のベクタ表を使う（CPU 仕様 5.7 節）。 **/
	function testResetVectorTableIsAtZero() {
		final rig = new CpuRig();
		rig.load(0x0000, [0x0200]);
		rig.load(CpuRig.ORIGIN, [inst(0x01, 0, 0)]);
		rig.expectFault(0, inst(0x01, 0, 0));
		Assert.equals(hex(0x0200), hex(rig.pr()));
	}

	/** 特権モードのフォールトは SP を切り替えず、今の SP の下に積む。IF と PL は 0 になる。 **/
	function testFaultInPrivilegedModeKeepsSp() {
		final rig = trapRig();
		rig.setSP(0xA000);
		rig.setKSP(0xD000);
		rig.setFR(IF | OF | SF | ZF);
		rig.load(CpuRig.ORIGIN, [inst(0x01, 0, 0)]);
		rig.expectFault(0, inst(0x01, 0, 0));
		Assert.equals(hex(0x9FFC), hex(rig.sp()));
		Assert.equals(hex(OF | SF | ZF), hex(rig.fr()));
	}

	/** 積む SP は 16 ビットで回り込む。0 から積むと 0xFFFF〜0xFFFC（予約の番地なので書き込みは捨てられる）。 **/
	function testFrameWrapsBelowZero() {
		final rig = trapRig();
		rig.setFR(PL);
		rig.setKSP(0x0000);
		rig.load(CpuRig.ORIGIN, [inst(0x01, 0, 0)]);
		rig.expectFault(0, inst(0x01, 0, 0));
		Assert.equals(hex(0xFFFC), hex(rig.sp()));
		Assert.isFalse(rig.power.isOff);
	}

	/**
		トラップフレームを電源の番地に積むと電源オフになるが、進入は最後まで続ける（CPU 仕様 2.5 節）。
		`KSP` = 0xFF03 なら、0xFF02 に SP、0xFF01 に FR、0xFF00 に PR、0xFEFF に付随情報を積む。
	**/
	function testFrameIntoPowerTurnsOffButEntryCompletes() {
		final rig = trapRig();
		rig.setKSP(0xFF03);
		rig.setFR(PL | IF | OF);
		rig.setSP(0xC000);
		rig.load(CpuRig.ORIGIN, [inst(0x01, 0, 0)]);
		Assert.isFalse(rig.step());
		Assert.isTrue(rig.power.isOff);
		Assert.equals(PL | IF | OF, rig.power.exitCode);
		final trap = rig.last?.trap;
		if (trap == null) {
			Assert.fail("expected a trap");
			return;
		}
		checkFrame(trap, 0xFF03, [0xC000, PL | IF | OF, CpuRig.ORIGIN, inst(0x01, 0, 0)]);
		Assert.equals(hex(0xFEFF), hex(rig.sp()));
		Assert.equals(hex(OF), hex(rig.fr()));
		Assert.equals(hex(HANDLER), hex(rig.pr()));
	}

	/** トラップの記録の PR、SP、FR は、進入した後の値。 **/
	function testTrapRecordHasStateAfterEntry() {
		final rig = trapRig();
		rig.load(CpuRig.ORIGIN, [inst(0x01, 0, 0)]);
		rig.step();
		final trap = rig.last?.trap;
		if (trap == null) {
			Assert.fail("expected a trap");
			return;
		}
		Assert.equals(hex(HANDLER), hex(trap.PR.toUnsigned()));
		Assert.equals(hex(0xDFFC), hex(trap.SP.toUnsigned()));
		Assert.equals(hex(0x0000), hex(trap.FR.toWord().toUnsigned()));
	}

	// --- 往復 ---

	/**
		特権モードでトラップフレームを組み立てて `IRET` でユーザーモードへ入り、`SVC` で戻り、`IRET` でまた戻る（CPU 仕様 2.6 節、3.1 節）。
	**/
	function testRoundTripThroughUserMode() {
		final rig = trapRig();
		rig.setGR(1, 0xD000);
		rig.load(0xC000, [0x0000, 0x0300, PL | IF, 0xC800]); // 付随情報、PR、FR、SP
		rig.setGR(2, 0xC000);
		rig.load(CpuRig.ORIGIN, [
			inst(0x91, 1, 2), // STC  GR1,KSP
			inst(0x91, 2, 0), // STC  GR2,SP
			inst(0xA0, 0, 0), // IRET
		]);
		for (_ in 0...3) {
			Assert.isTrue(rig.step());
		}
		Assert.equals(hex(0x0300), hex(rig.pr()));
		Assert.equals(hex(PL | IF), hex(rig.fr()));
		Assert.equals(hex(0xC800), hex(rig.sp()));

		// ユーザーモードで SVC 7
		rig.load(0x0300, [inst(0x12, 3, 0), 0x0042, inst(0xF0, 0, 0), 0x0007]);
		Assert.isTrue(rig.step());
		Assert.isTrue(rig.step());
		Assert.equals(hex(HANDLER + 4), hex(rig.pr()));
		Assert.equals(hex(0xCFFC), hex(rig.sp()));
		Assert.equals(hex(0x0000), hex(rig.fr()));
		Assert.equals(hex(0x0007), hex(rig.mem(0xCFFC)));
		Assert.equals(hex(0x0304), hex(rig.mem(0xCFFD)));

		// ハンドラが IRET すると、SVC の次の命令からユーザーモードで続く
		rig.load(HANDLER + 4, [inst(0xA0, 0, 0)]);
		Assert.isTrue(rig.step());
		Assert.equals(hex(0x0304), hex(rig.pr()));
		Assert.equals(hex(PL | IF), hex(rig.fr()));
		Assert.equals(hex(0xC800), hex(rig.sp()));
		Assert.equals(hex(0x0042), hex(rig.gr(3)));
	}

	/** フォールトのハンドラが `IRET` すると、同じ命令をやり直す（CPU 仕様 2.4 節）。 **/
	function testIretAfterFaultRetriesInstruction() {
		final rig = trapRig();
		rig.load(CpuRig.ORIGIN, [inst(0x01, 0, 0)]);
		rig.expectFault(0, inst(0x01, 0, 0));
		rig.load(HANDLER, [inst(0xA0, 0, 0)]);
		Assert.isTrue(rig.step());
		Assert.equals(hex(CpuRig.ORIGIN), hex(rig.pr()));
		Assert.equals(hex(0xE000), hex(rig.sp()));
	}

	// --- 道具 ---

	/** `VTB` = TABLE、ベクタ v のハンドラを HANDLER + v にした組み立て。 **/
	static function trapRig():CpuRig {
		final rig = new CpuRig();
		rig.setVTB(TABLE);
		rig.load(TABLE, [for (v in 0...16) HANDLER + v]);
		return rig;
	}

	/** 積んだ 4 ワード。`base` の 1 つ下から、`values` の順に下へ積んでいること。 **/
	static function checkFrame(trap:comet2x.core.StepResult.TrapRecord, base:Int, values:Array<Int>, ?pos:haxe.PosInfos) {
		Assert.same([for (i in 0...4) '${hex((base - 1 - i) & 0xFFFF)}:${hex(values[i])}'],
			[for (w in trap.frame) '${hex(w.adr.toUnsigned())}:${hex(w.value.toUnsigned())}'], "frame", pos);
	}

	static function checkNoMemoryWrite(rig:CpuRig, ?pos:haxe.PosInfos) {
		final record = rig.last?.instruction;
		if (record == null) {
			Assert.fail("expected an instruction record", pos);
			return;
		}
		Assert.isNull(record.memWrite, "MW", pos);
		Assert.isNull(rig.last?.trap, "trap", pos);
	}
}
