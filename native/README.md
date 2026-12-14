# Native Bridge 0.12.0
The current-user pipe forwards fixed training controls. Browser input supports ping only.
Build on Windows with .NET 8 SDK: `dotnet publish native/FlowPilot.Bridge.csproj -c Release -r win-x64 --self-contained true`.
Register using Register-Bridge.ps1 with the exact extension ID from chrome://extensions and the published EXE path. Registration is per Windows user, not administrator. Do not bypass organization restrictions.
Unregister by deleting HKCU\Software\Google\Chrome\NativeMessagingHosts\com.flowpilot.bridge and the generated native-host.json under LocalAppData\FlowPilot.
Protocol: 4-byte little-endian length followed by UTF-8 JSON. Input limited to 64 KiB. Only ping returns ready. No logging of message contents.

Protocol 1 requires a ready reply with protocol=1 within five seconds. Only the process owning the single current-user pipe can acknowledge a ping. Other profiles must reconnect explicitly after the owner disconnects. Invalid commands cancel the training session. External tabs support guidance only. Only the packaged training page permits simulated clicks.
