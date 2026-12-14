using Microsoft.Win32;
using System.Text.Json;
using System.Runtime.Versioning;

[SupportedOSPlatform("windows")]
internal static class Registration {
    const string KeyPath=@"Software\Google\Chrome\NativeMessagingHosts\com.flowpilot.bridge";
    public static int RemoveOwned(){
        try{
            string manifest=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                                         "FlowPilot","native-host.json");
            using var key=Registry.CurrentUser.OpenSubKey(KeyPath,writable:true);
            if(key is null || key.GetValue("") is not string registered ||
               !string.Equals(registered,manifest,StringComparison.OrdinalIgnoreCase))return 0;
            using(var stream=File.OpenRead(manifest)){
                if(stream.Length>65536)return 1;
                using var doc=JsonDocument.Parse(stream);
                var root=doc.RootElement;
                if(root.GetProperty("name").GetString()!="com.flowpilot.bridge" ||
                   !string.Equals(root.GetProperty("path").GetString(),Environment.ProcessPath,
                                  StringComparison.OrdinalIgnoreCase))return 0;
            }
            key.DeleteValue("");
            if(key.ValueCount==0 && key.SubKeyCount==0)
                Registry.CurrentUser.DeleteSubKey(KeyPath,false);
            File.Delete(manifest);
            return 0;
        }catch(Exception){return 1;}
    }
}
