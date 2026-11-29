$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = New-Object System.Text.UTF8Encoding($false)
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
try {
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class AbudInput {
 [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
 [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
 [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h,int cmd);
 [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr h);
 [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
 [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
 [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h,out uint pid);
 [DllImport("user32.dll")] public static extern short GetAsyncKeyState(int key);
 [StructLayout(LayoutKind.Sequential)] public struct INPUT { public uint type; public U data; }
 [StructLayout(LayoutKind.Explicit)] public struct U { [FieldOffset(0)] public KEYBDINPUT ki; [FieldOffset(0)] public MOUSEINPUT mi; }
 [StructLayout(LayoutKind.Sequential)] public struct KEYBDINPUT { public ushort vk, scan; public uint flags, time; public UIntPtr extra; }
 [StructLayout(LayoutKind.Sequential)] public struct MOUSEINPUT { public int dx,dy; public uint data,flags,time;public UIntPtr extra; }
 [DllImport("user32.dll",SetLastError=true)] static extern uint SendInput(uint count,INPUT[] data,int size);
 public static void TypeChar(IntPtr target,char ch) {
  if(GetForegroundWindow()!=target)throw new Exception("Fokus berpindah; pengetikan dihentikan. Sebagian teks mungkin sudah masuk.");
  foreach(int k in new int[]{16,17,18,91,92})if((GetAsyncKeyState(k)&0x8000)!=0)throw new Exception("Lepaskan tombol Shift/Ctrl/Alt/Windows sebelum pengetikan.");
  var input=new INPUT[2];input[0].type=1;input[0].data.ki.scan=ch;input[0].data.ki.flags=4;
  input[1]=input[0];input[1].data.ki.flags=6;
  if(SendInput(2,input,Marshal.SizeOf(typeof(INPUT)))!=2)throw new Exception("Windows menolak pengetikan; sebagian teks mungkin sudah masuk.");
 }
}
'@
 $request = [Console]::In.ReadToEnd() | ConvertFrom-Json
 if($request.mode -eq 'list') {
  $items = @(Get-Process -Name chrome,notepad -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | ForEach-Object {
   @{handle=$_.MainWindowHandle.ToInt64().ToString();pid=$_.Id;started=$_.StartTime.ToUniversalTime().Ticks.ToString();title=$_.MainWindowTitle;app=$_.ProcessName}
  })
  @{ok=$true;value=$items} | ConvertTo-Json -Depth 6 -Compress
 } elseif($request.mode -eq 'ocr') {
  # On-device text recognition (Windows.Media.Ocr, Windows 10+) of a PNG that ABUD wrote itself. Nothing leaves the PC.
  $path=[string]$request.path
  if($path -notmatch '^[A-Za-z]:\\.{1,1000}\.png$' -or -not (Test-Path -LiteralPath $path -PathType Leaf)){throw 'Path gambar OCR tidak valid.'}
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  $null=[Windows.Storage.StorageFile,Windows.Storage,ContentType=WindowsRuntime]
  $null=[Windows.Graphics.Imaging.BitmapDecoder,Windows.Graphics,ContentType=WindowsRuntime]
  $null=[Windows.Media.Ocr.OcrEngine,Windows.Foundation,ContentType=WindowsRuntime]
  $asTask=@([System.WindowsRuntimeSystemExtensions].GetMethods()|Where-Object{$_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'})[0]
  function AwaitOp($op,[Type]$type){$t=$asTask.MakeGenericMethod($type).Invoke($null,@($op));if(-not $t.Wait(15000)){throw 'OCR Windows melewati batas waktu.'};$t.Result}
  $engine=[Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
  if($null -eq $engine){throw 'OCR Windows tidak tersedia: tambahkan bahasa yang punya OCR (misalnya English) di Settings > Time & Language > Language.'}
  $file=AwaitOp ([Windows.Storage.StorageFile]::GetFileFromPathAsync($path)) ([Windows.Storage.StorageFile])
  $stream=AwaitOp ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
  try {
   $decoder=AwaitOp ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
   $bitmap=AwaitOp ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
   $w=[double]$bitmap.PixelWidth;$h=[double]$bitmap.PixelHeight
   if($w -gt [Windows.Media.Ocr.OcrEngine]::MaxImageDimension -or $h -gt [Windows.Media.Ocr.OcrEngine]::MaxImageDimension){throw 'Gambar terlalu besar untuk OCR Windows.'}
   $result=AwaitOp ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
   $lines=@(foreach($line in @($result.Lines)|Select-Object -First 400){
    $x1=1e9;$y1=1e9;$x2=0;$y2=0
    foreach($word in $line.Words){$r=$word.BoundingRect;$x1=[Math]::Min($x1,$r.X);$y1=[Math]::Min($y1,$r.Y);$x2=[Math]::Max($x2,$r.X+$r.Width);$y2=[Math]::Max($y2,$r.Y+$r.Height)}
    @{text=$line.Text;box=@([Math]::Round($x1/$w,3),[Math]::Round($y1/$h,3),[Math]::Round(($x2-$x1)/$w,3),[Math]::Round(($y2-$y1)/$h,3))}
   })
   @{ok=$true;value=@{engine='Windows.Media.Ocr ('+$engine.RecognizerLanguage.LanguageTag+')';lines=$lines}} | ConvertTo-Json -Depth 6 -Compress
  } finally { $stream.Dispose() }
 } elseif($request.mode -in @('network-gateway','network-public','network-dns')) {
  # Fixed read-only probes. Never return adapter identifiers, IPs or DNS answers.
  if($request.mode -eq 'network-dns') {
   $resolved=$false
   try {$lookup=[System.Net.Dns]::GetHostAddressesAsync('example.com');if($lookup.Wait(1500)){$resolved=@($lookup.Result | Where-Object {$_.AddressFamily -eq [System.Net.Sockets.AddressFamily]::InterNetwork}).Count -gt 0}}catch{}
   @{ok=$true;value=$resolved} | ConvertTo-Json -Compress
  } else {
   $target=$null
   if($request.mode -eq 'network-public'){$target=[System.Net.IPAddress]::Parse('1.1.1.1')}
   else {
    $gateways=@([System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces() | Where-Object {$_.OperationalStatus -eq [System.Net.NetworkInformation.OperationalStatus]::Up} | ForEach-Object {$_.GetIPProperties().GatewayAddresses} | ForEach-Object {$_.Address} | Where-Object {$_.AddressFamily -eq [System.Net.Sockets.AddressFamily]::InterNetwork -and -not $_.Equals([System.Net.IPAddress]::Any) -and -not [System.Net.IPAddress]::IsLoopback($_)} | Sort-Object IPAddressToString -Unique)
    if($gateways.Count -eq 1){$target=$gateways[0]}
   }
   if($null -eq $target){@{ok=$true;value=$null} | ConvertTo-Json -Compress}
   else {
    $ping=New-Object System.Net.NetworkInformation.Ping
    $samples=New-Object 'System.Collections.Generic.List[object]'
    try {for($i=0;$i -lt 5;$i++){
     $value=$null
     try {$reply=$ping.Send($target,800);if($reply.Status -eq [System.Net.NetworkInformation.IPStatus]::Success){$value=[int]$reply.RoundtripTime}}catch{}
     $samples.Add($value);if($i -lt 4){Start-Sleep -Milliseconds 150}
    }} finally {$ping.Dispose()}
    @{ok=$true;value=$samples.ToArray()} | ConvertTo-Json -Depth 4 -Compress
   }
  }
 } elseif($request.mode -eq 'meeting-join') {
  # Restricted, single-action helper. Never click on an unverified browser tab.
  $url=[string]$request.url
  if($url -cnotmatch '^https://meet\.google\.com/[a-z]{3}-[a-z]{4}-[a-z]{3}$'){throw 'Link Meet tidak valid.'}
  $scope=[System.Windows.Automation.TreeScope]::Descendants
  $editCond=[System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::ControlTypeProperty,[System.Windows.Automation.ControlType]::Edit)
  $docCond=[System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::ControlTypeProperty,[System.Windows.Automation.ControlType]::Document)
  $buttonCond=[System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::ControlTypeProperty,[System.Windows.Automation.ControlType]::Button)
  function HasMeetAddress($root) {
   $count=0
   foreach($el in $root.FindAll($scope,$editCond)) {
    if($el.Current.IsPassword -or $el.Current.IsOffscreen){continue}
    if($el.Current.AutomationId -ne 'addressEditBox' -and $el.Current.Name -notmatch '^(Address and search bar|Address bar|Bilah alamat dan penelusuran|Bilah alamat dan pencarian|Bilah alamat|Kolom alamat dan penelusuran|Kolom alamat)$'){continue}
    # An editable field inside a website is not a browser address bar.
    $ancestor=[System.Windows.Automation.TreeWalker]::ControlViewWalker.GetParent($el);$insideDoc=$false
    while($null -ne $ancestor){if($ancestor.Current.ControlType -eq [System.Windows.Automation.ControlType]::Document){$insideDoc=$true;break};$ancestor=[System.Windows.Automation.TreeWalker]::ControlViewWalker.GetParent($ancestor)}
    if($insideDoc){continue}
    $pat=$null
    if($el.TryGetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern,[ref]$pat)){
     $v=[string]$pat.Current.Value
     if($v -match '^meet\.google\.com/'){$v='https://'+$v}
     $parsed=$null
     if([Uri]::TryCreate($v,[UriKind]::Absolute,[ref]$parsed) -and $parsed.Scheme -ceq 'https' -and $parsed.Host -ceq 'meet.google.com' -and $parsed.IsDefaultPort -and -not $parsed.UserInfo -and ('https://'+$parsed.Host+$parsed.AbsolutePath.TrimEnd('/')) -ceq $url){$count++}
    }
   }
   return ($count -eq 1)
  }
  $matchesFound=@(Get-Process -Name chrome,msedge -ErrorAction SilentlyContinue | Where-Object {$_.MainWindowHandle -ne 0} | Select-Object -First 20 | ForEach-Object {
   $h=$_.MainWindowHandle
   try {if(HasMeetAddress ([System.Windows.Automation.AutomationElement]::FromHandle($h))){$_}}catch{}
  })
  if($matchesFound.Count -ne 1){throw 'Tab Meet yang tepat tidak ditemukan secara unik. Buka tab yang benar dan coba lagi.'}
  $proc=$matchesFound[0];$handle=$proc.MainWindowHandle
  [void][AbudInput]::ShowWindow($handle,9);[void][AbudInput]::SetForegroundWindow($handle);Start-Sleep -Milliseconds 250
  if([AbudInput]::GetForegroundWindow() -ne $handle){throw 'Windows menolak fokus tab Meet.'}
  $root=[System.Windows.Automation.AutomationElement]::FromHandle($handle)
  if(-not (HasMeetAddress $root)){throw 'Alamat Meet berubah.'}
  $buttons=New-Object 'System.Collections.Generic.List[System.Windows.Automation.AutomationElement]'
  foreach($doc in $root.FindAll($scope,$docCond)){
   if($doc.Current.IsOffscreen){continue}
   foreach($b in $doc.FindAll($scope,$buttonCond)){
    if($b.Current.IsEnabled -and -not $b.Current.IsOffscreen -and $b.Current.Name -match '^(Join now|Join|Ask to join|Gabung sekarang|Gabung|Minta bergabung|Minta untuk bergabung|Bergabung sekarang|Bergabung)$'){$buttons.Add($b)}
   }
  }
  if($buttons.Count -ne 1){throw 'Tombol Join tidak ditemukan secara unik; tidak ada klik.'}
  $button=$buttons[0];$pat=$null
  if(-not $button.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern,[ref]$pat)){throw 'Tombol Join tidak dapat dioperasikan.'}
  if([AbudInput]::GetForegroundWindow() -ne $handle -or -not (HasMeetAddress $root) -or -not $button.Current.IsEnabled -or $button.Current.IsOffscreen){throw 'Target berubah; klik dibatalkan.'}
  $pat.Invoke()
  @{ok=$true;value=@{invoked=$true;verified=$false;note='Permintaan join dikirim, penerimaan host belum terverifikasi.'}} | ConvertTo-Json -Compress
 } elseif($request.mode -eq 'discord-window') {
  # Fixed, bounded launch verification. No titles, paths or process inventory returned.
  $visible=$false
  $base=[System.IO.Path]::Combine($env:LOCALAPPDATA,'Discord')
  $pattern='^'+[regex]::Escape($base)+'\\app-\d{1,6}\.\d{1,6}\.\d{1,6}\\Discord\.exe$'
  for($i=0;$i -lt 20 -and !$visible;$i++) {
   foreach($proc in @(Get-Process -Name Discord -ErrorAction SilentlyContinue)) {
    try {
     $proc.Refresh();$handle=$proc.MainWindowHandle
     if($proc.Path -notmatch $pattern -or $handle -eq [IntPtr]::Zero -or ![AbudInput]::IsWindow($handle) -or ![AbudInput]::IsWindowVisible($handle)){continue}
     [uint32]$owner=0;[void][AbudInput]::GetWindowThreadProcessId($handle,[ref]$owner)
     if($owner -ne $proc.Id){continue}
     if([AbudInput]::IsIconic($handle)){[void][AbudInput]::ShowWindow($handle,9)}
     [void][AbudInput]::SetForegroundWindow($handle)
     $visible=[AbudInput]::IsWindowVisible($handle)
     if($visible){break}
    } catch { continue }
   }
   if(!$visible){Start-Sleep -Milliseconds 500}
  }
  @{ok=$true;value=$visible} | ConvertTo-Json -Compress
 } elseif($request.mode -eq 'context-foreground') {
  # Read-only, one-shot foreground identity; no UI automation tree, input or screenshot.
  $allowed=@('notepad','calculator','calculatorapp','chrome','msedge','explorer','winword','excel','powerpnt','code','discord','obs64','spotify')
  $handle=[AbudInput]::GetForegroundWindow()
  [uint32]$owner=0
  [void][AbudInput]::GetWindowThreadProcessId($handle,[ref]$owner)
  $value=$null
  if($handle -ne [IntPtr]::Zero -and $owner -ne 0 -and [AbudInput]::IsWindow($handle)) {
   $proc=Get-Process -Id ([int]$owner) -ErrorAction SilentlyContinue
   if($null -ne $proc -and $proc.ProcessName -in $allowed -and $proc.MainWindowHandle -eq $handle) {
    $value=@{app=$proc.ProcessName.ToLowerInvariant()}
    if($request.includeTitle -is [bool] -and $request.includeTitle) {
     $title=[string]$proc.MainWindowTitle
     $value.title=$title.Substring(0,[Math]::Min(240,$title.Length))
    }
    [uint32]$ownerAfter=0
    [void][AbudInput]::GetWindowThreadProcessId($handle,[ref]$ownerAfter)
    if([AbudInput]::GetForegroundWindow() -ne $handle -or $ownerAfter -ne $owner -or -not [AbudInput]::IsWindow($handle)){$value=$null}
   }
  }
  @{ok=$true;value=$value} | ConvertTo-Json -Depth 4 -Compress
 } elseif($request.mode -eq 'agent-list') {
  $allowed=@('notepad','calculator','calculatorapp','chrome','msedge','explorer','winword','excel','powerpnt','code')
  $items=@(Get-Process -Name $allowed -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 -and $_.MainWindowTitle } | Select-Object -First 40 | ForEach-Object {
   @{handle=$_.MainWindowHandle.ToInt64().ToString();pid=$_.Id;started=$_.StartTime.ToUniversalTime().Ticks.ToString();title=$_.MainWindowTitle;app=$_.ProcessName}
  })
  @{ok=$true;value=$items} | ConvertTo-Json -Depth 6 -Compress
 } elseif($request.mode -in @('agent-inspect','agent-focus','agent-click')) {
  $target=$request.target
  $allowed=@('notepad','calculator','calculatorapp','chrome','msedge','explorer','winword','excel','powerpnt','code')
  $proc=Get-Process -Id ([int]$target.pid) -ErrorAction Stop
  if($proc.ProcessName -notin $allowed -or $proc.ProcessName -ne $target.app -or $proc.StartTime.ToUniversalTime().Ticks.ToString() -ne $target.started){throw 'Proses target berubah.'}
  $handle=[IntPtr]([long]$target.handle)
  [uint32]$owner=0
  [void][AbudInput]::GetWindowThreadProcessId($handle,[ref]$owner)
  if(-not [AbudInput]::IsWindow($handle) -or $owner -ne $proc.Id -or $proc.MainWindowHandle -ne $handle){throw 'Jendela target berubah.'}
  if($request.mode -eq 'agent-focus') {
   if($proc.MainWindowTitle -cne [string]$target.title){throw 'Judul jendela berubah sejak dipilih. Cari ulang target.'}
   [void][AbudInput]::ShowWindow($handle,9)
   [void][AbudInput]::SetForegroundWindow($handle)
   Start-Sleep -Milliseconds 250
   [uint32]$ownerAfter=0
   [void][AbudInput]::GetWindowThreadProcessId($handle,[ref]$ownerAfter)
   if([AbudInput]::GetForegroundWindow() -ne $handle -or $ownerAfter -ne $proc.Id -or -not [AbudInput]::IsWindow($handle)){throw 'Windows menolak fokus atau target berubah; klik jendela secara manual.'}
   @{ok=$true;value=@{focused=$true;app=$proc.ProcessName;title=$proc.MainWindowTitle}} | ConvertTo-Json -Depth 6 -Compress
  } else {
   $root=[System.Windows.Automation.AutomationElement]::FromHandle($handle)
   if($null -eq $root){throw 'UI Automation tidak tersedia.'}
   $walker=[System.Windows.Automation.TreeWalker]::ControlViewWalker
   $queue=New-Object 'System.Collections.Generic.Queue[System.Windows.Automation.AutomationElement]'
   $queue.Enqueue($root)
   $items=New-Object 'System.Collections.Generic.List[object]'
   $visited=0
   $clicked=$false
   while($queue.Count -gt 0 -and $visited -lt 200) {
    $element=$queue.Dequeue();$visited++
    try {
     $current=$element.Current
     if(-not $current.IsPassword -and -not $current.IsOffscreen) {
      $kind=$current.ControlType.ProgrammaticName
      # Exclude editable/document values, even if an app exposes them as accessible names.
      if($kind -in @('ControlType.Button','ControlType.MenuItem','ControlType.TabItem','ControlType.CheckBox','ControlType.RadioButton','ControlType.Text','ControlType.Pane','ControlType.Group','ControlType.Window','ControlType.Edit','ControlType.Document')) {
       $name=if($kind -in @('ControlType.Edit','ControlType.Document')){'[kolom teks]'}else{[string]$current.Name}
       if($name.Length -gt 160){$name=$name.Substring(0,160)}
       $rid=$element.GetRuntimeId() -join ','
       $pattern=$null
       $invokable=$kind -eq 'ControlType.Button' -and $current.IsEnabled -and $name.Length -gt 0 -and $element.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern,[ref]$pattern)
       if($request.mode -eq 'agent-click' -and $rid -eq $request.control.runtimeId -and $name -ceq $request.control.name -and $kind -eq $request.control.kind -and $invokable) {
        [uint32]$clickOwner=0
        [void][AbudInput]::GetWindowThreadProcessId($handle,[ref]$clickOwner)
        $proc.Refresh()
        if([AbudInput]::GetForegroundWindow() -ne $handle -or $clickOwner -ne $proc.Id -or -not [AbudInput]::IsWindow($handle) -or $proc.MainWindowHandle -ne $handle -or $proc.StartTime.ToUniversalTime().Ticks.ToString() -ne $target.started -or $proc.MainWindowTitle -cne [string]$target.title){throw 'Fokus atau identitas target berubah; baca ulang jendela sebelum klik.'}
        if($element.Current.IsPassword -or $element.Current.IsOffscreen -or -not $element.Current.IsEnabled -or $element.Current.Name -cne [string]$request.control.name){throw 'Kontrol berubah; klik dibatalkan.'}
        # Invocation request is not proof that the application completed its action.
        $pattern.Invoke();$clicked=$true;break
       }
       if($request.mode -eq 'agent-inspect' -and $items.Count -lt 100){$items.Add(@{runtimeId=$rid;name=$name;kind=$kind;invokable=[bool]$invokable})}
      }
     }
    } catch [System.Windows.Automation.ElementNotAvailableException] { continue }
    $child=$walker.GetFirstChild($element)
    while($null -ne $child -and ($queue.Count+$visited) -lt 200){$queue.Enqueue($child);$child=$walker.GetNextSibling($child)}
   }
   if($request.mode -eq 'agent-click') {
    if(-not $clicked){throw 'Tombol berubah, tidak aktif, atau tidak ditemukan. Baca ulang jendela.'}
    @{ok=$true;value=@{invoked=$true;verified=$false;name=$request.control.name;note='Permintaan klik dikirim; baca ulang UI untuk memeriksa hasil.'}} | ConvertTo-Json -Depth 6 -Compress
   } else {
    @{ok=$true;value=@{controls=$items.ToArray();visited=$visited;truncated=($visited -ge 200 -or $items.Count -ge 100)}} | ConvertTo-Json -Depth 8 -Compress
   }
  }
 } elseif($request.mode -eq 'type') {
  $target=$request.target
  $proc=Get-Process -Id ([int]$target.pid) -ErrorAction Stop
  if($proc.ProcessName -notin @('chrome','notepad') -or $proc.StartTime.ToUniversalTime().Ticks.ToString() -ne $target.started){throw 'Target berubah; pilih ulang jendela di Pengaturan.'}
  $handle=[IntPtr]([long]$target.handle)
  [uint32]$owner=0
  [void][AbudInput]::GetWindowThreadProcessId($handle,[ref]$owner)
  if(-not [AbudInput]::IsWindow($handle) -or $owner -ne $proc.Id){throw 'Jendela target sudah ditutup.'}
  $text=[string]$request.text
  if($text.Length -lt 1 -or $text.Length -gt 2000 -or $text -match '[\x00-\x1F\x7F]'){throw 'Ketik teks satu baris maksimal 2000 karakter, tanpa Enter/Tab.'}
  [void][AbudInput]::ShowWindow($handle,9)
  [void][AbudInput]::SetForegroundWindow($handle)
  Start-Sleep -Milliseconds 350
  if([AbudInput]::GetForegroundWindow() -ne $handle){throw 'Windows tidak memberi fokus. Klik kolom tujuan lalu coba lagi.'}
  $focused=[System.Windows.Automation.AutomationElement]::FocusedElement
  if($null -eq $focused -or $focused.Current.IsPassword){throw 'Fokus bukan kolom teks yang diizinkan atau merupakan password.'}
  $ancestor=$focused
  $inside=$false
  for($depth=0;$depth -lt 64 -and $null -ne $ancestor;$depth++) {
   if($ancestor.Current.NativeWindowHandle -eq $handle.ToInt64()){$inside=$true;break}
   $ancestor=[System.Windows.Automation.TreeWalker]::RawViewWalker.GetParent($ancestor)
  }
  if(-not $inside){throw 'Kolom fokus bukan bagian jendela tujuan.'}
  $kind=$focused.Current.ControlType.ProgrammaticName
  if($kind -ne 'ControlType.Edit' -and -not ($proc.ProcessName -eq 'notepad' -and $kind -eq 'ControlType.Document')){throw 'Klik kolom teks yang mau diisi terlebih dahulu.'}
  if(-not $focused.Current.IsEnabled){throw 'Kolom tujuan tidak aktif.'}
  $valuePattern=$null
  if($focused.TryGetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern,[ref]$valuePattern) -and $valuePattern.Current.IsReadOnly){throw 'Kolom tujuan hanya-baca.'}
  foreach($char in $text.ToCharArray()){
   if([System.Windows.Automation.AutomationElement]::FocusedElement -ne $focused){throw 'Kolom fokus berubah; pengetikan dihentikan.'}
   [AbudInput]::TypeChar($handle,$char)
  }
  @{ok=$true;value=@{status='Input teks dikirim ke jendela terpilih tanpa Enter; periksa hasil pada layar.';characters=$text.Length;app=$proc.ProcessName}} | ConvertTo-Json -Depth 6 -Compress
 } else {throw 'Operasi helper tidak diizinkan.'}
} catch {
 @{ok=$false;error=$_.Exception.Message} | ConvertTo-Json -Compress
 exit 1
}
