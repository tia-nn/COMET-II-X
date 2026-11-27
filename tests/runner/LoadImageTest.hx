import CpuRig.hex;
import comet2x.Machine;
import comet2x.loader.ReadMemH.ImageFormatError;
import utest.Assert;
import utest.Test;

/**
	`Machine.loadImage` のテスト。形式の細かい規則は ReadMemHTest で確かめる。

	期待値の基準:
	- spec.md 5.7 節: イメージは 0x0000 番地から読み込み、書かれていない番地は 0。
	- `Machine.loadImage` のドキュメントコメント: レジスタは変えない。形式の誤りは例外にし、そのときメモリは変えない。
**/
class LoadImageTest extends Test {
	/** docs/user/cpu.md 7 章の例。3 + 4 = 7 を確かめ、終了コード 0 で電源オフする。 **/
	static final EXAMPLE = "// 3 + 4 = 7 を確かめる
@0010
1210 // 0010: LAD  GR1,3
0003
1220 // 0012: LAD  GR2,4
0004
2412 // 0014: ADDA GR1,GR2      ; GR1 = 7
1230 // 0015: LAD  GR3,7
0007
4413 // 0017: CPA  GR1,GR3
6200 // 0018: JNZ  FAIL
001C
1100 // 001A: ST   GR0,#FF01    ; GR0 = 0（リセット時の値）で電源オフ
FF01
1200 // 001C: FAIL LAD GR0,1
0001
1100 // 001E: ST   GR0,#FF01    ; 終了コード 1
FF01
";

	function testExampleProgramRuns() {
		final m = new Machine();
		m.loadImage(EXAMPLE);
		Assert.equals(hex(0x1210), hex(m.peekMemory(0x0010)));
		Assert.equals(hex(0xFF01), hex(m.peekMemory(0x001F)));
		Assert.equals(7, m.run(100));
		Assert.isTrue(m.isHalted());
		Assert.equals(1, m.getHaltReason());
		Assert.equals(0, m.getExitCode());
		Assert.equals(hex(0x0007), hex(m.getGR(1)));
	}

	/** 前に読み込んだイメージの残りは消え、書かれていない番地は 0 になる（ディスプレイの領域も）。 **/
	function testUnwrittenAddressesBecomeZero() {
		final m = new Machine();
		m.loadImage("@0000\nAAAA\n@0100\nBBBB\n@DFFF\nCCCC\n@E000\nDDDD\n@EFFF\nEEEE");
		Assert.equals(hex(0xAAAA), hex(m.peekMemory(0x0000)));
		Assert.equals(hex(0xBBBB), hex(m.peekMemory(0x0100)));
		Assert.equals(hex(0xCCCC), hex(m.peekMemory(0xDFFF)));
		Assert.equals(hex(0xDDDD), hex(m.peekMemory(0xE000)));
		Assert.equals(hex(0xEEEE), hex(m.peekMemory(0xEFFF)));

		m.loadImage("@0100\n1111");
		Assert.equals(hex(0x1111), hex(m.peekMemory(0x0100)));
		for (addr in [0x0000, 0x0101, 0xDFFF, 0xE000, 0xEFFF]) {
			Assert.equals(hex(0x0000), hex(m.peekMemory(addr)), hex(addr));
		}
	}

	/** 同じ番地に 2 度書いたら、後のワードが残る。 **/
	function testLaterWordWins() {
		final m = new Machine();
		m.loadImage("@0010\n0001\n@0010\n0002");
		Assert.equals(hex(0x0002), hex(m.peekMemory(0x0010)));
	}

	/** 読み込みはメモリだけを変える。レジスタも停止の状態も変えない。 **/
	function testLoadKeepsRegistersAndHaltState() {
		final m = new Machine();
		m.loadImage("@0010\n1210\n1234\n1100\nFF01");
		Assert.equals(2, m.run(10));
		Assert.isTrue(m.isHalted());
		final pr = m.getPR();

		m.loadImage("@0010\n0000");
		Assert.equals(hex(pr), hex(m.getPR()));
		Assert.equals(hex(0x1234), hex(m.getGR(1)));
		Assert.isTrue(m.isHalted());
		Assert.equals(1, m.getHaltReason());
	}

	/** 形式の誤りは例外になり、メモリは前のまま。 **/
	function testErrorLeavesMemoryUnchanged() {
		final m = new Machine();
		m.loadImage("@0010\n1234");
		for (text in ["@0010\n5678\n123", "@0020\n1111\n@F000\n0000"]) {
			Assert.raises(() -> m.loadImage(text), ImageFormatError);
			Assert.equals(hex(0x1234), hex(m.peekMemory(0x0010)), text);
			Assert.equals(hex(0x0000), hex(m.peekMemory(0x0020)), text);
		}
	}

	/** 装置レジスタの領域には読み込めない。電源の番地を書こうとしても、電源は切れない。 **/
	function testDeviceAreaIsRejectedWithoutSideEffects() {
		final m = new Machine();
		Assert.raises(() -> m.loadImage("@FF01\n0001"), ImageFormatError);
		Assert.isFalse(m.isHalted());
		Assert.equals(0, m.getHaltReason());
	}
}
