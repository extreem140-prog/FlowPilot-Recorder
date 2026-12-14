using System.Collections.ObjectModel;
using System.IO;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Windows;
using Microsoft.Win32;
namespace FlowPilot;
public partial class MainWindow : Window {
 readonly ObservableCollection<Step> steps = new();
 static readonly Regex PathPattern = new(@"\A(?:html|body|div|span|a|button|input|select|textarea|label|fieldset|legend|table|tbody|thead|tr|td|th|ul|ol|li|section|article|main|nav|form|dialog|p|svg|path|i|strong|small|h1|h2|h3):nth-of-type\([1-9][0-9]{0,3}\)( > (?:html|body|div|span|a|button|input|select|textarea|label|fieldset|legend|table|tbody|thead|tr|td|th|ul|ol|li|section|article|main|nav|form|dialog|p|svg|path|i|strong|small|h1|h2|h3):nth-of-type\([1-9][0-9]{0,3}\))*\z", RegexOptions.CultureInvariant, TimeSpan.FromSeconds(1));
 public MainWindow(){InitializeComponent();Grid.ItemsSource=steps;InitializeKeys();}
 double savedHeight;
 void Compact(object sender,RoutedEventArgs e){
  var compact=((System.Windows.Controls.CheckBox)sender).IsChecked==true;
  if(compact)savedHeight=Height;
  EditorActions.Visibility=Grid.Visibility=compact?Visibility.Collapsed:Visibility.Visible;
  MinHeight=compact?310:480;
  Height=compact?310:Math.Max(480,savedHeight);
 }
 void Import(object sender,RoutedEventArgs e){
 var dlg=new OpenFileDialog{Filter="JSON (*.json)|*.json",AddToRecent=false};if(dlg.ShowDialog()!=true)return;
 try{if(new FileInfo(dlg.FileName).Length>20*1024*1024)throw new InvalidDataException("Файл слишком большой");
 using var doc=JsonDocument.Parse(File.ReadAllBytes(dlg.FileName));var root=doc.RootElement;
 if(root.GetProperty("version").GetInt32() is not (1 or 2 or 3))throw new InvalidDataException("Версия не поддерживается");
 var events=root.GetProperty("events");if(events.GetArrayLength()>5000)throw new InvalidDataException("Слишком много шагов");
 var next=new List<Step>();foreach(var item in events.EnumerateArray()){
 var action=item.GetProperty("action").GetString()??"";var selector=item.GetProperty("selector").GetString()??"";var tag=item.GetProperty("tag").GetString()??"";
 if(action is not ("click" or "field-change" or "dblclick" or "wait" or "checkpoint")||selector.Length>12000||!PathPattern.IsMatch(selector)||tag!=selector.Split(" > ").Last().Split(':')[0]||!Regex.IsMatch(tag,@"\A(?:html|body|div|span|a|button|input|select|textarea|label|fieldset|legend|table|tbody|thead|tr|td|th|ul|ol|li|section|article|main|nav|form|dialog|p|svg|path|i|strong|small|h1|h2|h3)\z"))throw new InvalidDataException("Некорректный шаг");
 next.Add(new Step{Action=action,Selector=selector,Tag=tag,Enabled=!item.TryGetProperty("enabled",out var enabled)||enabled.GetBoolean()});}
 steps.Clear();foreach(var s in next)steps.Add(s);Status.Text=$"Импортировано: {steps.Count}";}
 catch(Exception){Status.Text="Ошибка импорта. Проверьте формат и размер файла.";}}
 void Export(object sender,RoutedEventArgs e){Grid.CommitEdit();Grid.CommitEdit(System.Windows.Controls.DataGridEditingUnit.Row,true);var dlg=new SaveFileDialog{Filter="JSON (*.json)|*.json",FileName="flowpilot-scenario.json",AddToRecent=false};if(dlg.ShowDialog()!=true)return;try{var bytes=JsonSerializer.SerializeToUtf8Bytes(new{version=3,events=steps},new JsonSerializerOptions{PropertyNamingPolicy=JsonNamingPolicy.CamelCase});if(bytes.Length>20*1024*1024)throw new InvalidDataException();File.WriteAllBytes(dlg.FileName,bytes);Status.Text="Сценарий сохранён";}catch(Exception){Status.Text="Не удалось сохранить сценарий.";}}
 async void CheckBridge(object sender,RoutedEventArgs e){try{Status.Text=await LocalBridgeProbe.CheckAsync()?"Локальный Bridge доступен":"Bridge не активен";}catch(Exception){Status.Text="Ошибка проверки Bridge";}}
 void ConfigureBridge(object sender,RoutedEventArgs e){
 var idBox=new System.Windows.Controls.TextBox{Margin=new Thickness(12),MaxLength=32};
 var panel=new System.Windows.Controls.StackPanel();
 panel.Children.Add(new System.Windows.Controls.TextBlock{Text="ID расширения из chrome://extensions",Margin=new Thickness(12)});
 panel.Children.Add(idBox);
 var dialog=new Window{Title="Настройка Chrome",Width=460,Height=190,Owner=this,WindowStartupLocation=WindowStartupLocation.CenterOwner,Content=panel};
 var ok=new System.Windows.Controls.Button{Content="Выбрать Bridge EXE",Margin=new Thickness(12),IsDefault=true};
 panel.Children.Add(ok);ok.Click+=(s,a)=>{dialog.DialogResult=true;};
 if(dialog.ShowDialog()!=true)return;
 var picker=new OpenFileDialog{Filter="FlowPilot Bridge|FlowPilot.Bridge.exe",InitialDirectory=Path.GetFullPath(Path.Combine(AppContext.BaseDirectory,"..","native"))};
 if(picker.ShowDialog()!=true)return;
 try{BridgeSetup.Register(idBox.Text.Trim(),picker.FileName);Status.Text="Регистрация выполнена. Проверьте соединение в расширении Chrome.";}catch(Exception){Status.Text="Ошибка настройки. Проверьте ID и путь к мосту.";}
 }
 async void CheckAll(object sender,RoutedEventArgs e){
 var valid=steps.All(s=>s.Action is ("click" or "field-change" or "dblclick" or "wait" or "checkpoint") && s.Selector.Length<=12000 && PathPattern.IsMatch(s.Selector) && s.Tag==s.Selector.Split(" > ").Last().Split(':')[0]);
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
public sealed class Step{
 [System.Text.Json.Serialization.JsonIgnore]
 public string Label=>Action switch {
  "click"=>"Щелчок","dblclick"=>"Двойной щелчок","field-change"=>"Изменение поля",
  "checkpoint"=>"Подтверждение","wait"=>"Ожидание",_=>"Ошибка"
 };
 public string Action{get;set;}="";public string Selector{get;set;}="";public string Tag{get;set;}="";public bool Enabled{get;set;}=true;}