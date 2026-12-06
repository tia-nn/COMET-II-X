import CpuRig.hex;
import CpuRig.inst;
import comet2x.core.StepResult;
import haxe.PosInfos;
import utest.Assert;
import utest.Test;

/**
	`comet2x.core.Cpu` の命令の実行のテスト。1 命令ずつ動かし、実行後の状態を確かめる。

	期待値の基準:
	- 命令の動作と FR: 全体の仕様 2.1.2 節の命令表（○、○*1、○*2、−）。FR のビット配置と、IF・PL を保つことは CPU 仕様 2.2 節。
	- 実効アドレスと番地の計算は 16 ビットで回り込む（CPU 仕様 1.2 節）。`x` = 0 は指標なし。
	- シフト: CPU 仕様 6.4 節（`Word` のシフトそのものは WordTest で網羅する。ここでは命令とのつなぎを見る）。
	- メモリマップと装置: CPU 仕様 5.2 節、5.6 節。リセット時の状態: CPU 仕様 5.7 節。
	- 不正命令: CPU 仕様 6.2 節。段階 2 からはベクタ 0 番のフォールト（CPU 仕様 2.4 節）。命令としては状態を何も変えず、トラップへ進入する。
	  付随情報は命令の第 1 ワード。第 1 ワードの番地が装置の領域なら 0。
	- `step()` の結果の形: docs/design/detail/simulator.md 2.5 節。
	段階 2 で足した命令（`LDC`、`STC`、`IRET`、`SVC`）、特権、トラップへの進入は TrapTest で確かめる。
**/
class CpuTest extends Test {
	static inline final OF = 0x04;
	static inline final SF = 0x02;
	static inline final ZF = 0x01;

	/** FR の IF と PL。IPA 仕様の命令はこれを保つ（CPU 仕様 2.2 節）。 **/
	static inline final IF_PL = 0x18;

	/** 演算の相手を置く番地。 **/
	static inline final DATA = 0x0300;

	/** 加減算と論理演算: [OP（r,adr,x の形）, (r), 相手, 結果, FR の OF・SF・ZF] **/
	static final ALU_CASES:Array<Array<Int>> = [
		// ADDA
		[0x20, 0x0001, 0x0002, 0x0003, 0],
		[0x20, 0x7FFF, 0x0001, 0x8000, OF | SF],
		[0x20, 0x8000, 0xFFFF, 0x7FFF, OF],
		[0x20, 0xFFFF, 0x0001, 0x0000, ZF],
		[0x20, 0xFFFF, 0xFFFF, 0xFFFE, SF],
		[0x20, 0x7FFE, 0x0001, 0x7FFF, 0],
		[0x20, 0x8001, 0xFFFF, 0x8000, SF],
		// SUBA（r − 相手 の順）
		[0x21, 0x0005, 0x0003, 0x0002, 0],
		[0x21, 0x0000, 0x0001, 0xFFFF, SF],
		[0x21, 0x8000, 0x0001, 0x7FFF, OF],
		[0x21, 0x7FFF, 0xFFFF, 0x8000, OF | SF],
		[0x21, 0x0003, 0x0003, 0x0000, ZF],
		[0x21, 0x8001, 0x0001, 0x8000, SF],
		[0x21, 0x7FFE, 0xFFFF, 0x7FFF, 0],
		// ADDL
		[0x22, 0x7FFF, 0x0001, 0x8000, SF],
		[0x22, 0xFFFF, 0x0001, 0x0000, OF | ZF],
		[0x22, 0xFFFF, 0xFFFF, 0xFFFE, OF | SF],
		[0x22, 0xFFFE, 0x0001, 0xFFFF, SF],
		// SUBL
		[0x23, 0x0000, 0x0001, 0xFFFF, OF | SF],
		[0x23, 0x8000, 0x7FFF, 0x0001, 0],
		[0x23, 0x0003, 0x0003, 0x0000, ZF],
		[0x23, 0x0000, 0x0000, 0x0000, ZF],
		[0x23, 0x7FFF, 0x8000, 0xFFFF, OF | SF],
		// AND、OR、XOR（OF は 0）
		[0x30, 0xF0F0, 0xFF00, 0xF000, SF],
		[0x30, 0x0F0F, 0xF0F0, 0x0000, ZF],
		[0x31, 0x0F00, 0x00F0, 0x0FF0, 0],
		[0x31, 0x0000, 0x0000, 0x0000, ZF],
		[0x31, 0x8000, 0x0001, 0x8001, SF],
		[0x32, 0xFFFF, 0x0F0F, 0xF0F0, SF],
		[0x32, 0x1234, 0x1234, 0x0000, ZF],
	];

	/** 比較: [(r), 相手, CPA の FR, CPL の FR] **/
	static final COMPARE_CASES:Array<Array<Int>> = [
		[0xFFFF, 0x0001, SF, 0],
		[0x0001, 0xFFFF, 0, SF],
		[0x8000, 0x7FFF, SF, 0],
		[0x7FFF, 0x8000, 0, SF],
		[0x0005, 0x0005, ZF, ZF],
		[0x0000, 0x0000, ZF, ZF],
		[0x0002, 0x0003, SF, SF],
	];

