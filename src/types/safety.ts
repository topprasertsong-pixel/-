export interface SafetyTrainingEntry {
  id: string;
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
