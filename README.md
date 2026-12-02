# EP3 Forma A – ContentFlow (MongoDB Atlas + Apache NiFi + Atlas Charts)

Pipeline completo:

```
datos/*.json ──► contentflow (Atlas)
                    │
                    ▼
             NiFi: GetMongo → QueryRecord (quita duplicados) → PutMongoRecord
                    │
                    ▼
        contentflow.reacciones_limpias
                    │
                    ▼
     scripts/actualizar.js (agregaciones, re-ejecutable)
                    │
                    ▼
contentflow_analitica: interacciones_publicacion · actividad_usuario · cumplimiento_campanas
                    │
                    ▼
       Atlas Charts: «ContentFlow – Panel de interacción» (K1–K4, V1–V5)
```

## Entorno usado

| Componente | Valor |
|---|---|
| Cluster Atlas | `cluster0.4byrj4e.mongodb.net` (M0) |
| Usuario de base de datos | `dicelisl_db_user` (la contraseña no está en el repo) |
| NiFi | Apache NiFi 1.28.1 en Docker, https://localhost:8443/nifi |
| Cliente | `mongosh` dentro de la imagen `mongo:8.0` (no hace falta instalarlo) |

## Requisitos
- Docker Desktop
- Cuenta de MongoDB Atlas con un usuario de base de datos y tu IP en *Network Access*
- PowerShell (Windows) para usar `ep3.ps1`

## Estructura
```
datos/                          dataset del anexo + cargar.js
scripts/actualizar.js           genera las 3 colecciones analíticas (re-ejecutable)
scripts/agregar_reacciones.js   agrega 20 reacciones para la prueba antes/después
nifi/limpieza_reacciones.json   flujo NiFi exportado (GetMongo → QueryRecord → PutMongoRecord)
docker-compose.yml              NiFi 1.28.1 + MongoDB local opcional (perfil "local")
ep3.ps1                         atajos para correr los scripts contra Atlas
capturas/                       evidencias del dashboard y de NiFi
```

## Paso 0: preparación y carga

1. Clonar el repo y crear el archivo `.env` (no se sube) con la clave de NiFi (mínimo 12 caracteres):
   ```powershell
   git clone https://github.com/Seba-omarchy/ep3-contentflow.git
   cd ep3-contentflow
   "NIFI_PASSWORD=UnaClaveLarga123" | Set-Content -Encoding ascii .env
   ```
2. Cargar el dataset en la base `contentflow` de Atlas:
   ```powershell
   .\ep3.ps1 cargar
   ```
   La primera vez pide el host (`cluster0.4byrj4e.mongodb.net`) y el usuario (`dicelisl_db_user`) y los guarda en `.atlas` (no se sube). La contraseña la pide `mongosh` cada vez.

   Resultado esperado: `usuarios 300`, `publicaciones 600`, `reacciones 4840`, `comentarios 1600`, `campanas 12`.
3. Levantar NiFi:
   ```powershell
   docker compose up -d
   ```
   Esperar 1–2 minutos, abrir https://localhost:8443/nifi (aceptar el certificado autofirmado) y entrar con `admin` y la clave de `.env`.

   Para probar sin Atlas también se puede levantar un MongoDB local: `docker compose --profile local up -d` (queda en `mongodb://mongo-local:27017/` dentro de la red de Docker).

## Paso 1: limpieza en NiFi (T1)

1. Arrastrar un **Process Group** al canvas, usar el ícono de subir archivo (*Browse*) junto al nombre y elegir `nifi/limpieza_reacciones.json`. Se crea el Process Group «Limpieza reacciones».
2. En *Controller Services* abrir `MongoDBControllerService` y completar:
   - **Mongo URI**: `mongodb+srv://cluster0.4byrj4e.mongodb.net/`
   - **Database User**: `dicelisl_db_user`
   - **Password**: la de Atlas
   
   Habilitar el servicio y los readers/writers JSON.
3. Iniciar **QueryRecord** y **PutMongoRecord**. En **GetMongo**: clic derecho → **Run Once**.
4. Resultado: `contentflow.reacciones_limpias` = **4800** (se eliminaron 40 duplicados).

## Paso 2: colecciones analíticas (T2–T6)

```powershell
.\ep3.ps1 actualizar
```

| Colección (`contentflow_analitica`) | Documentos | Qué contiene |
|---|---|---|
| `interacciones_publicacion` | 600 | reacciones + comentarios con texto por publicación, fecha como Date y hora |
| `actividad_usuario` | 300 | interacciones por usuario, país normalizado y segmento (Alto / Medio / Bajo / Inactivo) |
| `cumplimiento_campanas` | 12 | % de cumplimiento de reacciones y comentarios y estado de cada campaña |

Transformaciones: T2 excluye comentarios vacíos o de solo espacios, T3 normaliza el país, T4 convierte la fecha de texto a Date, T5 cruza con `reacciones_limpias` y `comentarios`, T6 calcula interacciones y segmentos. El script vacía cada colección antes de insertar, así que ejecutarlo dos veces no cambia los conteos.

## Paso 3: dashboard en Atlas Charts

Dashboard «ContentFlow – Panel de interacción» con fuente `contentflow_analitica`:
- **K1–K4**: indicadores (ver tabla de abajo).
- **V1–V5**: gráficos de interacciones por categoría, por hora, por tipo, usuarios por segmento y estado de campañas.
- Filtro de dashboard por `categoria` y auto-refresh activado.

Las capturas van en [`capturas/`](capturas/).

## Paso 4: prueba de automatización (antes / después)

```powershell
.\ep3.ps1 agregar      # inserta 20 reacciones nuevas → reacciones: 4860
.\ep3.ps1 vaciar       # vacía reacciones_limpias
# NiFi: GetMongo → Run Once   → reacciones_limpias: 4820
.\ep3.ps1 contar       # confirma 4820
.\ep3.ps1 actualizar   # recalcula contentflow_analitica
```

Luego refrescar el dashboard.

| KPI | Meta | Antes | Después |
|---|---|---|---|
| K1 Interacciones por publicación | ≥ 10 | 10,6 | 10,645 |
| K2 Usuarios activos % | ≥ 90% | 86,3% | 93,0% |
| K3 Campañas cumplidas % | ≥ 50% | 16,7% | 33,3% |
| K4 Usuarios de alta actividad % | ≥ 10% | 14,3% | 14,3% |

## Conteos de colecciones

| Colección | Antes | Después |
|---|---|---|
| usuarios | 300 | 300 |
| publicaciones | 600 | 600 |
| reacciones | 4840 | 4860 |
| reacciones_limpias | 4800 | 4820 |
| comentarios | 1600 | 1600 |
| campanas | 12 | 12 |
