using System;
using System.Reflection;
using System.Windows.Forms;
public static class ConnectChecks {
 [STAThread] public static void Main() {
  using(var form=new ConnectWindow()) {
   var flags=BindingFlags.Instance|BindingFlags.NonPublic;
   var field=(TextBox)typeof(ConnectWindow).GetField("url",flags).GetValue(form);
   if(field.Text!="https://example.com")throw new Exception("Server profile was not loaded");
   var validate=typeof(ConnectWindow).GetMethod("ValidateUrl",flags);
   foreach(var input in new[]{"https://example.com","http://localhost:8080","http://127.0.0.1:18082","http://[::1]:8080"}) {
    field.Text=input;try{validate.Invoke(form,null);}catch(Exception ex){var u=new Uri(input);throw new Exception("Allowed URL rejected: "+input+" host="+u.Host+" user="+u.UserInfo+" scheme="+u.Scheme,ex);}
   }
   foreach(var input in new[]{"","http://example.com","file:///C:/test","javascript:alert(1)","https://user:secret@example.com"}) {
    field.Text=input;bool rejected=false;try{validate.Invoke(form,null);}catch(TargetInvocationException){rejected=true;}
    if(!rejected)throw new Exception("Unsafe URL accepted: "+input);
   }
   if(form.AcceptButton==null)throw new Exception("Enter key action missing");
   var mapMatch=typeof(ConnectWindow).GetMethod("MapFilenameMatches",flags|BindingFlags.Static);
   if(!(bool)mapMatch.Invoke(null,new object[]{"procedural__3750_VQjC2Vuua0GICVe8ee5a8w_2308958058.map",3750,"2308958058"}))throw new Exception("Connect did not match the current Rust cache filename.");
   if(!(bool)mapMatch.Invoke(null,new object[]{"proceduralmap.4500.1790876619606.289_ae2be913c7f7a7e514f4fac6081aba2f_3214159651.map",4500,"1790876619606"}))throw new Exception("Connect did not match a legacy Rust map filename.");
   if((bool)mapMatch.Invoke(null,new object[]{"procedural__3750_other_123.map",3750,"2308958058"}))throw new Exception("Connect accepted a different server seed.");
   var mapIdentity=typeof(ConnectWindow).GetMethod("TryGetMapIdentity",flags|BindingFlags.Static);
   object[] parsedIdentity={"procedural__3750_VQjC2Vuua0GICVe8ee5a8w_2308958058.map",0,null};
   if(!(bool)mapIdentity.Invoke(null,parsedIdentity)||!Equals(parsedIdentity[1],3750)||!Equals(parsedIdentity[2],"2308958058"))throw new Exception("Connect did not parse the local cache map identity.");
   try{typeof(ConnectWindow).GetMethod("FindMatchingMapFile",flags|BindingFlags.Static,null,new[]{typeof(System.Collections.Generic.IEnumerable<string>),typeof(int),typeof(string)},null).Invoke(null,new object[]{new string[0],3750,"2308958058"});throw new Exception("Connect accepted a map search with no matching file.");}
   catch(TargetInvocationException ex){if(ex.InnerException==null||!ex.InnerException.Message.Contains("size 3750, seed 2308958058"))throw new Exception("Connect did not show the server map identity when no map matched.",ex);}
   var exceptionDetail=typeof(ConnectWindow).GetMethod("ExceptionDetail",flags|BindingFlags.Static);
   string detailed=(string)exceptionDetail.Invoke(null,new object[]{new Exception("request failed",new System.Net.WebException("TLS handshake failed"))});
   if(!detailed.Contains("request failed")||!detailed.Contains("TLS handshake failed"))throw new Exception("Connect hid the underlying network error.");
   var parseLibraries=typeof(ConnectWindow).GetMethod("ParseSteamLibraryPaths",flags|BindingFlags.Static);
   var libraries=(System.Collections.Generic.IEnumerable<string>)parseLibraries.Invoke(null,new object[]{"\"libraryfolders\" { \"0\" { \"path\" \"C:\\\\Program Files (x86)\\\\Steam\" } \"1\" { \"path\" \"D:\\\\SteamLibrary\" } }"});
   if(!System.Linq.Enumerable.SequenceEqual(libraries,new[]{@"C:\Program Files (x86)\Steam",@"D:\SteamLibrary"}))throw new Exception("Connect did not read Steam library paths correctly.");
   if(System.IO.Directory.Exists(@"B:\ORP\maps")){
    var additional=(System.Collections.Generic.IEnumerable<string>)typeof(ConnectWindow).GetMethod("FindAdditionalMapDirectories",flags|BindingFlags.Static).Invoke(null,null);
    string found=(string)typeof(ConnectWindow).GetMethod("FindMatchingMapFile",flags|BindingFlags.Static,null,new[]{typeof(System.Collections.Generic.IEnumerable<string>),typeof(int),typeof(string),typeof(System.Collections.Generic.IEnumerable<string>)},null).Invoke(null,new object[]{new string[0],3750,"2308958058",additional});
    if(!String.Equals(found,@"B:\ORP\maps\procedural__3750_VQjC2Vuua0GICVe8ee5a8w_2308958058.map",StringComparison.OrdinalIgnoreCase))throw new Exception("Connect did not find the supplied Rust map in B:\\ORP\\maps.");
   }
   string steamRoot=System.IO.Path.Combine(System.IO.Path.GetTempPath(),"orp-steam-map-test-"+Guid.NewGuid().ToString("N"));
   try{
    string maps=System.IO.Path.Combine(steamRoot,"steamapps","common","Rust","maps");System.IO.Directory.CreateDirectory(maps);
    string wrong=System.IO.Path.Combine(maps,"procedural__3750_wrong_123.map"),old=System.IO.Path.Combine(maps,"procedural__3750_map-id_2308958058.map"),newer=System.IO.Path.Combine(maps,"proceduralmap.3750.2308958058.290_hash.map");
    System.IO.File.WriteAllText(wrong,"wrong");System.IO.File.WriteAllText(old,"old");System.IO.File.SetLastWriteTimeUtc(old,DateTime.UtcNow.AddDays(-1));System.IO.File.WriteAllText(newer,"new");
    var findMap=typeof(ConnectWindow).GetMethod("FindMatchingMapFile",flags|BindingFlags.Static,null,new[]{typeof(System.Collections.Generic.IEnumerable<string>),typeof(int),typeof(string)},null);
    string selected=(string)findMap.Invoke(null,new object[]{new[]{steamRoot},3750,"2308958058"});
    if(selected!=newer)throw new Exception("Connect did not auto-select the matching server map from a Steam library.");
    string customMaps=System.IO.Path.Combine(steamRoot,"OpenRustPlusMaps");System.IO.Directory.CreateDirectory(customMaps);
    string custom=System.IO.Path.Combine(customMaps,"procedural__3750_VQjC2Vuua0GICVe8ee5a8w_2308958058.map");System.IO.File.WriteAllText(custom,"custom folder");
    var findCustom=typeof(ConnectWindow).GetMethod("FindMatchingMapFile",flags|BindingFlags.Static,null,new[]{typeof(System.Collections.Generic.IEnumerable<string>),typeof(int),typeof(string),typeof(System.Collections.Generic.IEnumerable<string>)},null);
    selected=(string)findCustom.Invoke(null,new object[]{new string[0],3750,"2308958058",new[]{customMaps}});
    if(selected!=custom)throw new Exception("Connect did not auto-select a matching map from an OpenRustPlus maps folder.");
    string onlyMismatch=System.IO.Path.Combine(customMaps,"procedural__3750_local-map_2308958058.map");System.IO.File.WriteAllText(onlyMismatch,"confirmed mismatch candidate");
    var findSameSize=typeof(ConnectWindow).GetMethod("FindSameSizeMapFiles",flags|BindingFlags.Static,null,new[]{typeof(System.Collections.Generic.IEnumerable<string>),typeof(int),typeof(System.Collections.Generic.IEnumerable<string>)},null);
    var sameSize=(System.Collections.Generic.List<System.IO.FileInfo>)findSameSize.Invoke(null,new object[]{new string[0],3750,new[]{customMaps}});
    if(sameSize.Count!=1||!String.Equals(sameSize[0].FullName,onlyMismatch,StringComparison.OrdinalIgnoreCase))throw new Exception("Connect did not identify the sole same-size map for explicit confirmation.");
   }finally{if(System.IO.Directory.Exists(steamRoot))System.IO.Directory.Delete(steamRoot,true);}
   var parseLink=typeof(ConnectWindow).GetMethod("TryParseMapSyncLink",flags|BindingFlags.Static);
   object[] linkArgs={"openrustplus://mapsync?app=https%3A%2F%2Fexample.com&code="+new string('a',43),null,null};
   if(!(bool)parseLink.Invoke(null,linkArgs)||!Equals(linkArgs[1],"https://example.com/")||!Equals(linkArgs[2],new string('a',43)))throw new Exception("The Connect map sync link was not parsed safely.");
   foreach(string badLink in new[]{"openrustplus://other?app=https%3A%2F%2Fexample.com&code="+new string('a',43),"openrustplus://mapsync?app=file%3A%2F%2F%2FC%3A%2F&code="+new string('a',43),"openrustplus://mapsync?app=https%3A%2F%2Fexample.com&code=short"}){linkArgs=new object[]{badLink,null,null};if((bool)parseLink.Invoke(null,linkArgs))throw new Exception("Connect accepted an unsafe map sync link.");}
   field.Text="https://example.com";
   var code=(TextBox)typeof(ConnectWindow).GetField("code",flags).GetValue(form);
   code.Text=new string('a',43);
   typeof(ConnectWindow).GetMethod("Start",flags).Invoke(form,new object[]{null,EventArgs.Empty});
   var worker=(System.Diagnostics.Process)typeof(ConnectWindow).GetField("worker",flags).GetValue(form);
   if(worker==null||!worker.WaitForExit(10000))throw new Exception("Mock helper did not finish");
   worker.WaitForExit();
   if(worker.ExitCode!=0)throw new Exception("Mock helper rejected handoff");
   if(code.Text!="")throw new Exception("Code field was not cleared");
   if((int)typeof(ConnectWindow).GetField("phase",flags).GetValue(form)!=4)throw new Exception("Progress was not received");
   var timer=(Timer)typeof(ConnectWindow).GetField("timer",flags).GetValue(form);
   typeof(Timer).GetMethod("OnTick",flags).Invoke(timer,new object[]{EventArgs.Empty});
   if(!code.Enabled||!field.Enabled||!form.AcceptButton.Equals(typeof(ConnectWindow).GetField("connect",flags).GetValue(form)))throw new Exception("Form did not recover after success");
   var status=(Label)typeof(ConnectWindow).GetField("status",flags).GetValue(form);
   if(!status.Text.StartsWith("Configuration imported."))throw new Exception("Missing success status");
   code.Text="";
   typeof(ConnectWindow).GetMethod("Start",flags).Invoke(form,new object[]{null,EventArgs.Empty});
   if(typeof(ConnectWindow).GetField("worker",flags).GetValue(form)!=null||!status.Text.Contains("Connect Rust account"))throw new Exception("Missing-code explanation not visible");
   foreach(var diagnostic in new[]{new[]{"d","Chrome or Edge was not found"},new[]{"e","A service rejected the request"}}) {
    code.Text=new string(diagnostic[0][0],43);
    typeof(ConnectWindow).GetMethod("Start",flags).Invoke(form,new object[]{null,EventArgs.Empty});
    worker=(System.Diagnostics.Process)typeof(ConnectWindow).GetField("worker",flags).GetValue(form);
    if(worker==null||!worker.WaitForExit(10000))throw new Exception("Diagnostic helper did not finish");worker.WaitForExit();
    typeof(Timer).GetMethod("OnTick",flags).Invoke(timer,new object[]{EventArgs.Empty});
    if(!status.Text.Contains(diagnostic[1]))throw new Exception("Lost specific helper failure: "+status.Text);
    if(diagnostic[0]=="e"&&(int)typeof(ConnectWindow).GetField("phase",flags).GetValue(form)!=1)throw new Exception("Error was counted as a progress stage");
   }
   Console.WriteLine("PASS: missing-code guidance and browser/service errors are visible; errors do not advance progress.");
   code.Text=new string('b',43);
   typeof(ConnectWindow).GetMethod("Start",flags).Invoke(form,new object[]{null,EventArgs.Empty});
   worker=(System.Diagnostics.Process)typeof(ConnectWindow).GetField("worker",flags).GetValue(form);
   if(worker==null||!worker.WaitForExit(10000))throw new Exception("Rejected mock helper did not finish");
   worker.WaitForExit();
   if(worker.ExitCode==0)throw new Exception("Failure case unexpectedly succeeded");
   typeof(Timer).GetMethod("OnTick",flags).Invoke(timer,new object[]{EventArgs.Empty});
   if(!code.Enabled||!field.Enabled||!status.Text.StartsWith("Connection failed."))throw new Exception("Failure did not permit retry");
   code.Text=new string('c',43);
   typeof(ConnectWindow).GetMethod("Start",flags).Invoke(form,new object[]{null,EventArgs.Empty});
   worker=(System.Diagnostics.Process)typeof(ConnectWindow).GetField("worker",flags).GetValue(form);
   typeof(ConnectWindow).GetMethod("Start",flags).Invoke(form,new object[]{null,EventArgs.Empty});
   if(!worker.WaitForExit(10000))throw new Exception("Cancellation did not reach the helper");
   worker.WaitForExit();
   typeof(Timer).GetMethod("OnTick",flags).Invoke(timer,new object[]{EventArgs.Empty});
   if(!code.Enabled||!field.Enabled)throw new Exception("Cancellation did not restore the form");
   Console.WriteLine("PASS: cancellation signal reaches Node and restores the launcher.");
   string oldPath=Environment.GetEnvironmentVariable("PATH");
   try {
    Environment.SetEnvironmentVariable("PATH","");
    code.Text=new string('a',43);
    typeof(ConnectWindow).GetMethod("Start",flags).Invoke(form,new object[]{null,EventArgs.Empty});
    worker=(System.Diagnostics.Process)typeof(ConnectWindow).GetField("worker",flags).GetValue(form);
    if(System.IO.File.Exists(System.IO.Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"node.exe"))) {
     if(worker==null||!worker.WaitForExit(10000))throw new Exception("Bundled runtime failed without PATH");worker.WaitForExit();
     if(worker.ExitCode!=0)throw new Exception("Portable handoff failed");
     typeof(Timer).GetMethod("OnTick",flags).Invoke(timer,new object[]{EventArgs.Empty});
     if(!code.Enabled||!field.Enabled||!status.Text.StartsWith("Configuration imported."))throw new Exception("Portable handoff did not restore the form");
     Console.WriteLine("PASS: portable launcher completes handoff with an empty PATH.");
    } else {
     if(worker!=null)throw new Exception("Failed Node launch left a process reference");
     if(!code.Enabled||!field.Enabled||!status.Text.StartsWith("Node.js could not start."))throw new Exception("Missing Node did not recover cleanly");
    }
   } finally { Environment.SetEnvironmentVariable("PATH",oldPath); }
   Console.WriteLine("PASS: native form construction, Enter action, 4 allowed URLs, 5 rejected URLs.");
   Console.WriteLine("PASS: native Node handoff, code clearing, four progress stages, success and failure recovery.");
  }
  string profile=System.IO.Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"OpenRustPlus-server.json");
  foreach(var content in new[]{"not json","{\"appUrl\":\"http://example.com\"}","{\"appUrl\":\"https://user:secret@example.com\"}",new string('x',4097)}) {
   System.IO.File.WriteAllText(profile,content);
   using(var form=new ConnectWindow()) {
    var field=(TextBox)typeof(ConnectWindow).GetField("url",BindingFlags.Instance|BindingFlags.NonPublic).GetValue(form);
    if(field.Text!="")throw new Exception("Invalid server profile was accepted");
   }
  }
  Console.WriteLine("PASS: server profile prefill and rejection of malformed, unsafe and oversized profiles.");
 }
}
