Set WshShell = CreateObject("WScript.Shell")
WshShell.CurrentDirectory = "C:\Users\mwx1480408\Desktop\Medussa"
WshShell.Run "python fetch_api_data.py", 0, False
