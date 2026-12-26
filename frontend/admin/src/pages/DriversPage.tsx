import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CheckCircle,
  XCircle,
  Loader2,
  RefreshCw,
  AlertCircle,
} from 'lucide-react';
import { driverService } from '../services/driverService';
import { Driver } from '../types';
import Button from '../components/common/Button';
import Badge from '../components/common/Badge';
import Modal from '../components/common/Modal';
import Tabs from '../components/common/Tabs';
import Pagination from '../components/common/Pagination';

export const DriversPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialStatus = searchParams.get('status') || 'ALL';

  const [activeTab, setActiveTab] = useState(initialStatus);
  const [page, setPage] = useState(1);
  const [limit] = useState(10);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Inspection modal
  const [selectedDriver, setSelectedDriver] = useState<Driver | null>(null);
  const [actionType, setActionType] = useState<'VERIFY' | 'REJECT' | null>(null);
  const [reviewNotes, setReviewNotes] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const fetchDrivers = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const statusParam = activeTab === 'ALL' ? undefined : activeTab;
      const res = await driverService.listDrivers({
        status: statusParam,
        page,
        limit,
      });
      setDrivers(res.drivers);
      setTotal(res.total);
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || err?.message || 'Failed to load drivers');
    } finally {
      setIsLoading(false);
    }
  }, [activeTab, page, limit]);

  useEffect(() => {
    fetchDrivers();
  }, [fetchDrivers]);

  const handleTabChange = (tabId: string) => {
    setActiveTab(tabId);
    setPage(1);
    if (tabId === 'ALL') {
      searchParams.delete('status');
      setSearchParams(searchParams);
    } else {
      setSearchParams({ status: tabId });
    }
  };

  const handleVerifySubmit = async () => {
    if (!selectedDriver) return;
    setIsSubmitting(true);
    setActionError(null);
    try {
      await driverService.verifyDriver(selectedDriver.id, reviewNotes.trim() || undefined);
      setActionType(null);
      setSelectedDriver(null);
      setReviewNotes('');
      fetchDrivers();
    } catch (err: any) {
      setActionError(err?.response?.data?.message || err?.message || 'Failed to verify driver');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRejectSubmit = async () => {
    if (!selectedDriver) return;
    if (!rejectReason.trim()) {
      setActionError('A valid rejection reason is required');
      return;
    }
    setIsSubmitting(true);
    setActionError(null);
    try {
      await driverService.rejectDriver(selectedDriver.id, rejectReason.trim());
      setActionType(null);
      setSelectedDriver(null);
      setRejectReason('');
      fetchDrivers();
    } catch (err: any) {
      setActionError(err?.response?.data?.message || err?.message || 'Failed to reject driver');
    } finally {
      setIsSubmitting(false);
    }
  };

  const statusBadge = (status: string) => {
    switch (status) {
      case 'VERIFIED':
        return <Badge variant="olive" size="sm" dot>Verified</Badge>;
      case 'REJECTED':
        return <Badge variant="cherry" size="sm" dot>Rejected</Badge>;
      case 'PENDING':
      default:
        return <Badge variant="amber" size="sm" dot>Pending Review</Badge>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-warmbrown-500/15">
        <div>
          <h1 className="font-serif text-3xl font-bold text-forest-900 tracking-tight">
            Driver Verification
          </h1>
          <p className="text-xs text-warmbrown-500 mt-1">
            Review driver registrations, verify KYC & licenses, and promote approved drivers.
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={fetchDrivers}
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
            { id: 'ALL', label: 'All Drivers' },
            { id: 'PENDING', label: 'Pending Review' },
            { id: 'VERIFIED', label: 'Verified' },
            { id: 'REJECTED', label: 'Rejected' },
          ]}
          activeTab={activeTab}
          onChange={handleTabChange}
        />

        <div className="text-xs text-warmbrown-500">
          Total: <strong className="text-forest-900">{total}</strong> applications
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
                <th className="px-5 py-3.5">Driver Name</th>
                <th className="px-5 py-3.5">Mobile Number</th>
                <th className="px-5 py-3.5">Verification</th>
                <th className="px-5 py-3.5">Duty Status</th>
                <th className="px-5 py-3.5">Applied Date</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-warmbrown-500/10">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-warmbrown-500">
                    <Loader2 className="w-5 h-5 mx-auto animate-spin mb-2" />
                    Loading drivers...
                  </td>
                </tr>
              ) : drivers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-warmbrown-500">
                    No drivers found for the selected filter.
                  </td>
                </tr>
              ) : (
                drivers.map((driver) => (
                  <tr key={driver.id} className="hover:bg-cream-50/50 transition-colors">
                    <td className="px-5 py-3.5 font-bold text-forest-900">
                      {driver.user?.name || 'Driver Application'}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-warmbrown-500">
                      {driver.user?.phoneNumber || 'N/A'}
                    </td>
                    <td className="px-5 py-3.5">
                      {statusBadge(driver.verificationStatus)}
                    </td>
                    <td className="px-5 py-3.5">
                      <span className={`inline-flex items-center gap-1 font-semibold ${
                        driver.dutyStatus === 'ON_DUTY' ? 'text-olive-700' : 'text-warmbrown-500'
                      }`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${
                          driver.dutyStatus === 'ON_DUTY' ? 'bg-olive-600' : 'bg-warmbrown-500'
                        }`} />
                        {driver.dutyStatus === 'ON_DUTY' ? 'On Duty' : 'Off Duty'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-warmbrown-500">
                      {driver.createdAt ? new Date(driver.createdAt).toLocaleDateString() : 'N/A'}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setSelectedDriver(driver);
                          setActionType(null);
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

      {/* Driver Inspection & Action Modal */}
      {selectedDriver && (
        <Modal
          isOpen={!!selectedDriver}
          onClose={() => {
            setSelectedDriver(null);
            setActionType(null);
          }}
          title={selectedDriver.user?.name || 'Driver Application'}
          subtitle={`Driver Profile ID: ${selectedDriver.id}`}
          maxWidth="lg"
        >
          <div className="space-y-5 text-xs">
            {/* Error in modal */}
            {actionError && (
              <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/30 text-xs text-forest-900 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <p className="flex-1 text-[11px] text-warmbrown-500 font-medium">{actionError}</p>
              </div>
            )}

            {/* Profile Overview Grid */}
            <div className="grid grid-cols-2 gap-3 p-4 rounded-xl bg-white border border-warmbrown-500/15">
              <div>
                <span className="text-[10px] text-warmbrown-500 uppercase font-semibold">Contact</span>
                <p className="font-mono font-bold text-forest-900 text-xs mt-0.5 break-all">
                  {selectedDriver.user?.phoneNumber || selectedDriver.user?.email || 'N/A'}
                </p>
              </div>
              <div>
                <span className="text-[10px] text-warmbrown-500 uppercase font-semibold">User Role</span>
                <p className="font-semibold text-forest-900 uppercase mt-0.5">
                  {selectedDriver.user?.role || 'PASSENGER'}
                </p>
              </div>
              <div>
                <span className="text-[10px] text-warmbrown-500 uppercase font-semibold">Verification</span>
                <div className="mt-0.5">{statusBadge(selectedDriver.verificationStatus)}</div>
              </div>
              <div>
                <span className="text-[10px] text-warmbrown-500 uppercase font-semibold">Driving License</span>
                <p className="font-mono font-bold text-forest-900 mt-0.5">
                  {selectedDriver.licenseNumber || 'Not submitted'}
                </p>
              </div>
              {selectedDriver.activeVehicleId && (
                <div className="col-span-2">
                  <span className="text-[10px] text-warmbrown-500 uppercase font-semibold">Active Vehicle</span>
                  <p className="font-mono text-forest-900 mt-0.5">
                    {selectedDriver.activeVehicleId}
                  </p>
                </div>
              )}
            </div>

            {/* Uploaded KYC Documents */}
            {(selectedDriver.selfieUrl || selectedDriver.licenseFrontUrl || selectedDriver.licenseBackUrl) && (
              <div className="p-4 rounded-xl bg-white border border-warmbrown-500/15 space-y-2">
                <span className="text-[10px] text-warmbrown-500 uppercase font-bold block">
                  Uploaded KYC Documents (Click to open full size)
                </span>
                <div className="grid grid-cols-3 gap-2.5">
                  {selectedDriver.selfieUrl && (
                    <a href={selectedDriver.selfieUrl} target="_blank" rel="noreferrer" className="block space-y-1 text-center">
                      <img src={selectedDriver.selfieUrl} alt="Driver Selfie" className="w-full h-24 object-cover rounded-lg border" />
                      <span className="text-[10px] font-semibold text-forest-900">Selfie</span>
                    </a>
                  )}
                  {selectedDriver.licenseFrontUrl && (
                    <a href={selectedDriver.licenseFrontUrl} target="_blank" rel="noreferrer" className="block space-y-1 text-center">
                      <img src={selectedDriver.licenseFrontUrl} alt="DL Front" className="w-full h-24 object-cover rounded-lg border" />
                      <span className="text-[10px] font-semibold text-forest-900">DL Front</span>
                    </a>
                  )}
                  {selectedDriver.licenseBackUrl && (
                    <a href={selectedDriver.licenseBackUrl} target="_blank" rel="noreferrer" className="block space-y-1 text-center">
                      <img src={selectedDriver.licenseBackUrl} alt="DL Back" className="w-full h-24 object-cover rounded-lg border" />
                      <span className="text-[10px] font-semibold text-forest-900">DL Back</span>
                    </a>
                  )}
                </div>
              </div>
            )}

            {/* Action State: Form or Action Buttons */}
            {actionType === 'VERIFY' ? (
              <div className="p-4 rounded-xl bg-olive-600/10 border border-olive-600/20 space-y-3">
                <h3 className="font-bold text-forest-900 flex items-center gap-1.5">
                  <CheckCircle className="w-4 h-4 text-olive-600" />
                  <span>Verify Driver Application</span>
                </h3>
                <p className="text-[11px] text-warmbrown-500 leading-relaxed">
                  Verifying this driver promotes their user role to <strong className="text-forest-900">DRIVER</strong>,
                  enabling them to register vehicles, start duty, and broadcast GPS telemetry.
                </p>
                <textarea
                  className="w-full px-3 py-2 rounded-xl bg-white border border-warmbrown-500/25 text-xs text-forest-900 placeholder:text-warmbrown-500/50 focus:outline-none focus:border-forest-900"
                  rows={2}
                  placeholder="Optional review notes (recorded with verification)..."
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                />
                <div className="flex items-center justify-end gap-2 pt-1">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setActionType(null)}
                    disabled={isSubmitting}
                  >
                    Cancel
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={handleVerifySubmit}
                    isLoading={isSubmitting}
                    className="bg-olive-700 hover:bg-olive-800 border-none"
                  >
                    Confirm & Verify Driver
                  </Button>
                </div>
              </div>
            ) : actionType === 'REJECT' ? (
              <div className="p-4 rounded-xl bg-cherry-500/10 border border-cherry-500/20 space-y-3">
                <h3 className="font-bold text-cherry-700 flex items-center gap-1.5">
                  <XCircle className="w-4 h-4 text-cherry-600" />
                  <span>Reject Driver Application</span>
                </h3>
                <p className="text-[11px] text-warmbrown-500 leading-relaxed">
                  Provide a mandatory explanation for rejecting this application (e.g. invalid document or duplicate registration).
                </p>
                <textarea
                  className="w-full px-3 py-2 rounded-xl bg-white border border-cherry-500/30 text-xs text-forest-900 placeholder:text-warmbrown-500/50 focus:outline-none focus:border-cherry-600"
                  rows={2}
                  placeholder="Reason for rejection (required)..."
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  required
                />
                <div className="flex items-center justify-end gap-2 pt-1">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setActionType(null)}
                    disabled={isSubmitting}
                  >
                    Cancel
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={handleRejectSubmit}
                    isLoading={isSubmitting}
                  >
                    Confirm Rejection
                  </Button>
                </div>
              </div>
            ) : (
              /* Default Action Selector */
              <div className="flex items-center justify-between gap-3 pt-3 border-t border-warmbrown-500/10">
                <div className="text-[11px] text-warmbrown-500">
                  {selectedDriver.verificationStatus === 'VERIFIED'
                    ? 'Driver is already verified and authorized.'
                    : selectedDriver.verificationStatus === 'REJECTED'
                    ? 'Driver is currently marked as rejected.'
                    : 'Awaiting admin decision.'}
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-cherry-600 hover:bg-cherry-500/10 border-cherry-500/30"
                    onClick={() => setActionType('REJECT')}
                  >
                    Reject
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    className="bg-forest-900 hover:bg-forest-950"
                    onClick={() => setActionType('VERIFY')}
                  >
                    Verify Driver
                  </Button>
                </div>
              </div>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
};

export default DriversPage;
