using System.IO.Pipes;
internal static class LocalStatus {
 public static async Task ServeAsync(CancellationToken token,Action<byte> notify){
 while(!token.IsCancellationRequested){
 try{
 using var pipe=new NamedPipeServerStream("FlowPilot.Status.v1",PipeDirection.InOut,1,PipeTransmissionMode.Byte,PipeOptions.Asynchronous|PipeOptions.CurrentUserOnly);
 await pipe.WaitForConnectionAsync(token);
 using var timeout=CancellationTokenSource.CreateLinkedTokenSource(token);
 timeout.CancelAfter(TimeSpan.FromSeconds(2));
 var command=new byte[1];
 if(await pipe.ReadAsync(command,timeout.Token)==1 && command[0] is 1 or 2 or 3){
  if(command[0]!=1)notify(command[0]);
  await pipe.WriteAsync(command,timeout.Token);
 }
 }catch(OperationCanceledException){if(token.IsCancellationRequested)return;}catch(IOException){await Task.Delay(200,token);}
 }
 }
}