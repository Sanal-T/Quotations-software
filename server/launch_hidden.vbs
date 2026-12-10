Set WshShell = CreateObject("WScript.Shell")
WshShell.CurrentDirectory = "D:\Quotation System\server"
WshShell.Run "cmd.exe /c ""D:\Quotation System\server\run_server_supervisor.bat""", 0, false