	/** シフト: [OP, (r), シフト数, 結果, FR の OF・SF・ZF] **/
	static final SHIFT_CASES:Array<Array<Int>> = [
		// SLA: bit15 を保つ。押し出されるのは bit14
		[0x50, 0x8001, 1, 0x8002, SF],
		[0x50, 0x4001, 1, 0x0002, OF],
		[0x50, 0xFFFF, 15, 0x8000, OF | SF],
		[0x50, 0x7FFF, 16, 0x0000, ZF],
		// SRA: bit15 を保ち、空いたところに bit15 を入れる。押し出されるのは bit0
		[0x51, 0x8000, 15, 0xFFFF, SF],
		[0x51, 0x0001, 1, 0x0000, OF | ZF],
		[0x51, 0x8000, 17, 0xFFFF, OF | SF],
		[0x51, 0x4000, 0xFFFF, 0x0000, ZF],
		// SLL
		[0x52, 0x0001, 4, 0x0010, 0],
		[0x52, 0x0001, 16, 0x0000, OF | ZF],
		[0x52, 0x0001, 17, 0x0000, ZF],
		[0x52, 0x8000, 0, 0x8000, SF],
		// SRL
		[0x53, 0x0002, 1, 0x0001, 0],
		[0x53, 0x8000, 16, 0x0000, OF | ZF],
		[0x53, 0xFFFF, 0xFFFF, 0x0000, ZF],
		[0x53, 0x0000, 0, 0x0000, ZF],
	];

	// --- リセット ---

	function testInitialStateIsResetState() {
		checkResetState(new CpuRig());
	}

	function testResetRestoresResetState() {
		final rig = new CpuRig();
		rig.setPR(0x1234);
		rig.setSP(0x0100);
		rig.setFR(0x1F);
		rig.setVTB(0x1230);
		rig.setKSP(0xD000);
		rig.setDSP(0xC000);
		for (i in 0...8) {
			rig.setGR(i, 0x1111 * (i + 1));
		}
		rig.cpu.reset();
		checkResetState(rig);
	}

	// --- NOP、ロード、ストア ---

	/** `NOP` は PR を進めるだけ。使わない欄は無視する。 **/
	function testNopAdvancesPrOnly() {
		final rig = new CpuRig();
		rig.setFR(0x1F);
		rig.setGR(3, 0x5555);
		final before = rig.registers();
		Assert.isTrue(rig.exec([inst(0x00, 0xF, 0xF)]));
		before[0] = CpuRig.ORIGIN + 1;
		Assert.same(before, rig.registers());
	}

	/** `LD r,adr,x`: SF・ZF を値で決め、OF を 0 にする。IF・PL は保つ。 **/
	function testLdMemory() {
		final rig = new CpuRig();
		rig.setFR(IF_PL | OF | ZF);
		rig.load(DATA, [0x8000, 0x0000]);
		Assert.isTrue(rig.exec([inst(0x10, 1, 0), DATA]));
		Assert.equals(hex(0x8000), hex(rig.gr(1)));
		Assert.equals(hex(IF_PL | SF), hex(rig.fr()));
		Assert.equals(hex(CpuRig.ORIGIN + 2), hex(rig.pr()));

		rig.setGR(3, 1);
		Assert.isTrue(rig.exec([inst(0x10, 2, 3), DATA]));
		Assert.equals(hex(0x0000), hex(rig.gr(2)));
		Assert.equals(hex(IF_PL | ZF), hex(rig.fr()));
	}

	/** `LD r1,r2`: 1 ワード長。FR は `LD r,adr,x` と同じ。 **/
	function testLdRegister() {
		final rig = new CpuRig();
		rig.setFR(IF_PL | OF | SF);
		rig.setGR(2, 0x7FFF);
		Assert.isTrue(rig.exec([inst(0x14, 1, 2)]));
		Assert.equals(hex(0x7FFF), hex(rig.gr(1)));
		Assert.equals(hex(0x7FFF), hex(rig.gr(2)));
		Assert.equals(hex(IF_PL), hex(rig.fr()));
		Assert.equals(hex(CpuRig.ORIGIN + 1), hex(rig.pr()));
	}

	/** `ST`: (EA) ← (r)。FR と GR は変えない。 **/
	function testSt() {
		final rig = new CpuRig();
		rig.setFR(0x1F);
		rig.setGR(1, 0xABCD);
		rig.setGR(2, 0x0010);
		Assert.isTrue(rig.exec([inst(0x11, 1, 2), DATA]));
		Assert.equals(hex(0xABCD), hex(rig.mem(DATA + 0x10)));
		Assert.equals(hex(0x1F), hex(rig.fr()));
		Assert.equals(hex(0xABCD), hex(rig.gr(1)));
		Assert.equals(hex(CpuRig.ORIGIN + 2), hex(rig.pr()));
	}

