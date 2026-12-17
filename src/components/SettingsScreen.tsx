import React, { useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  ExternalLink,
  RefreshCw,
  Save,
  Wifi,
} from 'lucide-react';
import { AppDataState } from '../types';
import { buildAppsScriptCode } from '../utils/appsScriptCode';
import {
  isValidAppsScriptUrl,
  postToAppsScript,
  pullFromAppsScript,
} from '../services/storageService';
import { generateSingleFileHtml } from '../utils/singleFileHtmlGenerator';

interface SettingsScreenProps {
  state: AppDataState;
  backLabel?: string;
  onBack: () => void;
  onSaveConfig: (url: string, spreadsheetId: string, driveFolderId: string) => void;
  onPullData: (remoteData: Partial<AppDataState>) => void;
  onShowFeedback: (type: 'success' | 'error', title: string, detail?: string) => void;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  state,
  backLabel = 'Kembali ke Menu Utama',
  onBack,
  onSaveConfig,
  onPullData,
  onShowFeedback,
}) => {
  const [url, setUrl] = useState(state.appsScriptUrl);
  const [spreadsheetId, setSpreadsheetId] = useState(state.spreadsheetId);
  const [driveFolderId, setDriveFolderId] = useState(state.driveFolderId);
  const [copiedScript, setCopiedScript] = useState(false);
  const [testing, setTesting] = useState(false);
  const [pulling, setPulling] = useState(false);

  const scriptText = buildAppsScriptCode(spreadsheetId, driveFolderId);
  const connected = isValidAppsScriptUrl(url);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveConfig(url.trim(), spreadsheetId.trim(), driveFolderId.trim());
    onShowFeedback(
      'success',
      'BERHASIL DISIMPAN',
      'Pengaturan Google Spreadsheet & Folder Drive sudah disimpan.'
    );
  };

  const handleTest = async () => {
    if (!isValidAppsScriptUrl(url)) {
      onShowFeedback(
        'error',
        'URL Web App Apps Script belum benar, tolong dicek dulu ya.',
        'URL harus diawali https://script.google.com/macros/s/... dan diakhiri /exec'
      );
      return;
    }
    setTesting(true);
    const res = await postToAppsScript(url.trim(), { action: 'ping' });
    setTesting(false);
    if (res.synced) {
      onSaveConfig(url.trim(), spreadsheetId.trim(), driveFolderId.trim());
      onShowFeedback(
        'success',
        'KONEKSI BERHASIL',
        'Aplikasi sudah tersambung langsung ke Google Spreadsheet Anda!'
      );
    } else {
      onShowFeedback(
        'error',
        'Belum bisa tersambung ke Google Spreadsheet.',
        res.message || 'Pastikan akses deployment Apps Script dipilih: Siapa saja (Anyone).'
      );
    }
  };

  const handlePull = async () => {
    if (!isValidAppsScriptUrl(url)) {
      onShowFeedback(
        'error',
        'Tempel dulu URL Web App Apps Script sebelum mengambil data.'
      );
      return;
    }
    setPulling(true);
    const res = await pullFromAppsScript(url.trim());
    setPulling(false);
    if (res.ok && res.data) {
      onPullData(res.data);
      onShowFeedback(
        'success',
        'DATA BERHASIL DIAMBIL',
        'Semua daftar barang, kamar, pengajuan, dan opname dari Spreadsheet sudah masuk.'
      );
    } else {
      onShowFeedback(
        'error',
        'Gagal mengambil data dari Spreadsheet.',
        res.error || 'Periksa kembali URL Web App Anda.'
      );
    }
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(scriptText);
      setCopiedScript(true);
      setTimeout(() => setCopiedScript(false), 3000);
    } catch {
      onShowFeedback('error', 'Gagal menyalin otomatis. Silakan blok dan salin manual.');
    }
  };

  const handleDownloadSingleHtml = () => {
    const htmlContent = generateSingleFileHtml({
      appsScriptUrl: url.trim() || '[TEMPEL URL WEB APP KAMU DI SINI SETELAH DEPLOY]',
      spreadsheetId: spreadsheetId.trim(),
      driveFolderId: driveFolderId.trim(),
    });
    const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'Sistem_Aset_Nawasena_1File.html';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(link.href);
    onShowFeedback(
      'success',
      'FILE HTML BERHASIL DIUNDUH',
      'File Sistem_Aset_Nawasena_1File.html berisi HTML + CSS + JavaScript dalam 1 file siap pakai.'
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[52px] items-center gap-2 rounded-2xl border border-slate-300 bg-white px-5 py-3 text-base font-bold text-slate-800 hover:bg-slate-100"
        >
          <ArrowLeft className="h-5 w-5" />
          <span>{backLabel}</span>
        </button>

        <a
          href={`https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-[52px] items-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3 text-base font-bold text-white hover:bg-emerald-700"
        >
          <ExternalLink className="h-5 w-5" />
          <span>Buka Google Spreadsheet</span>
        </a>
      </div>

      {/* LANGKAH 1: TEMPEL URL APPS SCRIPT */}
      <section className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8">
        <h1 className="text-2xl font-extrabold text-slate-900">
          Sambungkan ke Google Spreadsheet & Drive
        </h1>
        <p className="mt-1 text-base text-slate-600">
          Tempel URL Web App dari Google Apps Script agar semua pengisian data langsung masuk ke Spreadsheet berwarna dan foto tersimpan di Google Drive.
        </p>

        <form onSubmit={handleSave} className="mt-6 space-y-5">
          <div>
            <label className="block text-base font-bold text-slate-800">
              Apps Script Web App URL
            </label>
            <input
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://script.google.com/macros/s/.../exec"
              className="mt-2 min-h-[54px] w-full rounded-2xl border-2 border-slate-300 bg-white px-4 font-num text-sm text-slate-900 focus:border-blue-600 focus:outline-none sm:text-base"
            />
            <p className="mt-1.5 text-sm text-slate-500">
              Status saat ini:{' '}
              <span className={connected ? 'font-bold text-emerald-700' : 'font-bold text-amber-700'}>
                {connected ? 'URL valid dan siap tersinkron' : 'Belum diisi (data tetap tersimpan aman di perangkat ini)'}
              </span>
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="block text-base font-bold text-slate-800">
                Spreadsheet ID
              </label>
              <input
                type="text"
                value={spreadsheetId}
                onChange={(e) => setSpreadsheetId(e.target.value)}
                className="mt-2 min-h-[50px] w-full rounded-2xl border border-slate-300 bg-slate-50 px-4 font-num text-sm text-slate-800 focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-base font-bold text-slate-800">
                Folder Drive Foto ID
              </label>
              <input
                type="text"
                value={driveFolderId}
                onChange={(e) => setDriveFolderId(e.target.value)}
                className="mt-2 min-h-[50px] w-full rounded-2xl border border-slate-300 bg-slate-50 px-4 font-num text-sm text-slate-800 focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="submit"
              className="inline-flex min-h-[54px] items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-6 py-3 text-base font-bold text-white hover:bg-emerald-700"
            >
              <Save className="h-5 w-5" />
              <span>SIMPAN PENGATURAN</span>
            </button>

            <button
              type="button"
              onClick={handleTest}
              disabled={testing}
              className="inline-flex min-h-[54px] items-center justify-center gap-2 rounded-2xl bg-blue-600 px-6 py-3 text-base font-bold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              <Wifi className="h-5 w-5" />
              <span>{testing ? 'MENGETES...' : 'TES KONEKSI SEKARANG'}</span>
            </button>

            <button
              type="button"
              onClick={handlePull}
              disabled={pulling}
              className="inline-flex min-h-[54px] items-center justify-center gap-2 rounded-2xl bg-amber-300 px-6 py-3 text-base font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-60"
            >
              <RefreshCw className={`h-5 w-5 ${pulling ? 'animate-spin' : ''}`} />
              <span>{pulling ? 'MENGAMBIL...' : 'AMBIL DATA DARI SHEET'}</span>
            </button>
          </div>
        </form>
      </section>

      {/* UNDUH FILE HTML TUNGGAL (1 FILE) */}
      <section className="rounded-3xl border border-blue-200 bg-blue-50/60 p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <h2 className="text-xl font-extrabold text-slate-900">
              Unduh Aplikasi Versi 1 File (HTML + CSS + JavaScript)
            </h2>
            <p className="mt-1 text-base text-slate-700">
              Butuh file tunggal yang bisa dibuka langsung di HP atau komputer mana saja tanpa install apa-apa? Klik tombol di samping untuk mengunduh 1 file HTML lengkap yang sudah terisi URL Anda.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadSingleHtml}
            className="inline-flex min-h-[56px] shrink-0 items-center justify-center gap-2.5 rounded-2xl bg-blue-600 px-6 py-3 text-base font-bold text-white hover:bg-blue-700"
          >
            <Download className="h-5 w-5" />
            <span>UNDUH FILE HTML (1 FILE)</span>
          </button>
        </div>
      </section>

      {/* KODE APPS SCRIPT SIAP TEMPEL */}
      <section className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-xl font-extrabold text-slate-900">
              Kode Google Apps Script (Code.gs) — Siap Tempel
            </h2>
            <p className="mt-1 text-base text-slate-600">
              Salin kode ini ke menu <strong>Ekstensi &gt; Apps Script</strong> di Google Spreadsheet Anda, lalu klik <strong>Terapkan &gt; Deployment baru &gt; Aplikasi web (Akses: Siapa saja)</strong>.
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopyCode}
            className={`inline-flex min-h-[52px] shrink-0 items-center gap-2 rounded-2xl px-5 py-3 text-base font-bold transition-colors ${
              copiedScript
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-900 text-white hover:bg-slate-800'
            }`}
          >
            {copiedScript ? <Check className="h-5 w-5" /> : <Copy className="h-5 w-5" />}
            <span>{copiedScript ? 'KODE SUDAH DISALIN!' : 'SALIN KODE APPS SCRIPT'}</span>
          </button>
        </div>

        <pre className="mt-4 max-h-80 overflow-auto rounded-2xl border border-slate-200 bg-slate-950 p-4 font-num text-xs leading-relaxed text-slate-100">
          {scriptText}
        </pre>
      </section>
    </div>
  );
};
