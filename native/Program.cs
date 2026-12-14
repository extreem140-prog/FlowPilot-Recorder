using System.Buffers.Binary;
using System.Text.Json;
using System.IO;
if(OperatingSystem.IsWindows() && args is ["--unregister-owned-bridge"]){
 Environment.ExitCode=Registration.RemoveOwned();
 return;
}
using var input = Console.OpenStandardInput();
using var output = Console.OpenStandardOutput();
using var shutdown = new CancellationTokenSource();
void Send(byte[] body){
 lock(output){
  var size=new byte[4];
  BinaryPrimitives.WriteUInt32LittleEndian(size,(uint)body.Length);
  output.Write(size);
  output.Write(body);
  output.Flush();
 }
}
// Never advertise readiness from a second Chrome profile without owning the pipe.
System.IO.Pipes.NamedPipeServerStream server;
try { server = LocalStatus.Open(); }
catch (Exception e) when (e is IOException or UnauthorizedAccessException) {
    Environment.ExitCode = 1;
    return;
}
using var pipe = server;
var progress=new ProgressChannel();
var progressTask=progress.ServeAsync(shutdown.Token);
var statusTask = LocalStatus.ServeAsync(pipe,shutdown.Token,command=>
 Send(JsonSerializer.SerializeToUtf8Bytes(new {protocol=1,action=command==2?"resume":"stop"})));
// A failed control channel must immediately invalidate the browser session.
foreach(var task in new[]{progressTask,statusTask})
_ = task.ContinueWith(_ => {
    if (!shutdown.IsCancellationRequested) Environment.Exit(1);
}, TaskContinuationOptions.OnlyOnFaulted);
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
   if (progress.Accept(root)) continue;
   bool ping = root.ValueKind == JsonValueKind.Object && root.EnumerateObject().Count()==1 && root.TryGetProperty("action", out var action) && action.ValueKind == JsonValueKind.String && action.GetString() == "ping";
   response = JsonSerializer.SerializeToUtf8Bytes(new { ok = ping, protocol = 1, progress = 1, version = "0.13.1", status = ping ? "ready" : "unsupported" });
  } catch (JsonException) {
   response = JsonSerializer.SerializeToUtf8Bytes(new { ok = false, status = "invalid_json" });
  }
  Send(response);
 }
} catch (IOException) { Environment.ExitCode = 1; }

finally { shutdown.Cancel(); try { await Task.WhenAll(statusTask,progressTask); } catch (OperationCanceledException) {} catch (IOException) { Environment.ExitCode = 1; } }
