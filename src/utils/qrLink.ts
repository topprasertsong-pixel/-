export interface QrPrefillParams {
  staffId?: string;
  trainingTitle?: string;
  company?: string;
  docNumber?: string;
  shop?: string;
  workType?: string;
}

export function buildRegistrationUrl(prefill: QrPrefillParams = {}): string {
  if (typeof window === 'undefined') return '';
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('mode', 'register');

  if (prefill.staffId?.trim()) {
    url.searchParams.set('staffId', prefill.staffId.trim());
  }
  if (prefill.trainingTitle?.trim()) {
    url.searchParams.set('topic', prefill.trainingTitle.trim());
  }
  if (prefill.company?.trim()) {
    url.searchParams.set('company', prefill.company.trim());
  }
  if (prefill.docNumber?.trim()) {
    url.searchParams.set('docNumber', prefill.docNumber.trim());
  }
  if (prefill.shop?.trim()) {
    url.searchParams.set('shop', prefill.shop.trim());
  }
  if (prefill.workType?.trim()) {
    url.searchParams.set('workType', prefill.workType.trim());
  }

  return url.toString();
}

export function parseRegistrationQuery(search: string): {
  isRegisterMode: boolean;
  prefill: QrPrefillParams;
} {
  const params = new URLSearchParams(search);
  const mode = params.get('mode');
  const isRegisterMode = mode === 'register' || params.get('register') === '1';

  return {
    isRegisterMode,
    prefill: {
      staffId: params.get('staffId') || undefined,
      trainingTitle: params.get('topic') || undefined,
      company: params.get('company') || undefined,
      docNumber: params.get('docNumber') || undefined,
      shop: params.get('shop') || undefined,
      workType: params.get('workType') || undefined,
    },
  };
}
