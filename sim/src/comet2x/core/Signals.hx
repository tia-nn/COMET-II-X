package comet2x.core;

/**
	`Cpu` から見た装置との信号（CPU 仕様 5.4〜5.5 節の tick、`irq_req`、`irq_ack`）。
	`Cpu` は装置の型も電源の状態も知らず、これだけを通して装置とやり取りする（docs/design/detail/simulator.md 2.9 節）。
**/
interface Signals {
	/** 命令の完了、または `HLT` で待っている間の 1 ステップ。命令の書き込みより先に呼ぶ。 **/
	function tick():Void;

	/** 出ている要求のうち、最も小さいベクタ番号（CPU 仕様 2.7 節）。なければ -1。 **/
	function irqRequest():Int;

	/** 受領通知。割り込みへの進入で、トラップフレームの書き込みとベクタ表の読み出しの後に呼ぶ。 **/
	function ack(vector:Int):Void;
}
