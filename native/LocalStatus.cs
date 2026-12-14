using System.IO.Pipes;

internal static class LocalStatus {
    public static async Task ServeAsync(CancellationToken token, Action<byte> notify) {
        while (!token.IsCancellationRequested) {
            try {
                using var pipe = new NamedPipeServerStream("FlowPilot.Status.v1",
                    PipeDirection.InOut, 1, PipeTransmissionMode.Byte,
                    PipeOptions.Asynchronous | PipeOptions.CurrentUserOnly);
                while (!token.IsCancellationRequested) {
                    await pipe.WaitForConnectionAsync(token);
                    using var timeout = CancellationTokenSource.CreateLinkedTokenSource(token);
                    timeout.CancelAfter(TimeSpan.FromSeconds(2));
                    try {
                        var command = new byte[1];
                        if (await pipe.ReadAsync(command, timeout.Token) == 1 &&
                            command[0] is 1 or 2 or 3) {
                            if (command[0] != 1) notify(command[0]);
                            await pipe.WriteAsync(command, timeout.Token);
                            // Let the client consume its acknowledgement before disconnecting.
                            await pipe.ReadAsync(command, timeout.Token);
                        }
                    } catch (IOException) {
                    } catch (OperationCanceledException) when (!token.IsCancellationRequested) {
                    } finally {
                        pipe.Disconnect();
                    }
                }
            } catch (OperationCanceledException) when (token.IsCancellationRequested) {
                return;
            } catch (IOException) {
                await Task.Delay(100, token);
            }
        }
    }
}
