/** Las primeras cajas se guardaron con el nombre técnico del navegador («POS-Mozilla/5.0»): vale más su mostrador. */
export function terminalDisplayName(terminal: { name: string; locationName: string }): string {
  return terminal.name.startsWith('POS-Mozilla') ? terminal.locationName : terminal.name;
}
