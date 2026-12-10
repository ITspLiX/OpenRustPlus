[CmdletBinding()]
param(
  [Parameter(Mandatory=$true)][ValidatePattern('^[A-Fa-f0-9]{40}$')][string]$CertificateThumbprint,
  [Parameter(Mandatory=$true)][string]$TimestampUrl,
  [string]$SignToolPath = 'signtool.exe',
  [Parameter(Mandatory=$true)][string]$LiteralPath
)
$ErrorActionPreference = 'Stop'
$timestamp = [Uri]$TimestampUrl
if (!$timestamp.IsAbsoluteUri -or $timestamp.Scheme -ne 'https' -or $timestamp.UserInfo -or $timestamp.Fragment) { throw 'Use an HTTPS timestamp service URL.' }
$certificate = Get-Item -LiteralPath ("Cert:\CurrentUser\My\" + $CertificateThumbprint)
if (!$certificate.HasPrivateKey -or $certificate.NotAfter -le (Get-Date)) { throw 'An unexpired code-signing certificate with private-key access is required.' }
$eku = $certificate.Extensions | Where-Object { $_.Oid.Value -eq '2.5.29.37' }
if (!$eku -or !($eku.EnhancedKeyUsages | Where-Object { $_.Value -eq '1.3.6.1.5.5.7.3.3' })) { throw 'Certificate is not authorized for code signing.' }
$file = (Get-Item -LiteralPath $LiteralPath).FullName
if ([IO.Path]::GetExtension($file) -notin @('.exe','.dll')) { throw 'Sign only executable artifacts.' }
$tool = (Get-Command $SignToolPath -CommandType Application).Source
& $tool sign /sha1 $CertificateThumbprint /fd SHA256 /tr $TimestampUrl /td SHA256 $file
if ($LASTEXITCODE -ne 0) { throw 'SignTool failed. Release must not be published.' }
$signature = Get-AuthenticodeSignature -LiteralPath $file
if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Thumbprint -ne $CertificateThumbprint -or !$signature.TimeStamperCertificate) { throw 'Trusted, timestamped signature verification failed. Release must not be published.' }
Write-Output ('Verified signed artifact: ' + [IO.Path]::GetFileName($file))
