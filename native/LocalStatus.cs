using System.IO.Pipes;

internal static class LocalStatus {
    public static NamedPipeServerStream Open() =>
        new("FlowPilot.Status.v1", PipeDirection.InOut, 1, PipeTransmissionMode.Byte,
            PipeOptions.Asynchronous | PipeOptions.CurrentUserOnly);

    public static async Task ServeAsync(NamedPipeServerStream pipe,
                                        CancellationToken token, Action<byte> notify) {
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
                    // Wait for acknowledgement consumption or the bounded client timeout.
                    await pipe.ReadAsync(command, timeout.Token);
                }
            } catch (IOException) {
            } catch (OperationCanceledException) when (!token.IsCancellationRequested) {
            } finally {
                pipe.Disconnect();
            }
        }
    }
}
