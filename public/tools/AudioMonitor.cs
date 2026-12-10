using System;
using System.Collections.Generic;
using System.Linq;
using System.IO;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Diagnostics;
using System.Drawing;
using System.Windows.Forms;
using System.Web.Script.Serialization;
using NAudio.Wave;

public sealed class SoundReference {public string id;public string sourceClip;public double[][] frames;}
public sealed class SoundReferenceFile {public int sampleRate;public int frameSize;public int hopSize;public int bands;public SoundReference[] references;}
public sealed class SoundMatcher {
 readonly SoundReference[] references;readonly List<float> input=new List<float>();readonly List<double[]> history=new List<double[]>();readonly double[] coefficients=new double[32],window=new double[1024];readonly Dictionary<string,DateTime> last=new Dictionary<string,DateTime>();
 public event Action<string,double> Detected;
 public SoundMatcher(SoundReference[] refs){references=refs;for(int i=0;i<32;i++)coefficients[i]=2*Math.Cos(2*Math.PI*160*Math.Pow(5000.0/160,i/31.0)/11025);for(int i=0;i<1024;i++)window[i]=.5-.5*Math.Cos(2*Math.PI*i/1023.0);}
 public double[] Features(float[] samples){
  var vector=new double[32];for(int b=0;b<32;b++){double s1=0,s2=0;for(int j=0;j<1024;j++){double s=samples[j]*window[j]+coefficients[b]*s1-s2;s2=s1;s1=s;}vector[b]=Math.Log(1+Math.Max(0,s1*s1+s2*s2-coefficients[b]*s1*s2));}
  double mean=vector.Average(),sum=0;for(int b=0;b<32;b++){vector[b]-=mean;sum+=vector[b]*vector[b];}double norm=Math.Sqrt(sum);if(norm>1e-9)for(int b=0;b<32;b++)vector[b]/=norm;return vector;
 }
 public void Reset(){input.Clear();history.Clear();}
 public void Push(float sample){input.Add(sample);if(input.Count<1024)return;var frame=input.Take(1024).ToArray();input.RemoveRange(0,512);double energy=frame.Sum(x=>(double)x*x)/1024;history.Add(energy>.000001?Features(frame):new double[32]);if(history.Count>64)history.RemoveAt(0);if(history.Count<64)return;
  foreach(var reference in references){if(reference.frames.Length!=64)continue;double score=0;int good=0;for(int i=0;i<64;i++){double dot=0;for(int b=0;b<32;b++)dot+=history[i][b]*reference.frames[i][b];score+=dot;if(dot>.8)good++;}score/=64;if(score>=.94&&good>=60&&(!last.ContainsKey(reference.id)||(DateTime.UtcNow-last[reference.id]).TotalSeconds>120)){last[reference.id]=DateTime.UtcNow;if(Detected!=null)Detected(reference.id,Math.Min(1,score));}}
 }
}
public sealed class SoundWindow:Form {
 readonly TextBox address=new TextBox(),code=new TextBox();readonly Label status=new Label();readonly Button start=new Button();readonly CheckBox consent=new CheckBox();readonly SoundMatcher matcher;WasapiLoopbackCapture capture;readonly Timer alive=new Timer();double accumulator;int accumulated;double phase;bool reporting;DateTime began;
 public SoundWindow(){Text="OpenRustPlus · Sound Events (Beta)";ClientSize=new Size(480,470);BackColor=Color.FromArgb(24,25,29);ForeColor=Color.White;Font=new Font("Segoe UI",10);FormBorderStyle=FormBorderStyle.FixedDialog;MaximizeBox=false;
  var f=new JavaScriptSerializer{MaxJsonLength=2000000}.Deserialize<SoundReferenceFile>(File.ReadAllText(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"audio-fingerprints.json")));matcher=new SoundMatcher(f.references);matcher.Detected+=OnDetected;
  LabelAt("Local game sound detection · Beta",20,15,440,30);LabelAt("Matches five original Rust event sounds. Other programs playing the same sound can also match. No audio is saved or uploaded; only possible event labels are sent.",20,52,440,68);
  LabelAt("Web application HTTPS URL",20,128,440,25);address.SetBounds(20,154,440,28);Controls.Add(address);LabelAt("One-hour sound link code from Events on the website",20,190,440,25);code.SetBounds(20,218,440,28);code.UseSystemPasswordChar=true;Controls.Add(code);
  consent.SetBounds(20,264,440,50);consent.Text="I agree to locally monitor ALL audio on the default output device while Rust runs (not microphone input).";Controls.Add(consent);
  start.Text="Start local detection";start.SetBounds(20,324,440,40);start.Click+=(s,e)=>Toggle();Controls.Add(start);status.SetBounds(20,378,440,72);status.Text="Stopped. Nothing is being captured.";Controls.Add(status);
  try{var p=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"OpenRustPlus-server.json");if(File.Exists(p))address.Text=new JavaScriptSerializer().Deserialize<Dictionary<string,string>>(File.ReadAllText(p))["appUrl"];}catch{}
  string linkedApp=Environment.GetEnvironmentVariable("ORP_AUDIO_APP"),linkedToken=Environment.GetEnvironmentVariable("ORP_AUDIO_LINK");Environment.SetEnvironmentVariable("ORP_AUDIO_APP",null);Environment.SetEnvironmentVariable("ORP_AUDIO_LINK",null);
  if(!String.IsNullOrEmpty(linkedApp)){address.Text=linkedApp;code.Text=linkedToken??"";}
  code.Visible=false;foreach(Control item in Controls)if(item is Label&&item.Top==190)item.Text="Start this monitor from Events on the website. No code entry.";
  alive.Interval=2000;alive.Tick+=(s,e)=>{if(capture!=null&&(!RustRunning()||(DateTime.UtcNow-began).TotalHours>=1)){Stop();status.Text="Stopped: Rust closed or the one-hour sound link expired.";}};alive.Start();FormClosed+=(s,e)=>{Stop();alive.Dispose();};
 }
 static bool RustRunning(){var processes=Process.GetProcessesByName("RustClient");bool running=processes.Length>0;foreach(var p in processes)p.Dispose();return running;}
 void LabelAt(string text,int x,int y,int w,int h){var label=new Label{Text=text};label.SetBounds(x,y,w,h);Controls.Add(label);}
 void Toggle(){if(capture!=null){Stop();return;}try{
  var uri=new Uri(address.Text.Trim());if(uri.Scheme!="https"||!string.IsNullOrEmpty(uri.UserInfo)||uri.AbsolutePath!="/"||!string.IsNullOrEmpty(uri.Query)||!string.IsNullOrEmpty(uri.Fragment))throw new Exception("Enter only the HTTPS application origin.");
  if(!System.Text.RegularExpressions.Regex.IsMatch(code.Text.Trim(),"^[A-Za-z0-9_-]{43}$"))throw new Exception("Open Events on your website and choose Link Connect sound events.");if(!consent.Checked)throw new Exception("Read and enable the local-output consent checkbox first.");if(!RustRunning())throw new Exception("Start Rust first. Detection only runs while RustClient is running.");
  matcher.Reset();began=DateTime.UtcNow;accumulator=0;accumulated=0;phase=0;capture=new WasapiLoopbackCapture();if(capture.WaveFormat.BitsPerSample!=32||(capture.WaveFormat.Encoding!=WaveFormatEncoding.IeeeFloat&&!(capture.WaveFormat is WaveFormatExtensible&&((WaveFormatExtensible)capture.WaveFormat).SubFormat==new Guid("00000003-0000-0010-8000-00aa00389b71"))))throw new Exception("This audio device format is unsupported. Use a standard Windows shared-mode output.");capture.DataAvailable+=OnAudio;capture.RecordingStopped+=(s,e)=>{if(e.Exception!=null&&!IsDisposed&&IsHandleCreated)BeginInvoke(new Action(()=>{Stop();status.Text="Audio capture stopped: "+e.Exception.Message;}));};capture.StartRecording();start.Text="Stop detection";address.Enabled=code.Enabled=consent.Enabled=false;status.Text="Listening locally. Audio is never saved or uploaded.";
 }catch(Exception ex){Stop();status.Text=ex.Message;}}
 void OnAudio(object sender,WaveInEventArgs e){var c=capture;if(c==null)return;var f=c.WaveFormat;int bytes=f.BitsPerSample/8,step=bytes*f.Channels;bool floating=f.Encoding==WaveFormatEncoding.IeeeFloat||(f is WaveFormatExtensible&&((WaveFormatExtensible)f).SubFormat==new Guid("00000003-0000-0010-8000-00aa00389b71"));
  if(!floating||bytes!=4)return;
  for(int i=0;i+step<=e.BytesRecorded;i+=step){double sample=0;for(int channel=0;channel<f.Channels;channel++)sample+=BitConverter.ToSingle(e.Buffer,i+channel*4);accumulator+=sample/f.Channels;accumulated++;phase+=11025;if(phase>=f.SampleRate){phase-=f.SampleRate;matcher.Push((float)(accumulator/accumulated));accumulator=0;accumulated=0;}}
 }
 void OnDetected(string kind,double score){if(IsDisposed||!IsHandleCreated)return;BeginInvoke(new Action(async()=>{if(reporting||capture==null)return;reporting=true;try{using(var client=new HttpClient(new HttpClientHandler{AllowAutoRedirect=false})){client.Timeout=TimeSpan.FromSeconds(12);client.DefaultRequestHeaders.Authorization=new AuthenticationHeaderValue("Bearer",code.Text.Trim());var json=new JavaScriptSerializer().Serialize(new{kind=kind,similarity=score});using(var response=await client.PostAsync(address.Text.Trim().TrimEnd('/')+"/api/audio/events",new StringContent(json,System.Text.Encoding.UTF8,"application/json"))){if(response.IsSuccessStatusCode)status.Text="Possible "+kind+" sound · "+Math.Round(score*100)+"% similarity. Sent as an unverified audio observation.";else{Stop();status.Text="Sound link rejected ("+(int)response.StatusCode+"). Create a fresh code on the website.";}}}}catch{status.Text="Event upload failed. Check your connection. Audio remains local.";}finally{reporting=false;}}));}
 void Stop(){var c=capture;capture=null;if(c!=null){try{c.StopRecording();}catch{}c.Dispose();}start.Text="Start local detection";address.Enabled=code.Enabled=consent.Enabled=true;status.Text="Stopped. Nothing is being captured.";}
 [STAThread]static void Main(){System.Net.ServicePointManager.SecurityProtocol=System.Net.SecurityProtocolType.Tls12;Application.EnableVisualStyles();try{Application.Run(new SoundWindow());}catch(Exception e){MessageBox.Show("Sound monitor could not start: "+e.Message);}}
}