	/** `LAD`: r ← EA（番地の内容ではない）。FR は変えない。 **/
	function testLadLoadsEffectiveAddress() {
		final rig = new CpuRig();
		rig.setFR(0x1F);
		rig.load(DATA, [0x9999]);
		Assert.isTrue(rig.exec([inst(0x12, 1, 0), DATA]));
		Assert.equals(hex(DATA), hex(rig.gr(1)));
		Assert.equals(hex(0x1F), hex(rig.fr()));
	}

	/** 実効アドレスは adr + (x) を 16 ビットで回り込ませたもの。 **/
	function testEffectiveAddressWraps() {
		final rig = new CpuRig();
		rig.setGR(2, 0x0002);
		Assert.isTrue(rig.exec([inst(0x12, 1, 2), 0xFFFF]));
		Assert.equals(hex(0x0001), hex(rig.gr(1)));
	}

	/** x = 0 は指標なし。GR0 の値は足さない。 **/
	function testIndexZeroMeansNoIndex() {
		final rig = new CpuRig();
		rig.setGR(0, 0x0005);
		Assert.isTrue(rig.exec([inst(0x12, 1, 0), DATA]));
		Assert.equals(hex(DATA), hex(rig.gr(1)));
	}

	/**
		r と x に同じ GR を使ってよい。実効アドレスは実行前の値で求める。
		`LAD GR1,1,GR1` は GR1 を 1 増やす（CASL II でよく使う書き方）。
	**/
	function testSameRegisterAsRAndIndex() {
		final rig = new CpuRig();
		rig.setGR(1, 0x0010);
		Assert.isTrue(rig.exec([inst(0x12, 1, 1), 0x0001]));
		Assert.equals(hex(0x0011), hex(rig.gr(1)));

		rig.setGR(1, 0xFFFF);
		Assert.isTrue(rig.exec([inst(0x12, 1, 1), 0x0001]));
		Assert.equals(hex(0x0000), hex(rig.gr(1)));

		// LD GR1,DATA,GR1（GR1 = 2）は DATA + 2 の内容を読む
		rig.load(DATA + 2, [0x7777]);
		rig.setGR(1, 0x0002);
		Assert.isTrue(rig.exec([inst(0x10, 1, 1), DATA]));
		Assert.equals(hex(0x7777), hex(rig.gr(1)));

		// ADDA GR1,DATA,GR1（GR1 = 2）は GR1 + (DATA + 2)
		rig.setGR(1, 0x0002);
		Assert.isTrue(rig.exec([inst(0x20, 1, 1), DATA]));
		Assert.equals(hex(0x7779), hex(rig.gr(1)));

		// SLL GR1,0,GR1（GR1 = 3）は GR1 を 3 ずらす
		rig.setGR(1, 0x0003);
		Assert.isTrue(rig.exec([inst(0x52, 1, 1), 0x0000]));
		Assert.equals(hex(0x0018), hex(rig.gr(1)));
	}

	/** GR0 も r としては普通に使える。 **/
	function testGr0AsOperand() {
		final rig = new CpuRig();
		Assert.isTrue(rig.exec([inst(0x12, 0, 0), 0x1234]));
		Assert.equals(hex(0x1234), hex(rig.gr(0)));
	}

	// --- 算術、論理演算 ---

	/**
		加減算と論理演算。`r,adr,x` の形（OP）と `r1,r2` の形（OP + 4）の両方で同じ結果になる。
		前の FR は IF・PL・OF をすべて 1 にしておき、IF・PL が残り、OF・SF・ZF が結果だけで決まることを確かめる。
	**/
	function testAluBothForms() {
		for (c in ALU_CASES) {
			final op = c[0], a = c[1], b = c[2], result = c[3], flags = c[4];
			final label = '${hex(op)} ${hex(a)}, ${hex(b)}';

			// r,adr,x
			final m = new CpuRig();
			m.setFR(IF_PL | OF);
			m.setGR(1, a);
			m.load(DATA, [b]);
			Assert.isTrue(m.exec([inst(op, 1, 0), DATA]), label);
			Assert.equals(hex(result), hex(m.gr(1)), '$label: GR1');
			Assert.equals(hex(IF_PL | flags), hex(m.fr()), '$label: FR');
			Assert.equals(hex(b), hex(m.mem(DATA)), '$label: memory');
			Assert.equals(hex(CpuRig.ORIGIN + 2), hex(m.pr()), '$label: PR');

			// r1,r2
			final r = new CpuRig();
			r.setFR(IF_PL | OF);
			r.setGR(1, a);
			r.setGR(2, b);
			Assert.isTrue(r.exec([inst(op + 4, 1, 2)]), label);
			Assert.equals(hex(result), hex(r.gr(1)), '$label (r1,r2): GR1');
			Assert.equals(hex(b), hex(r.gr(2)), '$label (r1,r2): GR2');
			Assert.equals(hex(IF_PL | flags), hex(r.fr()), '$label (r1,r2): FR');
			Assert.equals(hex(CpuRig.ORIGIN + 1), hex(r.pr()), '$label (r1,r2): PR');
		}
	}

