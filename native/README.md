# Native Bridge 0.13.1
The current-user pipe forwards fixed training controls. Browser input supports ping and progress-v1. Valid progress updates have no reply. The progress=1 handshake flag advertises support. The separate current-user FlowPilot.Progress.v1 pipe accepts byte 1 and returns a state byte followed by the current step and total as two little-endian UInt16 values. States 0–10 are idle, armed, running, manual, done, stopped, changed, missing, blocked, timed out and inactive. No history is stored.
Build on Windows with .NET 8 SDK: `dotnet publish native/FlowPilot.Bridge.csproj -c Release -r win-x64 --self-contained true`.
Register using Register-Bridge.ps1 with the exact extension ID from chrome://extensions and the published EXE path. Registration is per Windows user, not administrator. Do not bypass organization restrictions.
Use Unregister-Bridge.ps1 from the published native folder. The installer invokes the same --unregister-owned-bridge operation during uninstall. Registry and manifest ownership must match this executable.
Protocol: 4-byte little-endian length followed by UTF-8 JSON. Input limited to 64 KiB. Only ping returns ready. No logging of message contents.

Protocol 1 requires a ready reply with protocol=1 within five seconds. Only the process owning the single current-user pipe can acknowledge a ping. Other profiles must reconnect explicitly after the owner disconnects. Invalid commands cancel the training session. External tabs support guidance only. Only the packaged training page permits simulated clicks.
