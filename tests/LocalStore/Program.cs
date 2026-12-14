using FlowPilot;
using System.Text.Json;

static void Check(bool ok) {
    if (!ok) throw new Exception("Storage assertion failed");
}
static void Reject(Action test) {
    try { test(); }
    catch (Exception ex) when (ex is InvalidDataException or ArgumentOutOfRangeException
        or IOException or InvalidOperationException or JsonException) { return; }
    throw new Exception("Unexpected acceptance");
}

string root = Directory.CreateTempSubdirectory("flowpilot-").FullName;
try {
    var store = new LocalStore(root);
    Check(!store.Exists(1));
    Reject(()=>store.Exists(0));
    Reject(()=>store.Exists(21));
    Reject(()=>store.Save(1, Array.Empty<Step>(),false));
    var source=Path.Combine(root,"input.json");
    const string fixture = """
    {"version":3,"extra":"SYNTHETIC","events":[{"action":"click","selector":"button:nth-of-type(2)","tag":"button","enabled":false,"value":"SYNTHETIC"}]}
    """;
    File.WriteAllText(source,fixture);
    var steps=ScenarioFile.Read(source);
    store.Save(1,steps,false);
    Check(store.Exists(1)&&!store.Load(1).Single().Enabled);
    var saved=File.ReadAllText(Path.Combine(root,"scenario-01.json"));
    Check(!saved.Contains("SYNTHETIC")&&!saved.Contains("Label"));
    using var parsed=JsonDocument.Parse(saved);
    Check(parsed.RootElement.GetProperty("events")[0].EnumerateObject().Count()==4);
    steps[0].Enabled=true;
    Reject(()=>store.Save(1,steps,false));
    Check(!store.Load(1)[0].Enabled);
    store.Save(1,steps,true);
    Check(store.Load(1)[0].Enabled);
    steps[0].Tag="input";
    Reject(()=>store.Save(1,steps,true));
    Check(store.Load(1)[0].Tag=="button");
    Reject(()=>ScenarioFile.Encode(Enumerable.Repeat(store.Load(1)[0],5001).ToList()));
    foreach(var invalid in new[]{fixture.Replace("false","null"),fixture.Replace("(2)","(0)"),
        fixture.Replace("(2)","(10000)"),fixture.Replace("(2)","(2)\\n"),fixture.Replace("click","submit"),
        fixture.Replace("button:nth","input:nth"),"{",fixture.Replace("version\":3","version\":4")}) {
        File.WriteAllText(source,invalid);
        Reject(()=>ScenarioFile.Read(source));
    }
    using(var file=File.Create(source))file.SetLength(20*1024*1024+1);
    Reject(()=>ScenarioFile.Read(source));
    store.Remove(1);
    Check(!store.Exists(1));
    Check(store.ReadKeys()==(7,8));
    store.SaveKeys(3,5);
    Reject(()=>store.SaveKeys(5,5));
    Reject(()=>store.SaveKeys(12,0));
    Reject(()=>store.SaveKeys(-1,4));
    Check(new LocalStore(root).ReadKeys()==(3,5));
    File.WriteAllBytes(Path.Combine(root,"hotkeys.bin"),new byte[]{1,255,1});
    Check(store.ReadKeys()==(7,8));
    Check(Directory.GetFiles(root).Length==2);
    Console.WriteLine("Local library, privacy and key persistence passed");
} finally { Directory.Delete(root,true); }
