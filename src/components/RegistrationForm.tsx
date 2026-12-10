import { useState, type FormEvent } from 'react';
import {
  CalendarClock,
  Check,
  Clock,
  Copy,
  Hash,
  RotateCcw,
  UserCheck,
} from 'lucide-react';
import {
  SAFETY_FIELD_LIMITS,
  TRAINING_TITLE_PRESETS,
  WORK_TYPE_PRESETS,
  type SafetyFormValues,
} from '../types/safety';
import {
  computeExpiryDateInput,
  formatThaiDateOnly,
  fromLocalDateInputValue,
  fromLocalDateTimeInputValue,
  toLocalDateTimeInputValue,
} from '../utils/formatters';

interface RegistrationFormProps {
  values: SafetyFormValues;
  isEditing: boolean;
  isAttendeeMode?: boolean;
  isSaving?: boolean;
  recentCompanies: string[];
  recentShops: string[];
  suggestedDocNumber: string;
  onChange: (next: SafetyFormValues) => void;
  onSave: (copyAfterSave: boolean) => void | Promise<void>;
  onCancelEdit: () => void;
  onReset: () => void;
  lastSavedFeedback: string | null;
}

type FieldErrors = Partial<
  Record<'attendeeName' | 'company' | 'docNumber' | 'shop' | 'workType', string>
>;

