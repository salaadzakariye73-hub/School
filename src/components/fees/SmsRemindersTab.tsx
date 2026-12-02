import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  Clock,
  Download,
  MessageSquare,
  Play,
  RefreshCw,
  Send,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { apiRequest } from '../../utils/api';
import { downloadCsv, formatMoney } from '../../utils/export';
import { Modal } from '../ui/Modal';
import type {
  FeeReminderCandidate,
  SmsAutomationConfig,
  SmsLogsResponse,
  SmsNotificationLogItem,
  SmsReminderStatusResponse,
} from '../../types';

interface SmsRemindersTabProps {
  onRefreshParent?: () => void;
}

export function SmsRemindersTab({ onRefreshParent }: SmsRemindersTabProps) {
  const { user, settings } = useAuth();
  const { tr } = useTheme();
  const isAdmin = user?.role === 'admin';

  const [statusData, setStatusData] = useState<SmsReminderStatusResponse | null>(null);
  const [logsData, setLogsData] = useState<SmsLogsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  // Settings form state
  const [configForm, setConfigForm] = useState<SmsAutomationConfig | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);

  // Queue filters & selection
  const [queueFilter, setQueueFilter] = useState<'all' | 'overdue' | 'due' | 'ready'>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [forceResend, setForceResend] = useState(false);
  const [runningBatch, setRunningBatch] = useState(false);
  const [sendingSingleId, setSendingSingleId] = useState<string | null>(null);

  // Single message preview / edit modal
  const [singleModalCandidate, setSingleModalCandidate] = useState<FeeReminderCandidate | null>(null);
  const [singleCustomMessage, setSingleCustomMessage] = useState('');

  // Log filter
  const [logStatusFilter, setLogStatusFilter] = useState('');

  const loadSmsData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const logParams = new URLSearchParams();
      if (logStatusFilter) logParams.set('status', logStatusFilter);

      const [statusRes, logsRes] = await Promise.all([
        apiRequest<SmsReminderStatusResponse>('/api/sms-reminders/status'),
        apiRequest<SmsLogsResponse>(`/api/sms-reminders/logs?${logParams.toString()}`),
      ]);

      setStatusData(statusRes);
      setConfigForm(statusRes.config);
      setLogsData(logsRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load SMS reminder dashboard.');
    } finally {
      setLoading(false);
    }
  }, [logStatusFilter]);

  useEffect(() => {
    void loadSmsData();
  }, [loadSmsData]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!configForm) return;
    setSavingSettings(true);
    setError(null);
    setMessage(null);
    try {
      await apiRequest<SmsAutomationConfig>('/api/sms-reminders/settings', {
        method: 'PUT',
        body: JSON.stringify(configForm),
      });
      setMessage(tr('smsSettingsSavedMsg'));
      await loadSmsData();
      onRefreshParent?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save SMS settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleRunAutoNow = async () => {
    setRunningBatch(true);
    setError(null);
    setMessage(null);
    try {
      const res = await apiRequest<{
        summary: {
          totalTargeted: number;
          sentCount: number;
          simulatedCount: number;
          failedCount: number;
          skippedCount: number;
        };
      }>('/api/sms-reminders/run', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      const s = res.summary;
      setMessage(
        `${tr('smsDispatchResultMsg')} (${s.totalTargeted}: ${s.sentCount} ${tr('smsStatusSent')}, ${s.simulatedCount} ${tr('smsStatusSimulated')}, ${s.failedCount} ${tr('smsStatusFailed')})`
      );
      setSelectedIds([]);
      await loadSmsData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to run SMS reminders.');
    } finally {
      setRunningBatch(false);
    }
  };

  const handleSendSelected = async () => {
    if (selectedIds.length === 0) return;
    setRunningBatch(true);
    setError(null);
    setMessage(null);
    try {
      const res = await apiRequest<{
        summary: {
          totalTargeted: number;
          sentCount: number;
          simulatedCount: number;
          failedCount: number;
          skippedCount: number;
        };
      }>('/api/sms-reminders/run', {
        method: 'POST',
        body: JSON.stringify({ studentIds: selectedIds, forceResend }),
      });
      const s = res.summary;
      setMessage(
        `${tr('smsDispatchResultMsg')} (${s.totalTargeted}: ${s.sentCount} ${tr('smsStatusSent')}, ${s.simulatedCount} ${tr('smsStatusSimulated')}, ${s.failedCount} ${tr('smsStatusFailed')}, ${s.skippedCount} ${tr('smsStatusSkipped')})`
      );
      setSelectedIds([]);
      await loadSmsData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send selected reminders.');
    } finally {
      setRunningBatch(false);
    }
  };

  const openSingleSmsModal = (candidate: FeeReminderCandidate) => {
    setSingleModalCandidate(candidate);
    setSingleCustomMessage(candidate.previewMessage);
  };

  const handleSendSingleSms = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!singleModalCandidate) return;
    setSendingSingleId(singleModalCandidate.studentId);
    setError(null);
    setMessage(null);
    try {
      await apiRequest('/api/sms-reminders/send-single', {
        method: 'POST',
        body: JSON.stringify({
          studentId: singleModalCandidate.studentId,
          customMessage: singleCustomMessage,
        }),
      });
      setSingleModalCandidate(null);
      setMessage(`${tr('smsDispatchResultMsg')} (${singleModalCandidate.fullName})`);
      await loadSmsData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send SMS.');
    } finally {
      setSendingSingleId(null);
    }
  };

  const handleDeleteLog = async (logId: string) => {
    try {
      await apiRequest(`/api/sms-reminders/logs/${logId}`, { method: 'DELETE' });
      await loadSmsData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete log entry.');
    }
  };

  const filteredCandidates = useMemo(() => {
    const list = statusData?.evaluation.candidates || [];
    if (queueFilter === 'overdue') return list.filter((c) => c.dueState === 'overdue');
    if (queueFilter === 'due') return list.filter((c) => c.dueState === 'due');
    if (queueFilter === 'ready') return list.filter((c) => c.eligibleForAutoSms);
    return list;
  }, [statusData, queueFilter]);

  const toggleSelectAll = () => {
    const validIds = filteredCandidates.filter((c) => c.phoneValid).map((c) => c.studentId);
    if (validIds.length > 0 && validIds.every((id) => selectedIds.includes(id))) {
      setSelectedIds([]);
    } else {
      setSelectedIds(validIds);
    }
  };

  const toggleSelectRow = (studentId: string) => {
    setSelectedIds((prev) =>
      prev.includes(studentId) ? prev.filter((id) => id !== studentId) : [...prev, studentId]
    );
  };

  const handleExportLogs = () => {
    const logs = logsData?.logs || [];
    downloadCsv(
      `sms-fee-reminders-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Date/Time',
        tr('studentId'),
        tr('fullName'),
        tr('classLabel'),
        tr('parentName'),
        tr('parentPhone'),
        tr('smsTypeCol'),
        tr('remainingBalance'),
        tr('smsTriggerCol'),
        tr('smsProviderCol'),
        tr('status'),
        tr('smsMessageCol'),
      ],
      logs.map((l: SmsNotificationLogItem) => [
        new Date(l.sentAt).toISOString(),
        l.studentCode,
        l.studentName,
        l.className,
        l.parentName,
        l.recipientPhone,
        l.reminderType,
        l.balanceAmount,
        l.triggerSource,
        l.provider,
        l.status,
        l.message,
      ])
    );
  };

  const symbol = statusData?.evaluation.currencySymbol || settings?.currencySymbol || '$';
  const code = statusData?.evaluation.currencyCode || settings?.currencyCode || 'USD';
  const summary = statusData?.evaluation.summary;
  const provider = statusData?.provider;
  const logs = logsData?.logs || [];
  const total30dLogged =
    (logsData?.stats.sent30d || 0) + (logsData?.stats.simulated30d || 0);

  if (loading && !statusData) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-sm text-slate-500">
        {tr('loading')}
      </div>
    );
  }

  return (
    <div className="space-y-4 no-print">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {tr('smsDueStudentsCard')}
          </div>
          <div className="mt-1 font-display text-xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
            {summary?.dueCount ?? 0}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {tr('smsOverdueStudentsCard')}
          </div>
          <div className="mt-1 font-display text-xl font-bold tabular-nums text-red-600 dark:text-red-400">
            {summary?.overdueCount ?? 0}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {tr('smsReadyToNotifyCard')}
          </div>
          <div className="mt-1 font-display text-xl font-bold tabular-nums text-[#0F294A] dark:text-blue-400">
            {summary?.eligibleForAutoCount ?? 0}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {tr('smsSent30dCard')}
          </div>
          <div className="mt-1 font-display text-xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
            {total30dLogged}
          </div>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {message && (
        <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-sm text-emerald-700 dark:text-emerald-300">
          {message}
        </div>
      )}

      {/* Gateway Status Banner */}
      {provider && (
        <div
          className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            provider.configured
              ? 'bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900/60'
              : 'bg-amber-50/70 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/60'
          }`}
        >
          <div className="flex items-start gap-3">
            {provider.configured ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            )}
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {tr('smsGatewayStatusLabel')}:{' '}
                <span className="uppercase">{provider.activeProvider}</span> ({provider.senderLabel})
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                {provider.configured ? tr('smsGatewayConnectedDesc') : tr('smsSimulatorDesc')}
              </div>
            </div>
          </div>
          {configForm?.lastAutoRunAt && (
            <div className="text-xs text-slate-500 dark:text-slate-400 shrink-0">
              <span className="font-medium">{tr('smsLastAutoRunLabel')}:</span>{' '}
              {new Date(configForm.lastAutoRunAt).toLocaleString()}
            </div>
          )}
        </div>
      )}

      {/* Automation Settings Form */}
      {configForm && (
        <form
          onSubmit={handleSaveSettings}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <BellRing className="w-5 h-5 text-[#0F294A] dark:text-blue-400" />
              <h3 className="font-display font-semibold text-base">
                {tr('smsAutomationTitle')}
              </h3>
            </div>

            <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={configForm.enabled}
                onChange={(e) =>
                  setConfigForm({ ...configForm, enabled: e.target.checked })
                }
                className="w-4 h-4 rounded border-slate-300 text-[#0F294A] focus:ring-[#0F294A]"
              />
              <span
                className={`text-xs font-semibold px-2.5 py-1 rounded-md ${
                  configForm.enabled
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                }`}
              >
                {configForm.enabled ? tr('smsActiveLabel') : tr('smsPausedLabel')}
              </span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {tr('dueDateLabel')}
              </label>
              <input
                type="date"
                required
                value={configForm.feeDueDate}
                onChange={(e) => setConfigForm({ ...configForm, feeDueDate: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {tr('remindDaysBeforeDueLabel')}
              </label>
              <input
                type="number"
                min={0}
                max={30}
                value={configForm.remindDaysBeforeDue}
                onChange={(e) =>
                  setConfigForm({
                    ...configForm,
                    remindDaysBeforeDue: Number(e.target.value) || 0,
                  })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {tr('cooldownDaysLabel')}
              </label>
              <input
                type="number"
                min={1}
                max={60}
                value={configForm.repeatEveryDays}
                onChange={(e) =>
                  setConfigForm({
                    ...configForm,
                    repeatEveryDays: Math.max(1, Number(e.target.value) || 1),
                  })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {tr('dailyRunHourLabel')}
              </label>
              <select
                value={configForm.runAtHour}
                onChange={(e) =>
                  setConfigForm({ ...configForm, runAtHour: Number(e.target.value) })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono"
              >
                {Array.from({ length: 24 }, (_, hr) => (
                  <option key={hr} value={hr}>
                    {String(hr).padStart(2, '0')}:00 UTC
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {tr('smsDefaultLangLabel')}
              </label>
              <select
                value={configForm.defaultLanguage}
                onChange={(e) =>
                  setConfigForm({
                    ...configForm,
                    defaultLanguage: e.target.value as 'en' | 'so',
                  })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              >
                <option value="so">Af-Soomaali (SO)</option>
                <option value="en">English (EN)</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-4 pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={configForm.sendDueReminders}
                onChange={(e) =>
                  setConfigForm({ ...configForm, sendDueReminders: e.target.checked })
                }
                className="rounded border-slate-300"
              />
              <span>{tr('sendBeforeDueCheck')}</span>
            </label>
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={configForm.sendOverdueReminders}
                onChange={(e) =>
                  setConfigForm({ ...configForm, sendOverdueReminders: e.target.checked })
                }
                className="rounded border-slate-300"
              />
              <span>{tr('sendOverdueCheck')}</span>
            </label>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {tr('dueTemplateLabel')} ({configForm.defaultLanguage.toUpperCase()})
              </label>
              <textarea
                rows={2}
                maxLength={480}
                value={
                  configForm.defaultLanguage === 'en'
                    ? configForm.dueTemplateEn
                    : configForm.dueTemplateSo
                }
                onChange={(e) =>
                  setConfigForm(
                    configForm.defaultLanguage === 'en'
                      ? { ...configForm, dueTemplateEn: e.target.value }
                      : { ...configForm, dueTemplateSo: e.target.value }
                  )
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {tr('overdueTemplateLabel')} ({configForm.defaultLanguage.toUpperCase()})
              </label>
              <textarea
                rows={2}
                maxLength={480}
                value={
                  configForm.defaultLanguage === 'en'
                    ? configForm.overdueTemplateEn
                    : configForm.overdueTemplateSo
                }
                onChange={(e) =>
                  setConfigForm(
                    configForm.defaultLanguage === 'en'
                      ? { ...configForm, overdueTemplateEn: e.target.value }
                      : { ...configForm, overdueTemplateSo: e.target.value }
                  )
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {tr('smsTemplateVarsHint')}
            </div>
            <button
              type="submit"
              disabled={savingSettings}
              className="px-4 py-2 rounded-lg bg-[#0F294A] hover:bg-[#173966] dark:bg-blue-600 text-white text-sm font-medium disabled:opacity-60 whitespace-nowrap self-end sm:self-auto"
            >
              {savingSettings ? tr('loading') : tr('saveSmsSettingsBtn')}
            </button>
          </div>
        </form>
      )}

      {/* Due & Overdue Queue */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display font-semibold text-sm mr-2">
              {tr('smsQueueTitle')} ({filteredCandidates.length})
            </h3>
            <select
              value={queueFilter}
              onChange={(e) =>
                setQueueFilter(e.target.value as 'all' | 'overdue' | 'due' | 'ready')
              }
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
            >
              <option value="all">{tr('smsFilterAllDue')}</option>
              <option value="overdue">{tr('smsFilterOverdue')}</option>
              <option value="due">{tr('smsFilterDue')}</option>
              <option value="ready">{tr('smsFilterReady')}</option>
            </select>

            <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 ml-1 cursor-pointer">
              <input
                type="checkbox"
                checked={forceResend}
                onChange={(e) => setForceResend(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>{tr('smsForceResendLabel')}</span>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadSmsData()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>

            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={() => void handleSendSelected()}
                disabled={runningBatch}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#0F294A] text-[#0F294A] dark:border-blue-500 dark:text-blue-400 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>
                  {tr('sendSelectedSmsBtn')} ({selectedIds.length})
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleRunAutoNow()}
              disabled={runningBatch || (summary?.eligibleForAutoCount ?? 0) === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0F294A] hover:bg-[#173966] dark:bg-blue-600 text-white text-xs font-medium disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5" />
              <span>
                {runningBatch
                  ? tr('loading')
                  : `${tr('runAutoRemindersNowBtn')} (${summary?.eligibleForAutoCount ?? 0})`}
              </span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
              <tr>
                <th className="px-3 py-3 w-10">
                  <input
                    type="checkbox"
                    checked={
                      filteredCandidates.some((c) => c.phoneValid) &&
                      filteredCandidates
                        .filter((c) => c.phoneValid)
                        .every((c) => selectedIds.includes(c.studentId))
                    }
                    onChange={toggleSelectAll}
                    className="rounded border-slate-300"
                  />
                </th>
                <th className="px-3 py-3 font-semibold">{tr('fullName')}</th>
                <th className="px-3 py-3 font-semibold">{tr('parentName')}</th>
                <th className="px-3 py-3 font-semibold">{tr('parentPhone')}</th>
                <th className="px-3 py-3 font-semibold text-right">{tr('remainingBalance')}</th>
                <th className="px-3 py-3 font-semibold">{tr('dueStatusLabel')}</th>
                <th className="px-3 py-3 font-semibold">{tr('smsLastNotifiedCol')}</th>
                <th className="px-3 py-3 font-semibold text-right">{tr('actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {filteredCandidates.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                    {tr('noData')}
                  </td>
                </tr>
              ) : (
                filteredCandidates.map((c) => (
                  <tr key={c.studentId} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-3 py-3">
                      <input
                        type="checkbox"
                        disabled={!c.phoneValid}
                        checked={selectedIds.includes(c.studentId)}
                        onChange={() => toggleSelectRow(c.studentId)}
                        className="rounded border-slate-300 disabled:opacity-40"
                      />
                    </td>
                    <td className="px-3 py-3">
                      <div className="font-medium">{c.fullName}</div>
                      <div className="text-xs text-slate-500 font-mono">
                        {c.studentCode} · {c.className}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-xs">{c.parentName}</td>
                    <td className="px-3 py-3 font-mono text-xs">
                      {c.phoneValid ? (
                        <span>{c.normalizedPhone}</span>
                      ) : (
                        <span className="text-red-600 dark:text-red-400">
                          {c.parentPhoneRaw || 'Missing'} ({c.phoneError})
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums font-semibold">
                      {formatMoney(c.remainingBalance, symbol, code)}
                    </td>
                    <td className="px-3 py-3 text-xs">
                      {c.dueState === 'overdue' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300 font-semibold">
                          {tr('overdueBadge')} ({c.daysOverdue}
                          {tr('daysOverdueShort')})
                        </span>
                      ) : c.dueState === 'due' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 font-semibold">
                          {tr('dueSoonBadge')} ({c.dueDate})
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 font-medium">
                          {tr('upcomingBadge')} ({c.dueDate})
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-xs text-slate-500">
                      {c.lastRemindedAt ? (
                        <div>
                          <div>{new Date(c.lastRemindedAt).toLocaleDateString()}</div>
                          {c.skipReason && (
                            <div className="text-[11px] text-slate-400">{c.skipReason}</div>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400">{c.skipReason || '—'}</span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right">
                      <button
                        type="button"
                        disabled={!c.phoneValid || sendingSingleId === c.studentId}
                        onClick={() => openSingleSmsModal(c)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>{tr('sendSmsBtn')}</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* SMS Logs Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-slate-500" />
            <h3 className="font-display font-semibold text-sm">{tr('smsLogsTitle')}</h3>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={logStatusFilter}
              onChange={(e) => setLogStatusFilter(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
            >
              <option value="">{tr('all')}</option>
              <option value="sent">{tr('smsStatusSent')}</option>
              <option value="simulated">{tr('smsStatusSimulated')}</option>
              <option value="failed">{tr('smsStatusFailed')}</option>
              <option value="skipped">{tr('smsStatusSkipped')}</option>
            </select>

            <button
              type="button"
              onClick={handleExportLogs}
              disabled={logs.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{tr('exportCsv')}</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
              <tr>
                <th className="px-3 py-3 font-semibold">Date / Time</th>
                <th className="px-3 py-3 font-semibold">{tr('fullName')}</th>
                <th className="px-3 py-3 font-semibold">{tr('parentPhone')}</th>
                <th className="px-3 py-3 font-semibold">{tr('smsTypeCol')}</th>
                <th className="px-3 py-3 font-semibold">{tr('smsTriggerCol')}</th>
                <th className="px-3 py-3 font-semibold">{tr('smsMessageCol')}</th>
                <th className="px-3 py-3 font-semibold">{tr('status')}</th>
                {isAdmin && <th className="px-3 py-3 font-semibold text-right">{tr('actions')}</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 8 : 7} className="px-4 py-8 text-center text-slate-500">
                    {tr('noData')}
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log._id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-3 py-3 font-mono text-xs whitespace-nowrap">
                      {new Date(log.sentAt).toLocaleString()}
                    </td>
                    <td className="px-3 py-3">
                      <div className="font-medium text-xs">{log.studentName}</div>
                      <div className="text-[11px] text-slate-500">
                        {log.className} · {formatMoney(log.balanceAmount, symbol, code)}
                      </div>
                    </td>
                    <td className="px-3 py-3 font-mono text-xs whitespace-nowrap">
                      {log.recipientPhone || '-'}
                    </td>
                    <td className="px-3 py-3 text-xs capitalize">{log.reminderType}</td>
                    <td className="px-3 py-3 text-xs">
                      {log.triggerSource === 'auto_scheduler'
                        ? tr('smsAutoSchedulerLabel')
                        : `${tr('smsManualLabel')} (${log.triggeredByName})`}
                    </td>
                    <td className="px-3 py-3 text-xs max-w-xs">
                      <div className="line-clamp-2 text-slate-700 dark:text-slate-300">
                        {log.message}
                      </div>
                      {log.errorMessage && (
                        <div className="text-[11px] text-red-600 dark:text-red-400 mt-0.5">
                          {log.errorMessage}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3 text-xs font-semibold whitespace-nowrap">
                      {log.status === 'sent' ? (
                        <span className="text-emerald-700 dark:text-emerald-400">
                          {tr('smsStatusSent')} ({log.provider})
                        </span>
                      ) : log.status === 'simulated' ? (
                        <span className="text-blue-700 dark:text-blue-400">
                          {tr('smsStatusSimulated')}
                        </span>
                      ) : log.status === 'failed' ? (
                        <span className="text-red-600 dark:text-red-400">
                          {tr('smsStatusFailed')}
                        </span>
                      ) : (
                        <span className="text-slate-500">{tr('smsStatusSkipped')}</span>
                      )}
                    </td>
                    {isAdmin && (
                      <td className="px-3 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => void handleDeleteLog(log._id)}
                          className="p-1.5 rounded-md text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                          title={tr('delete')}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Single SMS Confirmation / Customize Modal */}
      <Modal
        open={Boolean(singleModalCandidate)}
        onClose={() => setSingleModalCandidate(null)}
        title={tr('sendSmsBtn')}
        maxWidthClass="max-w-lg"
      >
        {singleModalCandidate && (
          <form onSubmit={handleSendSingleSms} className="space-y-4">
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs space-y-1">
              <div>
                <span className="font-semibold">{tr('fullName')}:</span>{' '}
                {singleModalCandidate.fullName} ({singleModalCandidate.className})
              </div>
              <div>
                <span className="font-semibold">{tr('parentName')}:</span>{' '}
                {singleModalCandidate.parentName} —{' '}
                <span className="font-mono">{singleModalCandidate.normalizedPhone}</span>
              </div>
              <div>
                <span className="font-semibold">{tr('remainingBalance')}:</span>{' '}
                {formatMoney(singleModalCandidate.remainingBalance, symbol, code)} (
                {tr('dueDateLabel')}: {singleModalCandidate.dueDate})
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {tr('smsMessageCol')}
              </label>
              <textarea
                rows={4}
                required
                maxLength={480}
                value={singleCustomMessage}
                onChange={(e) => setSingleCustomMessage(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
              <div className="text-[11px] text-slate-500 mt-1 text-right">
                {singleCustomMessage.length} / 480
              </div>
            </div>

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setSingleModalCandidate(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium"
              >
                {tr('cancel')}
              </button>
              <button
                type="submit"
                disabled={Boolean(sendingSingleId)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F294A] hover:bg-[#173966] dark:bg-blue-600 text-white text-sm font-medium disabled:opacity-60"
              >
                <Send className="w-4 h-4" />
                <span>{sendingSingleId ? tr('loading') : tr('sendSmsBtn')}</span>
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
