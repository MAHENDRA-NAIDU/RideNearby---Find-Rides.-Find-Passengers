import React, { useState, useEffect, useCallback } from 'react';
import {
  Loader2,
  RefreshCw,
  AlertCircle,
  CheckCircle,
} from 'lucide-react';
import { reportService, ReportItem, ReportStatus } from '../services/reportService';
import Button from '../components/common/Button';
import Badge from '../components/common/Badge';
import Modal from '../components/common/Modal';
import Tabs from '../components/common/Tabs';
import Pagination from '../components/common/Pagination';

export const ReportsPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState('ALL');
  const [page, setPage] = useState(1);
  const [limit] = useState(10);
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Inspection modal
  const [selectedReport, setSelectedReport] = useState<ReportItem | null>(null);
  const [newStatus, setNewStatus] = useState<ReportStatus>('REVIEWING');
  const [adminNotes, setAdminNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const fetchReports = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const statusParam = activeTab === 'ALL' ? undefined : activeTab;
      const res = await reportService.listReports({
        status: statusParam,
        page,
        limit,
      });
      setReports(res.reports);
      setTotal(res.total);
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || err?.message || 'Failed to load reports');
    } finally {
      setIsLoading(false);
    }
  }, [activeTab, page, limit]);

  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

  const handleUpdateStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedReport) return;
    setIsSubmitting(true);
    setActionError(null);
    try {
      await reportService.updateReportStatus(
        selectedReport.id,
        newStatus,
        adminNotes.trim() || undefined
      );
      setSelectedReport(null);
      setAdminNotes('');
      fetchReports();
    } catch (err: any) {
      setActionError(err?.response?.data?.message || err?.message || 'Failed to update report');
    } finally {
      setIsSubmitting(false);
    }
  };

  const statusBadge = (status: ReportStatus) => {
    switch (status) {
      case 'RESOLVED':
        return <Badge variant="olive" size="sm" dot>Resolved</Badge>;
      case 'REVIEWING':
        return <Badge variant="amber" size="sm" dot>Reviewing</Badge>;
      case 'DISMISSED':
        return <Badge variant="cream" size="sm">Dismissed</Badge>;
      case 'OPEN':
      default:
        return <Badge variant="cherry" size="sm" dot>Open</Badge>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-warmbrown-500/15">
        <div>
          <h1 className="font-serif text-3xl font-bold text-forest-900 tracking-tight">
            Incident & Safety Reports
          </h1>
          <p className="text-xs text-warmbrown-500 mt-1">
            Review community safety, overcharging, and behavior reports filed by passengers.
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={fetchReports}
          isLoading={isLoading}
          icon={<RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />}
        >
          Refresh List
        </Button>
      </div>

      {/* Tabs Filter */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <Tabs
          tabs={[
            { id: 'ALL', label: 'All Reports' },
            { id: 'OPEN', label: 'Open' },
            { id: 'REVIEWING', label: 'Reviewing' },
            { id: 'RESOLVED', label: 'Resolved' },
            { id: 'DISMISSED', label: 'Dismissed' },
          ]}
          activeTab={activeTab}
          onChange={(tab) => {
            setActiveTab(tab);
            setPage(1);
          }}
        />

        <div className="text-xs text-warmbrown-500">
          Total: <strong className="text-forest-900">{total}</strong> incident reports
        </div>
      </div>

      {/* Error Alert */}
      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-xs text-forest-900 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <p className="flex-1 text-[11px] text-warmbrown-500 font-medium">{errorMsg}</p>
        </div>
      )}

      {/* Table Container */}
      <div className="bg-white rounded-2xl border border-warmbrown-500/15 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-cream-100/60 border-b border-warmbrown-500/15 text-[11px] font-semibold text-warmbrown-500 uppercase tracking-wider">
              <tr>
                <th className="px-5 py-3.5">Reason</th>
                <th className="px-5 py-3.5">Description</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5">Reported At</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-warmbrown-500/10">
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="px-5 py-12 text-center text-warmbrown-500">
                    <Loader2 className="w-5 h-5 mx-auto animate-spin mb-2" />
                    Loading reports...
                  </td>
                </tr>
              ) : reports.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-12 text-center text-warmbrown-500">
                    No incident reports found for this filter.
                  </td>
                </tr>
              ) : (
                reports.map((report) => (
                  <tr key={report.id} className="hover:bg-cream-50/50 transition-colors">
                    <td className="px-5 py-3.5 font-bold text-forest-900 capitalize">
                      {report.reason.toLowerCase().replace('_', ' ')}
                    </td>
                    <td className="px-5 py-3.5 text-forest-900 max-w-xs truncate">
                      {report.description}
                    </td>
                    <td className="px-5 py-3.5">
                      {statusBadge(report.status)}
                    </td>
                    <td className="px-5 py-3.5 text-warmbrown-500">
                      {report.createdAt ? new Date(report.createdAt).toLocaleDateString() : 'N/A'}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setSelectedReport(report);
                          setNewStatus(report.status);
                          setAdminNotes(report.adminNotes || '');
                          setActionError(null);
                        }}
                        className="text-xs"
                      >
                        Inspect
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="p-4">
          <Pagination
            page={page}
            total={total}
            limit={limit}
            onPageChange={(p) => setPage(p)}
            isLoading={isLoading}
          />
        </div>
      </div>

      {/* Modal: Inspect & Update Report */}
      {selectedReport && (
        <Modal
          isOpen={!!selectedReport}
          onClose={() => setSelectedReport(null)}
          title={`Report: ${selectedReport.reason.toLowerCase().replace('_', ' ')}`}
          subtitle={`Report ID: ${selectedReport.id}`}
          maxWidth="md"
        >
          <form onSubmit={handleUpdateStatus} className="space-y-4 text-xs">
            {actionError && (
              <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/30 text-xs text-forest-900">
                {actionError}
              </div>
            )}

            <div className="p-3.5 rounded-xl bg-white border border-warmbrown-500/15 space-y-2">
              <span className="font-semibold text-warmbrown-500 uppercase text-[10px] block">
                Description from Passenger
              </span>
              <p className="text-forest-900 leading-relaxed font-medium">
                {selectedReport.description}
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="font-semibold text-forest-900 uppercase text-[10px] block">
                Update Status
              </label>
              <select
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value as ReportStatus)}
                className="w-full px-3 py-2 rounded-xl bg-white border border-warmbrown-500/25 text-xs text-forest-900 focus:outline-none focus:border-forest-900"
              >
                <option value="OPEN">OPEN (Requires Attention)</option>
                <option value="REVIEWING">REVIEWING (Under Investigation)</option>
                <option value="RESOLVED">RESOLVED (Action Taken)</option>
                <option value="DISMISSED">DISMISSED (Invalid or Inconclusive)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="font-semibold text-forest-900 uppercase text-[10px] block">
                Admin Notes
              </label>
              <textarea
                value={adminNotes}
                onChange={(e) => setAdminNotes(e.target.value)}
                placeholder="Resolution notes or remarks..."
                rows={3}
                className="w-full px-3 py-2 rounded-xl bg-white border border-warmbrown-500/25 text-xs text-forest-900 placeholder:text-warmbrown-500/50 focus:outline-none focus:border-forest-900"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-warmbrown-500/10">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSelectedReport(null)}
                disabled={isSubmitting}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                isLoading={isSubmitting}
                icon={<CheckCircle className="w-3.5 h-3.5" />}
              >
                Save Status
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};

export default ReportsPage;

