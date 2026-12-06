import CpuRig.hex;
import comet2x.bus.TimerDevice;
import utest.Assert;
import utest.Test;

/**
	`comet2x.bus.TimerDevice` のテスト。

	期待値の基準:
	- CPU 仕様 5.4 節: カウンタ（`0xFF00`）は割り込みまでの残りの命令数で、0 なら止まっている。ワンショット方式。
	  tick で 1 減り、1 から 0 に減ったときだけ要求を出す。0 以外の N を書くと N で数え直し、出ている要求は残す。0 を書くと止まり、要求も下りる。
	  読むと残りの命令数。リセット時は 0（停止）。
	- CPU 仕様 5.5 節: 要求は 1 ビットで、受領通知で下りる。
	- docs/design/detail/simulator.md 2.9 節: `tick()`、`write`、`read` / `peek`、`ack()`、`reset()` の動作。
	  同じ命令の中では `tick()` が先、書き込みが後に来る。
**/
class TimerDeviceTest extends Test {
	static inline final ADDR = 0xFF00;

	function testResetState() {
		final t = new TimerDevice();
		Assert.equals(hex(0), hex(t.read(ADDR).toUnsigned()));
		Assert.isFalse(t.isRequesting);
	}

	function testOwnsOnlyCounterAddress() {
		final t = new TimerDevice();
		Assert.isTrue(t.owns(ADDR));
		for (addr in [0xFF01, 0xFEFF, 0xFF02, 0xF000, 0xFFFF, 0x0000, 0xE000]) {
			Assert.isFalse(t.owns(addr), hex(addr));
		}
	}

	/** 止まっている（0 の）ときは、tick しても 0 のままで、要求も出ない。 **/
	function testTickWhileStoppedDoesNothing() {
		final t = new TimerDevice();
		for (_ in 0...5) {
			t.tick();
		}
		Assert.equals(hex(0), hex(t.read(ADDR).toUnsigned()));
		Assert.isFalse(t.isRequesting);
	}

	/** N を書くと、N 回目の tick で 0 になり、そのときだけ要求が出る。読むと残りの数。 **/
	function testCountsDownAndRequestsAtZero() {
		for (n in [1, 2, 3, 10]) {
			final t = new TimerDevice();
			t.write(ADDR, n);
			Assert.equals(n, t.read(ADDR).toUnsigned(), 'n = $n: after write');
			for (i in 1...n) {
				t.tick();
				Assert.equals(n - i, t.read(ADDR).toUnsigned(), 'n = $n: after tick $i');
				Assert.isFalse(t.isRequesting, 'n = $n: tick $i');
			}
			t.tick();
			Assert.equals(0, t.read(ADDR).toUnsigned(), 'n = $n: expired');
			Assert.isTrue(t.isRequesting, 'n = $n: request');
		}
	}

	/** ワンショット: 満了した後は 0 のまま止まり、要求は受領通知まで残る。 **/
	function testOneShot() {
		final t = new TimerDevice();
		t.write(ADDR, 1);
		t.tick();
		for (_ in 0...3) {
			t.tick();
		}
		Assert.equals(0, t.read(ADDR).toUnsigned());
		Assert.isTrue(t.isRequesting);
	}

	/** カウンタは 16 ビットの符号なしで数える。 **/
	function testLargeCounter() {
		final t = new TimerDevice();
		t.write(ADDR, 0xFFFF);
		t.tick();
		Assert.equals(hex(0xFFFE), hex(t.read(ADDR).toUnsigned()));
		t.write(ADDR, 0x8000);
		t.tick();
		Assert.equals(hex(0x7FFF), hex(t.read(ADDR).toUnsigned()));
		Assert.isFalse(t.isRequesting);
	}

	/** 動いている途中で 0 以外を書くと、その値で数え直す。 **/
	function testRewriteWhileRunningRestarts() {
		final t = new TimerDevice();
		t.write(ADDR, 5);
		t.tick();
		t.tick();
		t.write(ADDR, 4);
		Assert.equals(4, t.read(ADDR).toUnsigned());
		for (_ in 0...3) {
			t.tick();
		}
		Assert.isFalse(t.isRequesting);
		t.tick();
		Assert.isTrue(t.isRequesting);
	}