	/** r1 と r2 が同じ GR でもよい。 **/
	function testAluSameRegister() {
		final rig = new CpuRig();
		rig.setGR(1, 0x4000);
		Assert.isTrue(rig.exec([inst(0x24, 1, 1)]));
		Assert.equals(hex(0x8000), hex(rig.gr(1)));
		Assert.equals(hex(OF | SF), hex(rig.fr()));
	}

	/** 演算の相手は (EA)。指標を足した番地から読む。 **/
	function testAluMemoryOperandWithIndex() {
		final rig = new CpuRig();
		rig.setGR(1, 0x0010);
		rig.setGR(7, 0x0002);
		rig.load(DATA + 2, [0x0005]);
		Assert.isTrue(rig.exec([inst(0x20, 1, 7), DATA]));
		Assert.equals(hex(0x0015), hex(rig.gr(1)));
	}

	// --- 比較 ---

	/** `CPA` は符号付き、`CPL` は符号なし。GR は変えず、OF は 0。SF は 左 < 右、ZF は 左 = 右。 **/
	function testCompareBothForms() {
		for (c in COMPARE_CASES) {
			final a = c[0], b = c[1];
			for (k in [{op: 0x40, flags: c[2]}, {op: 0x41, flags: c[3]}]) {
				final label = '${hex(k.op)} ${hex(a)}, ${hex(b)}';

				final m = new CpuRig();
				m.setFR(IF_PL | OF);
				m.setGR(1, a);
				m.load(DATA, [b]);
				Assert.isTrue(m.exec([inst(k.op, 1, 0), DATA]), label);
				Assert.equals(hex(a), hex(m.gr(1)), '$label: GR1');
				Assert.equals(hex(IF_PL | k.flags), hex(m.fr()), '$label: FR');
				Assert.equals(hex(CpuRig.ORIGIN + 2), hex(m.pr()), '$label: PR');

				final r = new CpuRig();
				r.setFR(IF_PL | OF);
				r.setGR(1, a);
				r.setGR(2, b);
				Assert.isTrue(r.exec([inst(k.op + 4, 1, 2)]), label);
				Assert.equals(hex(a), hex(r.gr(1)), '$label (r1,r2): GR1');
				Assert.equals(hex(b), hex(r.gr(2)), '$label (r1,r2): GR2');
				Assert.equals(hex(IF_PL | k.flags), hex(r.fr()), '$label (r1,r2): FR');
				Assert.equals(hex(CpuRig.ORIGIN + 1), hex(r.pr()), '$label (r1,r2): PR');
			}
		}
	}

	// --- シフト ---

	/** シフト数は EA の値。結果と OF は CPU 仕様 6.4 節、SF と ZF は結果で決まる。 **/
	function testShifts() {
		for (c in SHIFT_CASES) {
			final op = c[0], x = c[1], n = c[2], result = c[3], flags = c[4];
			final label = '${hex(op)} ${hex(x)} by $n';
			final rig = new CpuRig();
			rig.setFR(IF_PL | OF);
			rig.setGR(1, x);
			Assert.isTrue(rig.exec([inst(op, 1, 0), n]), label);
			Assert.equals(hex(result), hex(rig.gr(1)), '$label: GR1');
			Assert.equals(hex(IF_PL | flags), hex(rig.fr()), '$label: FR');
			Assert.equals(hex(CpuRig.ORIGIN + 2), hex(rig.pr()), '$label: PR');
		}
	}

	/** シフト数は EA そのもので、その番地の内容ではない。指標を足して 16 ビットで回り込んだ値を使う。 **/
	function testShiftCountIsEffectiveAddress() {
		final rig = new CpuRig();
		rig.load(0x0004, [0x0001]);
		rig.setGR(1, 0x0001);
		Assert.isTrue(rig.exec([inst(0x52, 1, 0), 0x0004]));
		Assert.equals(hex(0x0010), hex(rig.gr(1)));

		// adr = 0xFFFF、GR2 = 2 → n = 1
		rig.setGR(1, 0x0001);
		rig.setGR(2, 0x0002);
		Assert.isTrue(rig.exec([inst(0x52, 1, 2), 0xFFFF]));
		Assert.equals(hex(0x0002), hex(rig.gr(1)));
	}

	// --- 分岐 ---

	/** 6 つの分岐を、OF・SF・ZF の 8 通りの組で確かめる。分岐しなければ次の命令へ進む。FR は変えない。 **/
	function testBranchConditions() {
		final target = 0x0400;
		final branches:Array<{op:Int, taken:(of:Bool, sf:Bool, zf:Bool) -> Bool}> = [
			{op: 0x61, taken: (of, sf, zf) -> sf}, // JMI
			{op: 0x62, taken: (of, sf, zf) -> !zf}, // JNZ
			{op: 0x63, taken: (of, sf, zf) -> zf}, // JZE
			{op: 0x64, taken: (of, sf, zf) -> true}, // JUMP
			{op: 0x65, taken: (of, sf, zf) -> !sf && !zf}, // JPL
			{op: 0x66, taken: (of, sf, zf) -> of}, // JOV
		];
		for (b in branches) {
			for (flags in 0...8) {
				final fr = IF_PL | flags;
				final label = '${hex(b.op)} FR=${hex(fr)}';
				final rig = new CpuRig();
				rig.setFR(fr);
				Assert.isTrue(rig.exec([inst(b.op, 0, 0), target]), label);
				final expected = b.taken(flags & OF != 0, flags & SF != 0, flags & ZF != 0) ? target : CpuRig.ORIGIN + 2;
				Assert.equals(hex(expected), hex(rig.pr()), '$label: PR');
				Assert.equals(hex(fr), hex(rig.fr()), '$label: FR');
			}
		}
	}

