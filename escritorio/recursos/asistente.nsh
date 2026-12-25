; Textos propios del asistente. electron-builder pone las páginas de carpeta, avance y final.
!macro customWelcomePage
  !define MUI_WELCOMEPAGE_TITLE "Instalar ${PRODUCT_NAME}"
  !define MUI_WELCOMEPAGE_TEXT "Este asistente deja la aplicación lista en esta computadora, con su acceso directo en el escritorio.$\r$\n$\r$\nLa impresión de boletos y gafetes ya viene incluida: no hace falta instalar otro programa.$\r$\n$\r$\nLas versiones nuevas se descargan solas.$\r$\n$\r$\nPresiona Siguiente para continuar."
  !insertmacro MUI_PAGE_WELCOME
!macroend

!macro customUnInstall
  ; Que no quede registrada para abrirse con Windows si se desinstala.
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${APP_ID}"
!macroend
