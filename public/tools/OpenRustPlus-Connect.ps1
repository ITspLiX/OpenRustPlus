param([string]$AppUrl = '')
Add-Type -AssemblyName PresentationFramework
$helper = Join-Path $PSScriptRoot 'rustplus-config.mjs'
[xml]$layout = @'
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation" Title="OpenRustPlus Connect" Width="480" Height="550" ResizeMode="CanMinimize" WindowStartupLocation="CenterScreen" Background="#18191D" Foreground="#F0F0F2" FontFamily="Segoe UI">
 <Window.Resources>
  <Style TargetType="Button">
   <Setter Property="Background" Value="#C8C9CE"/><Setter Property="Foreground" Value="#18191D"/>
   <Setter Property="Padding" Value="20,12"/><Setter Property="Cursor" Value="Hand"/>
   <Setter Property="Template"><Setter.Value><ControlTemplate TargetType="Button"><Border Background="{TemplateBinding Background}" CornerRadius="12" Padding="{TemplateBinding Padding}"><ContentPresenter HorizontalAlignment="Center"/></Border><ControlTemplate.Triggers><Trigger Property="IsMouseOver" Value="True"><Setter Property="Background" Value="#E1E2E6"/></Trigger><Trigger Property="IsEnabled" Value="False"><Setter Property="Opacity" Value="0.5"/></Trigger></ControlTemplate.Triggers></ControlTemplate></Setter.Value></Setter>
  </Style>
  <Style TargetType="TextBox"><Setter Property="Background" Value="#26272D"/><Setter Property="Foreground" Value="#F0F0F2"/><Setter Property="CaretBrush" Value="White"/><Setter Property="BorderBrush" Value="#414249"/><Setter Property="Padding" Value="10"/><Setter Property="FontSize" Value="14"/></Style>
 </Window.Resources>
 <StackPanel Margin="30">
  <TextBlock Text="OPENRUSTPLUS" Foreground="#FF6A32" FontSize="13" FontWeight="Bold"/>
  <TextBlock Text="Connect your account" FontSize="26" FontWeight="SemiBold" Margin="0,18,0,8"/>
  <TextBlock Text="Sign in through Steam, then return to your web app." Foreground="#A9ABB4" TextWrapping="Wrap" Margin="0,0,0,24"/>
  <TextBlock Text="Web application URL" Margin="0,0,0,6"/>
  <TextBox Name="Url"/>
  <TextBlock Text="One-time import code" Margin="0,16,0,6"/>
  <TextBox Name="Code"/>
  <Button Name="Connect" Content="Connect with Steam" FontWeight="SemiBold" Margin="0,24,0,10"/>
  <Button Name="OpenApp" Content="Open web application"/>
  <TextBlock Name="Status" Text="Ready to connect" Foreground="#A9ABB4" TextWrapping="Wrap" Margin="0,22,0,0"/>
 </StackPanel>
</Window>
'@
$window = [Windows.Markup.XamlReader]::Load((New-Object System.Xml.XmlNodeReader $layout))
$url = $window.FindName('Url'); $url.Text = $AppUrl
$code = $window.FindName('Code'); $connect = $window.FindName('Connect')
$status = $window.FindName('Status')
$script:worker = $null
$script:progressRead = $null
$script:errorRead = $null
$timer = New-Object Windows.Threading.DispatcherTimer
$timer.Interval = [TimeSpan]::FromMilliseconds(400)
$timer.Add_Tick({
 if ($script:progressRead -and $script:progressRead.IsCompleted) {
  $line = $script:progressRead.Result
  if ($null -ne $line) {
   $steps = @('Registering push notifications...', 'Preparing the Rust+ connection...', 'Complete the Steam login in your browser...', 'Linking your Rust+ account...')
   $step = 0
   if ([int]::TryParse($line, [ref]$step) -and $step -ge 1 -and $step -le 4) { $status.Text = $steps[$step - 1] }
   $script:progressRead = $script:worker.StandardOutput.ReadLineAsync()
  } else { $script:progressRead = $null }
 }
 if ($script:worker -and $script:worker.HasExited) {
  $timer.Stop()
  $status.Text = if ($script:worker.ExitCode -eq 0) { 'Configuration imported. Open the web application to pair your Rust server.' } else { 'Connection failed. Check your URL and code, then try again. Chrome or Edge and Node.js 22+ are required.' }
  $script:worker.Dispose(); $script:worker = $null
  $script:progressRead = $null; $script:errorRead = $null
  $connect.IsEnabled = $true; $url.IsEnabled = $true; $code.IsEnabled = $true
 }
})
$validateUrl = {
 $target = $null
 if (![Uri]::TryCreate($url.Text.Trim(), [UriKind]::Absolute, [ref]$target) -or $target.UserInfo -or ($target.Scheme -ne 'https' -and !($target.Scheme -eq 'http' -and $target.Host -in @('localhost','127.0.0.1','[::1]')))) { throw 'Enter an HTTPS URL (HTTP is allowed only for localhost).' }
 return $target.AbsoluteUri
}
$window.FindName('OpenApp').Add_Click({
 try { Start-Process (& $validateUrl) } catch { $status.Text = $_.Exception.Message }
})
$connect.Add_Click({
 try {
  $target = & $validateUrl
  if ($code.Text.Trim() -notmatch '^[A-Za-z0-9_-]{40,50}$') { throw 'Paste a fresh one-time code from the web application.' }
  if (!(Test-Path -LiteralPath $helper)) { throw 'Keep this launcher next to rustplus-config.mjs.' }
  $node = (Get-Command node -ErrorAction Stop).Source
  $start = New-Object Diagnostics.ProcessStartInfo
  $start.FileName = $node
  $start.Arguments = '--input-type=module -e "import {pathToFileURL} from ''node:url''; const {main}=await import(pathToFileURL(process.env.ORP_HELPER).href); let step=0; const code=process.env.ORP_CODE; delete process.env.ORP_CODE; process.exitCode=await main([''--app'',process.env.ORP_TARGET,''--code'',code],{log:()=>console.log(++step)});"'
  $start.UseShellExecute = $false; $start.CreateNoWindow = $true
  $start.RedirectStandardOutput = $true; $start.RedirectStandardError = $true
  $start.EnvironmentVariables['ORP_HELPER'] = $helper
  $start.EnvironmentVariables['ORP_TARGET'] = $target
  $start.EnvironmentVariables['ORP_CODE'] = $code.Text.Trim()
  $start.EnvironmentVariables['LC_ALL'] = 'en'
  $script:worker = [Diagnostics.Process]::Start($start)
  $start.EnvironmentVariables.Remove('ORP_CODE')
  $script:progressRead = $script:worker.StandardOutput.ReadLineAsync()
  $script:errorRead = $script:worker.StandardError.ReadToEndAsync()
  $code.Clear(); $connect.IsEnabled = $false; $url.IsEnabled = $false; $code.IsEnabled = $false
  $status.Text = 'Connecting. Complete the Steam login in the browser that opens.'
  $timer.Start()
 } catch { $status.Text = $_.Exception.Message }
})
$window.Add_Closing({ param($sender,$event)
 if ($script:worker -and !$script:worker.HasExited) { $event.Cancel = $true; $status.Text = 'Finish or close the Steam login browser before closing Connect.' }
})
$null = $window.ShowDialog()
