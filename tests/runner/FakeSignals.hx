import comet2x.core.Signals;

/**
	要求を自由に出せる偽の `Signals`（テストの道具。docs/design/detail/test.md 5.3 節）。
	呼ばれた順を `log` に残し、呼ばれた時点の状態を控えられるよう、呼ばれるたびに `onTick`、`onAck` を呼ぶ。
**/
class FakeSignals implements Signals {
	/** 出ている要求のベクタ番号。`irqRequest()` は最も小さいものを返す。受領通知でそのベクタを外す。 **/
	public var requests:Array<Int>;

	/** 呼ばれた順（`"tick"`、`"ack 8"` の形）。ほかの道具も同じ配列に書いてよい。 **/
	public var log:Array<String>;

	public var onTick:Null<() -> Void>;
	public var onAck:Null<Int->Void>;

	public function new(?log:Array<String>) {
		this.log = log ?? [];
		requests = [];
		onTick = null;
		onAck = null;
	}

	public function tick():Void {
		log.push("tick");
		final f = onTick;
		if (f != null) {
			f();
		}
	}

	public function irqRequest():Int {
		var min = -1;
		for (v in requests) {
			if (min < 0 || v < min) {
				min = v;
			}
		}
		return min;
	}

	public function ack(vector:Int):Void {
		log.push('ack $vector');
		requests.remove(vector);
		final f = onAck;
		if (f != null) {
			f(vector);
		}
	}

	/** `log` のうち `"tick"` の数。 **/
	public function tickCount():Int {
		return log.filter(e -> e == "tick").length;
	}

	/** `log` のうち受領通知の並び。 **/
	public function acks():Array<String> {
		return log.filter(e -> StringTools.startsWith(e, "ack"));
	}
}