	/** 分岐先は EA（指標を足し、16 ビットで回り込む）。 **/
	function testBranchTargetUsesIndex() {
		final rig = new CpuRig();
		rig.setGR(1, 0x0300);
		Assert.isTrue(rig.exec([inst(0x64, 0, 1), 0x0100]));
		Assert.equals(hex(0x0400), hex(rig.pr()));

		rig.setGR(1, 0x0020);
		Assert.isTrue(rig.exec([inst(0x64, 0, 1), 0xFFF0]));
		Assert.equals(hex(0x0010), hex(rig.pr()));
	}

	// --- スタック、コール ---

	/** `PUSH`: SP ← SP − 1、(SP) ← EA（番地の内容ではない）。リセット直後なら 0xDFFF に積む。 **/
	function testPush() {
		final rig = new CpuRig();
		rig.setFR(0x1F);
		rig.setGR(1, 0x0001);
		rig.load(0x1235, [0x9999]);
		Assert.isTrue(rig.exec([inst(0x70, 0, 1), 0x1234]));
		Assert.equals(hex(0xDFFF), hex(rig.sp()));
		Assert.equals(hex(0x1235), hex(rig.mem(0xDFFF)));
		Assert.equals(hex(0x1F), hex(rig.fr()));
		Assert.equals(hex(CpuRig.ORIGIN + 2), hex(rig.pr()));
	}

	/** SP = 0 で積むと、SP は 0xFFFF に回り込む。そこは予約の番地なので、書き込みは捨てられる（CPU 仕様 5.7 節）。 **/
	function testPushWrapsSp() {
		final rig = new CpuRig();
		rig.setSP(0x0000);
		Assert.isTrue(rig.exec([inst(0x70, 0, 0), 0x1234]));
		Assert.equals(hex(0xFFFF), hex(rig.sp()));
		Assert.equals(hex(0x0000), hex(rig.mem(0xFFFF)));
		Assert.isFalse(rig.power.isOff);
	}

	/** `POP`: r ← (SP)、SP ← SP + 1。FR は変えない。 **/
	function testPop() {
		final rig = new CpuRig();
		rig.setFR(0x1F);
		rig.setSP(0xDFFF);
		rig.load(0xDFFF, [0xBEEF]);
		Assert.isTrue(rig.exec([inst(0x71, 3, 0)]));
		Assert.equals(hex(0xBEEF), hex(rig.gr(3)));
		Assert.equals(hex(0xE000), hex(rig.sp()));
		Assert.equals(hex(0x1F), hex(rig.fr()));
		Assert.equals(hex(CpuRig.ORIGIN + 1), hex(rig.pr()));
	}

	/** SP = 0xFFFF から取り出すと、予約の番地なので 0 が読め、SP は 0 に回り込む。 **/
	function testPopWrapsSp() {
		final rig = new CpuRig();
		rig.setSP(0xFFFF);
		rig.setGR(1, 0x5555);
		Assert.isTrue(rig.exec([inst(0x71, 1, 0)]));
		Assert.equals(hex(0x0000), hex(rig.gr(1)));
		Assert.equals(hex(0x0000), hex(rig.sp()));
	}

	/** `CALL`: 次の命令の番地（PR + 2）を積み、EA へ飛ぶ。`RET` で戻る。どちらも FR は変えない。 **/
	function testCallAndRet() {
		final rig = new CpuRig();
		rig.setFR(0x1F);
		rig.setGR(1, 0x0100);
		Assert.isTrue(rig.exec([inst(0x80, 0, 1), 0x0300]));
		Assert.equals(hex(0x0400), hex(rig.pr()));
		Assert.equals(hex(0xDFFF), hex(rig.sp()));
		Assert.equals(hex(CpuRig.ORIGIN + 2), hex(rig.mem(0xDFFF)));
		Assert.equals(hex(0x1F), hex(rig.fr()));

		Assert.isTrue(rig.exec([inst(0x81, 0, 0)]));
		Assert.equals(hex(CpuRig.ORIGIN + 2), hex(rig.pr()));
		Assert.equals(hex(0xE000), hex(rig.sp()));
		Assert.equals(hex(0x1F), hex(rig.fr()));
	}

	/**
		SP = 0 で `CALL` すると、戻り番地は 0xFFFF（予約の番地）に積まれて捨てられる。
		続く `RET` は 0xFFFF から 0 を読んで 0 番地へ戻り、SP は 0 に回り込む。
	**/
	function testCallAndRetWrapSp() {
		final rig = new CpuRig();
		rig.setSP(0x0000);
		Assert.isTrue(rig.exec([inst(0x80, 0, 0), 0x0400]));
		Assert.equals(hex(0xFFFF), hex(rig.sp()));
		Assert.equals(hex(0x0400), hex(rig.pr()));
		Assert.equals(hex(0x0000), hex(rig.mem(0xFFFF)));
		Assert.isTrue(rig.exec([inst(0x81, 0, 0)]));
		Assert.equals(hex(0x0000), hex(rig.pr()));
		Assert.equals(hex(0x0000), hex(rig.sp()));
	}

