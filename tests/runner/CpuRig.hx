import comet2x.bus.Bus;
import comet2x.bus.Device;
import comet2x.bus.PowerDevice;
import comet2x.core.Cpu;
import comet2x.core.Signals;
import comet2x.core.StepResult;
import comet2x.core.register.Flags;
import comet2x.utils.Word;
import haxe.PosInfos;
import utest.Assert;

/**
	`Cpu` を 1 ステップずつ動かすための組み立て（テストの道具）。
	`$readmemh` の読み込み（`Machine.loadImage`）を通さず、メモリとレジスタを直接書いてから `step()` する。
**/
class CpuRig {
	/** リセット直後の PR（CPU 仕様 5.7 節）。命令はここから置く。 **/
	public static inline final ORIGIN = 0x0010;

	public final power:PowerDevice;
	public final bus:Bus;
	public final cpu:Cpu;
	public final signals:Signals;

	/**
		@param signals `Cpu` に渡す装置との信号。省略すると何もしない `NullSignals`
		@param devices 電源のほかに、装置レジスタの領域につなぐ装置
	**/
	public function new(?signals:Signals, ?devices:Array<Device>) {
		power = new PowerDevice();
		final all:Array<Device> = [power];
		bus = new Bus(all.concat(devices ?? []));
		this.signals = signals ?? new NullSignals();
		cpu = new Cpu(bus, this.signals);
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

	/** 今の PR に `words` を置いて 1 ステップ進める。命令が完了したら true。 **/
	public function exec(words:Array<Int>):Bool {
		load(pr(), words);
		return step();
	}

	/** 1 ステップ進める。命令が完了したら true、フォールトで命令が完了しなかったら false。 **/
	public function step():Bool {
		last = cpu.step();
		return last.instruction != null;
	}

	/** 最後の `step()` の結果。 **/
	public var last(default, null):Null<StepResult> = null;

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

	/** `VTB` に値をそのまま入れる（`STC` を通さないので、下位 4 ビットは 0 で渡すこと）。 **/
	public function setVTB(v:Int) {
		@:privateAccess cpu.VTB = new Word(v);
	}

	public function setKSP(v:Int) {
		@:privateAccess cpu.KSP = new Word(v);
	}

	public function setDSP(v:Int) {
		@:privateAccess cpu.DSP = new Word(v);
	}

	public function vtb():Int {
		return cpu.VTB.toUnsigned();
	}

	public function ksp():Int {
		return cpu.KSP.toUnsigned();
	}

	public function dsp():Int {
		return cpu.DSP.toUnsigned();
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

	/** GR0〜GR7。 **/
	public function grs():Array<Int> {
		return [for (i in 0...8) gr(i)];
	}

	/**
		今の PR の命令がフォールトし、トラップへ進入すること（CPU 仕様 2.4 節、2.5 節）。
		- 命令は完了しない（`instruction` が null）。GR は変わらず、電源も切れない。
		- 進入前の SP（PL が 1 なら `KSP`）から、進入前の SP、FR、PR（その命令の番地）、付随情報の順に積む。
		- 進入した後は、SP が 4 つ下、FR は IF と PL が 0、PR は `{VTB[15:4], ベクタ番号}` 番地の内容。
	**/
	public function expectFault(vector:Int, info:Int, ?label:String, ?pos:PosInfos) {
		final prefix = label == null ? "" : '$label: ';
		final savedPR = pr();
		final savedSP = sp();
		final savedFR = fr();
		final beforeGR = grs();
		final base = savedFR & 0x10 != 0 ? ksp() : savedSP;
		final handler = mem(vtb() | vector);

		Assert.isFalse(step(), '${prefix}step', pos);
		final result = last;
		if (result == null || result.trap == null) {
			Assert.fail('${prefix}expected a trap', pos);
			return;
		}
		final trap = result.trap;
		Assert.equals(vector, trap.vector, '${prefix}vector', pos);
		final expectedFrame = [savedSP, savedFR, savedPR, info];
		Assert.same([for (i in 0...4) '${hex((base - 1 - i) & 0xFFFF)}:${hex(expectedFrame[i])}'],
			[for (w in trap.frame) '${hex(w.adr.toUnsigned())}:${hex(w.value.toUnsigned())}'], '${prefix}frame', pos);
		for (i in 0...4) {
			final adr = (base - 1 - i) & 0xFFFF;
			if (adr < 0xF000) {
				Assert.equals(hex(expectedFrame[i]), hex(mem(adr)), '${prefix}memory ${hex(adr)}', pos);
			}
		}
		Assert.same(beforeGR.map(hex), grs().map(hex), '${prefix}GR', pos);
		Assert.equals(hex((base - 4) & 0xFFFF), hex(sp()), '${prefix}SP', pos);
		Assert.equals(hex(savedFR & 0x07), hex(fr()), '${prefix}FR', pos);
		Assert.equals(hex(handler), hex(pr()), '${prefix}PR', pos);
		Assert.equals(hex(sp()), hex(trap.SP.toUnsigned()), '${prefix}record SP', pos);
		Assert.equals(hex(fr()), hex(trap.FR.toWord().toUnsigned()), '${prefix}record FR', pos);
		Assert.equals(hex(pr()), hex(trap.PR.toUnsigned()), '${prefix}record PR', pos);
		Assert.isFalse(power.isOff, '${prefix}power', pos);
	}

	public static function hex(v:Int):String {
		return "0x" + StringTools.hex(v, 4);
	}
}
