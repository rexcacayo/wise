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
