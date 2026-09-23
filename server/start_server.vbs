Set WshShell = CreateObject("WScript.Shell")
WshShell.CurrentDirectory = "D:\Quotation System\server"
WshShell.Run """"C:\Program Files\nodejs\node.exe""" server.js", 0, False
