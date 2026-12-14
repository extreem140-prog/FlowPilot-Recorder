using System.Collections.ObjectModel;
using System.IO;
using System.Windows;
using Microsoft.Win32;
namespace FlowPilot;
public partial class MainWindow : Window {
 readonly ObservableCollection<Step> steps = new();
 public MainWindow(){InitializeComponent();Grid.ItemsSource=steps;RefreshLibrary();InitializeKeys();Loaded+=MonitorPlayback;}
 double savedHeight,savedWidth;
 void Compact(object sender,RoutedEventArgs e){
  var compact=((System.Windows.Controls.CheckBox)sender).IsChecked==true;
  if(compact){savedHeight=Height;savedWidth=Width;}
  MinWidth=compact?430:760;
  Width=compact?470:Math.Max(760,savedWidth);
  Header.Visibility=KeySettings.Visibility=compact?Visibility.Collapsed:Visibility.Visible;
  LibraryBar.Visibility=EditorActions.Visibility=Grid.Visibility=compact?Visibility.Collapsed:Visibility.Visible;
  MinHeight=compact?340:560;
  Height=compact?340:Math.Max(560,savedHeight);
 }
 void Import(object sender,RoutedEventArgs e){
 var dlg=new OpenFileDialog{Filter="JSON (*.json)|*.json",AddToRecent=false};if(dlg.ShowDialog()!=true)return;
 try{ReplaceSteps(ScenarioFile.Read(dlg.FileName));Status.Text=$"Импортировано: {steps.Count}";}
 catch(Exception){Status.Text="Ошибка импорта. Проверьте формат и размер файла.";}}
 void Export(object sender,RoutedEventArgs e){Grid.CommitEdit();Grid.CommitEdit(System.Windows.Controls.DataGridEditingUnit.Row,true);var dlg=new SaveFileDialog{Filter="JSON (*.json)|*.json",FileName="flowpilot-scenario.json",AddToRecent=false};if(dlg.ShowDialog()!=true)return;try{var bytes=ScenarioFile.Encode(steps);File.WriteAllBytes(dlg.FileName,bytes);Status.Text="Сценарий сохранён";}catch(Exception){Status.Text="Не удалось сохранить сценарий.";}}
 async void CheckBridge(object sender,RoutedEventArgs e){try{Status.Text=await LocalBridgeProbe.CheckAsync()?"Локальный Bridge доступен":"Bridge не активен";}catch(Exception){Status.Text="Ошибка проверки Bridge";}}
 void ConfigureBridge(object sender,RoutedEventArgs e){
 var idBox=new System.Windows.Controls.TextBox{Margin=new Thickness(12),MaxLength=32};
 var panel=new System.Windows.Controls.StackPanel();
 panel.Children.Add(new System.Windows.Controls.TextBlock{Text="ID расширения из chrome://extensions",Margin=new Thickness(12)});
 panel.Children.Add(idBox);
 var dialog=new Window{Title="Настройка Chrome",Width=460,Height=190,Owner=this,WindowStartupLocation=WindowStartupLocation.CenterOwner,Content=panel};
 var bundled=Path.GetFullPath(Path.Combine(AppContext.BaseDirectory,"..","native","FlowPilot.Bridge.exe"));
 var ok=new System.Windows.Controls.Button{Content=File.Exists(bundled)?"Подключить мост этой сборки":"Выбрать Bridge EXE",Margin=new Thickness(12),IsDefault=true};
 panel.Children.Add(ok);ok.Click+=(s,a)=>{dialog.DialogResult=true;};
 if(dialog.ShowDialog()!=true)return;
 if(!File.Exists(bundled)){
 var picker=new OpenFileDialog{AddToRecent=false,Filter="FlowPilot Bridge|FlowPilot.Bridge.exe",InitialDirectory=Path.GetFullPath(Path.Combine(AppContext.BaseDirectory,"..","native"))};
 if(picker.ShowDialog()!=true)return;
 bundled=picker.FileName;
 }
 try{BridgeSetup.Register(idBox.Text.Trim(),bundled);Status.Text="Регистрация выполнена. Проверьте соединение в расширении Chrome.";}catch(Exception){Status.Text="Ошибка настройки. Проверьте ID и путь к мосту.";}
 }
 async void CheckAll(object sender,RoutedEventArgs e){
 var valid=steps.Count<=5000 && steps.All(ScenarioFile.Valid);
 if(!valid){Status.Text="Сценарий содержит недопустимые шаги.";return;}
 var count=steps.Count(s=>s.Enabled);
 try{var ready=await LocalBridgeProbe.CheckAsync();Status.Text=$"Активных шагов: {count}. Структура корректна. Bridge: "+(ready?"доступен":"отключён")+". Действия не выполнялись.";}catch(Exception){Status.Text="Не удалось проверить Bridge.";}
 }
 void ClearScenario(object sender,RoutedEventArgs e){Grid.CancelEdit();steps.Clear();Status.Text="Сценарий очищен из рабочего окна.";} 
 void AddCheckpoint(object sender,RoutedEventArgs e)=>InsertStep("checkpoint");
 void AddWait(object sender,RoutedEventArgs e)=>InsertStep("wait");
 void InsertStep(string action){
  if(Grid.SelectedItem is not Step target){Status.Text="Сначала выберите шаг.";return;}
  if(steps.Count>=5000){Status.Text="Достигнут предел 5000 шагов.";return;}
  Grid.CommitEdit();
  Grid.CommitEdit(System.Windows.Controls.DataGridEditingUnit.Row,true);
  var item=new Step{Action=action,Tag=target.Tag,Selector=target.Selector};
  steps.Insert(steps.IndexOf(target),item);
  Grid.SelectedItem=item;
  Grid.ScrollIntoView(item);
  Status.Text="Перед выбранным шагом добавлен новый шаг.";
 }
 void Up(object sender,RoutedEventArgs e){int i=Grid.SelectedIndex;if(i>0){steps.Move(i,i-1);Grid.SelectedIndex=i-1;}}
 void Down(object sender,RoutedEventArgs e){int i=Grid.SelectedIndex;if(i>=0&&i<steps.Count-1){steps.Move(i,i+1);Grid.SelectedIndex=i+1;}}
 void Remove(object sender,RoutedEventArgs e){int i=Grid.SelectedIndex;if(i>=0)steps.RemoveAt(i);}
}
