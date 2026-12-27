// Runs from the random staging directory beside the portable launcher.
// Built with .NET Framework. Does not contact the network or request elevation.
using System;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Web.Script.Serialization;
using System.Collections.Generic;

static class ProgramUpdate {
    const string Launcher = "碧蓝航线图鉴.exe";
    const string Prefix = "碧蓝航线图鉴/";
    static readonly string Job = new DirectoryInfo(AppDomain.CurrentDomain.BaseDirectory).FullName.TrimEnd('\\');
    static readonly string Root = Path.GetDirectoryName(Job);
    static readonly string Stage = Path.Combine(Job, "new");
    static readonly string Old = Path.Combine(Job, "previous");

    static string Marker(string name) { return Path.Combine(Job, name); }
    static void Require(bool ok, string message) {
        if (!ok) throw new InvalidDataException(message);
    }
    static bool Regular(string path) {
        return (File.GetAttributes(path) & FileAttributes.ReparsePoint) == 0;
    }
    static string Destination(string entry) {
        Require(entry.StartsWith(Prefix, StringComparison.Ordinal), "ZIP root");
        string relative = entry.Substring(Prefix.Length);
        foreach (string part in relative.TrimEnd('/').Split('/')) {
            Require(part.Length > 0 && !part.EndsWith(".") && !part.EndsWith(" ") &&
                part.IndexOfAny(Path.GetInvalidFileNameChars()) < 0 &&
                !Regex.IsMatch(part, @"^(CON|PRN|AUX|NUL|COM\d|LPT\d)(\.|$)", RegexOptions.IgnoreCase), "ZIP path");
        }
        // The ZIP's data/, assets/, settings and instructions are deliberately ignored.
        if (relative != Launcher && !relative.StartsWith(".desktop/", StringComparison.Ordinal)) return null;
        string full = Path.GetFullPath(Path.Combine(Stage, relative));
        Require(full.StartsWith(Stage + "\\", StringComparison.OrdinalIgnoreCase), "ZIP destination");
        return full;
    }
    static void Extract(string version, string digest) {
        Directory.CreateDirectory(Stage);
        using (var stream = new FileStream(Marker("package.zip"), FileMode.Open, FileAccess.Read, FileShare.Read)) {
            using (var sha = SHA256.Create()) {
                string actual = BitConverter.ToString(sha.ComputeHash(stream)).Replace("-", "").ToLowerInvariant();
                Require(actual == digest, "SHA-256");
            }
            stream.Position = 0;
            using (var archive = new ZipArchive(stream, ZipArchiveMode.Read, true, Encoding.UTF8)) {
                Require(archive.Entries.Count <= 4096, "ZIP entries");
                long remaining = 1024L * 1024 * 1024;
                byte[] buffer = new byte[131072];
                foreach (var entry in archive.Entries) {
                    // Windows PowerShell's .NET Framework ZIP writer uses backslashes.
                    string normalized = entry.FullName.Replace('\\', '/');
                    if (normalized == Prefix) continue;
                    string file = Destination(normalized);
                    if (file == null || normalized.EndsWith("/")) continue;
                    Require(entry.Length >= 0 && entry.Length <= remaining, "ZIP length");
                    Directory.CreateDirectory(Path.GetDirectoryName(file));
                    using (var input = entry.Open())
                    using (var output = new FileStream(file, FileMode.CreateNew, FileAccess.Write)) {
                        int read;
                        while ((read = input.Read(buffer, 0, buffer.Length)) > 0) {
                            remaining -= read;
                            Require(remaining >= 0 && output.Position + read <= entry.Length, "ZIP overflow");
                            output.Write(buffer, 0, read);
                        }
                        Require(output.Length == entry.Length, "ZIP truncated");
                    }
                }
            }
        }
        var package = new JavaScriptSerializer().Deserialize<Dictionary<string,object>>(
            File.ReadAllText(Path.Combine(Stage, @".desktop\resources\app\package.json")));
        Require((string)package["name"] == "azurlane-l2d-desktop" && (string)package["version"] == version &&
            (string)package["main"] == "desktop/main.cjs" && File.Exists(Path.Combine(Stage, @".desktop\resources\app\desktop\main.cjs")) &&
            File.Exists(Path.Combine(Stage, @".desktop\resources\ProgramUpdate.exe")) &&
            File.Exists(Path.Combine(Stage, ".desktop", Launcher)), "Package layout");
        Version target = new Version(version + ".0");
        Require(new Version(FileVersionInfo.GetVersionInfo(Path.Combine(Stage, Launcher)).FileVersion) == target &&
            new Version(FileVersionInfo.GetVersionInfo(Path.Combine(Root, Launcher)).FileVersion) < target, "Version mismatch");
        File.Delete(Marker("package.zip"));
    }
    static Process StartGallery(string argument) {
        var info = new ProcessStartInfo(Path.Combine(Root, ".desktop", Launcher), argument);
        info.UseShellExecute = false;
        info.WorkingDirectory = Root;
        info.CreateNoWindow = true;
        info.EnvironmentVariables.Remove("ELECTRON_RUN_AS_NODE");
        return Process.Start(info);
    }
    static void MoveRuntime(string from, string to) {
        // Anti-virus and exiting Chromium child processes can briefly hold DLLs open.
        for (int i = 0; ; i++) {
            try { Directory.Move(Path.Combine(from, ".desktop"), Path.Combine(to, ".desktop")); return; }
            catch (IOException) { if (i >= 39) throw; }
            catch (UnauthorizedAccessException) { if (i >= 39) throw; }
            Thread.Sleep(250);
        }
    }
    static int Switch(string version) {
        Directory.CreateDirectory(Old);
        string launcher = Path.Combine(Root, Launcher);
        string backup = Path.Combine(Old, Launcher);
        bool saved = false, moved = false, replaced = false;
        try {
            MoveRuntime(Root, Old); saved = true;
            MoveRuntime(Stage, Root); moved = true;
            File.Replace(Path.Combine(Stage, Launcher), launcher, backup); replaced = true;
            using (var app = StartGallery("--post-update " + Path.GetFileName(Job).Substring(".l2d-upgrade-".Length))) {
                // Do not forcibly close a running gallery. Restore the old binary
                // on an early exit; retain the backup if startup takes too long.
                for (int i = 0; i < 240; i++) {
                    if (File.Exists(Marker("started")) && File.ReadAllText(Marker("started")) == version) {
                        try { File.WriteAllText(Marker("complete"), version); } catch (IOException) { }
                        return 0;
                    }
                    if (app.WaitForExit(250)) throw new IOException("Startup failed");
                }
                return 3;
            }
        } catch {
            if (replaced) File.Replace(backup, launcher, null);
            if (moved) MoveRuntime(Root, Stage);
            if (saved) MoveRuntime(Old, Root);
            File.WriteAllText(Marker("rolled-back"), version);
            StartGallery("--program-update-failed");
            return 2;
        }
    }
    static int Main(string[] args) {
        try {
            Require(args.Length == 3 && Regex.IsMatch(args[1], @"^\d{1,4}\.\d{1,4}\.\d{1,4}$") &&
                Regex.IsMatch(args[2], "^[a-f0-9]{64}$") && Regex.IsMatch(Path.GetFileName(Job), @"^\.l2d-upgrade-[a-f0-9-]{36}$"), "Arguments");
            Require(Regular(Job) && Regular(Path.Combine(Root, ".desktop")) && Regular(Path.Combine(Root, Launcher)) &&
                !Directory.Exists(Stage) && !Directory.Exists(Old), "Staging folder");
            using (var parent = Process.GetProcessById(int.Parse(args[0]))) {
                Require(string.Equals(parent.MainModule.FileName, Path.Combine(Root, ".desktop", Launcher), StringComparison.OrdinalIgnoreCase), "Parent");
                Extract(args[1], args[2]);
                File.WriteAllText(Marker("ready"), args[1]);
                for(int i = 0; i < 300 && !File.Exists(Marker("install")); i++) {
                    if(File.Exists(Marker("cancel"))) return 1;
                    Thread.Sleep(100);
                }
                Require(File.Exists(Marker("install")) && !File.Exists(Marker("cancel")) && parent.WaitForExit(45000), "No handoff");
            }
            return Switch(args[1]);
        } catch (Exception error) {
            try { File.WriteAllText(Marker("error.txt"), error.Message); } catch { }
            return 1;
        }
    }
}
