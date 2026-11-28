import comet2x.Machine;
import utest.Assert;
import utest.Test;

/**
	トレース（`Machine.setTraceListener`）と、完了した命令の数（`getInstructionCount`）のテスト。

	期待値の基準:
	- 行の形: シミュレータ仕様 2.1 節。`#<n> PR=<pppp> IW=<iiii>[,<iiii>] GR=<g0>,…,<g7> SP=<ssss> FR=<ff> MW=<aaaa>:<dddd>`。
	  PR は実行前、GR・SP・FR は完了した後の値。数値は通し番号を除いて 16 進数の大文字（ワード 4 桁、FR 2 桁）。
	  `MW` は命令が書いたメモリ（装置レジスタを含む）、書かなければ `MW=-`。
	- 停止: 最後に `#<n>` を付けない `HALT <理由>` の行を出す。段階 2 の停止は `POWEROFF` だけ（シミュレータ仕様 2.2 節）。
	- トラップの行: シミュレータ仕様 2.3 節。`TRAP V=<vv> PR=<pppp> SP=<ssss> FR=<ff> MW=<aaaa>:<dddd>,…`。
	  PR、SP、FR は進入した後の値、MW は積んだ 4 ワードを積んだ順に。フォールトは命令の行を出さずトラップの行だけ、
	  `SVC` は命令の行の後にトラップの行。トラップフレームで電源に書いたら、トラップの行の後に `HALT POWEROFF`。
	- 通し番号は 1 から。完了した命令だけを数え、フォールトした命令は数えない。リセットで 0 に戻る。
**/
class TraceTest extends Test {
	static final PROGRAM = "
@0010
1210 // 0010: LAD  GR1,5
0005
2411 // 0012: ADDA GR1,GR1
1220 // 0013: LAD  GR2,#ABCD
ABCD
1432 // 0015: LD   GR3,GR2      ; SF = 1
1110 // 0016: ST   GR1,#0300
0300
7000 // 0018: PUSH #8000
8000
1100 // 001A: ST   GR0,#FF01
FF01
";

	static final EXPECTED = [
		"#1 PR=0010 IW=1210,0005 GR=0000,0005,0000,0000,0000,0000,0000,0000 SP=E000 FR=00 MW=-",
		"#2 PR=0012 IW=2411 GR=0000,000A,0000,0000,0000,0000,0000,0000 SP=E000 FR=00 MW=-",
		"#3 PR=0013 IW=1220,ABCD GR=0000,000A,ABCD,0000,0000,0000,0000,0000 SP=E000 FR=00 MW=-",
		"#4 PR=0015 IW=1432 GR=0000,000A,ABCD,ABCD,0000,0000,0000,0000 SP=E000 FR=02 MW=-",
		"#5 PR=0016 IW=1110,0300 GR=0000,000A,ABCD,ABCD,0000,0000,0000,0000 SP=E000 FR=02 MW=0300:000A",
		"#6 PR=0018 IW=7000,8000 GR=0000,000A,ABCD,ABCD,0000,0000,0000,0000 SP=DFFF FR=02 MW=DFFF:8000",
		"#7 PR=001A IW=1100,FF01 GR=0000,000A,ABCD,ABCD,0000,0000,0000,0000 SP=DFFF FR=02 MW=FF01:0000",
		"HALT POWEROFF",
	];

	function testTraceLinesUntilPowerOff() {
		final m = new Machine();
		m.loadImage(PROGRAM);
		final lines = record(m);
		Assert.equals(7, m.run(100));
		Assert.same(EXPECTED, lines);
		Assert.equals(7, m.getInstructionCount());
	}

	/** 止まった後に動かしても、行は増えない。 **/
	function testNoLinesAfterHalt() {
		final m = new Machine();
		m.loadImage(PROGRAM);
		final lines = record(m);
		m.run(100);
		Assert.isFalse(m.step());
		m.run(10);
		Assert.equals(EXPECTED.length, lines.length);
		Assert.equals(7, m.getInstructionCount());
	}

