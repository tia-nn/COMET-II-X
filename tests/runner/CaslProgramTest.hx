import casl2x.Casl2x;
import comet2x.Machine;
import haxe.io.Path;
import sys.FileSystem;
import sys.io.File;
import utest.Assert;
import utest.Test;

/**
	`tests/programs/casl2x/` の CASL II/X で書いたテストプログラムを、アセンブルしてシミュレータで動かす（docs/design/detail/casl2x.md 4 章）。

	段階 1〜3 の手書きテスト（`tests/programs/*.hex`）を書き直したもの。合格の条件は `ProgramTest` と同じで、
	「アセンブルのエラーがなく、電源オフで止まり、終了コードが 0」。手で符号化した `.hex` と同じイメージになるかは比べない
	（リテラルを `END` の直前に、現れるたびに別に置くので、番地が違ってよい）。
**/
class CaslProgramTest extends Test {
	static inline final MAX_INSTRUCTIONS = 1000000;

	static final DIR = Path.join([js.Node.__dirname, "..", "programs", "casl2x"]);

	function testPrograms() {
		final files = [for (f in FileSystem.readDirectory(DIR)) if (Path.extension(f) == "cas") f];
		files.sort((a, b) -> a < b ? -1 : a > b ? 1 : 0);
		Assert.isTrue(files.length > 0, 'no programs in $DIR');
		for (file in files) {
			runProgram(file);
		}
	}

	static function runProgram(file:String) {
		final r = Casl2x.build([{name: file, text: File.getContent(Path.join([DIR, file]))}]);
		final image = r.image;
		if (image == null) {
			Assert.fail('$file: ' + [for (e in r.errors) '${e.line}:${e.column} ${e.message}'].join(" / "));
			return;
		}
		final m = new Machine();
		m.loadImage(image);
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
