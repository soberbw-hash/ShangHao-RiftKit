# 用真实宿主协议连接峡谷工具箱的命名管道：hello 握手 + 发一条请求
# 仅用于本机验收，不写入仓库的运行逻辑。
param(
    [string]$Method = "getStatus",
    [string]$PayloadJson = "{}",
    [string]$Theme = "",
    [string]$PageId = "",
    [string]$TokenFile = "$env:LOCALAPPDATA\ShangHao-LoL\host_pairing_token.txt",
    [int]$TimeoutMs = 5000
)

$ErrorActionPreference = "Stop"
$token = (Get-Content $TokenFile -Raw).Trim()
if ($token.Length -ne 48) { throw "配对令牌长度不是 48：$($token.Length)" }

$pipe = New-Object System.IO.Pipes.NamedPipeClientStream(".", "ShangHao.Toolbox.LoL.v1", [System.IO.Pipes.PipeDirection]::InOut)
$pipe.Connect($TimeoutMs)
$writer = New-Object System.IO.StreamWriter($pipe)
$writer.AutoFlush = $true
$reader = New-Object System.IO.StreamReader($pipe)

function Send-And-Receive($obj) {
    $line = ($obj | ConvertTo-Json -Compress -Depth 10)
    $writer.WriteLine($line)
    $resp = $reader.ReadLine()
    if (-not $resp) { throw "管道没有返回（连接可能被拒绝）" }
    return $resp
}

$hello = @{
    protocolVersion = "1.0"
    requestId       = "verify-hello"
    type            = "request"
    method          = "hello"
    payload         = @{
        hostId        = "com.shanghao.desktop"
        hostVersion   = "verify-script"
        nonce         = [guid]::NewGuid().ToString("N")
        pairingToken  = $token
    }
}
"== hello =="
Send-And-Receive $hello

$payloadObj = if ($Theme) { @{ theme = $Theme } }
    elseif ($PageId) { @{ pageId = $PageId } }
    else { ConvertFrom-Json $PayloadJson }

$req = @{
    protocolVersion = "1.0"
    requestId       = "verify-$Method"
    type            = "request"
    method          = $Method
    payload         = $payloadObj
}
"== $Method =="
Send-And-Receive $req

$pipe.Dispose()
