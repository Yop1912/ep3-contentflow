# ep3.ps1 - atajos para correr los scripts contra MongoDB Atlas con mongosh en Docker.
# Uso (desde esta carpeta):
#   .\ep3.ps1 cargar        -> carga datos/ en contentflow (paso 0.3)
#   .\ep3.ps1 actualizar    -> ejecuta scripts/actualizar.js (paso 2)
#   .\ep3.ps1 agregar       -> ejecuta scripts/agregar_reacciones.js (paso 4)
#   .\ep3.ps1 vaciar        -> vacía contentflow.reacciones_limpias (paso 4)
#   .\ep3.ps1 contar        -> muestra el conteo de reacciones_limpias
# La primera vez pide el host de Atlas (cluster0.xxxxx.mongodb.net) y el usuario, y los guarda en .atlas (no se sube).
# La contraseña la pide mongosh cada vez; no se guarda en ningún archivo.
param([Parameter(Mandatory = $true)][ValidateSet("cargar", "actualizar", "agregar", "vaciar", "contar")][string]$Paso)

$cfg = Join-Path $PSScriptRoot ".atlas"
if (-not (Test-Path $cfg)) {
  $h = Read-Host "Host de Atlas (ej: cluster0.abcde.mongodb.net)"
  $u = Read-Host "Usuario de base de datos de Atlas"
  "$h`n$u" | Set-Content -Encoding ascii $cfg
}
$lines = Get-Content $cfg
$uri = "mongodb+srv://$($lines[0].Trim())/"
$user = $lines[1].Trim()

$datos = Join-Path $PSScriptRoot "datos"
$scripts = Join-Path $PSScriptRoot "scripts"
$mounts = @("-v", "${datos}:/datos", "-v", "${scripts}:/scripts")

switch ($Paso) {
  "cargar"     { $file = "/datos/cargar.js" }
  "actualizar" { $file = "/scripts/actualizar.js" }
  "agregar"    { $file = "/scripts/agregar_reacciones.js" }
  default      { $file = $null }
}

if ($file) {
  docker run --rm -it @mounts mongo:8.0 mongosh $uri --username $user --file $file
} elseif ($Paso -eq "vaciar") {
  docker run --rm -it mongo:8.0 mongosh $uri --username $user --quiet --eval "printjson(db.getSiblingDB('contentflow').reacciones_limpias.deleteMany({}))"
} else {
  docker run --rm -it mongo:8.0 mongosh $uri --username $user --quiet --eval "print('reacciones_limpias: ' + db.getSiblingDB('contentflow').reacciones_limpias.countDocuments())"
}
