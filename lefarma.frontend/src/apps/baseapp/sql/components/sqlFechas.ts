export function fechaDeApi(valor: string): Date {
  const tieneZona = /(Z|[+-]\d{2}:\d{2})$/i.test(valor);
  return new Date(tieneZona ? valor : `${valor}Z`);
}

export function claveDia(fecha: Date): string {
  const mes = String(fecha.getMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getDate()).padStart(2, '0');
  return `${fecha.getFullYear()}-${mes}-${dia}`;
}

export function etiquetaDia(clave: string): string {
  const [anio, mes, dia] = clave.split('-').map(Number);
  return new Date(anio, mes - 1, dia).toLocaleDateString('es-MX', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}
