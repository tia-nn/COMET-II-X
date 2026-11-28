import comet2x.Machine;
import haxe.io.Path;
import sys.FileSystem;
import sys.io.File;
import utest.Assert;
import utest.Test;

/**
	`tests/programs/` の手書きテスト（`$readmemh` 形式、シミュレータ仕様 1.3 節）を動かす。

	各プログラムは自己検査し、電源（`0xFF01`）に終了コードを書いて終える。
	合格は「電源オフで止まり、終了コードが 0」。0 以外は、失敗した検査の番号（プログラムのコメントの「check n」）。
**/
class ProgramTest extends Test {
	/** これだけ実行しても止まらなければ失敗（暴走とみなす）。 **/
	static inline final MAX_INSTRUCTIONS = 1000000;

	static final DIR = Path.join([js.Node.__dirname, "..", "programs"]);

	function testPrograms() {
		final files = [for (f in FileSystem.readDirectory(DIR)) if (Path.extension(f) == "hex") f];
		files.sort((a, b) -> a < b ? -1 : a > b ? 1 : 0);
		Assert.isTrue(files.length > 0, 'no programs in $DIR');
		for (file in files) {
			runProgram(file);
		}
	}

	static function runProgram(file:String) {
		final m = new Machine();
		m.loadImage(File.getContent(Path.join([DIR, file])));
		final count = m.run(MAX_INSTRUCTIONS);
		final where = 'PR=0x${StringTools.hex(m.getPR(), 4)} after $count instructions';
		if (!m.isHalted()) {
			Assert.fail('$file: did not halt ($where)');
		} else if (m.getHaltReason() != 1) {
			Assert.fail('$file: halted abnormally, reason ${m.getHaltReason()} ($where)');
		} else if (m.getExitCode() != 0) {
			Assert.fail('$file: check ${m.getExitCode()} failed ($where)');
		} else {
			Assert.pass('$file');
		}
	}
}