	/** `RET` の使わない欄は無視する。 **/
	function testRetIgnoresFields() {
		final rig = new CpuRig();
		rig.setSP(0xDFFF);
		rig.load(0xDFFF, [0x0123]);
		Assert.isTrue(rig.exec([inst(0x81, 0xF, 0xF)]));
		Assert.equals(hex(0x0123), hex(rig.pr()));
	}

	// --- メモリマップと装置（CPU 仕様 5.2 節、5.6 節） ---

	/** 電源（0xFF01）に書くと電源オフ。終了コードは書いた値の下位 8 ビット。 **/
	function testStoreToPowerTurnsOff() {
		final rig = new CpuRig();
		rig.setGR(1, 0x1234);
		Assert.isTrue(rig.exec([inst(0x11, 1, 0), 0xFF01]));
		Assert.isTrue(rig.power.isOff);
		Assert.equals(0x34, rig.power.exitCode);
	}

	/** 指標を足して 0xFF01 になっても同じ。 **/
	function testStoreToPowerThroughIndex() {
		final rig = new CpuRig();
		rig.setGR(2, 0x0002);
		Assert.isTrue(rig.exec([inst(0x11, 0, 2), 0xFEFF]));
		Assert.isTrue(rig.power.isOff);
		Assert.equals(0x00, rig.power.exitCode);
	}

	/** `PUSH` で電源（0xFF01）に積んでも電源オフ。終了コードは積んだ値（実効アドレス）の下位 8 ビット。 **/
	function testPushToPowerTurnsOff() {
		final rig = new CpuRig();
		rig.setSP(0xFF02);
		Assert.isTrue(rig.exec([inst(0x70, 0, 0), 0x0107]));
		Assert.isTrue(rig.power.isOff);
		Assert.equals(0x07, rig.power.exitCode);
		Assert.equals(hex(0xFF01), hex(rig.sp()));
	}

	/** `CALL` で戻り番地を電源に積んでも電源オフ。終了コードは戻り番地の下位 8 ビット。 **/
	function testCallToPowerTurnsOff() {
		final rig = new CpuRig();
		rig.setSP(0xFF02);
		Assert.isTrue(rig.exec([inst(0x80, 0, 0), 0x0400]));
		Assert.isTrue(rig.power.isOff);
		Assert.equals((CpuRig.ORIGIN + 2) & 0xFF, rig.power.exitCode);
	}

	/** 電源を読むと 0。 **/
	function testLoadFromPowerReadsZero() {
		final rig = new CpuRig();
		rig.setGR(1, 0x5555);
		Assert.isTrue(rig.exec([inst(0x10, 1, 0), 0xFF01]));
		Assert.equals(hex(0x0000), hex(rig.gr(1)));
		Assert.equals(hex(ZF), hex(rig.fr()));
		Assert.isFalse(rig.power.isOff);
	}

	/**
		予約の番地（0xF000〜0xFEFF、0xFF02〜0xFFFF）は、読むと 0、書き込みは捨てる。
		0xFF00（タイマー）は段階 3 の装置なので、ここでは確かめない。
	**/
	function testReservedAddresses() {
		for (addr in [0xF000, 0xF123, 0xFEFF, 0xFF02, 0xFFFF]) {
			final rig = new CpuRig();
			rig.setGR(1, 0xABCD);
			Assert.isTrue(rig.exec([inst(0x11, 1, 0), addr]), hex(addr));
			Assert.equals(hex(0x0000), hex(rig.mem(addr)), hex(addr));
			Assert.isTrue(rig.exec([inst(0x10, 2, 0), addr]), hex(addr));
			Assert.equals(hex(0x0000), hex(rig.gr(2)), hex(addr));
			Assert.isFalse(rig.power.isOff, hex(addr));
		}
	}

	/** 段階 1 ではディスプレイの領域（0xE000〜0xEFFF）は、データとして読み書きできるメモリ（16 ビットすべて）。 **/
	function testDisplayAreaIsDataMemory() {
		for (addr in [0xE000, 0xE7FF, 0xEFFF]) {
			final rig = new CpuRig();
			rig.setGR(1, 0xABCD);
			Assert.isTrue(rig.exec([inst(0x11, 1, 0), addr]), hex(addr));
			Assert.isTrue(rig.exec([inst(0x10, 2, 0), addr]), hex(addr));
			Assert.equals(hex(0xABCD), hex(rig.gr(2)), hex(addr));
		}
	}

	// --- 命令の読み出しの番地（CPU 仕様 5.2 節、6.2 節） ---

