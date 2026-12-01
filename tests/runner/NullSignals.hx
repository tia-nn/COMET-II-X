import comet2x.core.Signals;

/** 何もしない `Signals`（テストの道具）。tick を捨て、割り込みの要求を出さない。 **/
class NullSignals implements Signals {
	public function new() {}

	public function tick():Void {}

	public function irqRequest():Int {
		return -1;
	}

	public function ack(vector:Int):Void {}
}
