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

	// 段階１のみ不正命令で止める。段階が進んだら消す
	var illegalStop:Bool;

	/** リセットから完了した命令の数。 **/
	var instructionCount:Int;

	var traceListener:Null<String->Void>;

	/** 電源だけをつないだマシンを、リセット時の状態で作る。 **/
	public function new() {
		power = new PowerDevice();
		bus = new Bus([power]);
		cpu = new Cpu(bus);

		illegalStop = false;
		instructionCount = 0;
		traceListener = null;
	}

	/** リセット時の状態にする（spec.md 5.7 節）。メモリは消さない。 **/
	public function reset():Void {
		cpu.reset();
		power.reset();
		illegalStop = false;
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
		1 命令を実行する。停止していたら何もしない。
		@return 実行したら true、停止していたら false
	**/
	public function step():Bool {
		if (isHalted()) {
			return false;
		}
		final pr = cpu.PR;
		switch (cpu.step()) {
			case Completed(iw, memWrite):
				instructionCount++;
				final listener = traceListener;
				if (listener != null) {
					final gr = [for (i in 0...8) cpu.getGR(i)];
					listener(TraceFormat.instruction(instructionCount, pr, iw, gr, cpu.SP, cpu.FR, memWrite));
					if (power.isOff) {
						listener(TraceFormat.halt(TraceFormat.POWER_OFF));
					}
				}
				return true;
			case Illegal:
				illegalStop = true;
				final listener = traceListener;
				if (listener != null) {
					listener(TraceFormat.halt(TraceFormat.ILLEGAL));
				}
				return false;
		}
	}

	/** 停止するか、`maxInstructions` 個の命令を実行するまで動かす。実行した命令の数を返す。 **/
	public function run(maxInstructions:Int):Int {
		for (i in 0...maxInstructions) {
			if (!step()) {
				return i;
			}
		}
		return maxInstructions;
	}

	/** 停止しているか。 **/
	public function isHalted():Bool {
		return power.isOff || illegalStop;
	}

	/**
		停止の理由。
		- 0: 停止していない
		- 1: 電源オフ
		- 2: 不正命令（段階 1 では `SVC` も含む）
	**/
	public function getHaltReason():Int {
		if (power.isOff) {
			return 1;
		}
		if (illegalStop) {
			return 2;
		}
		return 0;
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

	/** FR（bit4〜0。配置は spec.md 2.2 節）。 **/
	public function getFR():Int {
		return cpu.FR.toWord().toUnsigned();
	}

	/**
		メモリを読む。装置レジスタも、命令が読むのと同じ値を返す。副作用は起こさない。
		@param addr 下位 16 ビットだけを使う
	**/
	public function peekMemory(addr:Int):Int {
		return bus.peek(addr).toUnsigned();
	}

	/** リセットから完了した命令の数（トレースの通し番号と同じ）。不正命令は数えない。 **/
	public function getInstructionCount():Int {
		return instructionCount;
	}

	/**
		命令が完了するたびに、トレースの 1 行（spec.md 1.5 節の形の文字列）を `f` に渡す。`null` なら外し、行を組み立てない。
		止まったときは、最後に `HALT <理由>` の行を渡す。理由は電源オフなら `POWEROFF`、不正命令なら `ILLEGAL`。
		途中で設定してもよい。通し番号はリセットからの命令の数のまま。
	**/
	public function setTraceListener(f:Null<String->Void>):Void {
		traceListener = f;
	}
}
