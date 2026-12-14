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
    int activeStart, activeStop;
    CancellationTokenSource? pending;

    void InitializeKeys(){
        var keys=Enumerable.Range(1,12).Select(i=>"F"+i).ToArray();
        StartKey.ItemsSource=StopKey.ItemsSource=keys;
        var saved=store.ReadKeys();
        StartKey.SelectedIndex=saved.start;
        StopKey.SelectedIndex=saved.stop;
        SourceInitialized+=(_,_)=>{
            handle=new WindowInteropHelper(this).Handle;
            HwndSource.FromHwnd(handle).AddHook(HotMessage);
            ConfigureKeys(false);
        };
        Closed+=(_,_)=>{ReleaseKeys(); SendControl(3);};
    }
    void ReleaseKeys(){
        registered=false;
        UnregisterHotKey(handle,1);
        UnregisterHotKey(handle,2);
    }
    bool RegisterPair(int start,int stop){
        if(!LocalStore.ValidKeys(start,stop))return false;
        if(!RegisterHotKey(handle,2,0x4000,(uint)(112+stop)) ||
           !RegisterHotKey(handle,1,0x4000,(uint)(112+start))){
            ReleaseKeys();
            return false;
        }
        activeStart=start;
        activeStop=stop;
        registered=true;
        return true;
    }
    void ApplyKeys(object sender,RoutedEventArgs e)=>ConfigureKeys(true);
    void DefaultKeys(object sender,RoutedEventArgs e){
        StartKey.SelectedIndex=7;
        StopKey.SelectedIndex=8;
        ConfigureKeys(true);
    }
    void StopPlayback(object sender,RoutedEventArgs e)=>SendControl(3);
    void ConfigureKeys(bool persist){
        int start=StartKey.SelectedIndex, stop=StopKey.SelectedIndex;
        bool hadKeys=registered;
        if(hadKeys && (start!=activeStart || stop!=activeStop)){
            SendControl(3, false);
            ReleaseKeys();
        }
        if(!registered && !RegisterPair(start,stop)){
            if(hadKeys && RegisterPair(activeStart,activeStop)){
                StartKey.SelectedIndex=activeStart;
                StopKey.SelectedIndex=activeStop;
                Status.Text="Пара недоступна. Прежние клавиши восстановлены.";
            }else{
                Status.Text="Клавиши совпадают или заняты. Выберите другую пару.";
            }
        }else{
            Status.Text="Горячие клавиши включены.";
            if(persist){
                try{
                    store.SaveKeys(start,stop);
                    Status.Text="Клавиши сохранены для следующих запусков.";
                }catch(Exception){
                    Status.Text="Не удалось сохранить настройки. Клавиши действуют до закрытия программы.";
                }
            }
        }
        ActiveKeys.Text=registered
            ? $"Пуск — F{activeStart+1}   •   Стоп — F{activeStop+1}"
            : "Горячие клавиши отключены";
    }
    IntPtr HotMessage(IntPtr hwnd,int message,IntPtr w,IntPtr l,ref bool handled){
        if(registered && message==0x312 && (w.ToInt32()==1 || w.ToInt32()==2)){
            handled=true;
            SendControl(w.ToInt32()==1?(byte)2:(byte)3);
        }
        return IntPtr.Zero;
    }
    async void SendControl(byte command,bool report=true){
        if(command==2 && pending!=null)return;
        pending?.Cancel();
        using var request=new CancellationTokenSource();
        pending=request;
        try{
            bool sent=await LocalBridgeProbe.CheckAsync(command,request.Token);
            if(report && pending==request)Status.Text=sent?"Команда передана мосту. Проверьте вкладку Chrome.":"Нет подтверждения моста. Остановите сценарий в Chrome.";
        }catch(Exception){if(report && pending==request)Status.Text="Ошибка связи с Chrome.";}
        finally{if(pending==request)pending=null;}
    }
}
