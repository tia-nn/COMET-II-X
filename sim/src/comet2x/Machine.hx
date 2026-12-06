package comet2x;

import comet2x.bus.Bus;
import comet2x.bus.DeviceSignals;
import comet2x.bus.PowerDevice;
import comet2x.bus.TimerDevice;
import comet2x.core.Cpu;
import comet2x.loader.ReadMemH;
import comet2x.trace.TraceFormat;

/**
	外側の層（フロントエンド、テストの実行器）に見せるコアの API（docs/design/basic/simulator.md 1 章）。
	`Cpu` と `Bus` を組み立てる。受け渡しはプレーンな値（数値、文字列）に限り、Haxe の enum や独自の型は見せない。
**/
@:expose
class Machine {
	final cpu:Cpu;
	final bus:Bus;
	final power:PowerDevice;
	final timer:TimerDevice;
	final signals:DeviceSignals;

	/**
		IF が 0 のまま `HLT` を実行して止まったか（停止の理由の 2、`DEADLOCK`）。
		電源オフは `PowerDevice.isOff` を見るので、ここには持たない。
	**/
	var deadlocked:Bool;

	/** リセットから完了した命令の数。 **/
	var instructionCount:Int;

	var traceListener:Null<String->Void>;

	/** 電源とタイマーをつないだマシンを、リセット時の状態で作る。 **/
	public function new() {
		power = new PowerDevice();
		timer = new TimerDevice();
		bus = new Bus([power, timer]);
		signals = new DeviceSignals(timer, power);
		cpu = new Cpu(bus, signals);

		deadlocked = false;
		instructionCount = 0;
		traceListener = null;
	}

	/**
		リセット時の状態にする（CPU 仕様 5.7 節）。メモリは消さない。
		レジスタ、割り込みシャドウ、待っている状態、電源、タイマー、停止の状態、命令の数を戻す。
	**/
	public function reset():Void {
		cpu.reset();
		power.reset();
		timer.reset();
		deadlocked = false;
		instructionCount = 0;
	}

	/**
		`$readmemh` 形式の文字列をメモリに読み込む。書かれていない番地は 0 になる。レジスタは変えない。
		@throws comet2x.loader.ReadMemH.ImageFormatError 形式の誤り。そのときメモリは変えない
	**/
	public function loadImage(text:String):Void {
		final words = ReadMemH.parse(text, Bus.MEMORY_SIZE);
		bus.clearMemory();
		for (w in words) {
			bus.write(w.addr, w.value);
		}
	}

	/**
		1 ステップ進める（docs/design/detail/simulator.md 2.5 節）。1 ステップは、命令を 1 つ実行する（`SVC` や、受け付けた割り込みなら、その後のトラップへの進入まで含める）か、
		フォールトでトラップへ 1 回進入するか、`HLT` で待っている間の 1 回分か。停止していたら何もしない。
		IF が 0 のまま `HLT` を実行したら、そのステップで `DEADLOCK` で停止する。
		@return 進めたら true、停止していたら false
	**/
	public function step():Bool {
		if (isHalted()) {
			return false;
		}
		final result = cpu.step();
		final listener = traceListener;

		final instruction = result.instruction;
		if (instruction != null) {
			instructionCount++;
			if (listener != null) {
				listener(TraceFormat.instruction(instructionCount, instruction));
			}
		}
		final trap = result.trap;
		if (trap != null && listener != null) {
			listener(TraceFormat.trap(trap));
		}
		if (power.isOff && listener != null) {
			listener(TraceFormat.halt(TraceFormat.POWER_OFF));
		}
		// 待っている間は IF が変わらないので、IF が 0 のまま HLT を実行したステップで判定できる
		if (!power.isOff && cpu.isWaiting && !cpu.FR.IF) {
			deadlocked = true;
			if (listener != null) {
				listener(TraceFormat.halt(TraceFormat.DEADLOCK));
			}
		}
		return true;
	}

	/** 停止するか、`maxSteps` ステップ進めるまで動かす。進めたステップの数を返す。 **/
	public function run(maxSteps:Int):Int {
		for (i in 0...maxSteps) {
			if (!step()) {
				return i;
			}
		}
		return maxSteps;
	}

	/** 停止しているか。`HLT` で割り込みを待っているだけなら停止ではない。 **/
	public function isHalted():Bool {
		return power.isOff || deadlocked;
	}

	/**
		停止の理由。
		- 0: 停止していない
		- 1: 電源オフ
		- 2: IF が 0 のままの `HLT`（トレースの `HALT DEADLOCK`）
	**/
	public function getHaltReason():Int {
		return power.isOff ? 1 : deadlocked ? 2 : 0;
	}

	/** `HLT` で割り込みを待っているか。IF が 0 のままの `HLT` で停止したときも true のまま。 **/
	public function isWaiting():Bool {
		return cpu.isWaiting;
	}

	/**
		装置が出している割り込みの要求を、ビット n がベクタ n（8〜15）になるビット列で返す。
		電源オフの後も、装置が保っている要求をそのまま返す。
	**/
	public function getIrqRequests():Int {
		return signals.getIrqRequests();
	}

	/** 電源オフのときの終了コード（0〜255）。 **/
	public function getExitCode():Int {
		return power.exitCode;
	}

	/** PR（0〜0xFFFF）。`getGR`、`getSP` も同じ範囲。 **/
	public function getPR():Int {
		return cpu.PR.toUnsigned();
	}

	/** @throws haxe.Exception i が 0〜7 でないとき **/
	public function getGR(i:Int):Int {
		return cpu.getGR(i).toUnsigned();
	}

	public function getSP():Int {
		return cpu.SP.toUnsigned();
	}

	/** FR（bit4〜0。配置は CPU 仕様 2.2 節）。 **/
	public function getFR():Int {
		return cpu.FR.toWord().toUnsigned();
	}

	/** `VTB`（0〜0xFFF0。下位 4 ビットは常に 0）。 **/
	public function getVTB():Int {
		return cpu.VTB.toUnsigned();
	}

	/** `KSP`（0〜0xFFFF）。 **/
	public function getKSP():Int {
		return cpu.KSP.toUnsigned();
	}

	/** `DSP`（0〜0xFFFF）。 **/
	public function getDSP():Int {
		return cpu.DSP.toUnsigned();
	}

	/**
		メモリを読む。装置レジスタも、命令が読むのと同じ値を返す。副作用は起こさない。
		@param addr 下位 16 ビットだけを使う
	**/
	public function peekMemory(addr:Int):Int {
		return bus.peek(addr).toUnsigned();
	}

	/** リセットから完了した命令の数（トレースの通し番号と同じ）。フォールトした命令は数えない。 **/
	public function getInstructionCount():Int {
		return instructionCount;
	}

	/**
		トレースの行（シミュレータ仕様 2 章の形の文字列）を `f` に渡す。`null` なら外し、行を組み立てない。
		命令が完了したら命令の行、トラップへ進入したらトラップの行を渡す。`SVC` は命令の行の後にトラップの行。
		電源オフで止まったときは、最後に `HALT POWEROFF` の行を渡す。IF が 0 のままの `HLT` で止まったときは、`HLT` の命令の行の後に `HALT DEADLOCK` を渡す。
		`HLT` で待っている間のステップでは、割り込みを受け付けるまで行を渡さない。
		途中で設定してもよい。通し番号はリセットからの命令の数のまま。
	**/
	public function setTraceListener(f:Null<String->Void>):Void {
		traceListener = f;
	}
}
