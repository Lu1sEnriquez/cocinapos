export interface FriendlyPrintError {
  title: string;
  message: string;
  hint: string;
  technicalDetail: string | null;
}

/**
 * Translates raw network, socket, HTTP, or Bluetooth print errors into calm,
 * actionable Spanish copy for cashiers during live service.
 */
export function formatFriendlyPrintError(
  rawError?: string | null,
  printerName?: string | null
): FriendlyPrintError {
  const raw = (rawError ?? '').trim();
  const lower = raw.toLowerCase();
  const label = printerName?.trim() ? `“${printerName.trim()}”` : 'la tiquetera';

  if (
    lower.includes('apk nativo') ||
    lower.includes('expo go') ||
    lower.includes('play store')
  ) {
    return {
      title: 'Bluetooth no disponible en esta versión',
      message: `No se pudo enviar directo a ${label} desde este modo de prueba.`,
      hint: 'Para imprimir por Bluetooth directo instala el APK o conéctate a una tablet Android Anfitrión.',
      technicalDetail: raw || null,
    };
  }

  if (
    lower.includes('network request failed') ||
    lower.includes('failed to fetch') ||
    lower.includes('load failed') ||
    lower.includes('ehostunreach') ||
    lower.includes('enetunreach') ||
    lower.includes('no route to host') ||
    lower.includes('offline')
  ) {
    return {
      title: 'No se encontró la tiquetera',
      message: `No hubo respuesta de ${label} en la red Wi-Fi.`,
      hint: 'Revisa que esté encendida, con papel y conectada al mismo Wi-Fi que este dispositivo.',
      technicalDetail: raw || null,
    };
  }

  if (lower.includes('econnrefused') || lower.includes('connection refused')) {
    return {
      title: 'La tiquetera rechazó la conexión',
      message: `No fue posible abrir conexión con ${label}.`,
      hint: 'Confirma que la impresora esté encendida y que su IP y puerto (normalmente 9100) sean correctos.',
      technicalDetail: raw || null,
    };
  }

  if (
    lower.includes('timeout') ||
    lower.includes('etimedout') ||
    lower.includes('timed out') ||
    lower.includes('aborterror')
  ) {
    return {
      title: 'La tiquetera tardó en responder',
      message: `Se agotó el tiempo de espera al conectar con ${label}.`,
      hint: 'Verifica que tenga papel, la tapa bien cerrada y buena señal de Wi-Fi.',
      technicalDetail: raw || null,
    };
  }

  if (
    lower.includes('bluetooth') ||
    lower.includes('paired') ||
    lower.includes('vinculad') ||
    lower.includes('bt_') ||
    lower.includes('rfcomm')
  ) {
    return {
      title: 'Sin conexión Bluetooth',
      message: `No se pudo enviar el ticket a ${label} por Bluetooth.`,
      hint: 'Verifica que el Bluetooth esté encendido, la impresora emparejada y cerca del dispositivo.',
      technicalDetail: raw || null,
    };
  }

  if (
    lower.includes('econnreset') ||
    lower.includes('epipe') ||
    lower.includes('broken pipe') ||
    lower.includes('socket closed')
  ) {
    return {
      title: 'Se cortó la conexión',
      message: `La comunicación con ${label} se interrumpió antes de terminar.`,
      hint: 'Intenta imprimir de nuevo y revisa la señal Wi-Fi o el cable de red.',
      technicalDetail: raw || null,
    };
  }

  if (
    lower.includes('http 404') ||
    lower.includes('http 500') ||
    lower.includes('http 502') ||
    lower.includes('http 503')
  ) {
    return {
      title: 'Puente de impresión sin respuesta',
      message: `El equipo puente no pudo reenviar el ticket a ${label}.`,
      hint: 'Verifica que la tablet Anfitrión o el servicio LAN siga abierto.',
      technicalDetail: raw || null,
    };
  }

  if (lower.includes('no hay impresoras')) {
    return {
      title: 'No hay tiquetera activa',
      message: 'Aún no tienes una impresora de recibos habilitada.',
      hint: 'Agrégala o actívala desde Configuración → Impresoras.',
      technicalDetail: null,
    };
  }

  const looksTechnical =
    /[{}]|error|exception|errno|http \d|fetch|socket|econn|etimed|null|undefined/i.test(
      raw
    );

  return {
    title: 'No se pudo imprimir el ticket',
    message:
      raw && !looksTechnical
        ? raw
        : `La tiquetera ${printerName?.trim() ? label + ' ' : ''}no respondió al intento de impresión.`,
    hint: 'Revisa que esté encendida, con papel y conectada.',
    technicalDetail: raw && looksTechnical ? raw : null,
  };
}
