using System.IO;
using System.IO.Pipes;
using System.Text;
namespace FlowPilot;
internal static class LocalBridgeProbe {
 public static async Task<bool> CheckAsync(){
 using var timeout=new CancellationTokenSource(TimeSpan.FromSeconds(2));
 using var pipe=new NamedPipeClientStream(".", "FlowPilot.Status.v1",PipeDirection.InOut,PipeOptions.Asynchronous|PipeOptions.CurrentUserOnly);
 try{
 await pipe.ConnectAsync(timeout.Token);
 await pipe.WriteAsync(new byte[]{1},timeout.Token);
 var response=new byte[1];
 return await pipe.ReadAsync(response,timeout.Token)==1 && response[0]==1;
 }catch(IOException){return false;}catch(OperationCanceledException){return false;}
 }
}