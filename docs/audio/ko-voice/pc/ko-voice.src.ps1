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

# ---- 대표님 PC 를 방해하지 않기 (2026-12-30 23:47 "용량 부족하다고 끄는데 뭐야" 이후) ----
# 이 프로그램은 도는 동안 메모리를 20GB 넘게 예약한다. 다른 프로그램과 합쳐 32GB 를 넘으면 윈도우가 C 드라이브의 빈 곳을 메모리 대신 쓰는데,
# C 여유가 15GB 뿐이라 저장 공간 부족 경고가 뜨고 다른 프로그램이 꺼진다. 그래서 자리가 넉넉하고 아무도 PC 를 안 쓸 때만 돈다.
$needRoom = 26GB; $needDisk = 8GB; $restFor = 10; $script:why = ''
try {
    Add-Type -Namespace KO -Name Pc -MemberDefinition @'
[StructLayout(LayoutKind.Sequential)] public struct Last { public uint size; public uint time; }
[DllImport("user32.dll")] public static extern bool GetLastInputInfo(ref Last last);
[DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint state);
public static double Rest() { Last last = new Last(); last.size = 8; if (!GetLastInputInfo(ref last)) return 0; return unchecked((uint)Environment.TickCount - last.time) / 1000.0; }
'@
} catch { }
function Rest-Seconds { if ($Fake) { return [double](Get-Content -LiteralPath (Join-Path $root 'fake-rest.txt')) }; try { return [KO.Pc]::Rest() } catch { return 0 } }   # 키보드·마우스를 안 쓴 시간
function Free-Room { if ($Fake) { return [double](Get-Content -LiteralPath (Join-Path $root 'fake-room.txt')) }; return (Get-CimInstance Win32_OperatingSystem).FreeVirtualMemory * 1KB }   # C 드라이브로 넘치지 않고 더 쓸 수 있는 메모리
function Free-Disk { if ($Fake) { return [double](Get-Content -LiteralPath (Join-Path $root 'fake-disk.txt')) }; return (New-Object IO.DriveInfo 'C').AvailableFreeSpace }
function Stay-Awake([bool]$on) { try { [void][KO.Pc]::SetThreadExecutionState($(if ($on) { [uint32]2147483649 } else { [uint32]2147483648 })) } catch { } }   # 만드는 동안만 PC 가 저절로 잠들지 않게
function Busy {
    # 지금 돌면 안 되는 까닭. 괜찮으면 빈 글. jobs 에 now.txt 가 있으면 사용 중이어도 돈다(자리가 모자라면 그래도 안 돈다)
    $up = $script:w -and -not $script:w.HasExited
    if ((Free-Disk) -lt $needDisk) { return ('C 드라이브 여유가 {0:N1}GB 뿐' -f ((Free-Disk) / 1GB)) }
    # 메모리가 조금 모자라 C 드라이브를 빌리더라도 C 에 10GB 는 남아야 한다
    $spare = (Free-Room) + [Math]::Max([double]0, [double]((Free-Disk) - 10GB))
    if (-not $up -and $spare -lt $needRoom) { return ('자리가 {0:N0}GB 모자람(메모리 여유 {1:N0}GB, C 여유 {2:N0}GB)' -f (($needRoom - $spare) / 1GB), ((Free-Room) / 1GB), ((Free-Disk) / 1GB)) }
    if (Test-Path -LiteralPath (Join-Path $jobs 'now.txt')) { return '' }
    if ($up) { if ((Rest-Seconds) -lt 20) { return 'PC 를 쓰고 계심' } } elseif ((Rest-Seconds) -lt $restFor * 60) { return ('PC 를 쓰고 계심(손을 떼신 지 {0}분 지나면 시작)' -f $restFor) }
    return ''
}
function Wait-Turn {
    # 비킬 일이 생기면 바로 메모리를 비우고 기다린다. 일감은 그대로 남아 이어서 한다. 멈추라는 말씀이 오면 거짓을 돌려준다
    while ($true) {
        if (Test-Path -LiteralPath (Join-Path $jobs 'stop.txt')) { return $false }
        $why = Busy; if (-not $why) { if ($script:why) { Say '다시 시작합니다.' 'Green'; $script:why = '' }; return $true }
        $kind = $why -replace '[\d.,]+', ''
        if ($script:why -ne $kind) { Stop-Voice; Stay-Awake $false; Say ('쉬는 중: ' + $why) 'Yellow'; $script:why = $kind }
        State ('쉬는 중: ' + $why); if ($Fake) { Start-Sleep 1 } else { Start-Sleep 10 }
    }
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
    Say ('목소리를 메모리에 올리는 중입니다(1~2분). 지금 메모리 여유 {0:N0}GB, C 여유 {1:N1}GB' -f ((Free-Room) / 1GB), ((Free-Disk) / 1GB)) 'Yellow'; State '목소리 올리는 중'
    $i = New-Object Diagnostics.ProcessStartInfo
    if ($Fake) { $i.FileName = $Fake; $i.Arguments = 'worker drama-3' }
    else { $i.FileName = $env:ComSpec; $i.Arguments = '/d /s /c ""' + $exe + '" worker drama-3 2>"' + (Join-Path $root 'worker.log') + '""' }
    $i.UseShellExecute = $false; $i.RedirectStandardInput = $true; $i.RedirectStandardOutput = $true; $i.StandardOutputEncoding = $utf; $i.WorkingDirectory = $root
    $t = Get-Date; $script:w = [Diagnostics.Process]::Start($i); $script:voiced = @{}
    $first = $script:w.StandardOutput.ReadLine()
    if (-not $first -or -not $first.Contains('"type":"ready"')) { $script:w = $null; throw "목소리가 켜지지 않았습니다: $first" }
    $script:rate = if ($first -match '"sample_rate":(\d+)') { [int]$Matches[1] } else { 44100 }
    Say ('목소리 준비 완료 ({0:N0}초). 메모리 여유 {1:N0}GB, C 여유 {2:N1}GB' -f ((Get-Date) - $t).TotalSeconds, ((Free-Room) / 1GB), ((Free-Disk) / 1GB)) 'Green'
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
        if (($part[0] -eq 'say' -or $part[0] -eq 'voice') -and -not (Test-Path -LiteralPath (Inside $part[1]))) { if (-not (Wait-Turn)) { [IO.File]::Delete((Join-Path $jobs 'stop.txt')); Say '멈추라는 말씀을 받아 이 일감을 멈춥니다.' 'Yellow'; break }; Stay-Awake $true }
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
    Write-Host '  이 창을 켜 두시면 채팅으로 말씀하신 목소리를 만듭니다. 창을 닫으면 멈춥니다.'; Write-Host '  PC 를 쓰시는 동안에는 쉬고, 손을 떼신 지 10분이 지나면 저절로 만듭니다.'; Write-Host ''
    Prepare
    Say '준비 끝. 일감을 기다립니다. 이 창은 내려 두셔도 됩니다(닫지만 마세요).' 'Green'; State '기다리는 중'; $idle = Get-Date; $round = 0
    while ($true) {   # rest-번호-이름.txt 는 쉬어 가며 하는 이 판만 읽는다(옛 판이 켜져 있어도 건드리지 않게)
        $next = @(Get-ChildItem -LiteralPath $jobs -Filter '*.txt' -File | Where-Object { $_.Name -match '^(job|rest)-' } | Sort-Object { $_.Name -replace '^[a-z]+-', '' } | Where-Object { $t = $null; try { $t = [IO.File]::ReadAllText($_.FullName, $utf) } catch { }; $t -and $t.TrimEnd().EndsWith("`nend") })[0]
        if ($next) { Run-Job $next; $idle = Get-Date; Stay-Awake $false; try { $Host.UI.RawUI.WindowTitle = 'KO 목소리 공장 - 기다리는 중' } catch { } }
        elseif ($script:w -and ((Get-Date) - $idle).TotalSeconds -gt 20) { Stop-Voice; Say '일감이 끝나 메모리를 비웠습니다.'; [IO.File]::Delete((Join-Path $jobs 'now.txt')); State '기다리는 중' }
        $round++; if ($Rounds -and $round -ge $Rounds) { break }
        Start-Sleep 3
    }
} catch { Say $_.Exception.Message 'Red'; State ('멈춤: ' + $_.Exception.Message); Write-Host '이 화면을 사진으로 찍어 채팅에 올려 주세요.' -ForegroundColor Yellow; if (-not $Fake) { Read-Host '엔터를 누르면 닫힙니다' } }
finally { Stop-Voice; Stay-Awake $false; $mutex.ReleaseMutex() }
