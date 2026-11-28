param([Parameter(Mandatory=$true)][string]$InputFile,[Parameter(Mandatory=$true)][string]$OutputFile)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Speech
$speaker=New-Object System.Speech.Synthesis.SpeechSynthesizer
try {
 $voice=$speaker.GetInstalledVoices() | Where-Object { $_.Enabled -and $_.VoiceInfo.Culture.Name -like 'id-*' } | Select-Object -First 1
 if($voice){$speaker.SelectVoice($voice.VoiceInfo.Name)}
 $speaker.SetOutputToWaveFile($OutputFile)
 $speaker.Speak([System.IO.File]::ReadAllText($InputFile,[System.Text.Encoding]::UTF8))
} finally {$speaker.Dispose()}
