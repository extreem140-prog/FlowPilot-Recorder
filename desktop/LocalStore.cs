using System.IO;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace FlowPilot;

internal static class ScenarioFile {
    const int MaxBytes = 20 * 1024 * 1024;
    const string Component = @"(?:html|body|div|span|a|button|input|select|textarea|label|fieldset|legend|table|tbody|thead|tr|td|th|ul|ol|li|section|article|main|nav|form|dialog|p|svg|path|i|strong|small|h1|h2|h3):nth-of-type\([1-9][0-9]{0,3}\)";
    static readonly Regex Pattern = new(@"\A" + Component + "(?: > " + Component + @")*\z",
        RegexOptions.CultureInvariant, TimeSpan.FromSeconds(1));

    public static bool Valid(Step s) =>
        s.Action is ("click" or "dblclick" or "field-change" or "checkpoint" or "wait") &&
        s.Selector.Length <= 12000 && Pattern.IsMatch(s.Selector) &&
        s.Tag == s.Selector.Split(" > ")[^1].Split(':')[0];

    public static List<Step> Read(string path) {
        using var stream = File.OpenRead(path);
        if (stream.Length > MaxBytes) throw new InvalidDataException();
        using var doc = JsonDocument.Parse(stream);
        var root = doc.RootElement;
        var events = root.GetProperty("events");
        if (root.GetProperty("version").GetInt32() is not (1 or 2 or 3) ||
            events.GetArrayLength() > 5000) throw new InvalidDataException();
        var result = new List<Step>();
        foreach (var item in events.EnumerateArray()) {
            var step = new Step {
                Action = item.GetProperty("action").GetString() ?? "",
                Selector = item.GetProperty("selector").GetString() ?? "",
                Tag = item.GetProperty("tag").GetString() ?? "",
                Enabled = !item.TryGetProperty("enabled", out var enabled) || enabled.GetBoolean()
            };
            if (!Valid(step)) throw new InvalidDataException();
            result.Add(step);
        }
        return result;
    }

    public static byte[] Encode(IReadOnlyCollection<Step> steps) {
        if (steps.Count > 5000 || !steps.All(Valid)) throw new InvalidDataException();
        var events = steps.Select(s => new {
            action = s.Action, selector = s.Selector, tag = s.Tag, enabled = s.Enabled
        });
        var bytes = JsonSerializer.SerializeToUtf8Bytes(new {version = 3, events});
        if (bytes.Length > MaxBytes) throw new InvalidDataException();
        return bytes;
    }
}

internal sealed class LocalStore(string directory) {
    public const int Capacity = 20;
    string Slot(int id) {
        if (id < 1 || id > Capacity) throw new ArgumentOutOfRangeException(nameof(id));
        return Path.Combine(directory, $"scenario-{id:D2}.json");
    }
    public bool Exists(int id) => File.Exists(Slot(id));
    public List<Step> Load(int id) => ScenarioFile.Read(Slot(id));
    public void Remove(int id) => File.Delete(Slot(id));
    public void Save(int id, IReadOnlyCollection<Step> steps, bool replace) {
        if (steps.Count == 0) throw new InvalidDataException();
        Write(Slot(id), ScenarioFile.Encode(steps), replace);
    }
    void Write(string path, byte[] data, bool replace) {
        Directory.CreateDirectory(directory);
        string temp = Path.Combine(directory, Path.GetRandomFileName());
        using (var output = new FileStream(temp, FileMode.CreateNew, FileAccess.Write, FileShare.None)) {
            try { output.Write(data); output.Flush(true); }
            catch { output.Dispose(); File.Delete(temp); throw; }
        }
        try { File.Move(temp, path, replace); }
        finally { File.Delete(temp); }
    }
    string KeysPath => Path.Combine(directory, "hotkeys.bin");
    public static bool ValidKeys(int start, int stop) =>
        start is >= 0 and < 12 && stop is >= 0 and < 12 && start != stop;
    public void SaveKeys(int start, int stop) {
        if (!ValidKeys(start, stop)) throw new InvalidDataException();
        Write(KeysPath, new byte[]{1,(byte)start,(byte)stop}, true);
    }
    public (int start, int stop) ReadKeys() {
        try {
            using var input = File.OpenRead(KeysPath);
            if (input.Length == 3 && input.ReadByte() == 1) {
                int start = input.ReadByte(), stop = input.ReadByte();
                if (ValidKeys(start, stop)) return (start, stop);
            }
        } catch (IOException) {} catch (UnauthorizedAccessException) {}
        return (7,8);
    }
}

public sealed class Step{
 [System.Text.Json.Serialization.JsonIgnore]
 public string Label=>Action switch {
  "click"=>"Щелчок","dblclick"=>"Двойной щелчок","field-change"=>"Изменение поля",
  "checkpoint"=>"Подтверждение","wait"=>"Ожидание",_=>"Ошибка"
 };
 public string Action{get;set;}="";public string Selector{get;set;}="";public string Tag{get;set;}="";public bool Enabled{get;set;}=true;}
