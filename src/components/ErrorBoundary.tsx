import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCw } from 'lucide-react';
import firebaseConfig from '../../firebase-applet-config.json';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  render() {
    if (!this.state.error) {
      return this.props.children;
    }

    const rawMessage = this.state.error.message || '';
    const isQuotaError = rawMessage.includes('Quota exceeded');
    const isPermissionError =
      rawMessage.includes('Missing or insufficient permissions') ||
      rawMessage.includes('permission-denied');

    const upgradeUrl = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/firestore/databases/${firebaseConfig.firestoreDatabaseId}/data?openUpgradeDialog=true`;

    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10 text-slate-900">
        <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-7">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">
                เกิดข้อผิดพลาดในการเชื่อมต่อฐานข้อมูล
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                {isQuotaError
                  ? 'โควตาการใช้งานฐานข้อมูล Firestore ฟรีรายวันเต็มแล้ว ระบบจะรีเซ็ตโควตาในวันถัดไป (เวลาเที่ยงคืนตามเวลา Pacific)'
                  : isPermissionError
                    ? 'บัญชีปัจจุบันไม่มีสิทธิ์เข้าถึงหรือแก้ไขข้อมูลรายการนี้ กรุณาตรวจสอบบัญชี Google ที่เข้าสู่ระบบและลองใหม่อีกครั้ง'
                    : 'ไม่สามารถดำเนินการต่อได้ในขณะนี้ กรุณารีโหลดหน้าเว็บใหม่อีกครั้ง'}
              </p>
              {isQuotaError && (
                <a
                  href={upgradeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 inline-block text-xs font-semibold text-amber-700 underline hover:text-amber-800"
                >
                  ตรวจสอบสถานะฐานข้อมูลใน Firebase Console
                </a>
              )}
            </div>
          </div>

          <div className="mt-5 flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800"
            >
              <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>โหลดหน้าใหม่</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}