	/** 0xDFFF の 1 ワード長の命令は実行できる。次の PR は 0xE000 で、そこから先は不正命令（付随情報は 0）。 **/
	function testOneWordInstructionAtLastRamAddress() {
		final rig = new CpuRig();
		rig.setPR(0xDFFF);
		Assert.isTrue(rig.exec([inst(0x00, 0, 0)]));
		Assert.equals(hex(0xE000), hex(rig.pr()));
		rig.expectFault(0, 0);
	}

	/** 0xDFFF の 2 ワード長の命令は、第 2 ワードが装置の領域に入るので不正命令。付随情報は第 1 ワード。 **/
	function testTwoWordInstructionCrossingIntoDeviceArea() {
		final rig = new CpuRig();
		rig.setPR(0xDFFF);
		rig.load(0xDFFF, [inst(0x12, 1, 0), 0x1234]);
		// トラップフレームを 0xDFFF から下に積むと命令を上書きするので、SP をよそへ向ける
		rig.setSP(0xD000);
		rig.expectFault(0, inst(0x12, 1, 0));
	}

	/** 装置の領域（0xE000〜0xFFFF）にある命令は、正しい命令ワードでも不正命令。付随情報は 0。 **/
	function testFetchFromDeviceAreaIsIllegal() {
		for (addr in [0xE000, 0xEFFF, 0xF000, 0xFF01, 0xFFFF]) {
			final rig = new CpuRig();
			rig.setPR(addr);
			// どの番地も読むと 0（NOP）になる。ディスプレイの領域はメモリなので、念のため NOP を書いておく。
			// 装置レジスタの領域には書かない（0xFF01 に書くと電源オフになる）
			if (addr < 0xF000) {
				rig.load(addr, [inst(0x00, 0, 0)]);
			}
			rig.expectFault(0, 0, hex(addr));
		}
	}

	// --- 不正命令（CPU 仕様 6.2 節） ---

	/** 不正命令は実行しない。GR も、命令が書くはずだったメモリも変えず、電源も切らない。ベクタ 0 番へ進入する。 **/
	function testIllegalInstructionsChangeNothing() {
		final programs:Array<{label:String, words:Array<Int>}> = [
			{label: "undefined OP", words: [inst(0x01, 0, 0)]},
			{label: "undefined OP A4", words: [inst(0xA4, 0, 0)]},
			{label: "LDC with cr = 4", words: [inst(0x90, 1, 4)]},
			{label: "STC with r = 8", words: [inst(0x91, 8, 1)]},
			{label: "SVC with x = 8", words: [inst(0xF0, 0, 8), 0x0001]},
			{label: "ST with r = 8 to power", words: [inst(0x11, 8, 0), 0xFF01]},
			{label: "ST with x = 8", words: [inst(0x11, 1, 8), DATA]},
			{label: "PUSH with x = 9", words: [inst(0x70, 0, 9), 0x1234]},
			{label: "ADDA r1,r2 with r2 = 8", words: [inst(0x24, 1, 8)]},
		];
		for (p in programs) {
			final rig = new CpuRig();
			// 特権モード（PL = 0）で、IF と OF・SF・ZF を立てておく
			rig.setFR(0x0F);
			for (i in 0...8) {
				rig.setGR(i, 0x0101 * (i + 1));
			}
			rig.load(rig.pr(), p.words);
			rig.expectFault(0, p.words[0], p.label);
			Assert.equals(hex(0x0000), hex(rig.mem(DATA)), '${p.label}: memory');
			Assert.equals(hex(0x0000), hex(rig.vtb()), '${p.label}: VTB');
		}
	}

	// --- step() の結果（トレースの材料。シミュレータ仕様 2.1 節の IW と MW） ---

	/** 命令ワードは、1 ワード長なら 1 つ、2 ワード長なら 2 つ。 **/
	function testResultHasInstructionWords() {
		final rig = new CpuRig();
		rig.load(CpuRig.ORIGIN, [inst(0x14, 1, 2), inst(0x12, 3, 4), 0xBEEF]);
		checkCompleted(rig.cpu.step(), [inst(0x14, 1, 2)], null);
		checkCompleted(rig.cpu.step(), [inst(0x12, 3, 4), 0xBEEF], null);
	}

	/** その命令が書いたメモリ（番地と値）。装置レジスタへの書き込みも含む。書かなければ null。 **/
	function testResultHasMemoryWrite() {
		final rig = new CpuRig();
		rig.setGR(1, 0xABCD);
		rig.setGR(2, 0x0010);
		rig.load(CpuRig.ORIGIN, [
			inst(0x11, 1, 2), 0x0300, // ST   GR1,#0300,GR2
			inst(0x70, 0, 0),         0x1234, // PUSH #1234
			inst(0x80, 0, 0),       0x0100, // CALL #0100
		]);
		checkCompleted(rig.cpu.step(), null, {adr: 0x0310, value: 0xABCD});
		checkCompleted(rig.cpu.step(), null, {adr: 0xDFFF, value: 0x1234});
		checkCompleted(rig.cpu.step(), null, {adr: 0xDFFE, value: CpuRig.ORIGIN + 6});

		// 予約の番地と電源への書き込みも、命令が書いたものとして入る
		rig.load(0x0100, [inst(0x11, 1, 0), 0xF000, inst(0x11, 1, 0), 0xFF01]);
		checkCompleted(rig.cpu.step(), null, {adr: 0xF000, value: 0xABCD});
		checkCompleted(rig.cpu.step(), null, {adr: 0xFF01, value: 0xABCD});
	}

