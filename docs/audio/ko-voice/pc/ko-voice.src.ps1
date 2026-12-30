# KO 목소리 공장: 이 폴더의 jobs 에 들어온 일감(대사)을 읽어 out 에 소리 파일로 만든다.
# - 하는 일은 세 가지뿐: 대사 말하기(say), 목소리 본보기 만들기(voice), 본보기 쓰기(use). 다른 명령은 실행하지 않는다.
# - 이 폴더와 목소리 재료 폴더(F:\KO-voice-models, C 가 꽉 차서 2026-12-30 대표님이 고르심) 밖의 파일은 읽지도 쓰지도 않는다.
#   지우고 싶으면 창을 닫고 두 폴더를 통째로 지우면 된다.
# - 목소리 모델: Drama 3 (Built with Fish Audio). 실행 프로그램: speech.cpp (github.com/nyosegawa/speech.cpp, MIT)
param([string]$Fake = '', [int]$Rounds = 0)
$ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'
$root = $PSScriptRoot; $version = '0.20.3'
$zipHash = 'e4e7c6d9d8e4d136f0dd5227088a5bcbe2f360810c33c42697c047a409d72089'
$jobs = Join-Path $root 'jobs'; $models = if ($Fake) { Join-Path $root 'models' } else { 'F:\KO-voice-models' }; $program = Join-Path $root 'program'; $exe = Join-Path $program 'speech.exe'
foreach ($d in $jobs, (Join-Path $jobs 'done'), (Join-Path $root 'out'), (Join-Path $root 'voices')) { [void][IO.Directory]::CreateDirectory($d) }
$env:SPEECH_MODEL_DIR = $models; $env:SPEECH_NO_UPDATE_CHECK = '1'
$utf = New-Object Text.UTF8Encoding $false
try { [Console]::InputEncoding = $utf } catch { }

function Say([string]$text, [string]$color = 'Gray') {
    $line = '[' + (Get-Date -Format 'MM-dd HH:mm:ss') + '] ' + $text
    Write-Host $line -ForegroundColor $color
    try { [IO.File]::AppendAllText((Join-Path $root 'log.txt'), $line + "`r`n", $utf) } catch { }
}
function State([string]$text) { try { [IO.File]::WriteAllText((Join-Path $root 'status.txt'), (Get-Date -Format 'yyyy-MM-dd HH:mm:ss') + ' ' + $text, $utf) } catch { } }
function Inside([string]$name) {
    if ($name -notmatch '^[\w\-./]+$' -or $name.Contains('..') -or $name.StartsWith('/')) { throw "쓸 수 없는 파일 이름: $name" }
    $full = [IO.Path]::GetFullPath((Join-Path $root $name))
    if (-not $full.StartsWith($root + [IO.Path]::DirectorySeparatorChar)) { throw "폴더 밖의 파일: $name" }
    [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($full)); return $full
}
function Run-Program([string]$arguments, [string]$log, [scriptblock]$tick) {
    $file = if ($Fake) { $Fake } else { $exe }
    $p = Start-Process -FilePath $file -ArgumentList $arguments -NoNewWindow -PassThru -RedirectStandardError (Join-Path $root $log) -RedirectStandardOutput (Join-Path $root ($log + '.out'))
    $null = $p.Handle
    while (-not $p.WaitForExit(5000)) { if ($tick) { & $tick } }
    $p.WaitForExit(); return $p.ExitCode
}

