using System.Buffers.Binary;
using System.Text.Json;
using System.IO;
using var input = Console.OpenStandardInput();
using var output = Console.OpenStandardOutput();
using var shutdown = new CancellationTokenSource();
var statusTask = LocalStatus.ServeAsync(shutdown.Token);
var header = new byte[4];
try {
 while (true) {
  int first = input.ReadByte();
  if (first == -1) break;
  header[0] = (byte)first;
  input.ReadExactly(header.AsSpan(1));
  uint length = BinaryPrimitives.ReadUInt32LittleEndian(header);
  if (length == 0 || length > 65536) break;
  var body = new byte[(int)length];
  input.ReadExactly(body);
  byte[] response;
  try {
   using var doc = JsonDocument.Parse(body);
   var root = doc.RootElement;
   bool ping = root.ValueKind == JsonValueKind.Object && root.TryGetProperty("action", out var action) && action.ValueKind == JsonValueKind.String && action.GetString() == "ping";
   response = JsonSerializer.SerializeToUtf8Bytes(new { ok = ping, version = "0.5.0", status = ping ? "ready" : "unsupported" });
  } catch (JsonException) {
   response = JsonSerializer.SerializeToUtf8Bytes(new { ok = false, status = "invalid_json" });
  }
  BinaryPrimitives.WriteUInt32LittleEndian(header, (uint)response.Length);
  output.Write(header);
  output.Write(response);
  output.Flush();
 }
} catch (IOException) { Environment.ExitCode = 1; }

finally { shutdown.Cancel(); try { await statusTask; } catch (OperationCanceledException) {} }
