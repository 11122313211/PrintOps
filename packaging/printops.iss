; PrintOps Windows Installer Script (Inno Setup 6)
; 由 scripts/build_windows.py 注入 MyAppVersion / MySourceDir / MyOutputDir / MyOutputBaseFilename

#ifndef MyAppVersion
  #define MyAppVersion "1.6.0"
#endif
#ifndef MySourceDir
  #define MySourceDir "..\dist\PrintOps"
#endif
#ifndef MyOutputDir
  #define MyOutputDir "..\dist"
#endif
#ifndef MyOutputBaseFilename
  #define MyOutputBaseFilename "PrintOps-v" + MyAppVersion + "-win64-setup"
#endif
#ifndef MyIconPath
  #define MyIconPath "assets\printops.ico"
#endif

[Setup]
AppId={{8E9B7B2A-4D7E-4D1C-9A6A-3D4A9C7E1F52}
AppName=PrintOps
AppVersion={#MyAppVersion}
AppVerName=PrintOps {#MyAppVersion}
AppPublisher=PrintOps Contributors
AppPublisherURL=https://github.com/
AppSupportURL=https://github.com/
DefaultDirName={autopf}\PrintOps
DefaultGroupName=PrintOps
AllowNoIcons=yes
LicenseFile=..\LICENSE
OutputDir={#MyOutputDir}
OutputBaseFilename={#MyOutputBaseFilename}
SetupIconFile={#MyIconPath}
UninstallDisplayIcon={app}\PrintOps.exe
Compression=lzma2/ultra64
SolidCompression=yes
WizardStyle=modern
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
; 默认每用户免管理员安装，也支持以管理员身份切换为全机安装
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog
CloseApplications=yes
RestartApplications=no
ChangesEnvironment=yes

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "Create a desktop shortcut for PrintOps"; GroupDescription: "Additional shortcuts:"
Name: "addpath"; Description: "Add PrintOps directory to user PATH (enables PrintOps-MCP.exe from CLI/MCP clients)"; GroupDescription: "Developer / MCP integration:"; Flags: unchecked

[Files]
; 安装版刻意排除 portable.flag，使程序自动进入 installed 模式，数据落盘至 %LOCALAPPDATA%\PrintOps\data
Source: "{#MySourceDir}\*"; DestDir: "{app}"; Excludes: "portable.flag"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{group}\PrintOps"; Filename: "{app}\PrintOps.exe"; WorkingDir: "{app}"
Name: "{group}\PrintOps Data Folder"; Filename: "{win}\explorer.exe"; Parameters: """{localappdata}\PrintOps\data"""
Name: "{group}\Uninstall PrintOps"; Filename: "{uninstallexe}"
Name: "{autodesktop}\PrintOps"; Filename: "{app}\PrintOps.exe"; WorkingDir: "{app}"; Tasks: desktopicon

[Run]
Filename: "{app}\PrintOps.exe"; Description: "Launch PrintOps now"; Flags: nowait postinstall skipifsilent

[Code]
const
  EnvironmentKey = 'Environment';

procedure EnvAddPath(PathToAdd: string);
var
  Paths: string;
begin
  if not RegQueryStringValue(HKEY_CURRENT_USER, EnvironmentKey, 'Path', Paths) then
    Paths := '';
  if Pos(';' + Uppercase(PathToAdd) + ';', ';' + Uppercase(Paths) + ';') > 0 then
    exit;
  if Paths <> '' then
    Paths := Paths + ';';
  Paths := Paths + PathToAdd;
  RegWriteExpandStringValue(HKEY_CURRENT_USER, EnvironmentKey, 'Path', Paths);
end;

procedure EnvRemovePath(PathToRemove: string);
var
  Paths: string;
  P: Integer;
begin
  if not RegQueryStringValue(HKEY_CURRENT_USER, EnvironmentKey, 'Path', Paths) then
    exit;
  P := Pos(';' + Uppercase(PathToRemove) + ';', ';' + Uppercase(Paths) + ';');
  if P = 0 then
    exit;
  Delete(Paths, P, Length(PathToRemove));
  StringChangeEx(Paths, ';;', ';', True);
  if (Length(Paths) > 0) and (Paths[1] = ';') then
    Delete(Paths, 1, 1);
  if (Length(Paths) > 0) and (Paths[Length(Paths)] = ';') then
    Delete(Paths, Length(Paths), 1);
  RegWriteExpandStringValue(HKEY_CURRENT_USER, EnvironmentKey, 'Path', Paths);
end;

procedure CurStepChanged(CurStep: TSetupStep);
begin
  if (CurStep = ssPostInstall) and WizardIsTaskSelected('addpath') then
    EnvAddPath(ExpandConstant('{app}'));
end;

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
begin
  if CurUninstallStep = usPostUninstall then
    EnvRemovePath(ExpandConstant('{app}'));
end;
