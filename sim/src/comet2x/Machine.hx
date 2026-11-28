package comet2x;

import comet2x.bus.Bus;
import comet2x.bus.PowerDevice;
import comet2x.core.Cpu;
import comet2x.loader.ReadMemH;
import comet2x.trace.TraceFormat;

/**
	外側の層（フロントエンド、テストの実行器）に見せるコアの API（docs/design/simulator.md 2 章）。
	`Cpu` と `Bus` を組み立てる。受け渡しはプレーンな値（数値、文字列）に限り、Haxe の enum や独自の型は見せない。
**/
@:expose
class Machine {
	final cpu:Cpu;
	final bus:Bus;
	final power:PowerDevice;

	/** リセットから完了した命令の数。 **/
	var instructionCount:Int;

	var traceListener:Null<String->Void>;

	/** 電源だけをつないだマシンを、リセット時の状態で作る。 **/
	public function new() {
		power = new PowerDevice();
		bus = new Bus([power]);
		cpu = new Cpu(bus);

		instructionCount = 0;
		traceListener = null;
	}

	/** リセット時の状態にする（CPU 仕様 5.7 節）。メモリは消さない。 **/
	public function reset():Void {
		cpu.reset();
		power.reset();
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
		1 ステップ進める（docs/design/simulator.md 5.8.2 節）。1 ステップは、命令を 1 つ実行する（`SVC` なら、その後のトラップへの進入まで含める）か、
		フォールトでトラップへ 1 回進入するか。停止していたら何もしない。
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

	/** 停止しているか。 **/
	public function isHalted():Bool {
		return power.isOff;
	}

	/**
		停止の理由。
		- 0: 停止していない
		- 1: 電源オフ
	**/
	public function getHaltReason():Int {
		return power.isOff ? 1 : 0;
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
		電源オフで止まったときは、最後に `HALT POWEROFF` の行を渡す。
		途中で設定してもよい。通し番号はリセットからの命令の数のまま。
	**/
	public function setTraceListener(f:Null<String->Void>):Void {
		traceListener = f;
	}
}
