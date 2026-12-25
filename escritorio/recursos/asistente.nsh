; Textos propios del asistente. electron-builder pone las páginas de carpeta, avance y final.
!macro customWelcomePage
  !define MUI_WELCOMEPAGE_TITLE "Instalar ${PRODUCT_NAME}"
  !define MUI_WELCOMEPAGE_TEXT "Este asistente deja la aplicación lista en esta computadora, con su acceso directo en el escritorio.$\r$\n$\r$\nLa impresión de boletos y gafetes ya viene incluida: no hace falta instalar otro programa.$\r$\n$\r$\nLas versiones nuevas se descargan solas.$\r$\n$\r$\nPresiona Siguiente para continuar."
  !insertmacro MUI_PAGE_WELCOME
  ; El título de fábrica no cabe con el nombre completo de la aplicación.
  !define MUI_FINISHPAGE_TITLE "Listo, ya quedó instalada"
  !define MUI_FINISHPAGE_TEXT "Ábrela desde el escritorio o el menú Inicio.$\r$\n$\r$\nSi vas a imprimir, revisa tu impresora en «Esta computadora», arriba a la derecha."
  !define MUI_FINISHPAGE_RUN_TEXT "Abrir ${PRODUCT_NAME}"
!macroend

!macro customUnInstall
  ; Que no quede registrada para abrirse con Windows si se desinstala.
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${APP_ID}"
!macroend
