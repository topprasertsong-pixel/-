import { useEffect, useState } from 'react';
import { Download, ExternalLink, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, isInIframe, install } =
    usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    if (!showGuide) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowGuide(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showGuide]);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  const currentUrl =
    typeof window !== 'undefined' ? window.location.href : '/';

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
      >
        <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{isIOS ? 'ติดตั้งบน iPhone / iPad' : 'ติดตั้งแอปลงเครื่อง'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-guide-title"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
                  <Smartphone className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h3
                    id="pwa-install-guide-title"
                    className="text-base font-bold text-slate-900"
                  >
                    ติดตั้งแอปอบรมความปลอดภัย
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">
                    ติดตั้งไว้บนหน้าจอหลักเพื่อเปิดใช้งานได้รวดเร็วเหมือนแอปทั่วไป
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="ปิดหน้าต่าง"
                className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-4 list-decimal space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-4 pl-8 text-sm leading-relaxed text-slate-700">
                <li>
                  เปิดลิงก์แอปนี้ในเบราว์เซอร์ <strong>Safari</strong>
                </li>
                <li>
                  แตะปุ่ม <strong>แชร์ (Share)</strong> ที่แถบเครื่องมือด้านล่าง
                </li>
                <li>
                  เลื่อนลงและเลือก{' '}
                  <strong>เพิ่มไปยังหน้าจอโฮม (Add to Home Screen)</strong>
                </li>
                <li>
                  แตะ <strong>เพิ่ม (Add)</strong> ที่มุมขวาบน
                </li>
              </ol>
            ) : (
              <div className="mt-4 space-y-3">
                {isInIframe && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">
                    ขณะนี้คุณกำลังเปิดใช้งานผ่านหน้าต่างตัวอย่าง กรุณาเปิดแอปในแท็บเบราว์เซอร์เต็มก่อนเพื่อกดติดตั้ง
                  </div>
                )}

                <ol className="list-decimal space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-4 pl-8 text-sm leading-relaxed text-slate-700">
                  <li>
                    เปิดแอปในเบราว์เซอร์ <strong>Chrome</strong> หรือ{' '}
                    <strong>Edge</strong>
                  </li>
                  <li>
                    <strong>บนมือถือ Android:</strong> แตะเมนูจุดสามจุด (⋮)
                    มุมขวาบน แล้วเลือก <strong>ติดตั้งแอป</strong> หรือ{' '}
                    <strong>เพิ่มลงหน้าจอหลัก</strong>
                  </li>
                  <li>
                    <strong>บนคอมพิวเตอร์:</strong> กดไอคอน{' '}
                    <strong>ติดตั้ง (Install)</strong> ที่ด้านขวาของช่อง URL
                    หรือกดปุ่ม &ldquo;ติดตั้งแอปลงเครื่อง&rdquo; ในหน้าเว็บ
                  </li>
                </ol>

                {isInIframe && (
                  <a
                    href={currentUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap"
                  >
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>เปิดแอปในแท็บใหม่เพื่อติดตั้ง</span>
                  </a>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-4 min-h-[40px] w-full rounded-lg border border-slate-200 bg-white py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              ปิดหน้าต่าง
            </button>
          </div>
        </div>
      )}
    </>
  );
}
