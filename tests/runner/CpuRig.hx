import comet2x.bus.Bus;
import comet2x.bus.PowerDevice;
import comet2x.core.Cpu;
import comet2x.core.register.Flags;
import comet2x.utils.Word;

/**
	`Cpu` を 1 命令ずつ動かすための組み立て（テストの道具）。
	`$readmemh` の読み込み（`Machine.loadImage`）を通さず、メモリとレジスタを直接書いてから `step()` する。
**/
class CpuRig {
	/** リセット直後の PR（spec.md 5.7 節）。命令はここから置く。 **/
	public static inline final ORIGIN = 0x0010;

	public final power:PowerDevice;
	public final bus:Bus;
	public final cpu:Cpu;

	public function new() {
		power = new PowerDevice();
		bus = new Bus([power]);
		cpu = new Cpu(bus);
	}

	/** 第 1 ワード（OP、r/r1、x/r2）。 **/
	public static inline function inst(op:Int, r:Int, x:Int):Int {
		return (op << 8) | (r << 4) | x;
	}

	/** `addr` から `words` を並べて置く。番地は 16 ビットで回り込む。 **/
	public function load(addr:Int, words:Array<Int>) {
		for (i in 0...words.length) {
			bus.write(addr + i, words[i]);
		}
	}

	/** 今の PR に `words` を置いて 1 命令を実行する。完了したら true。 **/
	public function exec(words:Array<Int>):Bool {
		load(pr(), words);
		return step();
	}

	/** 1 命令を実行する。完了したら true、不正命令なら false。 **/
	public function step():Bool {
		return switch cpu.step() {
			case Completed(_, _): true;
			case Illegal: false;
		}
	}

	public function setGR(i:Int, v:Int) {
		@:privateAccess cpu.GR[i] = new Word(v);
	}

	public function setSP(v:Int) {
		@:privateAccess cpu.SP = new Word(v);
	}

	public function setPR(v:Int) {
		@:privateAccess cpu.PR = new Word(v);
	}

	public function setFR(v:Int) {
		@:privateAccess cpu.FR = new Flags(v);
	}

	public function gr(i:Int):Int {
		return cpu.getGR(i).toUnsigned();
	}

	public function sp():Int {
		return cpu.SP.toUnsigned();
	}

	public function pr():Int {
		return cpu.PR.toUnsigned();
	}

	public function fr():Int {
		return cpu.FR.toWord().toUnsigned();
	}

	public function mem(addr:Int):Int {
		return bus.peek(addr).toUnsigned();
	}

	/** レジスタをすべて並べたもの（PR、SP、FR、GR0〜GR7）。何も変わらないことを確かめるのに使う。 **/
	public function registers():Array<Int> {
		return [pr(), sp(), fr()].concat([for (i in 0...8) gr(i)]);
	}

	public static function hex(v:Int):String {
		return "0x" + StringTools.hex(v, 4);
	}
}
