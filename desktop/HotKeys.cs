using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Interop;

namespace FlowPilot;
public partial class MainWindow {
    [DllImport("user32.dll")]
    static extern bool RegisterHotKey(IntPtr window, int id, uint modifiers, uint key);
    [DllImport("user32.dll")]
    static extern bool UnregisterHotKey(IntPtr window, int id);
    IntPtr handle;
    bool registered;
    CancellationTokenSource? pending;

    void InitializeKeys(){
        var keys=Enumerable.Range(1,12).Select(i=>"F"+i).ToArray();
        StartKey.ItemsSource=StopKey.ItemsSource=keys;
        StartKey.SelectedIndex=7;
        StopKey.SelectedIndex=8;
        SourceInitialized+=(_,_)=>{
            handle=new WindowInteropHelper(this).Handle;
            HwndSource.FromHwnd(handle).AddHook(HotMessage);
            ApplyKeys(this,new RoutedEventArgs());
        };
        Closed+=(_,_)=>{ReleaseKeys(); SendControl(3);};
    }
    void ReleaseKeys(){
        registered=false;
        UnregisterHotKey(handle,1);
        UnregisterHotKey(handle,2);
    }
    void ApplyKeys(object sender,RoutedEventArgs e){
        if(registered) SendControl(3);
        ReleaseKeys();
        if(StartKey.SelectedIndex==StopKey.SelectedIndex ||
           !RegisterHotKey(handle,2,0x4000,(uint)(112+StopKey.SelectedIndex)) ||
           !RegisterHotKey(handle,1,0x4000,(uint)(112+StartKey.SelectedIndex))){
            ReleaseKeys();
            Status.Text="Клавиши совпадают или заняты. Запуск отключён. Выберите другую пару.";
            return;
        }
        registered=true;
        Status.Text=$"Тренажёр Chrome: {StartKey.SelectedItem} — запуск, {StopKey.SelectedItem} — стоп.";
    }
    IntPtr HotMessage(IntPtr hwnd,int message,IntPtr w,IntPtr l,ref bool handled){
        if(registered && message==0x312 && (w.ToInt32()==1 || w.ToInt32()==2)){
            handled=true;
            SendControl(w.ToInt32()==1?(byte)2:(byte)3);
        }
        return IntPtr.Zero;
    }
    async void SendControl(byte command){
        if(command==2 && pending!=null)return;
        pending?.Cancel();
        using var request=new CancellationTokenSource();
        pending=request;
        try{
            bool sent=await LocalBridgeProbe.CheckAsync(command,request.Token);
            if(pending==request)Status.Text=sent?"Команда передана мосту. Проверьте тренажёр Chrome.":"Нет подтверждения моста. Остановите тренажёр в Chrome.";
        }catch(Exception){if(pending==request)Status.Text="Ошибка связи с тренажёром.";}
        finally{if(pending==request)pending=null;}
    }
}
