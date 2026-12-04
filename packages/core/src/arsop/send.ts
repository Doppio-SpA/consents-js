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

interface ErrorBody {
  error?: { code?: string; fields?: Record<string, string[]> };
}

function waitMessage(retryAfter: string | null): string {
  const minutes = Math.ceil(Number(retryAfter) / 60);
  const when = minutes > 1 ? `en ${minutes} minutos` : 'más tarde';
  return `Se enviaron demasiadas solicitudes. Intenta de nuevo ${when}.`;
}

/** No guarda nada en el navegador: son datos personales. */
export async function sendArsopRequest(
  siteKey: string,
  apiUrl: string,
  request: ArsopRequest,
): Promise<ArsopResult> {
  const failure = (message: string, fields: Record<string, string> = {}): ArsopResult => ({
    ok: false,
    message,
    fields,
  });

  try {
    const response = await fetch(
      `${apiUrl}/arsop/requests?site_key=${encodeURIComponent(siteKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
        credentials: 'omit',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
    );

    if (response.status === 429) return failure(waitMessage(response.headers.get('Retry-After')));

    const body = (await response.json()) as ErrorBody & {
      tracking_code?: unknown;
      received_at?: unknown;
    };

    if (response.status === 201 && typeof body.tracking_code === 'string') {
      return { ok: true, trackingCode: body.tracking_code, receivedAt: String(body.received_at) };
    }

    const fields = Object.fromEntries(
      Object.entries(body.error?.fields ?? {}).map(([name, messages]) => [
        name,
        messages.join(' '),
      ]),
    );
    if (response.status === 422 && Object.keys(fields).length > 0) {
      return failure('Revisa los campos marcados.', fields);
    }
    return failure(
      UNAVAILABLE_CODES.includes(body.error?.code ?? '')
        ? UNAVAILABLE
        : 'No pudimos enviar la solicitud. Intenta más tarde.',
    );
  } catch {
    return failure(UNCONFIRMED);
  }
}