	/** 不正命令は命令の行を出さず、数えない。トラップの行だけを出す。 **/
	function testIllegalInstruction() {
		final m = new Machine();
		m.loadImage("@0000\n0040\n@0010\n1210\n0005\n0100\n@0040\n1100\nFF01");
		final lines = record(m);
		m.run(100);
		Assert.same([
			"#1 PR=0010 IW=1210,0005 GR=0000,0005,0000,0000,0000,0000,0000,0000 SP=E000 FR=00 MW=-",
			"TRAP V=00 PR=0040 SP=DFFC FR=00 MW=DFFF:E000,DFFE:0000,DFFD:0012,DFFC:0100",
			"#2 PR=0040 IW=1100,FF01 GR=0000,0005,0000,0000,0000,0000,0000,0000 SP=DFFC FR=00 MW=FF01:0000",
			"HALT POWEROFF",
		], lines);
		Assert.equals(2, m.getInstructionCount());
	}

	/** 装置の領域へ進むと、不正命令のトラップの行（付随情報は 0）。 **/
	function testRunningIntoDeviceArea() {
		final m = new Machine();
		m.loadImage("@0000\n0040\n@0010\n6400\nDFFF\n@0040\n1100\nFF01");
		final lines = record(m);
		m.run(100);
		Assert.same([
			"#1 PR=0010 IW=6400,DFFF GR=0000,0000,0000,0000,0000,0000,0000,0000 SP=E000 FR=00 MW=-",
			"#2 PR=DFFF IW=0000 GR=0000,0000,0000,0000,0000,0000,0000,0000 SP=E000 FR=00 MW=-",
			"TRAP V=00 PR=0040 SP=DFFC FR=00 MW=DFFF:E000,DFFE:0000,DFFD:E000,DFFC:0000",
			"#3 PR=0040 IW=1100,FF01 GR=0000,0000,0000,0000,0000,0000,0000,0000 SP=DFFC FR=00 MW=FF01:0000",
			"HALT POWEROFF",
		], lines);
	}

