param(
  [string]$AppDir = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
)

$ErrorActionPreference = 'Stop'

Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.ComTypes;
using System.Text;

[ComImport]
[Guid("00021401-0000-0000-C000-000000000046")]
public class ShellLink { }

[ComImport]
[InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
[Guid("000214F9-0000-0000-C000-000000000046")]
public interface IShellLinkW {
    void GetPath([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder pszFile, int cchMaxPath, IntPtr pfd, int fFlags);
    void GetIDList(out IntPtr ppidl);
    void SetIDList(IntPtr pidl);
    void GetDescription([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder pszName, int cchMaxName);
    void SetDescription([MarshalAs(UnmanagedType.LPWStr)] string pszName);
    void GetWorkingDirectory([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder pszDir, int cchMaxPath);
    void SetWorkingDirectory([MarshalAs(UnmanagedType.LPWStr)] string pszDir);
    void GetArguments([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder pszArgs, int cchMaxPath);
    void SetArguments([MarshalAs(UnmanagedType.LPWStr)] string pszArgs);
    void GetHotkey(out short pwHotkey);
    void SetHotkey(short wHotkey);
    void GetShowCmd(out int piShowCmd);
    void SetShowCmd(int iShowCmd);
    void GetIconLocation([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder pszIconPath, int cchIconPath, out int piIcon);
    void SetIconLocation([MarshalAs(UnmanagedType.LPWStr)] string pszIconPath, int iIcon);
    void SetRelativePath([MarshalAs(UnmanagedType.LPWStr)] string pszPathRel, int dwReserved);
    void Resolve(IntPtr hwnd, int fFlags);
    void SetPath([MarshalAs(UnmanagedType.LPWStr)] string pszFile);
}

public static class ShortcutCreator {
    public static void Create(string lnkPath, string targetPath, string arguments, string workingDir, string iconPath, string description) {
        var link = (IShellLinkW)new ShellLink();
        link.SetPath(targetPath);
        link.SetArguments(arguments);
        link.SetWorkingDirectory(workingDir);
        link.SetIconLocation(iconPath, 0);
        link.SetDescription(description);
        var file = (IPersistFile)link;
        file.Save(lnkPath, false);
    }

    public static string ReadTarget(string lnkPath) {
        var link = (IShellLinkW)new ShellLink();
        var file = (IPersistFile)link;
        file.Load(lnkPath, 0);
        var sb = new StringBuilder(1024);
        link.GetPath(sb, sb.Capacity, IntPtr.Zero, 0);
        return sb.ToString();
    }
}
"@

$desktop = [Environment]::GetFolderPath('Desktop')
$electronExe = Join-Path $AppDir 'node_modules\electron\dist\electron.exe'
$iconPath = Join-Path $AppDir 'assets\app-icon.ico'

if (-not (Test-Path -LiteralPath $electronExe)) {
  throw "Không tìm thấy Electron tại: $electronExe"
}

foreach ($dir in @($desktop, $AppDir)) {
  $oldLnk = Join-Path $dir 'Scan Hàng Hoàn.lnk'
  if (Test-Path -LiteralPath $oldLnk) {
    Remove-Item -LiteralPath $oldLnk -Force
  }
  $lnkPath = Join-Path $dir 'Scan Hàng Hỏng.lnk'
  [ShortcutCreator]::Create(
    $lnkPath,
    $electronExe,
    "`"$AppDir`"",
    $AppDir,
    $iconPath,
    'App Scan Hàng Hỏng - Nhà xe ANS & HAL (Pancake POS)'
  )
  $verified = [ShortcutCreator]::ReadTarget($lnkPath)
  Write-Output "OK: $lnkPath -> $verified"
}
