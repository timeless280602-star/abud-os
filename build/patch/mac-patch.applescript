-- ABUD OS patch for macOS (compiled with osacompile into "Pasang Patch ABUD.app").
on run
	set appPath to "/Applications/ABUD OS.app"
	try
		do shell script "test -f " & quoted form of (appPath & "/Contents/Resources/app.asar")
	on error
		set picked to choose file with prompt "ABUD OS tidak ada di folder Applications. Pilih ABUD OS.app yang terpasang:" of type {"com.apple.application-bundle"} default location (path to applications folder)
		set appPath to POSIX path of picked
		if appPath ends with "/" then set appPath to text 1 thru -2 of appPath
	end try
	display dialog "Patch ABUD OS __VERSION__ (__BUILD__) memperbarui ABUD tanpa pasang ulang. Data, chat, memori dan pengaturanmu tidak disentuh." & return & return & "ABUD akan ditutup sebentar. Setelah patch, macOS mungkin meminta izin mikrofon dan lainnya sekali lagi." buttons {"Batal", "Pasang patch"} default button 2 cancel button 1 with title "Patch ABUD OS" with icon note
	-- Close ABUD without naming it to AppleScript (that would be resolved at compile time and could launch it).
	try
		do shell script "/usr/bin/pkill -TERM -x 'ABUD OS' || true; sleep 3; /usr/bin/pkill -KILL -x 'ABUD OS' || true"
	end try
	delay 1
	set res to POSIX path of (path to me) & "Contents/Resources/"
	set cmd to "/bin/bash " & quoted form of (res & "mac-patch.sh") & " " & quoted form of appPath & " " & quoted form of (res & "app.asar") & " " & quoted form of (res & "entitlements.mac.plist")
	try
		do shell script cmd
	on error errText number errNum
		if errNum is 3 or errNum is 4 then
			display dialog errText buttons {"OK"} default button 1 with title "Patch ABUD OS" with icon stop
			return
		end if
		try
			do shell script cmd with administrator privileges
		on error errText2
			display dialog "Patch gagal: " & errText2 buttons {"OK"} default button 1 with title "Patch ABUD OS" with icon stop
			return
		end try
	end try
	set answer to display dialog "Patch __VERSION__ terpasang." buttons {"Tutup", "Buka ABUD"} default button 2 with title "Patch ABUD OS" with icon note
	if button returned of answer is "Buka ABUD" then do shell script "/usr/bin/open " & quoted form of appPath
end run
