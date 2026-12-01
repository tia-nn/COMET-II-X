import comet2x.bus.Device;
import comet2x.utils.Word;

/** 1 つの番地を持ち、読まれたことを `log` に残す装置（テストの道具）。読むと `value` を返す。 **/
class ProbeDevice implements Device {
	final addr:Int;
	final value:Int;
	final log:Array<String>;

	public function new(addr:Int, value:Int, log:Array<String>) {
		this.addr = addr;
		this.value = value;
		this.log = log;
	}

	public function owns(a:Word):Bool {
		return a.toUnsigned() == addr;
	}

	public function read(a:Word):Word {
		log.push('read ${StringTools.hex(addr, 4)}');
		return value;
	}

	public function peek(a:Word):Word {
		return value;
	}

	public function write(a:Word, v:Word):Void {}
}
