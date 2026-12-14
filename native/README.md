# Native Bridge 0.5
Experimental Windows host. Only ping is supported; no medical data, commands, or browser automation.
Build on Windows with .NET 8 SDK: `dotnet publish native/FlowPilot.Bridge.csproj -c Release -r win-x64 --self-contained true`.
Register using Register-Bridge.ps1 with the exact extension ID from chrome://extensions and the published EXE path. Registration is per Windows user, not administrator. Do not bypass organization restrictions.
Unregister by deleting HKCU\Software\Google\Chrome\NativeMessagingHosts\com.flowpilot.bridge and the generated native-host.json under LocalAppData\FlowPilot.
Protocol: 4-byte little-endian length followed by UTF-8 JSON. Input limited to 64 KiB. Only ping returns ready. No logging of message contents.
Not yet compiled or tested on Windows. WPF UI and installer are not included.