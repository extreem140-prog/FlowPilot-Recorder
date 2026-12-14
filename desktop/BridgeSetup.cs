using Microsoft.Win32;
using System.IO;
using System.Text.Json;
using System.Text.RegularExpressions;
namespace FlowPilot;
internal static class BridgeSetup {
 public static void Register(string id,string exe){
 if(!Regex.IsMatch(id,@"\A[a-p]{32}\z"))throw new ArgumentException("Некорректный ID расширения");
 exe=Path.GetFullPath(exe);
 if(!File.Exists(exe)||!string.Equals(Path.GetFileName(exe),"FlowPilot.Bridge.exe",StringComparison.OrdinalIgnoreCase))throw new ArgumentException("Выберите FlowPilot.Bridge.exe");
 var dir=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"FlowPilot");
 Directory.CreateDirectory(dir);
 var manifest=Path.Combine(dir,"native-host.json");
 File.WriteAllText(manifest,JsonSerializer.Serialize(new{name="com.flowpilot.bridge",description="FlowPilot local bridge",path=exe,type="stdio",allowed_origins=new[]{"chrome-extension://"+id+"/"}}));
 using var key=Registry.CurrentUser.CreateSubKey(@"Software\Google\Chrome\NativeMessagingHosts\com.flowpilot.bridge");
 key.SetValue("",manifest,RegistryValueKind.String);
 }
}