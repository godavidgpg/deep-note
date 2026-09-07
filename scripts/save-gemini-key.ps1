$ErrorActionPreference = 'Stop'

$projectRoot = Split-Path -Parent $PSScriptRoot
$secretPath = Join-Path $projectRoot '.env.gemini.local'
$secureValue = Read-Host 'Gemini API key (typed characters are hidden)' -AsSecureString
$pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureValue)

try {
    $plainValue = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
    if ([string]::IsNullOrWhiteSpace($plainValue)) {
        throw 'No API key was entered.'
    }

    [IO.File]::WriteAllText($secretPath, "GEMINI_API_KEY=$plainValue", [Text.UTF8Encoding]::new($false))
    (Get-Item -LiteralPath $secretPath).Attributes = 'Hidden'
    Write-Host 'Saved securely for transfer. Return to Codex and say: 저장 완료'
}
finally {
    if ($pointer -ne [IntPtr]::Zero) {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
    }
    $plainValue = $null
}
