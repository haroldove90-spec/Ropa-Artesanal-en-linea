import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { BRAND_LOGO_URL, BRAND_NAME } from '../shared/catalogConstants';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`inline-flex items-center gap-1.5 rounded-lg border border-[#8C1D40]/25 bg-[#8C1D40]/5 text-[#8C1D40] hover:bg-[#8C1D40] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          compact ? 'px-2.5 py-1.5 text-xs font-medium' : 'px-3.5 py-2 text-xs font-semibold'
        }`}
        title={`Instalar ${BRAND_NAME}`}
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>Instalar</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-xl bg-white p-6 shadow-xl border border-[#E6E1D8]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <img
                  src={BRAND_LOGO_URL}
                  alt={BRAND_NAME}
                  className="w-10 h-10 object-contain"
                  referrerPolicy="no-referrer"
                />
                <div>
                  <h3 className="text-base font-semibold text-[#1A1817]">Instalar {BRAND_NAME}</h3>
                  <p className="text-xs text-[#5C5550]">Acceso directo como aplicación</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-1.5 rounded-lg text-[#5C5550] hover:bg-[#F3F0EA] cursor-pointer"
                aria-label="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-sm text-[#3F3A36]">
              {isIOS ? (
                <>
                  <p>Para instalar <strong>{BRAND_NAME}</strong> en iPhone o iPad:</p>
                  <ol className="list-decimal pl-5 space-y-1.5 text-xs leading-relaxed">
                    <li className="flex items-center gap-1">
                      Toca el botón <Share className="w-3.5 h-3.5 inline text-[#8C1D40]" /> <strong>Compartir</strong> en Safari.
                    </li>
                    <li>Desliza y selecciona <strong>Agregar a pantalla de inicio</strong>.</li>
                    <li>Confirma tocando <strong>Agregar</strong>.</li>
                  </ol>
                </>
              ) : (
                <>
                  <p>Instala <strong>{BRAND_NAME}</strong> en Android o computadora:</p>
                  <ol className="list-decimal pl-5 space-y-1.5 text-xs leading-relaxed">
                    <li>Abre el menú del navegador (icono de tres puntos o icono de instalación en la barra de direcciones).</li>
                    <li>Selecciona <strong>Instalar aplicación</strong> o <strong>Agregar a pantalla principal</strong>.</li>
                    <li>Confirma para usarla en pantalla completa.</li>
                  </ol>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full rounded-lg bg-[#8C1D40] py-2.5 text-sm font-medium text-white hover:bg-[#6E1532] transition-colors cursor-pointer"
            >
              Entendido
            </button>
          </div>
        </div>
      )}
    </>
  );
};