export function RegistrationForm({
  values,
  isEditing,
  isAttendeeMode = false,
  isSaving = false,
  recentCompanies,
  recentShops,
  suggestedDocNumber,
  onChange,
  onSave,
  onCancelEdit,
  onReset,
  lastSavedFeedback,
}: RegistrationFormProps) {
  const [errors, setErrors] = useState<FieldErrors>({});

  const updateField = <K extends keyof SafetyFormValues>(
    field: K,
    value: SafetyFormValues[K]
  ) => {
    if (field in errors) {
      setErrors((prev) => {
        const copy = { ...prev };
        delete copy[field as keyof FieldErrors];
        return copy;
      });
    }
    onChange({ ...values, [field]: value });
  };

  const handleRecordedAtChange = (nextRecordedAt: string) => {
    const nextExpiry = nextRecordedAt
      ? computeExpiryDateInput(nextRecordedAt, 6)
      : values.expiresAt;
    onChange({
      ...values,
      recordedAt: nextRecordedAt,
      expiresAt: nextExpiry,
    });
  };

  const handleSetNow = () => {
    const nowInput = toLocalDateTimeInputValue();
    onChange({
      ...values,
      recordedAt: nowInput,
      expiresAt: computeExpiryDateInput(nowInput, 6),
    });
  };

  const handleRecalculateSixMonths = () => {
    const baseInput = values.recordedAt || toLocalDateTimeInputValue();
    onChange({
      ...values,
      recordedAt: baseInput,
      expiresAt: computeExpiryDateInput(baseInput, 6),
    });
  };

  const validate = (): boolean => {
    const nextErrors: FieldErrors = {};
    const attendeeName = values.attendeeName.trim();
    const company = values.company.trim();
    const docNumber = values.docNumber.trim();
    const shop = values.shop.trim();
    const workType = values.workType.trim();

    if (!attendeeName) {
      nextErrors.attendeeName = 'กรุณากรอกชื่อ-นามสกุลผู้เข้าอบรม';
    } else if (attendeeName.length > SAFETY_FIELD_LIMITS.attendeeNameMaxLength) {
      nextErrors.attendeeName = `ชื่อ-นามสกุลต้องไม่เกิน ${SAFETY_FIELD_LIMITS.attendeeNameMaxLength} ตัวอักษร`;
    }

    if (!company) {
      nextErrors.company = 'กรุณากรอกชื่อบริษัท';
    } else if (company.length > SAFETY_FIELD_LIMITS.companyMaxLength) {
      nextErrors.company = `ชื่อบริษัทต้องไม่เกิน ${SAFETY_FIELD_LIMITS.companyMaxLength} ตัวอักษร`;
    }

    if (!docNumber) {
      nextErrors.docNumber = 'กรุณากรอกเลขที่';
    } else if (docNumber.length > SAFETY_FIELD_LIMITS.docNumberMaxLength) {
      nextErrors.docNumber = `เลขที่ต้องไม่เกิน ${SAFETY_FIELD_LIMITS.docNumberMaxLength} ตัวอักษร`;
    }

    if (!shop) {
      nextErrors.shop = 'กรุณากรอกชื่อร้านหรือจุดงาน';
    } else if (shop.length > SAFETY_FIELD_LIMITS.shopMaxLength) {
      nextErrors.shop = `ชื่อร้านต้องไม่เกิน ${SAFETY_FIELD_LIMITS.shopMaxLength} ตัวอักษร`;
    }

    if (!workType) {
      nextErrors.workType = 'กรุณาระบุประเภทงาน';
    } else if (workType.length > SAFETY_FIELD_LIMITS.workTypeMaxLength) {
      nextErrors.workType = `ประเภทงานต้องไม่เกิน ${SAFETY_FIELD_LIMITS.workTypeMaxLength} ตัวอักษร`;
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = (event: FormEvent, copyAfterSave: boolean) => {
    event.preventDefault();
    if (isSaving) return;
    if (!validate()) return;
    void onSave(copyAfterSave);
  };

  const expiryPreviewIso = fromLocalDateInputValue(
    values.expiresAt,
    fromLocalDateTimeInputValue(values.recordedAt)
  );

  return (
    <section
      id="registration-form"
      aria-labelledby="form-heading"
      className="rounded-xl border border-slate-200 bg-white p-5 sm:p-7"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <h2
            id="form-heading"
            className="text-xl font-bold tracking-tight text-slate-900"
          >
            {isEditing
              ? 'แก้ไขข้อมูลผู้เข้าอบรมลงทะเบียน'
              : isAttendeeMode
                ? 'แบบฟอร์มลงทะเบียนผู้เข้าอบรมความปลอดภัย'
                : 'บันทึกข้อมูลผู้เข้าอบรมลงทะเบียน'}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {isAttendeeMode
              ? 'กรุณากรอกข้อมูลของท่านให้ครบถ้วนและกดยืนยันการลงทะเบียน'
              : 'กรอกข้อมูลผู้เข้าอบรมความปลอดภัยเพื่อลงทะเบียน บันทึก และคัดลอกส่งต่อผ่าน LINE'}
          </p>
        </div>

        {isEditing && (
          <button
            type="button"
            onClick={onCancelEdit}
            className="min-h-[36px] rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            ยกเลิกการแก้ไข
          </button>
        )}
      </div>

      {lastSavedFeedback && (
        <div
          role="status"
          className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-800"
        >
          <Check className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
          <span>{lastSavedFeedback}</span>
        </div>
      )}

      <form
        onSubmit={(e) => handleSubmit(e, !isAttendeeMode)}
        noValidate
        className="mt-5 space-y-5"
      >
        {/* ส่วนที่ 1: ข้อมูลผู้เข้าอบรมลงทะเบียน */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
          <div className="sm:col-span-7">
            <label
              htmlFor="field-attendee"
              className="block text-sm font-semibold text-slate-800"
            >
              ชื่อ-นามสกุลผู้เข้าอบรม <span className="text-red-600">*</span>
            </label>
            <input
              id="field-attendee"
              type="text"
              maxLength={SAFETY_FIELD_LIMITS.attendeeNameMaxLength}
              value={values.attendeeName}
              onChange={(e) => updateField('attendeeName', e.target.value)}
              placeholder="กรอกชื่อ-นามสกุลผู้เข้าอบรม"
              aria-invalid={Boolean(errors.attendeeName)}
              className={`mt-1.5 w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-2 ${
                errors.attendeeName
                  ? 'border-red-500 focus:border-red-600 focus:ring-red-600/15'
                  : 'border-slate-300 focus:border-amber-600 focus:ring-amber-600/15'
              }`}
            />
            {errors.attendeeName && (
              <p className="mt-1 text-xs font-medium text-red-600">
                {errors.attendeeName}
              </p>
            )}
          </div>

          <div className="sm:col-span-5">
            <label
              htmlFor="field-attendee-phone"
              className="block text-sm font-semibold text-slate-800"
            >
              เบอร์โทรศัพท์ <span className="text-xs font-normal text-slate-400">(ถ้ามี)</span>
            </label>
            <input
              id="field-attendee-phone"
              type="tel"
              maxLength={SAFETY_FIELD_LIMITS.attendeePhoneMaxLength}
              value={values.attendeePhone}
              onChange={(e) => updateField('attendeePhone', e.target.value)}
              placeholder="เช่น 081-234-5678"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm tabular-nums text-slate-900 placeholder:font-sans placeholder:text-slate-400 transition-colors focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-600/15"
            />
          </div>
        </div>

        {/* ส่วนที่ 2: บริษัท เลขที่ ร้าน ประเภทงาน */}
        <div className="grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="field-company"
              className="block text-sm font-semibold text-slate-800"
            >
              บริษัท <span className="text-red-600">*</span>
            </label>
            <input
              id="field-company"
              type="text"
              maxLength={SAFETY_FIELD_LIMITS.companyMaxLength}
              list="recent-companies-list"
              value={values.company}
              onChange={(e) => updateField('company', e.target.value)}
              placeholder="ระบุชื่อบริษัท / ผู้รับเหมา"
              aria-invalid={Boolean(errors.company)}
              className={`mt-1.5 w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-2 ${
                errors.company
                  ? 'border-red-500 focus:border-red-600 focus:ring-red-600/15'
                  : 'border-slate-300 focus:border-amber-600 focus:ring-amber-600/15'
              }`}
            />
            <datalist id="recent-companies-list">
              {recentCompanies.map((item) => (
                <option key={item} value={item} />
              ))}
            </datalist>
            {errors.company && (
              <p className="mt-1 text-xs font-medium text-red-600">{errors.company}</p>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="field-doc-number"
                className="block text-sm font-semibold text-slate-800"
              >
                เลขที่ <span className="text-red-600">*</span>
              </label>
              <button
                type="button"
                onClick={() => updateField('docNumber', suggestedDocNumber)}
                className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 hover:text-amber-800 whitespace-nowrap shrink-0"
              >
                <Hash className="h-3 w-3" aria-hidden="true" />
                <span>ใช้เลขถัดไป ({suggestedDocNumber})</span>
              </button>
            </div>
            <input
              id="field-doc-number"
              type="text"
              maxLength={SAFETY_FIELD_LIMITS.docNumberMaxLength}
              value={values.docNumber}
              onChange={(e) => updateField('docNumber', e.target.value)}
              placeholder="เช่น 001/2569 หรือ เลขใบอนุญาต"
              aria-invalid={Boolean(errors.docNumber)}
              className={`mt-1.5 w-full rounded-lg border bg-white px-3.5 py-2.5 font-mono text-sm tabular-nums text-slate-900 placeholder:font-sans placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-2 ${
                errors.docNumber
                  ? 'border-red-500 focus:border-red-600 focus:ring-red-600/15'
                  : 'border-slate-300 focus:border-amber-600 focus:ring-amber-600/15'
              }`}
            />
            {errors.docNumber && (
              <p className="mt-1 text-xs font-medium text-red-600">{errors.docNumber}</p>
            )}
          </div>
        </div>

        {/* ร้าน */}
        <div>
          <label
            htmlFor="field-shop"
            className="block text-sm font-semibold text-slate-800"
          >
            ร้าน <span className="text-red-600">*</span>
          </label>
          <input
            id="field-shop"
            type="text"
            maxLength={SAFETY_FIELD_LIMITS.shopMaxLength}
            list="recent-shops-list"
            value={values.shop}
            onChange={(e) => updateField('shop', e.target.value)}
            placeholder="ระบุชื่อร้าน / โซน / พื้นที่ปฏิบัติงาน"
            aria-invalid={Boolean(errors.shop)}
            className={`mt-1.5 w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-2 ${
              errors.shop
                ? 'border-red-500 focus:border-red-600 focus:ring-red-600/15'
                : 'border-slate-300 focus:border-amber-600 focus:ring-amber-600/15'
            }`}
          />
          <datalist id="recent-shops-list">
            {recentShops.map((item) => (
              <option key={item} value={item} />
            ))}
          </datalist>
          {errors.shop && (
            <p className="mt-1 text-xs font-medium text-red-600">{errors.shop}</p>
          )}
        </div>

        {/* ประเภทงาน */}
        <div>
          <label
            htmlFor="field-work-type"
            className="block text-sm font-semibold text-slate-800"
          >
            ประเภทงาน <span className="text-red-600">*</span>
          </label>
          <input
            id="field-work-type"
            type="text"
            maxLength={SAFETY_FIELD_LIMITS.workTypeMaxLength}
            value={values.workType}
            onChange={(e) => updateField('workType', e.target.value)}
            placeholder="เลือกจากรายการด้านล่าง หรือพิมพ์ประเภทงาน"
            aria-invalid={Boolean(errors.workType)}
            className={`mt-1.5 w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-2 ${
              errors.workType
                ? 'border-red-500 focus:border-red-600 focus:ring-red-600/15'
                : 'border-slate-300 focus:border-amber-600 focus:ring-amber-600/15'
            }`}
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {WORK_TYPE_PRESETS.map((preset) => {
              const active = values.workType === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => updateField('workType', preset)}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-amber-600 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200 hover:text-slate-900'
                  }`}
                >
                  {preset}
                </button>
              );
            })}
          </div>
          {errors.workType && (
            <p className="mt-1 text-xs font-medium text-red-600">{errors.workType}</p>
          )}
        </div>

        {/* ส่วนที่ 3: หัวข้อการอบรมและระยะเวลา 6 เดือน */}
        <div className="space-y-4 border-t border-slate-100 pt-4">
          <div>
            <label
              htmlFor="field-training-title"
              className="block text-sm font-semibold text-slate-800"
            >
              หัวข้อการอบรมความปลอดภัย
            </label>
            <input
              id="field-training-title"
              type="text"
              maxLength={SAFETY_FIELD_LIMITS.trainingTitleMaxLength}
              value={values.trainingTitle}
              onChange={(e) => updateField('trainingTitle', e.target.value)}
              placeholder="อบรมความปลอดภัย"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-600/15"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {TRAINING_TITLE_PRESETS.map((preset) => {
                const active = values.trainingTitle === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => updateField('trainingTitle', preset)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                    }`}
                  >
                    {preset}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="field-recorded-at"
                  className="block text-sm font-semibold text-slate-800"
                >
                  เวลาบันทึก
                </label>
                <button
                  type="button"
                  onClick={handleSetNow}
                  className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 hover:text-amber-800 whitespace-nowrap shrink-0"
                >
                  <Clock className="h-3 w-3" aria-hidden="true" />
                  <span>เวลาปัจจุบัน</span>
                </button>
              </div>
              <input
                id="field-recorded-at"
                type="datetime-local"
                value={values.recordedAt}
                onChange={(e) => handleRecordedAtChange(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm tabular-nums text-slate-900 transition-colors focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-600/15"
              />
              <p className="mt-1 text-xs text-slate-500">
                แก้ไขวันและเวลาลงทะเบียนได้ตามต้องการ
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="field-expires-at"
                  className="block text-sm font-semibold text-slate-800"
                >
                  วันหมดอายุ (6 เดือน)
                </label>
                <button
                  type="button"
                  onClick={handleRecalculateSixMonths}
                  className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 hover:text-amber-800 whitespace-nowrap shrink-0"
                >
                  <CalendarClock className="h-3 w-3" aria-hidden="true" />
                  <span>คำนวณ +6 เดือน</span>
                </button>
              </div>
              <input
                id="field-expires-at"
                type="date"
                value={values.expiresAt}
                onChange={(e) => updateField('expiresAt', e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm tabular-nums text-slate-900 transition-colors focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-600/15"
              />
              <p className="mt-1 text-xs text-slate-500 tabular-nums">
                ครบกำหนดสิ้นสุด: {formatThaiDateOnly(expiryPreviewIso)}
              </p>
            </div>
          </div>

          <div>
            <label
              htmlFor="field-note"
              className="block text-sm font-medium text-slate-700"
            >
              หมายเหตุ <span className="text-xs font-normal text-slate-400">(ถ้ามี)</span>
            </label>
            <input
              id="field-note"
              type="text"
              maxLength={SAFETY_FIELD_LIMITS.noteMaxLength}
              value={values.note}
              onChange={(e) => updateField('note', e.target.value)}
              placeholder="รายละเอียดเพิ่มเติม เช่น ผ่านการอบรมแล้ว / ตำแหน่งงาน"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-600/15"
            />
          </div>
        </div>

        {/* ปุ่มดำเนินการ */}
        <div className="flex flex-wrap items-center gap-3 pt-2">
          {!isAttendeeMode && (
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg bg-[#06C755] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#05B34C] disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#06C755]"
            >
              <Copy className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {isSaving
                  ? 'กำลังบันทึกข้อมูล...'
                  : isEditing
                    ? 'อัปเดตลงทะเบียนและคัดลอกส่ง LINE'
                    : 'ลงทะเบียนและคัดลอกส่ง LINE'}
              </span>
            </button>
          )}

          <button
            type={isAttendeeMode ? 'submit' : 'button'}
            disabled={isSaving}
            onClick={isAttendeeMode ? undefined : (e) => handleSubmit(e, false)}
            className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
              isAttendeeMode ? 'flex-1' : ''
            }`}
          >
            <UserCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {isSaving
                ? 'กำลังบันทึกข้อมูล...'
                : isEditing
                  ? 'อัปเดตข้อมูล'
                  : isAttendeeMode
                    ? 'ยืนยันลงทะเบียน'
                    : 'บันทึกข้อมูลลงทะเบียน'}
            </span>
          </button>

          <button
            type="button"
            disabled={isSaving}
            onClick={() => {
              setErrors({});
              onReset();
            }}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>ล้างฟอร์ม</span>
          </button>
        </div>
      </form>
    </section>
  );
}
