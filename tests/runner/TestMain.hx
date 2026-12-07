/** テストの入口。テストクラスを足したら、ここの配列に加える。 */
class TestMain {
	public static function main() {
		utest.UTest.run([
			new MaskPremiseTest(),
			new WordTest(),
			new FlagsTest(),
			new DecoderTest(),
			new BusTest(),
			new CpuTest(),
			new TrapTest(),
			new TimerDeviceTest(),
			new DeviceSignalsTest(),
			new InterruptTest(),
			new MachineTest(),
			new ReadMemHTest(),
			new LoadImageTest(),
			new ProgramTest(),
			new TraceTest(),
			new WebToolsTest(),
			new CaslParserTest(),
			new CaslAssemblerTest(),
			new CaslEncodingTest(),
			new CaslLinkerTest(),
			new CaslGlobalTest(),
			new CaslImageTest(),
			new CaslCxoTest(),
			new CaslMacroTest(),
			new CaslObjectLinkTest(),
			new CaslResultTablesTest(),
			new CaslProgramTest()
		]);
	}
}
