$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$srcDir = Join-Path $root 'src'
$buildDir = Join-Path $root 'build'
$classesDir = Join-Path $buildDir 'WEB-INF\classes'
$libDir = Join-Path $buildDir 'WEB-INF\lib'
$distDir = Join-Path $root 'dist'

$servletJar = 'C:\Program Files\Apache Software Foundation\Tomcat 10.1\lib\servlet-api.jar'
$ojdbcJar = 'A:\oracle\dbhomeXE\jdbc\lib\ojdbc11.jar'

if (!(Test-Path $servletJar)) { throw "Missing servlet-api.jar at $servletJar" }
if (!(Test-Path $ojdbcJar)) { throw "Missing ojdbc11.jar at $ojdbcJar" }

if (Test-Path $buildDir) { Remove-Item $buildDir -Recurse -Force }
New-Item -ItemType Directory -Force -Path $classesDir, $libDir, $distDir | Out-Null

Copy-Item (Join-Path $root 'web\WEB-INF\web.xml') (Join-Path $buildDir 'WEB-INF\web.xml')
Copy-Item $ojdbcJar (Join-Path $libDir 'ojdbc11.jar')

$javaFiles = Get-ChildItem -Path $srcDir -Filter '*.java' -Recurse | ForEach-Object { $_.FullName }
Write-Host "Compiling $($javaFiles.Count) Java source files..."

javac --release 17 -encoding UTF-8 -cp "$servletJar;$ojdbcJar" -d $classesDir @javaFiles
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$warPath = Join-Path $distDir 'puffy-api.war'
if (Test-Path $warPath) { Remove-Item $warPath -Force }
$jarExe = Get-Command jar -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source
if (!$jarExe) {
  $jarExe = Get-ChildItem 'C:\Program Files\Java\jdk*\bin\jar.exe' -ErrorAction SilentlyContinue | Sort-Object FullName -Descending | Select-Object -First 1 -ExpandProperty FullName
}
if (!$jarExe) { throw 'jar.exe not found' }
& $jarExe -cf $warPath -C $buildDir .
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "Build succeeded: $warPath"
