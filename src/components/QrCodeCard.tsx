import { Check, Copy, QrCode } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';

interface QrCodeCardProps {
  roomCode: string;
}

export function QrCodeCard({ roomCode }: QrCodeCardProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const joinUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?join=${encodeURIComponent(roomCode)}`
      : `/?join=${encodeURIComponent(roomCode)}`;

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(joinUrl, {
      width: 320,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#090B10',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) {
          setQrDataUrl(url);
        }
      })
      .catch(() => {
        if (active) {
          setQrDataUrl('');
        }
      });

    return () => {
      active = false;
    };
  }, [joinUrl]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="rounded-2xl border border-white/10 bg-[#121620] p-6">
      <div className="flex items-center justify-between gap-4">
        <span className="text-xs font-medium text-slate-400">Escaneá desde tu celular</span>
        <span className="font-mono text-xs text-amber-400 tabular-nums">Online</span>
      </div>

      <div className="mt-5 flex flex-col items-center">
        <div className="flex h-56 w-56 items-center justify-center rounded-xl bg-white p-3">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={`Código QR para ingresar a la sala ${roomCode}`}
              className="h-full w-full object-contain"
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className="flex flex-col items-center gap-2 text-slate-700">
              <QrCode className="h-10 w-10" />
              <span className="text-xs font-medium">Generando QR</span>
            </div>
          )}
        </div>

        <div className="mt-6 w-full rounded-xl border border-white/10 bg-[#090B10] px-4 py-3 text-center">
          <p className="text-xs text-slate-400">Código de sala</p>
          <p className="mt-1 font-mono text-4xl font-bold tracking-[0.22em] text-amber-400 tabular-nums">
            {roomCode}
          </p>
        </div>

        <button
          type="button"
          onClick={handleCopy}
          className="mt-4 flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#181E2B] px-4 py-2.5 text-sm font-medium text-slate-200 hover:bg-[#1E2636] transition-colors cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="h-4 w-4 text-emerald-400" />
              <span>Enlace de sala copiado</span>
            </>
          ) : (
            <>
              <Copy className="h-4 w-4 text-slate-400" />
              <span>Copiar enlace directo</span>
            </>
          )}
        </button>

        <p className="mt-3 w-full truncate text-center font-mono text-[11px] text-slate-500">
          {joinUrl}
        </p>

        {typeof window !== 'undefined' && window.location.hostname.startsWith('ais-dev-') && (
          <p className="mt-3 rounded-lg border border-amber-400/25 bg-amber-400/10 px-3 py-2 text-center text-[11px] leading-relaxed text-amber-200">
            Estás en la vista previa privada de desarrollo (<span className="font-mono">ais-dev</span>).
            Si otro dispositivo recibe error 403, usá el enlace compartido público (botón Share de AI
            Studio) en ambos dispositivos o probá con varias pestañas en esta misma PC.
          </p>
        )}
      </div>
    </div>
  );
}
