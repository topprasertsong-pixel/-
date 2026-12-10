export interface SafetyTrainingEntry {
  id: string;
  ownerId?: string;
  staffId?: string;
  trainingTitle: string;
  company: string;
  docNumber: string;
  shop: string;
  workType: string;
  attendeeName: string;
  attendeePhone: string;
  note: string;
  createdAt: string;
  expiresAt: string;
  updatedAt?: string;
  sheetRowNumber?: number;
  syncedSpreadsheetId?: string;
  syncedSheetName?: string;
}

export const SAFETY_FIELD_LIMITS = {
  idMaxLength: 128,
  idPattern: /^[a-zA-Z0-9_\-]+$/,
  trainingTitleMaxLength: 120,
  companyMaxLength: 160,
  docNumberMaxLength: 60,
  shopMaxLength: 160,
  workTypeMaxLength: 120,
  attendeeNameMaxLength: 120,
  attendeePhoneMaxLength: 40,
  noteMaxLength: 500,
  recordedAtMinLength: 10,
  recordedAtMaxLength: 64,
  expiresAtMinLength: 10,
  expiresAtMaxLength: 64,
  syncedSpreadsheetIdMaxLength: 128,
  syncedSheetNameMaxLength: 120,
  sheetRowNumberMin: 2,
  sheetRowNumberMax: 1000000,
} as const;

export interface SafetyFormValues {
  trainingTitle: string;
  company: string;
  docNumber: string;
  shop: string;
  workType: string;
  attendeeName: string;
  attendeePhone: string;
  note: string;
  recordedAt: string; // YYYY-MM-DDTHH:mm local datetime input
  expiresAt: string;  // YYYY-MM-DD local date input
}

export const DEFAULT_TRAINING_TITLE = 'อบรมความปลอดภัย';
export const EXPIRY_MONTHS = 6;

export const TRAINING_TITLE_PRESETS: string[] = [
  'อบรมความปลอดภัย',
  'อบรมความปลอดภัยก่อนเข้าพื้นที่',
  'อบรมความปลอดภัยงานเสี่ยงสูง',
  'อบรมทบทวนความปลอดภัยประจำปี',
];

export const WORK_TYPE_PRESETS: string[] = [
  'งานทั่วไป',
  'งานก่อสร้าง / ตกแต่ง',
  'งานไฟฟ้า',
  'งานระบบแอร์ / ประปา',
  'งานที่สูง',
  'งานเชื่อม / ตัดเจียร',
  'งานขนย้าย / ติดตั้งป้าย',
];

export const INITIAL_FORM_VALUES: SafetyFormValues = {
  trainingTitle: DEFAULT_TRAINING_TITLE,
  company: '',
  docNumber: '',
  shop: '',
  workType: '',
  attendeeName: '',
  attendeePhone: '',
  note: '',
  recordedAt: '',
  expiresAt: '',
};
