using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using Microsoft.Win32;
using System.Collections.Generic;
using System.Text.RegularExpressions;
using System.Windows.Forms;

sealed class SoftButton : Button {
 public SoftButton() { FlatStyle=FlatStyle.Flat; FlatAppearance.BorderSize=0; BackColor=Color.FromArgb(202,203,209); ForeColor=Color.FromArgb(24,25,29); Cursor=Cursors.Hand; }
 protected override void OnResize(EventArgs e) { base.OnResize(e); if(Width<24||Height<24)return; using(var p=new GraphicsPath()){p.AddArc(0,0,24,24,180,90);p.AddArc(Width-25,0,24,24,270,90);p.AddArc(Width-25,Height-25,24,24,0,90);p.AddArc(0,Height-25,24,24,90,90);p.CloseFigure();var old=Region;Region=new Region(p);if(old!=null)old.Dispose();} }
}
sealed class BrandMark : Control {
 public BrandMark(){SetStyle(ControlStyles.UserPaint|ControlStyles.AllPaintingInWmPaint|ControlStyles.OptimizedDoubleBuffer,true);Size=new Size(24,24);}
 protected override void OnPaint(PaintEventArgs e){
  base.OnPaint(e);e.Graphics.SmoothingMode=SmoothingMode.AntiAlias;
  using(var pen=new Pen(Color.FromArgb(255,106,50),1.8f)){
   using(var path=new GraphicsPath()){
    path.AddArc(2,2,8,8,180,90);path.AddArc(14,2,8,8,270,90);path.AddArc(14,14,8,8,0,90);path.AddArc(2,14,8,8,90,90);path.CloseFigure();e.Graphics.DrawPath(pen,path);
   }
   e.Graphics.DrawLine(pen,12,7,12,17);e.Graphics.DrawLine(pen,7,12,17,12);
  }
 }
}
sealed class ConnectWindow : Form {
 readonly TextBox url=new TextBox(), code=new TextBox(), mapCode=new TextBox();
 readonly Label status=new Label(); readonly SoftButton connect=new SoftButton(), fetchMap=new SoftButton();
 Process worker; readonly Timer timer=new Timer(); volatile int phase; volatile string failure; bool cancelling;
 readonly string[] stages={"Registering push notifications...","Preparing the Rust+ connection...","Complete Steam login in your browser...","Linking your Rust+ account..."};
 public ConnectWindow() : this(new string[0]) { }
 public ConnectWindow(string[] launchArgs) {
  Text="OpenRustPlus Connect"; ClientSize=new Size(440,795); FormBorderStyle=FormBorderStyle.FixedSingle; MaximizeBox=false; StartPosition=FormStartPosition.CenterScreen;
  BackColor=Color.FromArgb(24,25,29); ForeColor=Color.FromArgb(240,240,242); Font=new Font("Segoe UI",10);
  var mark=new BrandMark();mark.SetBounds(28,22,24,24);Controls.Add(mark);
  Label brand=LabelAt("OPENRUSTPLUS",60,24,348,22);brand.ForeColor=Color.FromArgb(255,106,50);
  Label title=LabelAt("Connect your account",28,65,390,40);title.Font=new Font("Segoe UI",21,FontStyle.Bold);
  LabelAt("Start account setup on your website. Connect opens automatically; no code to copy.",28,115,380,42);
  LabelAt("Web application URL",28,164,380,23);SetupInput(url,193);
  LabelAt("One-time import code",28,240,380,23);SetupInput(code,269);
  connect.Text="Connect with Steam";connect.SetBounds(28,325,384,44);connect.Click+=Start;Controls.Add(connect);AcceptButton=connect;
  var open=new SoftButton();open.Text="Open web application";open.SetBounds(28,380,384,40);open.Click+=(s,e)=>{try{Process.Start(ValidateUrl());}catch(Exception ex){status.Text=ex.Message;}};Controls.Add(open);
  LabelAt("AUTOMATIC RUST MAP SYNC",28,438,384,23).Font=new Font("Segoe UI",10,FontStyle.Bold);
  LabelAt("Start map sync on your website. Connect finds and uploads the matching map automatically.",28,466,384,48).ForeColor=Color.FromArgb(169,171,180);
  LabelAt("One-time map sync code",28,518,384,23);SetupInput(mapCode,545);
  fetchMap.Text="Fetch matching Rust map";fetchMap.SetBounds(28,590,384,40);fetchMap.Click+=async (s,e)=>await FetchMap();Controls.Add(fetchMap);
  status.SetBounds(28,641,384,50);status.Text="Ready. Start account setup or map sync from your website.";status.ForeColor=Color.FromArgb(169,171,180);status.AccessibleName="Connection status";Controls.Add(status);
  var sound=new SoftButton();sound.Text="Local sound event detection · Beta";sound.SetBounds(28,700,384,36);sound.Click+=(s,e)=>{try{var exe=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"OpenRustPlus-Audio.exe");if(!File.Exists(exe))throw new Exception("Install the latest Connect package to enable sound detection.");Process.Start(exe);}catch(Exception ex){status.Text=ex.Message;}};Controls.Add(sound);
  var recent=new SoftButton();recent.Text="Recent Steam players";recent.SetBounds(28,745,384,36);recent.Click+=(s,e)=>{try{Process.Start(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"OpenRustPlus-RecentPlayers.exe"));}catch(Exception ex){status.Text=ex.Message;}};Controls.Add(recent);
  string profile=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"OpenRustPlus-server.json");
  if(File.Exists(profile))try{
   if(new FileInfo(profile).Length>4096)throw new Exception("Profile too large");
   var settings=new System.Web.Script.Serialization.JavaScriptSerializer().Deserialize<System.Collections.Generic.Dictionary<string,string>>(File.ReadAllText(profile));
   url.Text=settings["appUrl"];ValidateUrl();status.Text="Server profile loaded. Paste a fresh one-time code.";
  }catch{url.Clear();status.Text="Server profile is invalid. Enter your HTTPS application URL.";}
  string launchUrl,launchCode;
  if(launchArgs!=null&&launchArgs.Length==1&&TryParseMapSyncLink(launchArgs[0],out launchUrl,out launchCode)){
   url.Text=launchUrl;mapCode.Text=launchCode;
   Shown+=async (s,e)=>await FetchMap();
  }
  else if(launchArgs!=null&&launchArgs.Length==1&&TryParseImportLink(launchArgs[0],out launchUrl,out launchCode)){
   url.Text=launchUrl;code.Text=launchCode;Shown+=(s,e)=>Start(s,e);
  }
  else if(launchArgs!=null&&launchArgs.Length==1&&launchArgs[0].StartsWith("openrustplus://sound?")&&TryParseMapSyncLink(launchArgs[0].Replace("openrustplus://sound?","openrustplus://mapsync?"),out launchUrl,out launchCode)){
   url.Text=launchUrl;string soundUrl=launchUrl,soundToken=launchCode;
   Shown+=(s,e)=>{try{var start=new ProcessStartInfo(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"OpenRustPlus-Audio.exe")){UseShellExecute=false};start.EnvironmentVariables["ORP_AUDIO_APP"]=soundUrl;start.EnvironmentVariables["ORP_AUDIO_LINK"]=soundToken;Process.Start(start);status.Text="Sound monitor opened. Review consent before starting detection.";}catch(Exception ex){status.Text=ex.Message;}};
  }
  code.Visible=mapCode.Visible=false;
  foreach(Control item in Controls)if(item is Label&&(item.Text=="One-time import code"||item.Text=="One-time map sync code"))item.Visible=false;
  foreach(Control item in Controls){if(item.Top>=590)item.Top-=145;else if(item.Top>=325)item.Top-=75;}ClientSize=new Size(440,650);
  timer.Interval=400;timer.Tick+=(s,e)=>{if(worker==null)return;if(!worker.HasExited){int current=phase;if(!cancelling&&current>=1&&current<=4)status.Text=stages[current-1]+"\nThe Steam browser opens after push registration finishes.";return;}timer.Stop();worker.WaitForExit();bool ok=worker.ExitCode==0;status.Text=ok?"Configuration imported. Open the web application to pair your Rust server.":cancelling?"Connection cancelled. Create a fresh code before retrying.":"Connection failed. "+FailureText(failure);status.ForeColor=ok?Color.FromArgb(130,210,150):Color.FromArgb(255,160,130);worker.Dispose();worker=null;connect.Text="Connect with Steam";connect.Enabled=url.Enabled=code.Enabled=true;};
  FormClosing+=(s,e)=>{if(worker!=null&&!worker.HasExited){e.Cancel=true;status.Text="Finish or close the Steam login browser first.";}};
 }
 Label LabelAt(string text,int x,int y,int w,int h){var l=new Label();l.Text=text;l.SetBounds(x,y,w,h);Controls.Add(l);return l;}
 void SetupInput(TextBox input,int y){input.SetBounds(28,y,384,30);input.BackColor=Color.FromArgb(38,39,45);input.ForeColor=ForeColor;input.BorderStyle=BorderStyle.FixedSingle;Controls.Add(input);}
 static bool IsIPv6Loopback(string host){System.Net.IPAddress address;return System.Net.IPAddress.TryParse(host.Trim('[',']'),out address)&&address.Equals(System.Net.IPAddress.IPv6Loopback);}
 static string ValidateAppUrl(string value){Uri target;if(!Uri.TryCreate(value.Trim(),UriKind.Absolute,out target)||target.UserInfo!=""||(target.Scheme!="https"&&!(target.Scheme=="http"&&(target.Host=="localhost"||target.Host=="127.0.0.1"||IsIPv6Loopback(target.Host)))))throw new Exception("Use HTTPS, or HTTP on localhost.");return target.AbsoluteUri;}
 string ValidateUrl(){return ValidateAppUrl(url.Text);}
 internal static bool TryParseImportLink(string value,out string appUrl,out string syncCode){
  appUrl="";syncCode="";Uri uri;if(!Uri.TryCreate(value,UriKind.Absolute,out uri)||uri.Host!="import"||uri.Fragment!="")return false;
  return TryParseMapSyncLink(value.Replace("openrustplus://import?","openrustplus://mapsync?"),out appUrl,out syncCode);
 }
 internal static bool TryParseMapSyncLink(string value,out string appUrl,out string syncCode){
  appUrl="";syncCode="";Uri uri;if(!Uri.TryCreate(value,UriKind.Absolute,out uri)||uri.Scheme!="openrustplus"||!String.Equals(uri.Host,"mapsync",StringComparison.OrdinalIgnoreCase)||uri.UserInfo!=""||uri.Port!=-1||(uri.AbsolutePath!=""&&uri.AbsolutePath!="/"))return false;
  var values=new Dictionary<string,string>(StringComparer.Ordinal);foreach(string pair in uri.Query.TrimStart('?').Split('&')){if(pair.Length==0)continue;string[] parts=pair.Split(new[]{'='},2);string key=Uri.UnescapeDataString(parts[0]),entry=parts.Length>1?Uri.UnescapeDataString(parts[1].Replace("+"," ")):"";if(values.ContainsKey(key))return false;values[key]=entry;}
  if(values.Count!=2||!values.ContainsKey("app")||!values.ContainsKey("code")||!System.Text.RegularExpressions.Regex.IsMatch(values["code"],"^[A-Za-z0-9_-]{40,50}$"))return false;
  try{appUrl=ValidateAppUrl(values["app"]);syncCode=values["code"];return true;}catch{return false;}
 }
 internal static bool MapFilenameMatches(string filename,int mapSize,string seed){
  int actualSize;string actualSeed;return TryGetMapIdentity(filename,out actualSize,out actualSeed)&&actualSize==mapSize&&NormalizeInteger(actualSeed)==NormalizeInteger(seed);
 }
 static string NormalizeInteger(string value){string normalized=(value??"").TrimStart('0');return normalized.Length==0?"0":normalized;}
 internal static bool TryGetMapIdentity(string filename,out int mapSize,out string seed){
  mapSize=0;seed=null;string name=Path.GetFileName(filename);Match m=Regex.Match(name,@"^proceduralmap[._](\d+)[._](\d+)[._](\d+)(?:_[^/\\]*)?\.map$",RegexOptions.IgnoreCase);
  if(m.Success){seed=m.Groups[2].Value;return Int32.TryParse(m.Groups[1].Value,System.Globalization.NumberStyles.None,System.Globalization.CultureInfo.InvariantCulture,out mapSize);}
  m=Regex.Match(name,@"^(?:procedural__)?(\d{1,5})_[A-Za-z0-9_-]+_(\d{1,20})\.map$",RegexOptions.IgnoreCase);
  if(!m.Success)return false;seed=m.Groups[2].Value;return Int32.TryParse(m.Groups[1].Value,System.Globalization.NumberStyles.None,System.Globalization.CultureInfo.InvariantCulture,out mapSize);
 }
 internal static List<FileInfo> FindSameSizeMapFiles(int mapSize){
  return FindSameSizeMapFiles(FindSteamLibraries(),mapSize,FindAdditionalMapDirectories());
 }
 internal static List<FileInfo> FindSameSizeMapFiles(IEnumerable<string> libraries,int mapSize,IEnumerable<string> additionalMapDirectories){
  var files=new Dictionary<string,FileInfo>(StringComparer.OrdinalIgnoreCase);
  Action<string> scan=directory=>{if(String.IsNullOrWhiteSpace(directory)||!Directory.Exists(directory))return;try{foreach(string path in Directory.EnumerateFiles(directory,"*.map",SearchOption.TopDirectoryOnly)){int size;string seed;if(!TryGetMapIdentity(path,out size,out seed)||size!=mapSize)continue;var file=new FileInfo(path);string key=NormalizeInteger(seed);FileInfo prior;if(!files.TryGetValue(key,out prior)||file.LastWriteTimeUtc>prior.LastWriteTimeUtc)files[key]=file;}}catch{}};
  foreach(string root in libraries??new string[0])scan(Path.Combine(root,"steamapps","common","Rust","maps"));
  foreach(string directory in additionalMapDirectories??new string[0])scan(directory);
  var result=new List<FileInfo>(files.Values);result.Sort((a,b)=>b.LastWriteTimeUtc.CompareTo(a.LastWriteTimeUtc));return result;
 }
 static void AddSteamRoot(HashSet<string> roots,object value){string path=value as string;if(!String.IsNullOrWhiteSpace(path)&&Directory.Exists(path))roots.Add(Path.GetFullPath(path));}
 internal static IEnumerable<string> ParseSteamLibraryPaths(string text){
  if(String.IsNullOrEmpty(text))yield break;
  foreach(Match match in Regex.Matches(text,@"""path""\s+""((?:\\.|[^""\\])*)""",RegexOptions.IgnoreCase)){
   string path=match.Groups[1].Value.Replace("\\\\","\\");if(!String.IsNullOrWhiteSpace(path))yield return path;
  }
 }
 static HashSet<string> FindSteamLibraries(){
  var roots=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
  try{using(var key=Registry.CurrentUser.OpenSubKey(@"Software\Valve\Steam"))AddSteamRoot(roots,key==null?null:key.GetValue("SteamPath"));}catch{}
  foreach(string keyPath in new[]{@"SOFTWARE\WOW6432Node\Valve\Steam",@"SOFTWARE\Valve\Steam"})try{using(var key=Registry.LocalMachine.OpenSubKey(keyPath))AddSteamRoot(roots,key==null?null:key.GetValue("InstallPath"));}catch{}
  foreach(string path in new[]{Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles)})if(!String.IsNullOrWhiteSpace(path))AddSteamRoot(roots,Path.Combine(path,"Steam"));
  var result=new HashSet<string>(roots,StringComparer.OrdinalIgnoreCase);
  foreach(string root in roots){string vdf=Path.Combine(root,"steamapps","libraryfolders.vdf");if(!File.Exists(vdf))continue;try{foreach(string path in ParseSteamLibraryPaths(File.ReadAllText(vdf)))AddSteamRoot(result,path);}catch{}}
  return result;
 }
 internal static string FindMatchingMapFile(int mapSize,string seed){
  return FindMatchingMapFile(FindSteamLibraries(),mapSize,seed,FindAdditionalMapDirectories());
 }
 internal static IEnumerable<string> FindAdditionalMapDirectories(){
  var paths=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
  string configured=Environment.GetEnvironmentVariable("ORP_MAPS_DIR");
  if(!String.IsNullOrWhiteSpace(configured))foreach(string candidate in configured.Split(new[]{';'},StringSplitOptions.RemoveEmptyEntries))if(Directory.Exists(candidate))paths.Add(Path.GetFullPath(candidate.Trim()));
  // OpenRustPlus can keep a map cache beside the project even when Rust itself is on another drive.
  foreach(string candidate in new[]{@"B:\ORP\maps",Path.GetFullPath(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"..","..","..","maps"))})if(Directory.Exists(candidate))paths.Add(Path.GetFullPath(candidate));
  return paths;
 }
 internal static string FindMatchingMapFile(IEnumerable<string> libraries,int mapSize,string seed){
  return FindMatchingMapFile(libraries,mapSize,seed,new string[0]);
 }
 internal static string FindMatchingMapFile(IEnumerable<string> libraries,int mapSize,string seed,IEnumerable<string> additionalMapDirectories){
  var matches=new List<FileInfo>();
  foreach(string root in libraries){
   string directory=Path.Combine(root,"steamapps","common","Rust","maps");if(!Directory.Exists(directory))continue;
   try{foreach(string path in Directory.EnumerateFiles(directory,"*.map",SearchOption.TopDirectoryOnly))if(MapFilenameMatches(path,mapSize,seed))matches.Add(new FileInfo(path));}catch{}
  }
  foreach(string directory in additionalMapDirectories??new string[0]){
   if(String.IsNullOrWhiteSpace(directory)||!Directory.Exists(directory))continue;
   try{foreach(string path in Directory.EnumerateFiles(directory,"*.map",SearchOption.TopDirectoryOnly))if(MapFilenameMatches(path,mapSize,seed))matches.Add(new FileInfo(path));}catch{}
  }
  matches.Sort((a,b)=>b.LastWriteTimeUtc.CompareTo(a.LastWriteTimeUtc));
  if(matches.Count==0)throw new FileNotFoundException("No Rust map matched the active server (size "+mapSize+", seed "+seed+"). Connect searched registered Steam libraries and the configured OpenRustPlus map folder. Set ORP_MAPS_DIR to another local map folder if needed; the filename must contain this exact size and seed.");
  return matches[0].FullName;
 }
 internal static string ExceptionDetail(Exception error){
  var messages=new List<string>();for(Exception current=error;current!=null;current=current.InnerException){string message=(current.Message??"").Trim();if(message.Length>0&&!messages.Contains(message))messages.Add(message);}
  return String.Join(" — ",messages.ToArray());
 }
 internal static void ConfigureHttps(){ServicePointManager.SecurityProtocol=SecurityProtocolType.Tls12;}
 async System.Threading.Tasks.Task FetchMap(){
  if(String.IsNullOrWhiteSpace(mapCode.Text)){try{Process.Start(ValidateUrl());status.Text="Open Heatmap on the website and choose Fetch map with Connect.";}catch(Exception ex){status.Text=ex.Message;}return;}

  if(worker!=null)return;
  Uri baseUri;string token=mapCode.Text.Trim();
  if(!System.Text.RegularExpressions.Regex.IsMatch(token,"^[A-Za-z0-9_-]{40,50}$")){mapCode.Focus();status.Text="Create a fresh one-time map sync code in website Admin, then paste it here.";status.ForeColor=Color.FromArgb(255,160,130);return;}
  try{baseUri=new Uri(ValidateUrl());}catch(Exception ex){status.Text=ex.Message;status.ForeColor=Color.FromArgb(255,160,130);return;}
  string stage="connecting to the website";
  fetchMap.Enabled=mapCode.Enabled=url.Enabled=false;status.ForeColor=Color.FromArgb(169,171,180);status.Text="Scanning Steam libraries and OpenRustPlus map folders for the matching Rust map…";
  try{
   ConfigureHttps();
   using(var client=new HttpClient()){
    client.Timeout=TimeSpan.FromMinutes(15);client.DefaultRequestHeaders.Authorization=new AuthenticationHeaderValue("Bearer",token);
    stage="checking the one-time sync code";
    using(var response=await client.GetAsync(new Uri(baseUri,"/api/resources/map/sync-info"))) {
     if(!response.IsSuccessStatusCode)throw new Exception("The map sync code was rejected or expired. Create a new code in website Admin.");
     string json=await response.Content.ReadAsStringAsync();var data=new System.Web.Script.Serialization.JavaScriptSerializer().Deserialize<Dictionary<string,object>>(json);
     int size=Convert.ToInt32(data["mapSize"]);string seed=Convert.ToString(data["seed"]);
     stage="searching for the server map (size "+size+", seed "+seed+")";
     status.Text="Searching local map folders for size "+size+", seed "+seed+"…";
     string file=null;bool seedOverride=false;FileNotFoundException exactMapMissing=null;
     try{file=await System.Threading.Tasks.Task.Run(()=>FindMatchingMapFile(size,seed));}
     catch(FileNotFoundException error){exactMapMissing=error;}
     if(file==null){
      List<FileInfo> candidates=await System.Threading.Tasks.Task.Run(()=>FindSameSizeMapFiles(size));
      if(candidates.Count!=1)throw exactMapMissing??new FileNotFoundException("No unique same-size map was found.");
      int fileSize;string fileSeed;if(!TryGetMapIdentity(candidates[0].Name,out fileSize,out fileSeed))throw exactMapMissing??new FileNotFoundException("The only same-size map has no verifiable filename identity.");
      string explanation="Rust+ reports seed "+seed+", while the only local "+size+"-size map is labeled seed "+fileSeed+":\n\n"+candidates[0].Name+"\n\nYou confirmed this file was downloaded after joining the paired server. Upload it anyway? The server will mark the seed mismatch as user-confirmed; verify the map alignment before relying on farming estimates.";
      if(MessageBox.Show(this,explanation,"Confirm map seed mismatch",MessageBoxButtons.YesNo,MessageBoxIcon.Warning)!=DialogResult.Yes)throw new OperationCanceledException("Map upload cancelled. No data was sent.");
      file=candidates[0].FullName;seedOverride=true;
     }
     status.Text="Uploading the matching map file and calculating farming spawns…";
     stage="uploading the map file";
     using(var request=new HttpRequestMessage(HttpMethod.Post,new Uri(baseUri,"/api/resources/map-sync")))
     using(var stream=File.OpenRead(file))
     using(var content=new StreamContent(stream)){
      request.Headers.Authorization=new AuthenticationHeaderValue("Bearer",token);
      request.Headers.Add("X-Map-Filename",Uri.EscapeDataString(Path.GetFileName(file)));
      if(seedOverride)request.Headers.Add("X-Map-Seed-Override","user-confirmed");
      content.Headers.ContentType=new MediaTypeHeaderValue("application/octet-stream");request.Content=content;
      using(var result=await client.SendAsync(request,HttpCompletionOption.ResponseContentRead)){
       string message=await result.Content.ReadAsStringAsync();if(!result.IsSuccessStatusCode)throw new Exception("Map upload failed. "+message);
       if(seedOverride){mapCode.Clear();status.Text="Map synced with a confirmed seed mismatch. Please verify the rendered map alignment before using farming estimates.";status.ForeColor=Color.FromArgb(255,190,110);return;}
      }
     }
    }
   }
   mapCode.Clear();status.Text="Map synced successfully. Refresh the website heatmap to view farming spawn estimates.";status.ForeColor=Color.FromArgb(130,210,150);
  }catch(OperationCanceledException ex){status.Text=ex.Message;status.ForeColor=Color.FromArgb(169,171,180);}
  catch(Exception ex){string detail=ExceptionDetail(ex);detail=detail.Length>320?detail.Substring(0,320):detail;status.Text="Map sync failed while "+stage+": "+detail;status.ForeColor=Color.FromArgb(255,160,130);}
  finally{fetchMap.Enabled=mapCode.Enabled=url.Enabled=true;}
 }
 internal static string FailureText(string value){switch(value){case "browser":return "Chrome or Edge was not found. Install one, then reopen Connect.";case "browser-start":return "Chrome/Edge could not open. Close its login window and retry.";case "timeout":return "A network or Steam login request timed out. Retry with a fresh code.";case "network":return "A required service could not be reached. Check your internet connection and retry.";case "http-400":case "http-401":case "http-403":return "A service rejected the request. If Steam login finished, create a new import code in website Admin.";case "http-429":return "A service is rate limiting requests. Wait before retrying.";case "registration":return "Push registration did not complete. Retry later.";case "runtime":return "The bundled helper could not start. Reinstall the latest Connect installer.";default:return "Check Chrome/Edge, the application URL and a fresh code. Failed at step "+value+".";}}
 void FailedStart(string message){timer.Stop();if(worker!=null){worker.Dispose();worker=null;}phase=0;connect.Text="Connect with Steam";connect.Enabled=url.Enabled=code.Enabled=true;status.Text=message;status.ForeColor=Color.FromArgb(255,160,130);}
 void Start(object sender,EventArgs e){if(worker==null&&String.IsNullOrWhiteSpace(code.Text)){try{ValidateUrl();status.Text="Open Admin on the website and choose Connect Rust account.";}catch(Exception ex){status.Text=ex.Message;}return;}if(worker!=null){try{worker.StandardInput.WriteLine("cancel");worker.StandardInput.Flush();cancelling=true;connect.Enabled=false;status.Text="Cancelling and cleaning up the login browser...";}catch{status.Text="The login is finishing. Please wait.";}return;}try{
  string target=ValidateUrl();if(!System.Text.RegularExpressions.Regex.IsMatch(code.Text.Trim(),"^[A-Za-z0-9_-]{40,50}$")){code.Focus();throw new Exception("No valid import code. Open the website, choose Admin, create a one-time code and paste it above. Steam sign-in on the website alone is not enough.");}
  string helper=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"rustplus-config.mjs");if(!File.Exists(helper))throw new Exception("Keep rustplus-config.mjs beside this executable.");
  string bundledNode=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"node.exe");
  var start=new ProcessStartInfo(File.Exists(bundledNode)?bundledNode:"node");start.UseShellExecute=false;start.CreateNoWindow=true;
  start.Arguments="--input-type=module -e \"import {pathToFileURL} from 'node:url';try{const {main}=await import(pathToFileURL(process.env.ORP_HELPER).href);const code=process.env.ORP_CODE;delete process.env.ORP_CODE;const abort=new AbortController();process.stdin.on('data',()=>abort.abort());const log=m=>{m=String(m);const step=/^([1-4])\\/4/.exec(m);if(step){console.log(step[1]);return;}if(m.includes('No Chrome/Edge found'))console.log('ERROR:browser');else if(m.startsWith('Failed:')){const http=/HTTP ([0-9]{3})/.exec(m);console.log('ERROR:'+(http?'http-'+http[1]:/timed out|timeout/i.test(m)?'timeout':/browser/i.test(m)?'browser-start':/fetch failed|network/i.test(m)?'network':'registration'));}};process.exitCode=await main(['--app',process.env.ORP_TARGET,'--code',code],{signal:abort.signal,log});process.stdin.destroy();}catch{console.log('ERROR:runtime');process.exitCode=1;}\"";
  start.RedirectStandardInput=true;start.RedirectStandardOutput=true;start.RedirectStandardError=true;
  start.EnvironmentVariables["ORP_HELPER"]=helper;start.EnvironmentVariables["ORP_TARGET"]=target;start.EnvironmentVariables["ORP_CODE"]=code.Text.Trim();
  phase=0;failure="0";cancelling=false;worker=new Process();worker.StartInfo=start;worker.OutputDataReceived+=(s,args)=>{int value;if(int.TryParse(args.Data,out value)&&value>=1&&value<=4){phase=value;failure=value.ToString();}else if(args.Data!=null&&args.Data.StartsWith("ERROR:"))failure=args.Data.Substring(6);};worker.ErrorDataReceived+=(s,args)=>{if(args.Data!=null)failure="runtime";};
  worker.Start();worker.BeginOutputReadLine();worker.BeginErrorReadLine();start.EnvironmentVariables.Remove("ORP_CODE");code.Clear();url.Enabled=code.Enabled=false;connect.Text="Cancel connection";connect.Enabled=true;status.ForeColor=Color.FromArgb(169,171,180);status.Text="Starting push registration. The Steam browser opens after registration finishes.";timer.Start();
 }catch(System.ComponentModel.Win32Exception){FailedStart("Node.js could not start. Install Node.js 22 or newer, then reopen Connect.");}
 catch(Exception ex){FailedStart(ex.Message);}}
 [STAThread] static void Main(string[] args){Application.EnableVisualStyles();Application.SetCompatibleTextRenderingDefault(false);Application.Run(new ConnectWindow(args));}
}