	/** 0 以外を書いても、出ている要求は取り下げない。 **/
	function testNonZeroWriteKeepsRequest() {
		final t = new TimerDevice();
		t.write(ADDR, 1);
		t.tick();
		t.write(ADDR, 7);
		Assert.isTrue(t.isRequesting);
		Assert.equals(7, t.read(ADDR).toUnsigned());
	}

	/** 0 を書くと止まり、出ている要求も下りる。 **/
	function testZeroWriteStopsAndClearsRequest() {
		final t = new TimerDevice();
		t.write(ADDR, 1);
		t.tick();
		t.write(ADDR, 0);
		Assert.isFalse(t.isRequesting);
		Assert.equals(0, t.read(ADDR).toUnsigned());

		// 動いている途中でも止まり、その後は満了しない
		t.write(ADDR, 3);
		t.tick();
		t.write(ADDR, 0);
		for (_ in 0...5) {
			t.tick();
		}
		Assert.isFalse(t.isRequesting);
		Assert.equals(0, t.read(ADDR).toUnsigned());
	}

	/**
		カウンタが 1 のときに書いた命令（CPU 仕様 5.4 節）: tick が先なので 1 から 0 になって要求が出る。
		続く書き込みが 0 以外なら要求は残り、カウンタは書いた値。0 なら要求は下りる。
	**/
	function testWriteInSameInstructionAsExpiry() {
		final keep = new TimerDevice();
		keep.write(ADDR, 1);
		keep.tick();
		keep.write(ADDR, 5);
		Assert.isTrue(keep.isRequesting, "non-zero");
		Assert.equals(5, keep.read(ADDR).toUnsigned(), "non-zero: counter");

		final cancel = new TimerDevice();
		cancel.write(ADDR, 1);
		cancel.tick();
		cancel.write(ADDR, 0);
		Assert.isFalse(cancel.isRequesting, "zero");
		Assert.equals(0, cancel.read(ADDR).toUnsigned(), "zero: counter");
	}

	/** 書き込んだ命令も tick するが、書き込みが後なので、カウンタは書いた値になる。 **/
	function testWriteAfterTickWins() {
		final t = new TimerDevice();
		t.write(ADDR, 3);
		t.tick();
		t.write(ADDR, 3);
		Assert.equals(3, t.read(ADDR).toUnsigned());
	}

	/** 受領通知で要求が下りる。カウンタは変えない。 **/
	function testAck() {
		final t = new TimerDevice();
		t.write(ADDR, 1);
		t.tick();
		t.ack();
		Assert.isFalse(t.isRequesting);
		Assert.equals(0, t.read(ADDR).toUnsigned());

		// 要求が出ていないときの受領通知は、動いているカウンタを変えない
		t.write(ADDR, 4);
		t.ack();
		Assert.equals(4, t.read(ADDR).toUnsigned());
		Assert.isFalse(t.isRequesting);
	}

	/** `peek` は `read` と同じ値を返し、読んでも状態は変わらない。 **/
	function testPeekMatchesRead() {
		final t = new TimerDevice();
		t.write(ADDR, 2);
		Assert.equals(2, t.peek(ADDR).toUnsigned());
		Assert.equals(2, t.read(ADDR).toUnsigned());
		Assert.equals(2, t.peek(ADDR).toUnsigned());
		t.tick();
		Assert.equals(1, t.peek(ADDR).toUnsigned());
		Assert.equals(1, t.read(ADDR).toUnsigned());
	}

	/** `reset()` でカウンタは 0、要求なしに戻る。 **/
	function testReset() {
		final t = new TimerDevice();
		t.write(ADDR, 1);
		t.tick();
		t.reset();
		Assert.isFalse(t.isRequesting);
		Assert.equals(0, t.read(ADDR).toUnsigned());

		final running = new TimerDevice();
		running.write(ADDR, 3);
		running.reset();
		Assert.equals(0, running.read(ADDR).toUnsigned());
		for (_ in 0...5) {
			running.tick();
		}
		Assert.isFalse(running.isRequesting);
	}
}
