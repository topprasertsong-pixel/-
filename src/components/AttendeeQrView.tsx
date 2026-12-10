import { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import type { SafetyFormValues, SafetyTrainingEntry } from '../types/safety';
import {
  buildLineShareUrl,
  copyToClipboard,
  formatLineMessage,
  formatThaiDateOnly,
  formatThaiDateTime,
} from '../utils/formatters';
import { GoogleSignInButton } from './GoogleSignInButton';
import { RegistrationForm } from './RegistrationForm';

interface AttendeeQrViewProps {
  values: SafetyFormValues;
  recentCompanies: string[];
  recentShops: string[];
  suggestedDocNumber: string;
  submittedEntry: SafetyTrainingEntry | null;
  authReady: boolean;
  isAuthenticated: boolean;
  isLoggingIn: boolean;
  isSaving: boolean;
  authError: string | null;
  onGoogleLogin: () => void;
  onChange: (next: SafetyFormValues) => void;
  onSubmitRegistration: (copyAfterSave: boolean) => void | Promise<void>;
  onRegisterAnother: () => void;
  onReset: () => void;
}

export function AttendeeQrView({
  values,
  recentCompanies,
  recentShops,
  suggestedDocNumber,
  submittedEntry,
  authReady,
  isAuthenticated,
  isLoggingIn,
  isSaving,
  authError,
  onGoogleLogin,
  onChange,
  onSubmitRegistration,
  onRegisterAnother,
  onReset,
}: AttendeeQrViewProps) {
  const [copiedSlip, setCopiedSlip] = useState(false);

  const lineText = submittedEntry ? formatLineMessage(submittedEntry) : '';

  const handleCopySlip = async () => {
    if (!lineText) return;
    const ok = await copyToClipboard(lineText);
    if (ok) {
      setCopiedSlip(true);
      window.setTimeout(() => setCopiedSlip(false), 2200);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Focused Minimal Header for QR Attendees */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-4 px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <span className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
              ลงทะเบียนอบรมความปลอดภัย
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-6 sm:py-8">
        {!authReady ? (
          <section className="rounded-xl border border-slate-200 bg-white p-8 text-center">
            <p className="text-sm font-medium text-slate-600">
              กำลังเตรียมระบบลงทะเบียน...
            </p>
          </section>
        ) : !isAuthenticated ? (
          <section className="rounded-xl border border-slate-200 bg-white p-6 text-center sm:p-8">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600">
              <ShieldCheck className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="mt-4 text-lg font-bold text-slate-900">
              เข้าสู่ระบบเพื่อลงทะเบียนอบรมความปลอดภัย
            </h1>
            <p className="mt-1.5 text-sm text-slate-600">
              กรุณายืนยันตัวตนด้วยบัญชี Google ก่อนกรอกแบบฟอร์ม เพื่อบันทึกข้อมูลเข้าสู่ระบบฐานข้อมูลอย่างปลอดภัย
            </p>
            {authError && (
              <div
                role="alert"
                className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
              >
                {authError}
              </div>
            )}
            <div className="mt-5 flex justify-center">
              <GoogleSignInButton onClick={onGoogleLogin} loading={isLoggingIn} />
            </div>
          </section>
        ) : submittedEntry ? (
          <section
            aria-labelledby="qr-success-heading"
            className="rounded-xl border border-slate-200 bg-white p-5 sm:p-7"
          >
            <div className="flex flex-col items-center border-b border-slate-100 pb-5 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
              </div>
              <h1
                id="qr-success-heading"
                className="mt-3 text-xl font-bold text-slate-900"
              >
                ลงทะเบียนผู้เข้าอบรมสำเร็จ
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                บันทึกข้อมูลลงฐานข้อมูลเรียบร้อยแล้ว สามารถคัดลอกข้อมูลด้านล่างเพื่อส่งยืนยันใน LINE ได้ทันที
              </p>
            </div>

            {/* Registration Summary */}
            <dl className="mt-5 grid grid-cols-1 gap-3 border-b border-slate-100 pb-5 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-slate-500">ผู้เข้าอบรม</dt>
                <dd className="mt-0.5 font-semibold text-slate-900">
                  {submittedEntry.attendeeName}
                  {submittedEntry.attendeePhone
                    ? ` (${submittedEntry.attendeePhone})`
                    : ''}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">เลขที่</dt>
                <dd className="mt-0.5 font-mono font-semibold tabular-nums text-slate-900">
                  {submittedEntry.docNumber}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">บริษัท</dt>
                <dd className="mt-0.5 font-medium text-slate-900">
                  {submittedEntry.company}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">ร้าน / พื้นที่</dt>
                <dd className="mt-0.5 font-medium text-slate-900">
                  {submittedEntry.shop}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">ประเภทงาน</dt>
                <dd className="mt-0.5 font-medium text-slate-900">
                  {submittedEntry.workType}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">หัวข้อการอบรม</dt>
                <dd className="mt-0.5 font-medium text-slate-900">
                  {submittedEntry.trainingTitle}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">เวลาบันทึก</dt>
                <dd className="mt-0.5 font-mono text-xs tabular-nums text-slate-800">
                  {formatThaiDateTime(submittedEntry.createdAt)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">วันหมดอายุ (6 เดือน)</dt>
                <dd className="mt-0.5 font-semibold tabular-nums text-amber-700">
                  {formatThaiDateOnly(submittedEntry.expiresAt)}
                </dd>
              </div>
            </dl>

            {/* LINE Message Preview */}
            <div className="mt-5">
              <p className="text-xs font-semibold text-slate-700">
                ข้อความสำหรับส่งผ่าน LINE
              </p>
              <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                <pre className="whitespace-pre-wrap break-words font-sans text-sm leading-relaxed text-slate-800">
                  {lineText}
                </pre>
              </div>
            </div>

            {/* Actions */}
            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                onClick={handleCopySlip}
                className={`inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold text-white transition-colors whitespace-nowrap ${
                  copiedSlip
                    ? 'bg-slate-900 hover:bg-slate-800'
                    : 'bg-[#06C755] hover:bg-[#05B34C]'
                }`}
              >
                {copiedSlip ? (
                  <>
                    <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>คัดลอกข้อมูลเรียบร้อยแล้ว</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>คัดลอกข้อมูลส่ง LINE</span>
                  </>
                )}
              </button>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <a
                  href={buildLineShareUrl(lineText)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
                >
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>เปิดส่งต่อผ่าน LINE</span>
                </a>

                <button
                  type="button"
                  onClick={onRegisterAnother}
                  className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
                >
                  <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>ลงทะเบียนผู้เข้าอบรมคนถัดไป</span>
                </button>
              </div>
            </div>
          </section>
        ) : (
          <RegistrationForm
            values={values}
            isEditing={false}
            isAttendeeMode={true}
            isSaving={isSaving}
            recentCompanies={recentCompanies}
            recentShops={recentShops}
            suggestedDocNumber={suggestedDocNumber}
            onChange={onChange}
            onSave={onSubmitRegistration}
            onCancelEdit={() => {}}
            onReset={onReset}
            lastSavedFeedback={null}
          />
        )}
      </main>
    </div>
  );
}
