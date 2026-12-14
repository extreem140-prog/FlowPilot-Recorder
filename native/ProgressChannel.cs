using System.Buffers.Binary;
using System.IO.Pipes;
using System.Text.Json;

// Only the latest fixed-size snapshot lives in memory. No page or scenario objects.
internal sealed class ProgressChannel {
    byte[] current = new byte[5];

    public bool Accept(JsonElement message) {
        if(message.ValueKind!=JsonValueKind.Object || message.EnumerateObject().Count()!=4 ||
           !message.TryGetProperty("action",out var action)||action.ValueKind!=JsonValueKind.String||
           !action.ValueEquals("progress-v1")||
           !Number("state",out int state)||state is <1 or >10||
           !Number("step",out int step)||!Number("total",out int total)||
           total is <1 or >5000 || step<0 || step>total ||
           (state==1 && step!=0) || (state==4 && step!=total) ||
           (state is 2 or 3 && step==0))return false;
        var snapshot=new byte[5];
        snapshot[0]=(byte)state;
        BinaryPrimitives.WriteUInt16LittleEndian(snapshot.AsSpan(1),(ushort)step);
        BinaryPrimitives.WriteUInt16LittleEndian(snapshot.AsSpan(3),(ushort)total);
        Volatile.Write(ref current,snapshot);
        return true;

        bool Number(string name,out int value){
            value=0;
            return message.TryGetProperty(name,out var field)&&field.ValueKind==JsonValueKind.Number&&
                   field.TryGetInt32(out value);
        }
    }

    public async Task ServeAsync(CancellationToken token){
        using var server=new NamedPipeServerStream("FlowPilot.Progress.v1",PipeDirection.InOut,
            1,PipeTransmissionMode.Byte,PipeOptions.Asynchronous|PipeOptions.CurrentUserOnly);
        while(!token.IsCancellationRequested){
            await server.WaitForConnectionAsync(token);
            using var timeout=CancellationTokenSource.CreateLinkedTokenSource(token);
            timeout.CancelAfter(1000);
            try{
                var request=new byte[1];
                if(await server.ReadAsync(request,timeout.Token)==1&&request[0]==1){
                    await server.WriteAsync(Volatile.Read(ref current),timeout.Token);
                    await server.ReadAsync(request,timeout.Token);
                }
            }catch(IOException){}
            catch(OperationCanceledException) when(!token.IsCancellationRequested){}
            finally{server.Disconnect();}
        }
    }
}
