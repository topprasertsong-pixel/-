import { useEffect, useMemo, useRef, useState } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import { Check, Copy, Download, ExternalLink, QrCode, X } from 'lucide-react';
import {
  TRAINING_TITLE_PRESETS,
  WORK_TYPE_PRESETS,
  type SafetyFormValues,
} from '../types/safety';
import { buildRegistrationUrl, type QrPrefillParams } from '../utils/qrLink';

interface QrCodeModalProps {
  open: boolean;
  staffUid?: string | null;
  currentFormValues: SafetyFormValues;
  onClose: () => void;
  onOpenRegisterView: (prefill: QrPrefillParams) => void;
}

export function QrCodeModal({
  open,
  staffUid,
  currentFormValues,
  onClose,
  onOpenRegisterView,
}: QrCodeModalProps) {
  const [prefill, setPrefill] = useState<QrPrefillParams>({
    trainingTitle: currentFormValues.trainingTitle || 'อบรมความปลอดภัย',
    company: '',
    docNumber: '',
    shop: '',
    workType: '',
  });
  const [copiedUrl, setCopiedUrl] = useState(false);
  const canvasWrapperRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  const effectivePrefill = useMemo(
    () => ({
      ...prefill,
      staffId: staffUid || undefined,
    }),
    [prefill, staffUid]
  );

  const registrationUrl = useMemo(
    () => buildRegistrationUrl(effectivePrefill),
    [effectivePrefill]
  );

  if (!open) return null;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(registrationUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2200);
    } catch {
      // Fallback
      const textarea = document.createElement('textarea');
      textarea.value = registrationUrl;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2200);
    }
  };

  const handleDownloadPng = () => {
    const canvas = canvasWrapperRef.current?.querySelector('canvas');
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = 'qr-safety-registration.png';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleUseCurrentForm = () => {
    setPrefill({
      trainingTitle: currentFormValues.trainingTitle || 'อบรมความปลอดภัย',
      company: currentFormValues.company,
      docNumber: currentFormValues.docNumber,
      shop: currentFormValues.shop,
      workType: currentFormValues.workType,
    });
  };

  const handleClearPrefill = () => {
    setPrefill({
      trainingTitle: 'อบรมความปลอดภัย',
      company: '',
      docNumber: '',
      shop: '',
      workType: '',
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-modal-title"
      onClick={onClose}
    >
      <div
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-5 shadow-xl sm:p-7"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
              <QrCode className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="qr-modal-title"
                className="text-lg font-bold text-slate-900"
              >
                QR Code สำหรับผู้เข้าอบรมสแกนลงทะเบียน
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                ผู้เข้าอบรมสามารถสแกนเพื่อเปิดหน้ากรอกข้อมูลลงทะเบียนบนมือถือได้ทันที
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-12">
          {/* Left: QR Code Poster Preview */}
          <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-slate-50 p-5 text-center md:col-span-5">
            <p className="text-sm font-bold text-slate-900">
              {prefill.trainingTitle || 'อบรมความปลอดภัย'}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              สแกนเพื่อลงทะเบียนผู้เข้าอบรม
            </p>

            <div
              ref={canvasWrapperRef}
              className="mt-4 rounded-xl border border-slate-200 bg-white p-4"
            >
              <QRCodeCanvas
                value={registrationUrl}
                size={188}
                level="M"
                bgColor="#FFFFFF"
                fgColor="#0F172A"
              />
            </div>

            {(prefill.company || prefill.shop || prefill.workType) && (
              <p className="mt-3 text-xs text-slate-600">
                {[prefill.company, prefill.shop, prefill.workType]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            )}

            <div className="mt-4 flex w-full flex-col gap-2">
              <button
                type="button"
                onClick={handleDownloadPng}
                className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>ดาวน์โหลดรูป QR Code</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenRegisterView(effectivePrefill);
                }}
                className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 whitespace-nowrap"
              >
                <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>เปิดหน้าลงทะเบียนผู้เข้าอบรม</span>
              </button>
            </div>
          </div>

          {/* Right: Pre-fill & Link Settings */}
          <div className="space-y-4 md:col-span-7">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                กำหนดค่าเริ่มต้นใน QR Code (ไม่บังคับ)
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleUseCurrentForm}
                  className="text-xs font-medium text-amber-700 hover:text-amber-800 whitespace-nowrap"
                >
                  ดึงจากฟอร์ม
                </button>
                <span className="text-slate-300" aria-hidden="true">
                  |
                </span>
                <button
                  type="button"
                  onClick={handleClearPrefill}
                  className="text-xs font-medium text-slate-500 hover:text-slate-800 whitespace-nowrap"
                >
                  ค่าว่าง
                </button>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label
                  htmlFor="qr-prefill-topic"
                  className="block text-xs font-medium text-slate-700"
                >
                  หัวข้ออบรมความปลอดภัย
                </label>
                <select
                  id="qr-prefill-topic"
                  value={prefill.trainingTitle || 'อบรมความปลอดภัย'}
                  onChange={(e) =>
                    setPrefill((prev) => ({
                      ...prev,
                      trainingTitle: e.target.value,
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-amber-600 focus:outline-none"
                >
                  {TRAINING_TITLE_PRESETS.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="qr-prefill-company"
                    className="block text-xs font-medium text-slate-700"
                  >
                    บริษัท (ให้กรอกล่วงหน้า)
                  </label>
                  <input
                    id="qr-prefill-company"
                    type="text"
                    value={prefill.company || ''}
                    onChange={(e) =>
                      setPrefill((prev) => ({ ...prev, company: e.target.value }))
                    }
                    placeholder="เว้นว่างให้ผู้เข้าอบรมกรอก"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-amber-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="qr-prefill-doc"
                    className="block text-xs font-medium text-slate-700"
                  >
                    เลขที่ (ถ้ากำหนดรวม)
                  </label>
                  <input
                    id="qr-prefill-doc"
                    type="text"
                    value={prefill.docNumber || ''}
                    onChange={(e) =>
                      setPrefill((prev) => ({
                        ...prev,
                        docNumber: e.target.value,
                      }))
                    }
                    placeholder="เช่น 001/2569"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-amber-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="qr-prefill-shop"
                    className="block text-xs font-medium text-slate-700"
                  >
                    ร้าน / พื้นที่
                  </label>
                  <input
                    id="qr-prefill-shop"
                    type="text"
                    value={prefill.shop || ''}
                    onChange={(e) =>
                      setPrefill((prev) => ({ ...prev, shop: e.target.value }))
                    }
                    placeholder="เว้นว่างให้ผู้เข้าอบรมกรอก"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-amber-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="qr-prefill-worktype"
                    className="block text-xs font-medium text-slate-700"
                  >
                    ประเภทงาน
                  </label>
                  <select
                    id="qr-prefill-worktype"
                    value={prefill.workType || ''}
                    onChange={(e) =>
                      setPrefill((prev) => ({
                        ...prev,
                        workType: e.target.value,
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-amber-600 focus:outline-none"
                  >
                    <option value="">ให้ผู้เข้าอบรมเลือกเอง</option>
                    {WORK_TYPE_PRESETS.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Link Copy Box */}
            <div className="border-t border-slate-100 pt-3">
              <label
                htmlFor="qr-share-url"
                className="block text-xs font-semibold text-slate-700"
              >
                ลิงก์หน้าลงทะเบียนสำหรับผู้สแกน QR
              </label>
              <div className="mt-1.5 flex items-center gap-2">
                <input
                  id="qr-share-url"
                  type="text"
                  readOnly
                  value={registrationUrl}
                  className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-700 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 ${
                    copiedUrl
                      ? 'bg-emerald-600'
                      : 'bg-slate-900 hover:bg-slate-800'
                  }`}
                >
                  {copiedUrl ? (
                    <>
                      <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>คัดลอกแล้ว</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>คัดลอกลิงก์</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
