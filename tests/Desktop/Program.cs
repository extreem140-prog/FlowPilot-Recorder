using System.IO;
using System.IO.Pipes;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Threading;
using FlowPilot;

internal static class Program {
    static void Verify(bool condition, string stage) {
        if (!condition) throw new InvalidOperationException(stage);
    }

    [STAThread]
    static int Main() {
        // Dedicated Windows CI runner only. Never touch an existing library.
        if (Environment.GetEnvironmentVariable("GITHUB_ACTIONS")!="true") return 2;
        string library=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                                    "FlowPilot","Library");
        if(Directory.Exists(library)&&Directory.EnumerateFileSystemEntries(library).Any())return 3;
        Directory.CreateDirectory(library);
        var app=new Application { ShutdownMode=ShutdownMode.OnExplicitShutdown };
        var window=new MainWindow();
        T Find<T>(string name) where T:class => (T)window.FindName(name);
        void Press(string name) => Find<Button>(name).RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
        window.Loaded+=async (_,_)=>{
            int code=1;
            try {
                var grid=Find<DataGrid>("Grid");
                var slots=Find<ComboBox>("Slots");
                var start=Find<ComboBox>("StartKey");
                var stop=Find<ComboBox>("StopKey");
                var active=Find<TextBlock>("ActiveKeys");
                Verify(slots.Items.Count==20,"Library capacity");
                ((ICollection<Step>)grid.ItemsSource).Add(new Step {
                    Action="click",Selector="button:nth-of-type(1)",Tag="button"
                });
                grid.SelectedIndex=0;
                Press("InsertPause");
                slots.SelectedIndex=19;
                Press("SaveLibrary");
                Verify(File.Exists(Path.Combine(library,"scenario-20.json")),"Save slot");
                Press("ClearEditor");
                Verify(grid.Items.Count==0,"Clear editor");
                Press("OpenLibrary");
                Verify(grid.Items.Count==2 && ((Step)grid.Items[0]).Action=="checkpoint","Load slot");
                Find<CheckBox>("CompactMode").IsChecked=true;
                Verify(grid.Visibility==Visibility.Collapsed && Find<Button>("EmergencyStop").IsVisible,
                       "Compact stop control");
                using(var feed=new NamedPipeServerStream("FlowPilot.Progress.v1",PipeDirection.InOut,
                    1,PipeTransmissionMode.Byte,PipeOptions.Asynchronous|PipeOptions.CurrentUserOnly)){
                    using var timeout=new CancellationTokenSource(TimeSpan.FromSeconds(5));
                    await feed.WaitForConnectionAsync(timeout.Token);
                    var request=new byte[1];
                    await feed.ReadExactlyAsync(request,timeout.Token);
                    Verify(request[0]==1,"Progress request");
                    await feed.WriteAsync(new byte[]{3,2,0,3,0},timeout.Token);
                    while(Find<TextBlock>("ProgressCount").Text!="2 / 3")
                        await Task.Delay(20,timeout.Token);
                    Verify(Find<TextBlock>("ProgressState").Text.Contains("вручную") &&
                           Find<ProgressBar>("PlaybackBar").Value==2,"Manual progress");
                }
                using(var pipe=new NamedPipeServerStream("FlowPilot.Status.v1",PipeDirection.InOut,
                    1,PipeTransmissionMode.Byte,PipeOptions.Asynchronous|PipeOptions.CurrentUserOnly)){
                    using var timeout=new CancellationTokenSource(TimeSpan.FromSeconds(4));
                    var wait=pipe.WaitForConnectionAsync(timeout.Token);
                    Press("EmergencyStop");
                    await wait;
                    byte[] command=new byte[1];
                    await pipe.ReadExactlyAsync(command,timeout.Token);
                    Verify(command[0]==3,"Stop opcode");
                    await pipe.WriteAsync(command,timeout.Token);
                }
                start.SelectedIndex=5; stop.SelectedIndex=6;
                Press("ApplyPair");
                byte[] ReadKeys()=>File.ReadAllBytes(Path.Combine(library,"hotkeys.bin"));
                Verify(ReadKeys().SequenceEqual(new byte[]{1,5,6}),"F6/F7 persistence");
                start.SelectedIndex=6;
                Press("ApplyPair");
                Verify(start.SelectedIndex==5 && stop.SelectedIndex==6 && active.Text.Contains("F6") &&
                       ReadKeys().SequenceEqual(new byte[]{1,5,6}),"Conflict rollback");
                Press("RestorePair");
                Verify(ReadKeys().SequenceEqual(new byte[]{1,7,8}),"Default bindings");
                Console.WriteLine("WPF library, compact stop, binding persistence and rollback passed");
                code=0;
            } finally {
                window.Close();
                app.Shutdown(code);
            }
        };
        try { return app.Run(window); }
        finally {
            File.Delete(Path.Combine(library,"scenario-20.json"));
            File.Delete(Path.Combine(library,"hotkeys.bin"));
        }
    }
}
