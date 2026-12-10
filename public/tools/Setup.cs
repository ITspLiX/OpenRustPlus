using System;
using System.IO;
using System.IO.Compression;
using System.Drawing;
using System.Diagnostics;
using System.Security.Cryptography;
using System.Text;
using System.Windows.Forms;
using System.ComponentModel;
using System.Reflection;
using Microsoft.Win32;

sealed class SetupWindow : Form {
 readonly Label heading=new Label(), detail=new Label(), progress=new Label();
 readonly TextBox address=new TextBox(); readonly SoftButton next=new SoftButton(), back=new SoftButton();
 readonly CheckBox launch=new CheckBox(); int step; bool busy; string installed;
 public SetupWindow() {
  Text="OpenRustPlus Connect Setup"; ClientSize=new Size(500,430); FormBorderStyle=FormBorderStyle.FixedSingle; MaximizeBox=false; StartPosition=FormStartPosition.CenterScreen;
  BackColor=Color.FromArgb(24,25,29);ForeColor=Color.FromArgb(240,240,242);Font=new Font("Segoe UI",10);
  var brand=new Label();brand.Text="OPENRUSTPLUS  /  SETUP";brand.ForeColor=Color.FromArgb(255,106,50);brand.SetBounds(28,24,444,24);Controls.Add(brand);
  heading.Font=new Font("Segoe UI",21,FontStyle.Bold);heading.SetBounds(28,65,444,70);Controls.Add(heading);
  detail.SetBounds(28,145,444,95);Controls.Add(detail);
  address.SetBounds(28,250,444,30);address.BackColor=Color.FromArgb(38,39,45);address.ForeColor=ForeColor;address.AccessibleName="Web application URL";Controls.Add(address);
  progress.SetBounds(28,290,444,45);progress.ForeColor=Color.FromArgb(169,171,180);Controls.Add(progress);
  back.SetBounds(28,360,115,42);back.Click+=(s,e)=>{if(step==0||step==3)Close();else{step=0;ShowStep();}};Controls.Add(back);
  next.SetBounds(252,360,220,42);next.Click+=(s,e)=>Advance();Controls.Add(next);AcceptButton=next;CancelButton=back;
  launch.Text="Open Connect after installation";launch.Checked=true;launch.SetBounds(28,250,444,30);Controls.Add(launch);
  try{address.Text=ReadProfile(Application.ExecutablePath);}catch{progress.Text="Enter your installation's HTTPS URL to continue.";}
  FormClosing+=(s,e)=>{if(busy)e.Cancel=true;};ShowStep();
 }
 internal static string ValidOrigin(string value) {
  Uri u; if(!Uri.TryCreate(value.Trim(),UriKind.Absolute,out u)||u.UserInfo!=""||u.AbsolutePath!="/"||u.Query!=""||u.Fragment!=""||
   !(u.Scheme=="https"||(u.Scheme=="http"&&(u.Host=="localhost"||u.Host=="127.0.0.1"||u.Host=="[::1]"))))throw new Exception("Enter an HTTPS application URL without a path.");
  return u.GetLeftPart(UriPartial.Authority);
 }
 internal static string ReadProfile(string file) {
  using(var f=File.OpenRead(file))using(var r=new BinaryReader(f)) {
   if(f.Length<12)return "";f.Position=f.Length-8;if(Encoding.ASCII.GetString(r.ReadBytes(8))!="ORPSET01")return "";
   f.Position=f.Length-12;int length=r.ReadInt32();if(length<1||length>4096||length>f.Length-12)throw new Exception("Invalid setup profile");
   f.Position=f.Length-12-length;var json=Encoding.UTF8.GetString(r.ReadBytes(length));
   var p=new System.Web.Script.Serialization.JavaScriptSerializer().Deserialize<System.Collections.Generic.Dictionary<string,string>>(json);
   return ValidOrigin(p["appUrl"]);
  }
 }
 void ShowStep() {
  address.Visible=step<2; launch.Visible=step==3;back.Enabled=next.Enabled=!busy;
  back.Text=step==0?"Cancel":step==3?"Close":"Back";
  if(step==0){heading.Text="Welcome to Connect";detail.Text="Install the Windows companion for your OpenRustPlus website. Steam login opens in Chrome or Edge. The app includes Node.js and installs for your Windows user only.";next.Text="Next";}
  if(step==1){heading.Text="Ready to install";detail.Text="Setup will install Connect and its portable runtime, and add a Start menu shortcut. No administrator rights are needed. Connect can be linked to your account in the browser after installation.";next.Text="Install";progress.Text=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"OpenRustPlus","Connect");}
  if(step==2){heading.Text="Installing Connect";detail.Text="Please wait while Setup copies the app and creates your shortcut.";progress.Text="Installing...";next.Text="Installing...";}
  if(step==3){heading.Text="Installation complete";detail.Text="Connect is available in the Windows Start menu. Open Connect and link your account in the browser. You can remove this installation from Windows Settings > Apps.";progress.Text="Installed for "+address.Text;next.Text="Finish";}
 }
 void Advance() {
  if(busy)return;
  if(step==3){if(launch.Checked)try{Process.Start(new ProcessStartInfo(installed){UseShellExecute=true,WorkingDirectory=Path.GetDirectoryName(installed)});}catch(Exception ex){progress.Text="Installed, but could not launch: "+ex.Message;return;}Close();return;}
  try{address.Text=ValidOrigin(address.Text);}catch(Exception ex){progress.Text=ex.Message;return;}
  if(step==0){step=1;ShowStep();return;}
  string origin=address.Text;step=2;busy=true;ShowStep();
  var job=new BackgroundWorker();job.DoWork+=(s,e)=>{e.Result=Install(origin);};
  job.RunWorkerCompleted+=(s,e)=>{busy=false;if(e.Error!=null){step=1;ShowStep();progress.Text="Installation failed: "+e.Error.Message;}else{installed=(string)e.Result;step=3;ShowStep();}job.Dispose();};job.RunWorkerAsync();
 }
 internal static string Install(string origin) {
  string executable=Install(origin,Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),Environment.GetFolderPath(Environment.SpecialFolder.Programs),true);
  RegisterMapSyncProtocol(executable);RegisterInstallation(origin,executable);return executable;
 }
 internal static void RegisterMapSyncProtocol(string executable){
  using(var key=Registry.CurrentUser.CreateSubKey(@"Software\Classes\openrustplus")){
   key.SetValue("","URL:OpenRustPlus Connect Protocol");key.SetValue("URL Protocol","");
   using(var command=key.CreateSubKey(@"shell\open\command"))command.SetValue("",MapSyncProtocolCommand(executable));
  }
 }
 internal static string MapSyncProtocolCommand(string executable){return "\""+Path.GetFullPath(executable)+"\" \"%1\"";}
 internal static string Install(string origin,string localRoot,string programsRoot,bool shortcut) {
  origin=ValidOrigin(origin);string id;
  using(var sha=SHA256.Create()){id=BitConverter.ToString(sha.ComputeHash(Encoding.UTF8.GetBytes(origin))).Replace("-","").Substring(0,12);}
  string root=Path.Combine(localRoot,"OpenRustPlus","Connect",id),version=Path.Combine(root,"app");
  if(Directory.Exists(version))EnsureStopped(root);
  string backup=version+"-backup-"+Guid.NewGuid().ToString("N");bool previous=Directory.Exists(version);if(previous)Directory.Move(version,backup);
  Directory.CreateDirectory(version);
  try {
   using(var stream=Assembly.GetExecutingAssembly().GetManifestResourceStream("ConnectPayload")) {
    if(stream==null)throw new Exception("Setup payload is missing.");
    using(var zip=new ZipArchive(stream,ZipArchiveMode.Read)) {
     var names=new System.Collections.Generic.HashSet<string>(StringComparer.OrdinalIgnoreCase);
     foreach(var entry in zip.Entries) {
      string name=entry.FullName;
      if(Array.IndexOf(new[]{"OpenRustPlus-Connect.exe","rustplus-config.mjs","README.md","node.exe","NODE-LICENSE.txt","runtime.json","OpenRustPlus-Audio.exe","OpenRustPlus-RecentPlayers.exe","connect-version.json","audio-fingerprints.json","NAudio.Core.dll","NAudio.Wasapi.dll","NAUDIO-LICENSE.txt"},name)<0||!names.Add(name))throw new Exception("Unexpected setup payload file.");
      using(var input=entry.Open())using(var output=File.Create(Path.Combine(version,name)))input.CopyTo(output);
     }
     foreach(var required in new[]{"OpenRustPlus-Connect.exe","rustplus-config.mjs","node.exe"})if(!names.Contains(required))throw new Exception("Setup payload is incomplete.");
    }
   }
   if(previous)foreach(string file in Directory.GetFiles(backup,"*.json")){string name=Path.GetFileName(file);if(name!="runtime.json"&&name!="audio-fingerprints.json"&&name!="connect-version.json")File.Copy(file,Path.Combine(version,name),true);}
   File.WriteAllText(Path.Combine(version,"OpenRustPlus-server.json"),new System.Web.Script.Serialization.JavaScriptSerializer().Serialize(new {appUrl=origin}));
   string executable=Path.Combine(version,"OpenRustPlus-Connect.exe");
   if(shortcut) {
    string folder=Path.Combine(programsRoot,"OpenRustPlus");Directory.CreateDirectory(folder);
    object shell=null,link=null;
    try {
     shell=Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
     link=shell.GetType().InvokeMember("CreateShortcut",BindingFlags.InvokeMethod,null,shell,new object[]{Path.Combine(folder,"Connect - "+new Uri(origin).Host+" - "+id+".lnk")});
     var type=link.GetType();type.InvokeMember("TargetPath",BindingFlags.SetProperty,null,link,new object[]{executable});type.InvokeMember("WorkingDirectory",BindingFlags.SetProperty,null,link,new object[]{version});type.InvokeMember("Save",BindingFlags.InvokeMethod,null,link,null);
    } finally {if(link!=null)System.Runtime.InteropServices.Marshal.FinalReleaseComObject(link);if(shell!=null)System.Runtime.InteropServices.Marshal.FinalReleaseComObject(shell);}
   }
   if(previous)Directory.Delete(backup,true);return executable;
  }catch{if(Directory.Exists(version))Directory.Delete(version,true);if(previous&&Directory.Exists(backup))Directory.Move(backup,version);throw;}
 }

 internal static string InstallationId(string origin){using(var sha=SHA256.Create())return BitConverter.ToString(sha.ComputeHash(Encoding.UTF8.GetBytes(ValidOrigin(origin)))).Replace("-","").Substring(0,12);}
 internal static string UninstallKey(string origin){return @"Software\Microsoft\Windows\CurrentVersion\Uninstall\OpenRustPlus-Connect-"+InstallationId(origin);}
 internal static void EnsureStopped(string root){
  string prefix=Path.GetFullPath(root).TrimEnd(Path.DirectorySeparatorChar)+Path.DirectorySeparatorChar;
  foreach(var process in Process.GetProcesses())using(process){
   string path=null;try{path=process.MainModule.FileName;}catch{continue;}
   if(process.Id!=Process.GetCurrentProcess().Id&&path.StartsWith(prefix,StringComparison.OrdinalIgnoreCase))throw new Exception("Close Connect and its helper windows before installing or uninstalling.");
  }
 }
 internal static void RegisterInstallation(string origin,string executable){
  string root=Path.GetDirectoryName(Path.GetDirectoryName(executable)),uninstaller=Path.Combine(root,"Uninstall.exe");
  File.Copy(Application.ExecutablePath,uninstaller,true);
  using(var key=Registry.CurrentUser.CreateSubKey(UninstallKey(origin))){
   key.SetValue("DisplayName","OpenRustPlus Connect ("+new Uri(origin).Host+")");key.SetValue("Publisher","OpenRustPlus");
   key.SetValue("DisplayVersion","1.0");key.SetValue("InstallLocation",root);key.SetValue("DisplayIcon",executable);
   key.SetValue("UninstallString","\""+uninstaller+"\" --uninstall \""+origin+"\"");
   key.SetValue("NoModify",1,RegistryValueKind.DWord);key.SetValue("NoRepair",1,RegistryValueKind.DWord);
  }
 }
 internal static string ValidateRemovalRoot(string origin,string root,string localRoot){
  string expected=Path.GetFullPath(Path.Combine(localRoot,"OpenRustPlus","Connect",InstallationId(origin)));
  if(!string.Equals(Path.GetFullPath(root).TrimEnd('\\'),expected.TrimEnd('\\'),StringComparison.OrdinalIgnoreCase))throw new Exception("Invalid installation directory.");
  if(Directory.Exists(expected)&&(File.GetAttributes(expected)&FileAttributes.ReparsePoint)!=0)throw new Exception("Installation is a linked directory.");
  var pending=new System.Collections.Generic.Stack<string>();if(Directory.Exists(expected))pending.Push(expected);
  while(pending.Count>0)foreach(string dir in Directory.GetDirectories(pending.Pop())){if((File.GetAttributes(dir)&FileAttributes.ReparsePoint)!=0)throw new Exception("Installation contains a linked directory; remove it manually.");pending.Push(dir);}
  return expected;
 }
 internal static void RemoveInstallation(string origin,string root){
  root=ValidateRemovalRoot(origin,root,Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData));EnsureStopped(root);
  string id=InstallationId(origin),link=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs),"OpenRustPlus","Connect - "+new Uri(origin).Host+" - "+id+".lnk");
  if(File.Exists(link))File.Delete(link);
  using(var key=Registry.CurrentUser.OpenSubKey(@"Software\Classes\openrustplus\shell\open\command")){
   string command=key==null?"":Convert.ToString(key.GetValue(""));
   if(command.StartsWith("\""+root+"\\",StringComparison.OrdinalIgnoreCase))Registry.CurrentUser.DeleteSubKeyTree(@"Software\Classes\openrustplus",false);
  }
  if(Directory.Exists(root))Directory.Delete(root,true);
  Registry.CurrentUser.DeleteSubKeyTree(UninstallKey(origin),false);
 }
 [STAThread] static void Main(string[] args){
  Application.EnableVisualStyles();Application.SetCompatibleTextRenderingDefault(false);
  try{
   if(args.Length==3&&args[0]=="--remove-worker"){
    System.Threading.Thread.Sleep(1500);RemoveInstallation(ValidOrigin(args[1]),args[2]);MessageBox.Show("Connect was uninstalled. Saved account links are retained for reinstallation.","OpenRustPlus");return;
   }
   if(args.Length==2&&args[0]=="--uninstall"){
    string origin=ValidOrigin(args[1]),root=Path.GetDirectoryName(Application.ExecutablePath);
    ValidateRemovalRoot(origin,root,Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData));EnsureStopped(root);
    if(MessageBox.Show("Uninstall Connect for "+new Uri(origin).Host+"? Saved account links will be retained.","OpenRustPlus",MessageBoxButtons.YesNo,MessageBoxIcon.Question)!=DialogResult.Yes)return;
    string temp=Path.Combine(Path.GetTempPath(),"orp-uninstall-"+Guid.NewGuid().ToString("N")+".exe");File.Copy(Application.ExecutablePath,temp);
    Process.Start(new ProcessStartInfo(temp,"--remove-worker \""+origin+"\" \""+root+"\""){UseShellExecute=false});return;
   }
   Application.Run(new SetupWindow());
  }catch(Exception ex){MessageBox.Show(ex.Message,"OpenRustPlus Setup",MessageBoxButtons.OK,MessageBoxIcon.Error);}
 }

}
