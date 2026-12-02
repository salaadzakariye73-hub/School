import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

interface StudentQrCodeProps {
  value: string;
  size?: number;
  className?: string;
}

export function StudentQrCode({ value, size = 76, className = '' }: StudentQrCodeProps) {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let cancelled = false;
    if (!value) {
      setDataUrl('');
      return;
    }

    QRCode.toDataURL(value, {
      width: size * 2,
      margin: 1,
      color: {
        dark: '#0F294A',
        light: '#FFFFFF',
      },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (!cancelled) setDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setDataUrl('');
      });

    return () => {
      cancelled = true;
    };
  }, [value, size]);

  if (!dataUrl) {
    return (
      <div
        className={`rounded border border-slate-200 dark:border-slate-700 bg-white flex items-center justify-center text-[9px] font-mono text-slate-400 ${className}`}
        style={{ width: size, height: size }}
      >
        QR
      </div>
    );
  }

  return (
    <img
      src={dataUrl}
      alt={`QR ${value}`}
      width={size}
      height={size}
      className={`rounded border border-slate-200 bg-white p-0.5 shrink-0 ${className}`}
    />
  );
}
