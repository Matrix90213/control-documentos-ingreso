Set WshShell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
strCurrentDir = fso.GetParentFolderName(WScript.ScriptFullName)

WshShell.CurrentDirectory = strCurrentDir

' 1. Limpieza preventiva de cloudflared y procesos previos en puertos 3000 y 3001
WshShell.Run "cmd /c taskkill /F /IM cloudflared.exe 2>nul", 0, True
WshShell.Run "cmd /c for /f ""tokens=5"" %a in ('netstat -aon ^| findstr /C:"":3000 "" /C:"":3001 "" ^| findstr ""LISTENING""') do taskkill /F /PID %a 2>nul", 0, True

Dim nodeCmd
If fso.FileExists(strCurrentDir & "\bin\node.exe") Then
    nodeCmd = """" & strCurrentDir & "\bin\node.exe"""
Else
    nodeCmd = "node"
End If

' 2. Arranca Node.js en segundo plano de forma 100% invisible (ventana 0)
WshShell.Run nodeCmd & " src/server.js", 0, False

' 3. Sondeo activo del listener local antes de abrir el navegador
Dim http, intentos, servidorListo
Set http = CreateObject("MSXML2.ServerXMLHTTP.6.0")
http.setTimeouts 500, 500, 1000, 1000
servidorListo = False
intentos = 0

Do While Not servidorListo And intentos < 30
    WScript.Sleep 400
    intentos = intentos + 1
    On Error Resume Next
    Err.Clear
    http.Open "GET", "http://127.0.0.1:3000/api/auth/estado", False
    http.Send
    If Err.Number = 0 Then
        If http.Status = 200 Then
            servidorListo = True
        End If
    End If
    On Error GoTo 0
Loop

' 4. Abre el navegador web directamente en Ventanilla o notifica fallo de arranque
If servidorListo Then
    WshShell.Run "http://127.0.0.1:3000"
Else
    MsgBox "No fue posible iniciar el servidor local en el puerto 3000.", vbCritical, "Error de inicio"
End If