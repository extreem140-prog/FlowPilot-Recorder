[Setup]
AppId=FlowPilotRecorder
AppName=FlowPilot
AppVersion=0.13.1
DefaultDirName={localappdata}\Programs\FlowPilot
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
OutputDir=dist
OutputBaseFilename=FlowPilot-0.13.1-win-x64-setup
Compression=lzma2/fast
SolidCompression=yes
UninstallDisplayIcon={app}\desktop\FlowPilot.Desktop.exe
[Languages]
Name: "ru"; MessagesFile: "compiler:Languages\Russian.isl"
[Files]
Source: "out\*"; DestDir: "{app}"; Flags: recursesubdirs ignoreversion
[Icons]
Name: "{userprograms}\FlowPilot"; Filename: "{app}\desktop\FlowPilot.Desktop.exe"

[UninstallRun]
Filename: "{app}\native\FlowPilot.Bridge.exe"; Parameters: "--unregister-owned-bridge"; Flags: runhidden waituntilterminated skipifdoesntexist; RunOnceId: "RemoveOwnedFlowPilotBridge"
