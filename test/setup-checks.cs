using System;
using System.IO;
using System.Reflection;
using System.Windows.Forms;
using System.Text;
public static class SetupChecks {
 [STAThread] public static void Main() {
  string root=Path.Combine(Path.GetTempPath(),"orp-setup-test-"+Guid.NewGuid().ToString("N"));Directory.CreateDirectory(root);
  try {
   foreach(string bad in new[]{"http://example.com","https://user:password@example.com","https://example.com/path","https://example.com/?token=secret","file:///C:/test"}) {
    bool rejected=false;try{SetupWindow.ValidOrigin(bad);}catch{rejected=true;}if(!rejected)throw new Exception("Unsafe setup URL accepted");
   }
   if(SetupWindow.MapSyncProtocolCommand(Path.Combine(root,"app path","Connect.exe"))!="\""+Path.Combine(root,"app path","Connect.exe")+"\" \"%1\"")throw new Exception("Protocol registration did not quote the Connect path safely.");
   var flags=BindingFlags.Instance|BindingFlags.NonPublic;
   using(var form=new SetupWindow()) {
    if(form.AcceptButton==null||form.CancelButton==null)throw new Exception("Wizard keyboard actions missing");
    ((TextBox)typeof(SetupWindow).GetField("address",flags).GetValue(form)).Text="https://orp.example.com";
    typeof(SetupWindow).GetMethod("Advance",flags).Invoke(form,null);
    if((int)typeof(SetupWindow).GetField("step",flags).GetValue(form)!=1)throw new Exception("Wizard did not reach install confirmation");
   }
   string exe=SetupWindow.Install("https://orp.example.com",root,Path.Combine(root,"StartMenu"),true);
   if(!File.Exists(exe)||!File.Exists(Path.Combine(Path.GetDirectoryName(exe),"node.exe")))throw new Exception("Installed app or runtime missing");
   string profile=File.ReadAllText(Path.Combine(Path.GetDirectoryName(exe),"OpenRustPlus-server.json"));
   if(!profile.Contains("https://orp.example.com")||profile.Contains("code"))throw new Exception("Installed profile incorrect");
   var links=Directory.GetFiles(Path.Combine(root,"StartMenu"),"*.lnk",SearchOption.AllDirectories);if(links.Length!=1)throw new Exception("Start menu shortcut missing");
   string setting=Path.Combine(Path.GetDirectoryName(exe),"user-settings.json");File.WriteAllText(setting,"{\"keep\":true}");
   string repeated=SetupWindow.Install("https://orp.example.com",root,Path.Combine(root,"StartMenu"),true);
   if(repeated!=exe||!File.ReadAllText(setting).Contains("keep"))throw new Exception("Reinstall changed the stable path or lost settings");
   if(Directory.GetDirectories(Path.GetDirectoryName(Path.GetDirectoryName(exe)),"app*").Length!=1)throw new Exception("Reinstall accumulated app directories");
   bool unsafeRoot=false;try{SetupWindow.ValidateRemovalRoot("https://orp.example.com",root,root);}catch{unsafeRoot=true;}if(!unsafeRoot)throw new Exception("Uninstall accepted an unrelated directory");
   SetupWindow.ValidateRemovalRoot("https://orp.example.com",Path.GetDirectoryName(Path.GetDirectoryName(exe)),root);
   if(SetupWindow.UninstallKey("https://orp.example.com")==SetupWindow.UninstallKey("https://test.example.com"))throw new Exception("Uninstall identities collide");
   string second=SetupWindow.Install("https://test.example.com",root,Path.Combine(root,"StartMenu"),false);
   if(Path.GetDirectoryName(Path.GetDirectoryName(exe))==Path.GetDirectoryName(Path.GetDirectoryName(second)))throw new Exception("Different servers share an installation");
   string file=Path.Combine(root,"profile.exe");byte[] json=Encoding.UTF8.GetBytes("{\"appUrl\":\"https://orp.example.com\"}");
   using(var f=File.Create(file))using(var w=new BinaryWriter(f)){w.Write(new byte[32]);w.Write(json);w.Write(json.Length);w.Write(Encoding.ASCII.GetBytes("ORPSET01"));}
   if(SetupWindow.ReadProfile(file)!="https://orp.example.com")throw new Exception("Personalized setup profile not loaded");
   File.WriteAllText(file,"generic setup");if(SetupWindow.ReadProfile(file)!="")throw new Exception("Generic setup profile mishandled");
   Console.WriteLine("PASS: install confirmation, URL validation, embedded runtime extraction, URL-only profile, Start menu shortcut and separate server installations.");
  } finally {Directory.Delete(root,true);}
 }
}
