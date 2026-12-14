using System.IO;
using System.Windows;
namespace FlowPilot;

public partial class MainWindow {
    readonly LocalStore store = new(Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "FlowPilot", "Library"));
    int SelectedSlot => Slots.SelectedIndex + 1;
    void RefreshLibrary(){
        int previous = Math.Max(0, Slots.SelectedIndex);
        Slots.ItemsSource = Enumerable.Range(1,LocalStore.Capacity)
            .Select(i => $"№ {i:D2} · " + (store.Exists(i) ? "сохранён" : "свободен")).ToList();
        Slots.SelectedIndex = previous;
    }
    bool Confirm(string prompt) => MessageBox.Show(this, prompt, "FlowPilot",
        MessageBoxButton.YesNo, MessageBoxImage.Question, MessageBoxResult.No) == MessageBoxResult.Yes;
    void ReplaceSteps(List<Step> next){
        Grid.CancelEdit();
        Grid.CancelEdit(System.Windows.Controls.DataGridEditingUnit.Row);
        steps.Clear();
        foreach(var step in next)steps.Add(step);
    }
    void SaveSlot(object sender,RoutedEventArgs e){
        if(steps.Count==0){Status.Text="Добавьте шаги перед сохранением.";return;}
        try{
            int id=SelectedSlot;
            bool replace=store.Exists(id);
            if(replace&&!Confirm($"Заменить сценарий № {id:D2} в библиотеке?"))return;
            Grid.CommitEdit();
            Grid.CommitEdit(System.Windows.Controls.DataGridEditingUnit.Row,true);
            store.Save(id,steps,replace);
            Status.Text=$"Сценарий № {id:D2} сохранён локально. Шагов: {steps.Count}.";
        }catch(Exception){Status.Text="Не удалось сохранить сценарий. Проверьте размер и доступ к библиотеке.";}
        finally{RefreshLibrary();}
    }
    void LoadSlot(object sender,RoutedEventArgs e){
        try{
            int id=SelectedSlot;
            if(!store.Exists(id)){Status.Text="Ячейка свободна.";return;}
            var next=store.Load(id);
            if(steps.Count!=0&&!Confirm("Заменить шаги редактора? Несохранённые изменения будут потеряны."))return;
            ReplaceSteps(next);
            Status.Text=$"Открыт сценарий № {id:D2}. Активных шагов: {steps.Count(s=>s.Enabled)}.";
        }catch(Exception){Status.Text="Не удалось открыть сценарий. Проверьте формат и размер файла.";}
        finally{RefreshLibrary();}
    }
    void DeleteSlot(object sender,RoutedEventArgs e){
        try{
            int id=SelectedSlot;
            if(!store.Exists(id)){Status.Text="Ячейка свободна.";return;}
            if(!Confirm($"Удалить сценарий № {id:D2} из библиотеки? Шаги редактора сохранятся."))return;
            store.Remove(id);
            Status.Text=$"Ячейка № {id:D2} освобождена.";
        }catch(Exception){Status.Text="Не удалось удалить сценарий из библиотеки.";}
        finally{RefreshLibrary();}
    }
}
