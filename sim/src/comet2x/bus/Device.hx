package comet2x.bus;

import comet2x.utils.Word;

/**
	装置レジスタの領域（`0xF000`〜`0xFFFF`、spec.md 5.2 節）につなぐ装置。
	`Bus` は、番地を持つと答えた最初の装置に読み書きを渡す。どの装置も持たない番地は予約で、読むと 0、書き込みは捨てる。
**/
interface Device {
	/** この装置が `addr` のレジスタを持つか。 **/
	function owns(addr:Word):Bool;

	function read(addr:Word):Word;

	/** `read` と同じ値を、副作用を起こさずに返す。 **/
	function peek(addr:Word):Word;

	function write(addr:Word, value:Word):Void;
}