	/** `POP` と `RET` は読むだけで、書かない。 **/
	function testReadOnlyStackInstructionsWriteNothing() {
		final rig = new CpuRig();
		rig.setSP(0xDFFE);
		rig.load(0xDFFE, [0x0000, 0x0100]);
		rig.load(CpuRig.ORIGIN, [inst(0x71, 1, 0), inst(0x81, 0, 0)]);
		checkCompleted(rig.cpu.step(), null, null);
		checkCompleted(rig.cpu.step(), null, null);
		Assert.equals(hex(0x0100), hex(rig.pr()));
	}

	/** 不正命令は命令の記録を作らず、トラップの記録だけを返す。 **/
	function testResultOfIllegalInstruction() {
		final rig = new CpuRig();
		rig.load(CpuRig.ORIGIN, [inst(0x01, 0, 0)]);
		final result = rig.cpu.step();
		Assert.isNull(result.instruction);
		if (result.trap == null) {
			Assert.fail("expected a trap");
		} else {
			Assert.equals(0, result.trap.vector);
		}
	}

	/** 命令の記録には、その命令の番地と、完了した後の GR、SP、FR が入る。トラップへ進入しない命令は `trap` が null。 **/
	function testResultHasRegistersAfterInstruction() {
		final rig = new CpuRig();
		rig.setFR(0x18);
		rig.load(CpuRig.ORIGIN, [inst(0x12, 3, 0), 0x8000, inst(0x14, 4, 3), inst(0x70, 0, 0), 0x0001]);
		rig.step();
		rig.step();
		final result = rig.cpu.step();
		Assert.isNull(result.trap);
		final record = result.instruction;
		if (record == null) {
			Assert.fail("expected an instruction record");
			return;
		}
		Assert.equals(hex(CpuRig.ORIGIN + 3), hex(record.PR.toUnsigned()));
		Assert.same([0, 0, 0, 0x8000, 0x8000, 0, 0, 0].map(hex), record.GR.map(w -> hex(w.toUnsigned())));
		Assert.equals(hex(0xDFFF), hex(record.SP.toUnsigned()));
		Assert.equals(hex(0x18 | SF), hex(record.FR.toWord().toUnsigned()));
	}

	/** 記録の GR は写し。後の命令で GR が変わっても、前の記録は変わらない。 **/
	function testRecordedGrIsACopy() {
		final rig = new CpuRig();
		rig.load(CpuRig.ORIGIN, [inst(0x12, 1, 0), 0x0001, inst(0x12, 1, 0), 0x0002]);
		final first = rig.cpu.step().instruction;
		rig.cpu.step();
		if (first == null) {
			Assert.fail("expected an instruction record");
			return;
		}
		Assert.equals(hex(0x0001), hex(first.GR[1].toUnsigned()));
	}

	// --- 道具 ---

	static function checkResetState(rig:CpuRig, ?pos:PosInfos) {
		Assert.equals(hex(0x0010), hex(rig.pr()), "PR", pos);
		Assert.equals(hex(0xE000), hex(rig.sp()), "SP", pos);
		Assert.equals(hex(0x0000), hex(rig.fr()), "FR", pos);
		Assert.equals(hex(0x0000), hex(rig.vtb()), "VTB", pos);
		Assert.equals(hex(0x0000), hex(rig.ksp()), "KSP", pos);
		Assert.equals(hex(0x0000), hex(rig.dsp()), "DSP", pos);
		for (i in 0...8) {
			Assert.equals(hex(0x0000), hex(rig.gr(i)), 'GR$i', pos);
		}
	}

	/**
		命令が完了し、トラップへ進入しないこと。
		@param iw 確かめる命令ワード。null なら確かめない
		@param memWrite 書いたメモリ。null なら「書かない」ことを確かめる
	**/
	static function checkCompleted(result:StepResult, iw:Null<Array<Int>>, memWrite:Null<{adr:Int, value:Int}>, ?pos:PosInfos) {
		Assert.isNull(result.trap, "trap", pos);
		final record = result.instruction;
		if (record == null) {
			Assert.fail("expected an instruction record", pos);
			return;
		}
		if (iw != null) {
			Assert.same(iw.map(hex), record.iw.map(w -> hex(w.toUnsigned())), "IW", pos);
		}
		final actualMw = record.memWrite;
		if (memWrite == null) {
			Assert.isNull(actualMw, "MW", pos);
		} else if (actualMw == null) {
			Assert.fail('MW: expected ${hex(memWrite.adr)}:${hex(memWrite.value)}, got null', pos);
		} else {
			Assert.equals('${hex(memWrite.adr)}:${hex(memWrite.value)}', '${hex(actualMw.adr.toUnsigned())}:${hex(actualMw.value.toUnsigned())}', "MW", pos);
		}
	}
}
