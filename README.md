# WISE · Cámara de taller

WISE permite fotografiar una pieza desde un ordenador mientras una tablet Android muestra el encuadre. La versión 0.2 guarda cada captura como JPEG en el PC. La tablet puede alternar entre la cámara delantera y la trasera.

## Primera captura

Necesitas Node.js 20 o posterior, [Android SDK Platform Tools](https://developer.android.com/tools/releases/platform-tools) en el PATH, un cable USB de datos y un navegador Android con acceso a la cámara. No se requieren paquetes de npm.

1. Abre PowerShell en la carpeta del proyecto. Ejecuta `node prueba.mjs` para comprobar el funcionamiento con una cámara simulada.
2. Conecta un único dispositivo Android por USB, activa la depuración y autoriza el PC de confianza. Comprueba con `adb devices` que su estado sea `device`.
3. Ejecuta `node wise.mjs iniciar` y deja esa ventana abierta.
4. En la nueva pestaña de la tablet elige **Delantera** o **Trasera**, pulsa **Activar** y permite el uso de la cámara. Mantén la pestaña visible.
5. En una segunda terminal situada en la misma carpeta, ejecuta las dos órdenes siguientes.

```powershell
node wise.mjs estado
node wise.mjs captura
```

La segunda orden devuelve una ruta dentro de `capturas/`. Comprueba que la imagen corresponde al encuadre actual. La resolución depende de la vista previa del navegador.

## Qué ocurre con las fotos

El servidor escucha en `127.0.0.1:18745`. La conexión USB usa `adb reverse`. El vídeo se queda en la tablet y cada petición envía un único fotograma al PC. Las capturas, los registros y la credencial temporal `.sesion` están excluidos de Git.

Pulsa **Pausar** y cierra la pestaña al terminar. Usa **Ctrl+C** en la primera terminal antes de retirar el cable. Desactiva la depuración USB cuando ya no la necesites.

Consulta la [guía de diagnóstico](LEEME.md) si la cámara no responde.

## Conectar Claude Desktop en Windows

El conector local de WISE para Claude utiliza MCP por entrada y salida estándar. Elige el proyecto y abre el chat en Claude Desktop. Al pedir una captura en ese chat, el conector responde con una imagen JPEG dentro de la llamada de herramienta. La foto se comparte con Claude para su análisis. No se añade de forma automática a los archivos del proyecto.

1. Cierra Claude Desktop por completo, incluido el icono de la bandeja del sistema. Deja abierto el servidor de cámara.
2. Desde una segunda ventana de PowerShell en la carpeta WISE, ejecuta `node claude.mjs instalar`. El instalador conserva los demás conectores y guarda una copia de la configuración previa junto al original en la carpeta de Claude. Si detecta un conector distinto llamado `wise`, se detiene.
3. Vuelve a abrir Claude Desktop. En el chat elegido, activa WISE en los conectores si aparece desactivado. Mantén la confirmación de las capturas durante las pruebas.
4. Escribe «Usa wise_estado y dime si la cámara está activa. No hagas una foto». Comprueba que Claude invoca la herramienta.
5. Si está activa, pon una tarjeta con un número en el encuadre y escribe «Usa wise_capturar una vez y dime qué número ves. Si falla, avísame». Acepta la solicitud solo si quieres compartir la imagen con Claude. Cambia de hilo y de número para comprobar el destino de cada captura.

El conector solo expone `wise_estado` y `wise_capturar`. No enumera chats, consulta archivos del proyecto ni permite solicitar una foto antigua. No necesita una clave de la API. El uso de Claude depende de tu plan. El conector local requiere Claude Desktop y no se comparte con la app móvil.

| Comando | Función |
|---|---|
| `node prueba-claude.mjs` | Prueba el protocolo y el instalador con datos simulados sin modificar Claude. |
| `node claude.mjs comprobar` | Verifica el registro local. No confirma que Claude haya cargado las herramientas. |
| `node claude.mjs quitar` | Retira solo la entrada de WISE de esta carpeta. Reinicia Claude Desktop después. |

Si cambias de carpeta, retira primero el registro desde la ubicación anterior. Si el conector no aparece, comprueba el archivo de configuración que abre Claude en Ajustes → Desarrollador y consulta la [guía oficial de servidores locales MCP](https://modelcontextprotocol.io/docs/develop/connect-local-servers).
