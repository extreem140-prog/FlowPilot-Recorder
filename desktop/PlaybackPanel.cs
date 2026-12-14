using System.Buffers.Binary;
using System.IO;
using System.IO.Pipes;
using System.Windows;

namespace FlowPilot;
public partial class MainWindow {
    static readonly string[] States = {
        "Chrome подключён. Подготовьте сценарий.",
        "Готово к запуску",
        "Выполнение",
        "Проверьте результат вручную и продолжите",
        "Сценарий завершён",
        "Остановлено. Подготовьте заново.",
        "Цель изменилась. Проверьте разметку.",
        "Элемент не появился. Проверьте экран и задержку.",
        "Элемент скрыт или отключён",
        "Время подтверждения истекло",
        "Вкладка или экран изменились. Подготовьте заново."
    };
    async void MonitorPlayback(object sender, RoutedEventArgs e){
        Loaded-=MonitorPlayback;
        using var lifetime=new CancellationTokenSource();
        Closed+=(_,_)=>lifetime.Cancel();
        while(!lifetime.IsCancellationRequested){
            using var timeout=CancellationTokenSource.CreateLinkedTokenSource(lifetime.Token);
            timeout.CancelAfter(450);
            try{
                using var pipe=new NamedPipeClientStream(".","FlowPilot.Progress.v1",
                    PipeDirection.InOut,PipeOptions.Asynchronous|PipeOptions.CurrentUserOnly);
                await pipe.ConnectAsync(timeout.Token);
                await pipe.WriteAsync(new byte[]{1},timeout.Token);
                var snapshot=new byte[5];
                await pipe.ReadExactlyAsync(snapshot,timeout.Token);
                int state=snapshot[0],step=BinaryPrimitives.ReadUInt16LittleEndian(snapshot.AsSpan(1)),
                    total=BinaryPrimitives.ReadUInt16LittleEndian(snapshot.AsSpan(3));
                if(state>=States.Length||step>total||total>5000||(state==0)!=(total==0))
                    throw new InvalidDataException();
                ProgressState.Text=States[state];
                ProgressCount.Text=total==0?"":$"{step} / {total}";
                PlaybackBar.Maximum=Math.Max(1,total);
                PlaybackBar.Value=step;
            }catch(Exception ex) when(ex is IOException or UnauthorizedAccessException
                                      or OperationCanceledException or InvalidDataException){
                ProgressState.Text="Нет данных. Подключите Windows в расширении Chrome.";
                ProgressCount.Text="";
                PlaybackBar.Value=0;
            }
            try{await Task.Delay(400,lifetime.Token);}
            catch(OperationCanceledException){return;}
        }
    }
}
