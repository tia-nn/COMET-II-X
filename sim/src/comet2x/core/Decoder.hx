package comet2x.core;

import comet2x.core.Instruction.ControlRegister;
import comet2x.core.Instruction.Ea;
import comet2x.core.Instruction.GrIndex;
import comet2x.utils.Word;
import haxe.Exception;

/** 第 1 ワードをデコードした結果。 **/
enum Decoded {
	Complete(inst:Instruction); // 1 ワード長。これで完成
	NeedAdr(build:Word->Instruction); // 2 ワード長。第 2 ワード（adr）を渡すと完成
	Illegal; // 不正命令（CPU 仕様 6.2 節）
}

/** GR の番号のフィールドが 8 以上か、制御レジスタの番号が割り当てられていない。`decode` の中だけで使う。 **/
private class IllegalRegister extends Exception {}

/** 命令ワードを `Instruction` にする。不正命令の検査（CPU 仕様 6.2 節）のうち、命令ワードで決まるものも行う。 **/
class Decoder {
	// 命令表の switch を 1 か所にまとめるため、長さの制限を外す

	/** 不正かどうかは第 1 ワードだけで決まるので、2 ワード長でも第 2 ワードを待たずに `Illegal` を返す。 **/
	@SuppressWarnings("checkstyle:MethodLength")
	public static function decode(first:Word):Decoded {
		final opcode = first >>> 8;
		final r1 = (first & 0x00F0) >>> 4;
		final r2 = (first & 0x000F);

		// 2 ワード長の命令。GR の番号は、第 2 ワードを待たずにここで検査する
		// （build の中で gr() を呼ぶと、検査が decode() の外、try の外で起きてしまう）
		function rAdrX(make:(r:GrIndex, ea:Ea) -> Instruction):Decoded {
			final r = gr(r1);
			final x = gr(r2);
			return NeedAdr(adr -> make(r, {adr: adr, x: x}));
		}

		// r のフィールドを使わない 2 ワード長の命令（r は検査しない。CPU 仕様 6.2 節）
		function adrX(make:(ea:Ea) -> Instruction):Decoded {
			final x = gr(r2);
			return NeedAdr(adr -> make({adr: adr, x: x}));
		}

		try {
			return switch (opcode.toUnsigned()) {
				case 0x00: Complete(Nop);

				// ロード、ストア
				case 0x10: rAdrX((r, ea) -> Ld(r, Mem(ea)));
				case 0x11: rAdrX((r, ea) -> St(r, ea));
				case 0x12: rAdrX((r, ea) -> Lad(r, ea));
				case 0x14: Complete(Ld(gr(r1), Reg(gr(r2))));

				// 算術、論理演算
				case 0x20: rAdrX((r, ea) -> Alu(Adda, r, Mem(ea)));
				case 0x21: rAdrX((r, ea) -> Alu(Suba, r, Mem(ea)));
				case 0x22: rAdrX((r, ea) -> Alu(Addl, r, Mem(ea)));
				case 0x23: rAdrX((r, ea) -> Alu(Subl, r, Mem(ea)));
				case 0x24: Complete(Alu(Adda, gr(r1), Reg(gr(r2))));
				case 0x25: Complete(Alu(Suba, gr(r1), Reg(gr(r2))));
				case 0x26: Complete(Alu(Addl, gr(r1), Reg(gr(r2))));
				case 0x27: Complete(Alu(Subl, gr(r1), Reg(gr(r2))));
				case 0x30: rAdrX((r, ea) -> Alu(And, r, Mem(ea)));
				case 0x31: rAdrX((r, ea) -> Alu(Or, r, Mem(ea)));
				case 0x32: rAdrX((r, ea) -> Alu(Xor, r, Mem(ea)));
				case 0x34: Complete(Alu(And, gr(r1), Reg(gr(r2))));
				case 0x35: Complete(Alu(Or, gr(r1), Reg(gr(r2))));
				case 0x36: Complete(Alu(Xor, gr(r1), Reg(gr(r2))));

				// 比較
				case 0x40: rAdrX((r, ea) -> Compare(Cpa, r, Mem(ea)));
				case 0x41: rAdrX((r, ea) -> Compare(Cpl, r, Mem(ea)));
				case 0x44: Complete(Compare(Cpa, gr(r1), Reg(gr(r2))));
				case 0x45: Complete(Compare(Cpl, gr(r1), Reg(gr(r2))));

				// シフト
				case 0x50: rAdrX((r, ea) -> Shift(Sla, r, ea));
				case 0x51: rAdrX((r, ea) -> Shift(Sra, r, ea));
				case 0x52: rAdrX((r, ea) -> Shift(Sll, r, ea));
				case 0x53: rAdrX((r, ea) -> Shift(Srl, r, ea));

				// 分岐
				case 0x61: adrX(ea -> Branch(Jmi, ea));
				case 0x62: adrX(ea -> Branch(Jnz, ea));
				case 0x63: adrX(ea -> Branch(Jze, ea));
				case 0x64: adrX(ea -> Branch(Jump, ea));
				case 0x65: adrX(ea -> Branch(Jpl, ea));
				case 0x66: adrX(ea -> Branch(Jov, ea));

				// スタック、コール
				case 0x70: adrX(ea -> Push(ea));
				case 0x71: Complete(Pop(gr(r1)));
				case 0x80: adrX(ea -> Call(ea));
				case 0x81: Complete(Ret);

				// 制御レジスタ、トラップ（特権命令。特権違反の判定は Cpu が行う）
				case 0x90: Complete(Ldc(gr(r1), controlRegister(r2)));
				case 0x91: Complete(Stc(gr(r1), controlRegister(r2)));
				case 0xA0: Complete(Iret);
				// 段階 2 では不正にする（割り込みがないので、HLT すると二度と目覚めない。CPU 仕様 6.2 節）
				// case 0xA1: Complete(Ei);
				// case 0xA2: Complete(Di);
				// case 0xA3: Complete(Hlt);

				case 0xF0: adrX(ea -> Svc(ea));

				case _: Illegal;
			}
		} catch (e:IllegalRegister) {
			return Illegal;
		}
	}

	/** @throws IllegalRegister 番号が 8 以上のとき **/
	static function gr(gr:Word):GrIndex {
		if (gr >= 8) {
			throw new IllegalRegister('GR number must be less than 8, got $gr');
		}
		return gr.toUnsigned();
	}

	/** @throws IllegalRegister 割り当てられていない番号（4 以上）のとき（CPU 仕様 3.3 節） **/
	static function controlRegister(cr:Word):ControlRegister {
		return switch (cr.toUnsigned()) {
			case 0: Sp;
			case 1: Vtb;
			case 2: Ksp;
			case 3: Dsp;
			case n: throw new IllegalRegister('control register number must be less than 4, got $n');
		}
	}
}