function Prepare {
    if (-not (Test-Path -LiteralPath ([IO.Path]::GetPathRoot($models)))) { State '재료 드라이브 없음'; throw "목소리 재료를 둘 드라이브가 보이지 않습니다: $models" }
    [void][IO.Directory]::CreateDirectory($models)
    if (-not $Fake -and -not (Test-Path -LiteralPath $exe)) {
        Say '목소리 프로그램을 받는 중입니다(작은 파일).' 'Yellow'; State '프로그램 받는 중'
        [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
        $zip = Join-Path $root 'program.zip'
        (New-Object Net.WebClient).DownloadFile("https://github.com/nyosegawa/speech.cpp/releases/download/v$version/speech-$version-windows-x64-vulkan.zip", $zip)
        $sha = [Security.Cryptography.SHA256]::Create(); $stream = [IO.File]::OpenRead($zip)
        try { $got = ([BitConverter]::ToString($sha.ComputeHash($stream)) -replace '-', '').ToLowerInvariant() } finally { $stream.Dispose(); $sha.Dispose() }
        if ($got -ne $zipHash) { throw '받은 프로그램이 원본과 달라서 멈췄습니다.' }
        Add-Type -AssemblyName System.IO.Compression.FileSystem
        [IO.Compression.ZipFile]::ExtractToDirectory($zip, $program)
        Say '프로그램 원본 확인 완료.' 'Green'
    }
    $ready = Join-Path $models 'ready.txt'
    if (-not (Test-Path -LiteralPath $ready)) {
        if (-not $Fake) {
            $have = (Get-ChildItem -LiteralPath $models -Recurse -File -Force | Measure-Object Length -Sum).Sum
            $free = (New-Object IO.DriveInfo ([IO.Path]::GetPathRoot($models))).AvailableFreeSpace
            Say ('재료를 둘 곳 {0} (남은 저장 공간 {1:N0}GB)' -f $models, ($free / 1GB))
            if ($free + $have -lt 24GB) { State '저장 공간 부족'; throw ('저장 공간이 모자랍니다. 24GB 가 필요한데 {0:N0}GB 남았습니다.' -f ($free / 1GB)) }
        }
        Say '목소리 모델을 받는 중입니다(21GB). 인터넷 속도에 따라 10분~1시간 걸립니다. 처음 한 번만 받습니다.' 'Yellow'
        $code = Run-Program 'pull drama-3' 'pull.log' {
            $n = (Get-ChildItem -LiteralPath $models -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object Length -Sum).Sum
            State ('모델 받는 중 {0:N1} / 20.8GB' -f ($n / 1e9)); $Host.UI.RawUI.WindowTitle = ('KO 목소리 공장 - 받는 중 {0:N0}%' -f ($n / 20.8e9 * 100))
        }
        if ($code -ne 0) { throw "모델을 받지 못했습니다(코드 $code). 창을 다시 열면 이어서 받습니다." }
        [IO.File]::WriteAllText($ready, 'ok', $utf); Say '모델 받기 완료.' 'Green'
    }
}

$script:w = $null; $script:voiced = @{}; $script:need = @{}
function Start-Voice {
    if ($script:w -and -not $script:w.HasExited) { return }
    Say '목소리를 메모리에 올리는 중입니다(1~2분). 게임은 잠시 꺼 두시면 빠릅니다.' 'Yellow'; State '목소리 올리는 중'
    $i = New-Object Diagnostics.ProcessStartInfo
    if ($Fake) { $i.FileName = $Fake; $i.Arguments = 'worker drama-3' }
    else { $i.FileName = $env:ComSpec; $i.Arguments = '/d /s /c ""' + $exe + '" worker drama-3 2>"' + (Join-Path $root 'worker.log') + '""' }
    $i.UseShellExecute = $false; $i.RedirectStandardInput = $true; $i.RedirectStandardOutput = $true; $i.StandardOutputEncoding = $utf; $i.WorkingDirectory = $root
    $t = Get-Date; $script:w = [Diagnostics.Process]::Start($i); $script:voiced = @{}
    $first = $script:w.StandardOutput.ReadLine()
    if (-not $first -or -not $first.Contains('"type":"ready"')) { $script:w = $null; throw "목소리가 켜지지 않았습니다: $first" }
    $script:rate = if ($first -match '"sample_rate":(\d+)') { [int]$Matches[1] } else { 44100 }
    Say ('목소리 준비 완료 ({0:N0}초)' -f ((Get-Date) - $t).TotalSeconds) 'Green'
}
function Stop-Voice { if ($script:w -and -not $script:w.HasExited) { try { $script:w.StandardInput.Close(); [void]$script:w.WaitForExit(20000) } catch { } }; $script:w = $null }
function Ask([string]$json) {
    $b = $utf.GetBytes($json + "`n"); $s = $script:w.StandardInput.BaseStream; $s.Write($b, 0, $b.Length); $s.Flush()
    $pcm = New-Object IO.MemoryStream
    while ($true) {
        $m = $script:w.StandardOutput.ReadLine()
        if ($null -eq $m) { $script:w = $null; throw '목소리 프로그램이 도중에 꺼졌습니다.' }
        if ($m.Contains('"type":"chunk"')) { $a = $m.IndexOf('"pcm":"') + 7; $c = [Convert]::FromBase64String($m.Substring($a, $m.IndexOf('"', $a) - $a)); $pcm.Write($c, 0, $c.Length) }
        elseif ($m.Contains('"type":"end"')) { return , $pcm.ToArray() }
        elseif ($m.Contains('"type":"error"') -or $m.Contains('"type":"cancelled"')) { throw $m }
    }
}
function Save-Wave([string]$path, [byte[]]$pcm) {
    $f = [IO.File]::Create($path + '.part'); $x = New-Object IO.BinaryWriter $f
    try {
        $x.Write([Text.Encoding]::ASCII.GetBytes('RIFF')); $x.Write([int](36 + $pcm.Length)); $x.Write([Text.Encoding]::ASCII.GetBytes('WAVEfmt ')); $x.Write([int]16); $x.Write([int16]1); $x.Write([int16]1)
        $x.Write([int]$script:rate); $x.Write([int]($script:rate * 2)); $x.Write([int16]2); $x.Write([int16]16); $x.Write([Text.Encoding]::ASCII.GetBytes('data')); $x.Write([int]$pcm.Length); $x.Write($pcm)
    } finally { $x.Dispose() }
    if (Test-Path -LiteralPath $path) { [IO.File]::Delete($path) }
    [IO.File]::Move($path + '.part', $path)
}

function Run-Job($file) {
    $lines = @([IO.File]::ReadAllLines($file.FullName, $utf) | Where-Object { $_.Trim() }); $script:need = @{}
    $total = @($lines | Where-Object { $_.StartsWith("say`t") }).Count; $n = 0; $bad = 0; $began = Get-Date; $made = @()
    Say ("일감 시작: {0} (대사 {1}개)" -f $file.BaseName, $total) 'Cyan'
    foreach ($line in $lines) {
        if (Test-Path -LiteralPath (Join-Path $jobs 'stop.txt')) { [IO.File]::Delete((Join-Path $jobs 'stop.txt')); Say '멈추라는 말씀을 받아 이 일감을 멈춥니다.' 'Yellow'; break }
        $part = $line.Split("`t")
        try {
            switch ($part[0]) {
                'use' { $script:need[$part[1]] = Inside $part[2] }
                'voice' {
                    $to = Inside $part[1]; if (Test-Path -LiteralPath $to) { break }
                    $wav = ''; $words = ''
                    for ($k = 2; $k + 1 -lt $part.Length; $k += 2) { $wav += ' "' + (Inside $part[$k]) + '"'; $words += ' --transcript "' + $part[$k + 1].Replace('"', '') + '"' }
                    if (-not $Fake -and (Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory -lt 3MB) { Stop-Voice }
                    Say "목소리 본보기 만드는 중: $($part[1])"; State "본보기 $($part[1])"
                    $code = Run-Program ("voice drama-3$wav$words " + '"' + $to + '"') 'voice.log' $null
                    if ($code -ne 0 -or -not (Test-Path -LiteralPath $to)) { throw "본보기를 만들지 못했습니다(코드 $code)" }
                }
                'say' {
                    $n++; $to = Inside $part[1]; $made += $to; if (Test-Path -LiteralPath $to) { break }
                    Start-Voice
                    foreach ($v in @($script:need.Keys)) { if (-not $script:voiced[$v]) { [void](Ask ('{"type":"add_voice","id":"v-' + $v + '","name":"' + $v + '","path":"' + $script:need[$v].Replace('\', '\\') + '"}')); $script:voiced[$v] = $true } }
                    $t = Get-Date; $pcm = Ask $part[2]; if ($pcm.Length -lt 2000) { throw '소리가 비어 있습니다' }
                    Save-Wave $to $pcm
                    Say ('{0}/{1} {2}  {3:N1}초 (만드는 데 {4:N0}초)' -f $n, $total, $part[1], ($pcm.Length / 2 / $script:rate), ((Get-Date) - $t).TotalSeconds)
                    State ('{0} {1}/{2}' -f $file.BaseName, $n, $total); $Host.UI.RawUI.WindowTitle = ('KO 목소리 공장 - {0} {1}/{2}' -f $file.BaseName, $n, $total)
                }
                'end' { }
                default { throw "모르는 일감: $($part[0])" }
            }
        } catch { $bad++; Say ("실패: {0} - {1}" -f $part[1], $_.Exception.Message) 'Red'; if ($bad -gt 8) { Say '실패가 많아 이 일감을 멈춥니다.' 'Red'; break } }
    }
    # 가져가기 쉽게 이번 일감의 소리를 한 묶음으로도 만든다
    try {
        Add-Type -AssemblyName System.IO.Compression; Add-Type -AssemblyName System.IO.Compression.FileSystem
        $pack = Join-Path (Join-Path $root 'out') ($file.BaseName + '.zip'); if (Test-Path -LiteralPath $pack) { [IO.File]::Delete($pack) }
        $z = [IO.Compression.ZipFile]::Open($pack, 'Create')
        try { foreach ($f in $made) { if (Test-Path -LiteralPath $f) { [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($z, $f, [IO.Path]::GetFileName([IO.Path]::GetDirectoryName($f)) + '/' + [IO.Path]::GetFileName($f)) } } } finally { $z.Dispose() }
    } catch { Say "묶음을 만들지 못했습니다: $($_.Exception.Message)" }
    $done = Join-Path (Join-Path $jobs 'done') $file.Name; if (Test-Path -LiteralPath $done) { [IO.File]::Delete($done) }
    [IO.File]::Move($file.FullName, $done)
    Say ('일감 끝: {0} (실패 {1}개, {2:N0}분)' -f $file.BaseName, $bad, ((Get-Date) - $began).TotalMinutes) 'Green'; State ('끝 {0} 실패 {1}' -f $file.BaseName, $bad)
}

$made = $false; $mutex = New-Object Threading.Mutex $true, 'KO-voice-factory', ([ref]$made)
if (-not $made) { Write-Host 'KO 목소리 공장이 이미 켜져 있습니다. 이 창은 닫으셔도 됩니다.'; Start-Sleep 5; exit }
try {
    try { $Host.UI.RawUI.WindowTitle = 'KO 목소리 공장' } catch { }
    Write-Host ''; Write-Host '  KO 목소리 공장' -ForegroundColor Yellow
    Write-Host '  이 창을 켜 두시면 채팅으로 말씀하신 목소리를 만듭니다. 창을 닫으면 멈춥니다.'; Write-Host ''
    Prepare
    Say '준비 끝. 일감을 기다립니다. 이 창은 내려 두셔도 됩니다(닫지만 마세요).' 'Green'; State '기다리는 중'; $idle = Get-Date; $round = 0
    while ($true) {
        $next = @(Get-ChildItem -LiteralPath $jobs -Filter 'job-*.txt' -File | Sort-Object Name | Where-Object { $t = $null; try { $t = [IO.File]::ReadAllText($_.FullName, $utf) } catch { }; $t -and $t.TrimEnd().EndsWith("`nend") })[0]
        if ($next) { Run-Job $next; $idle = Get-Date; try { $Host.UI.RawUI.WindowTitle = 'KO 목소리 공장 - 기다리는 중' } catch { } }
        elseif ($script:w -and ((Get-Date) - $idle).TotalMinutes -gt 10) { Stop-Voice; Say '한동안 일감이 없어 메모리를 비웠습니다.'; State '기다리는 중' }
        $round++; if ($Rounds -and $round -ge $Rounds) { break }
        Start-Sleep 3
    }
} catch { Say $_.Exception.Message 'Red'; State ('멈춤: ' + $_.Exception.Message); Write-Host '이 화면을 사진으로 찍어 채팅에 올려 주세요.' -ForegroundColor Yellow; if (-not $Fake) { Read-Host '엔터를 누르면 닫힙니다' } }
finally { Stop-Voice; $mutex.ReleaseMutex() }