	/**
		ユーザーモードで `0102` 番地の `SVC 1` を実行し、`KSP` = `D000`、ハンドラが `0040` 番地のとき（シミュレータ仕様 2.3 節の例）。
		`SVC` の命令の行には進入する前の SP と FR、その次にトラップの行。
	**/
	function testSvcFromUserMode() {
		final m = new Machine();
		m.loadImage("
@0004
0040 // ベクタ 4 番
@0010
1210 // 0010: LAD  GR1,#D000
D000
9112 // 0012: STC  GR1,KSP
1220 // 0013: LAD  GR2,#0200
0200
9120 // 0015: STC  GR2,SP
A000 // 0016: IRET              ; 0102 番地からユーザーモード
@0040
1100 // 0040: ST   GR0,#FF01
FF01
@0102
F000 // 0102: SVC  1
0001
@0200
0000 // トラップフレーム: 付随情報、PR、FR、SP
0102
0010
E000
");
		final lines = record(m);
		m.run(100);
		Assert.same([
			"#1 PR=0010 IW=1210,D000 GR=0000,D000,0000,0000,0000,0000,0000,0000 SP=E000 FR=00 MW=-",
			"#2 PR=0012 IW=9112 GR=0000,D000,0000,0000,0000,0000,0000,0000 SP=E000 FR=00 MW=-",
			"#3 PR=0013 IW=1220,0200 GR=0000,D000,0200,0000,0000,0000,0000,0000 SP=E000 FR=00 MW=-",
			"#4 PR=0015 IW=9120 GR=0000,D000,0200,0000,0000,0000,0000,0000 SP=0200 FR=00 MW=-",
			"#5 PR=0016 IW=A000 GR=0000,D000,0200,0000,0000,0000,0000,0000 SP=E000 FR=10 MW=-",
			"#6 PR=0102 IW=F000,0001 GR=0000,D000,0200,0000,0000,0000,0000,0000 SP=E000 FR=10 MW=-",
			"TRAP V=04 PR=0040 SP=CFFC FR=00 MW=CFFF:E000,CFFE:0010,CFFD:0104,CFFC:0001",
			"#7 PR=0040 IW=1100,FF01 GR=0000,D000,0200,0000,0000,0000,0000,0000 SP=CFFC FR=00 MW=FF01:0000",
			"HALT POWEROFF",
		], lines);
		Assert.equals(7, m.getInstructionCount());
	}

	/** ユーザーモードの特権命令は、特権違反のトラップの行（ベクタ 01、付随情報は第 1 ワード）。 **/
	function testPrivilegeViolation() {
		final m = new Machine();
		m.loadImage("@0001\n0040\n@0010\n1210\n0200\n9110\nA000\n@0040\n1100\nFF01\n@0102\n9130\n@0200\n0000\n0102\n0010\nE000");
		final lines = record(m);
		m.run(100);
		Assert.same([
			"TRAP V=01 PR=0040 SP=FFFC FR=00 MW=FFFF:E000,FFFE:0010,FFFD:0102,FFFC:9130",
			"#4 PR=0040 IW=1100,FF01 GR=0000,0200,0000,0000,0000,0000,0000,0000 SP=FFFC FR=00 MW=FF01:0000",
			"HALT POWEROFF",
		], lines.slice(3));
	}

	/** トラップフレームで電源に書いたら、トラップの行（4 ワードの MW を含む）の後に `HALT POWEROFF`。 **/
	function testPowerOffWhilePushingFrame() {
		final m = new Machine();
		m.loadImage("@0010\n1210\nFF03\n9110\n0100");
		final lines = record(m);
		Assert.equals(3, m.run(100));
		Assert.same([
			"#1 PR=0010 IW=1210,FF03 GR=0000,FF03,0000,0000,0000,0000,0000,0000 SP=E000 FR=00 MW=-",
			"#2 PR=0012 IW=9110 GR=0000,FF03,0000,0000,0000,0000,0000,0000 SP=FF03 FR=00 MW=-",
			"TRAP V=00 PR=0000 SP=FEFF FR=00 MW=FF02:FF03,FF01:0000,FF00:0013,FEFF:0100",
			"HALT POWEROFF",
		], lines);
		Assert.equals(2, m.getInstructionCount());
		Assert.equals(1, m.getHaltReason());
	}

	/** 受け取り先がなくても数える。途中で設定すると、通し番号はリセットからの数で続く。 **/
	function testListenerSetMidway() {
		final m = new Machine();
		m.loadImage(PROGRAM);
		Assert.equals(0, m.getInstructionCount());
		Assert.equals(3, m.run(3));
		Assert.equals(3, m.getInstructionCount());
		final lines = record(m);
		m.run(100);
		Assert.same(EXPECTED.slice(3), lines);
	}

	/** `null` を渡すと外れ、それ以降は行を渡さない。 **/
	function testRemoveListener() {
		final m = new Machine();
		m.loadImage(PROGRAM);
		final lines = record(m);
		m.run(2);
		m.setTraceListener(null);
		m.run(100);
		Assert.same(EXPECTED.slice(0, 2), lines);
		Assert.equals(7, m.getInstructionCount());
	}

	/** リセットで数は 0 に戻り、通し番号は #1 から出直す。 **/
	function testResetRestartsNumbering() {
		final m = new Machine();
		m.loadImage(PROGRAM);
		m.run(100);
		m.reset();
		Assert.equals(0, m.getInstructionCount());
		final lines = record(m);
		m.run(100);
		Assert.same(EXPECTED, lines);
	}

	/** 受け取り先を差し替えると、新しい方にだけ渡す。 **/
	function testReplaceListener() {
		final m = new Machine();
		m.loadImage(PROGRAM);
		final first = record(m);
		m.run(1);
		final second = record(m);
		m.run(1);
		Assert.same(EXPECTED.slice(0, 1), first);
		Assert.same(EXPECTED.slice(1, 2), second);
	}

	// --- 道具 ---

	/** 渡された行をためる配列を受け取り先にする。 **/
	static function record(m:Machine):Array<String> {
		final lines = [];
		m.setTraceListener(line -> lines.push(line));
		return lines;
	}
}
