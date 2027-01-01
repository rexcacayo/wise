# Diagnóstico de la cámara

| Síntoma | Comprobación |
|---|---|
| La lista de `adb devices` está vacía | Prueba un cable de datos y otro puerto. Desbloquea Android y elige Transferir archivos. |
| Aparece `unauthorized` | Revisa la solicitud de depuración USB en la tablet. Acepta solo si reconoces el equipo. Si el aviso no aparece, prueba `adb reconnect offline` y espera unos segundos. |
| La pestaña pide volver a emparejar | Cierra la pestaña, detén el servidor con Ctrl+C y ejecuta `node wise.mjs iniciar`. Cada arranque crea una sesión nueva. |
| No se abre el puerto | Comprueba si hay otra instancia activa. Si se interrumpió el cierre, revisa `adb -d reverse --list`. Solo si identificas una redirección antigua de WISE, retírala con `adb -d reverse --remove tcp:18745`. |
| Cámara desconectada | Mantén la pestaña visible y la pantalla encendida. Pulsa Activar y revisa el permiso de cámara del navegador. |
| La foto sale borrosa | Añade luz difusa, separa un poco la pieza del objetivo y espera a que se estabilice el enfoque. |

## Prueba de aceptación

Coloca junto a la pieza una tarjeta con un número grande. Haz una captura, cambia el número y repite. Comprueba que se han creado dos archivos diferentes y que cada foto muestra el número correspondiente. Pulsa Pausar y verifica que una nueva petición falla sin devolver una foto antigua.

La prueba automática usa una cámara simulada y un directorio temporal. Para comprobar el enfoque o la exposición hace falta una captura real.

## Privacidad

Elige un encuadre que excluya documentos o personas ajenas a la prueba. No compartas la carpeta de trabajo, las direcciones de emparejamiento ni el archivo de sesión. El servidor de la cámara está pensado para uso local. No lo publiques en Internet.
