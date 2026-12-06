const TIMEOUT_MS = 15000;

/** Exactamente los campos que admite `POST /api/v1/arsop/requests`. */
export interface ArsopRequest {
  name: string;
  email: string;
  rut?: string;
  right_type: string;
  message: string;
  /** Honeypot: va vacío. */
  hp_reference: string;
}

export type ArsopResult =
  | { ok: true; trackingCode: string; receivedAt: string }
  | { ok: false; message: string; fields: Record<string, string> };

const UNAVAILABLE = 'El formulario no está disponible en este momento. Intenta más tarde.';
// Sin respuesta no se sabe si la solicitud llegó.
const UNCONFIRMED =
  'No pudimos confirmar el envío. Revisa tu conexión e inténtalo de nuevo en unos minutos.';
const UNAVAILABLE_CODES = [
  'invalid_site_key',
  'origin_not_allowed',
  'wrong_site_type',
  'site_inactive',
];

function waitMessage(retryAfter: string | null): string {
  const minutes = Math.ceil(Number(retryAfter) / 60);
  const when = minutes > 1 ? `en ${minutes} minutos` : 'más tarde';
  return `Se enviaron demasiadas solicitudes. Intenta de nuevo ${when}.`;
}

export interface SendOptions {
  url: string;
  /** Modo embebido: ante una falla se muestra el `error.message` que devuelva el sitio. */
  siteMessages: boolean;
  /** Correo de contacto de privacidad, si la configuración lo trae. */
  contact(): string;
}

interface ResponseBody {
  error?: { code?: string; message?: unknown; fields?: Record<string, string[]> };
  tracking_code?: unknown;
  received_at?: unknown;
}

function parseBody(text: string): ResponseBody | null {
  try {
    return JSON.parse(text) as ResponseBody | null;
  } catch {
    return null;
  }
}

/** No guarda nada en el navegador: son datos personales. */
export async function sendArsopRequest(
  { url, siteMessages, contact }: SendOptions,
  request: ArsopRequest,
): Promise<ArsopResult> {
  const failure = (message: string, fields: Record<string, string> = {}): ArsopResult => ({
    ok: false,
    message,
    fields,
  });

  let response: Response;
  let text: string;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
      credentials: 'omit',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    text = await response.text();
  } catch {
    // Sin respuesta: se ofrece otra vía para ejercer el derecho.
    const email = contact();
    return failure(
      email ? `${UNCONFIRMED} Si el problema persiste, escribe a ${email}.` : UNCONFIRMED,
    );
  }

  const body = parseBody(text);
  const message = body?.error?.message;
  const own = siteMessages && typeof message === 'string' ? message.trim() : '';

  if (response.status === 429) {
    return failure(own || waitMessage(response.headers.get('Retry-After')));
  }
  if (!body) return failure(UNCONFIRMED);

  if (
    (response.status === 200 || response.status === 201) &&
    typeof body.tracking_code === 'string'
  ) {
    return { ok: true, trackingCode: body.tracking_code, receivedAt: String(body.received_at) };
  }

  try {
    const fields = Object.fromEntries(
      Object.entries(body.error?.fields ?? {}).map(([name, messages]) => [
        name,
        messages.join(' '),
      ]),
    );
    if (response.status === 422 && Object.keys(fields).length > 0) {
      return failure(own || 'Revisa los campos marcados.', fields);
    }
  } catch {
    // Campos con un formato inesperado: vale el mensaje general.
  }
  return failure(
    own ||
      (UNAVAILABLE_CODES.includes(body.error?.code ?? '')
        ? UNAVAILABLE
        : 'No pudimos enviar la solicitud. Intenta más tarde.'),
  );
}
