import React, { useEffect, useState } from 'react';
import {
  Navigation,
  Search,
  RefreshCw,
  Download,
  Star,
  XCircle,
  Loader2,
} from 'lucide-react';
import { operationsService } from '../services/operationsService';
import { AdminRide } from '../types';
import Button from '../components/common/Button';
import Badge from '../components/common/Badge';

const STATUS_TABS = ['ALL', 'ACTIVE', 'COMPLETED', 'CANCELLED', 'DECLINED'] as const;

export const RidesPage: React.FC = () => {
  const [rides, setRides] = useState<AdminRide[]>([]);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [actionId, setActionId] = useState<string | null>(null);

  const fetchRides = async () => {
    setIsLoading(true);
    try {
      const res = await operationsService.listRides({
        status: statusFilter,
        search: search.trim() || undefined,
        page,
        limit: 20,
      });
      setRides(res.rides);
      setTotal(res.total);
      setTotalPages(res.totalPages);
    } catch (err) {
      console.error('Failed to fetch rides:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchRides();
  }, [statusFilter, page]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    fetchRides();
  };

  const handleCancelRide = async (rideId: string) => {
    const reason = window.prompt('Reason for admin cancellation:', 'Cancelled by administrator');
    if (reason === null) return;
    setActionId(rideId);
    try {
      await operationsService.cancelRide(rideId, reason);
      await fetchRides();
    } catch (err: any) {
      alert(err?.response?.data?.error || 'Could not cancel ride');
    } finally {
      setActionId(null);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'Ride ID',
      'Status',
      'Passenger',
      'Driver',
      'Vehicle Reg',
      'Pickup',
      'Dropoff',
      'Distance Km',
      'Rating',
      'Created At',
    ];
    const escape = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = rides.map((r) =>
      [
        r.rideId,
        r.status,
        r.passengerName,
        r.driverName || '',
        r.vehicleReg || '',
        r.pickup?.address || '',
        r.dropoff?.address || '',
        r.distanceKm ?? '',
        r.rating ?? '',
        r.createdAt || '',
      ]
        .map(escape)
        .join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ridenearby-rides-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const statusBadgeVariant = (status: string) => {
    if (status === 'COMPLETED') return 'olive';
    if (['ACCEPTED', 'ARRIVED', 'IN_TRANSIT'].includes(status)) return 'sage';
    if (status === 'REQUESTED') return 'amber';
    if (status === 'CANCELLED' || status === 'DECLINED') return 'cherry';
    return 'cream';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-warmbrown-500/15">
        <div>
          <h1 className="font-serif text-3xl font-bold text-forest-900 tracking-tight flex items-center gap-2.5">
            <Navigation className="w-7 h-7 text-olive-600" />
            <span>Live Trips & Ride History</span>
          </h1>
          <p className="text-xs text-warmbrown-500 mt-1">
            Monitor active rides, review passenger ratings, intervene in emergencies, and export trip logs.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportCsv}
            disabled={rides.length === 0}
            icon={<Download className="w-3.5 h-3.5" />}
          >
            Export CSV
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={fetchRides}
            isLoading={isLoading}
            icon={<RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />}
          >
            Refresh
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab}
              onClick={() => {
                setStatusFilter(tab);
                setPage(1);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                statusFilter === tab
                  ? 'bg-forest-900 text-cream-50'
                  : 'bg-white border border-warmbrown-500/20 text-forest-900 hover:bg-cream-100'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-warmbrown-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ride, passenger, plate..."
              className="pl-8 pr-3 py-1.5 rounded-xl bg-white border border-warmbrown-500/25 text-xs text-forest-900 focus:outline-none focus:border-forest-900 w-60"
            />
          </div>
          <Button type="submit" size="sm" variant="primary">
            Search
          </Button>
        </form>
      </div>

      {/* Rides Table */}
      <div className="bg-white rounded-3xl border border-warmbrown-500/15 shadow-sm overflow-hidden">
        {isLoading ? (
          <div className="p-12 flex items-center justify-center gap-2 text-xs text-warmbrown-500">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading rides...</span>
          </div>
        ) : rides.length === 0 ? (
          <div className="p-12 text-center text-xs text-warmbrown-500">
            No rides found matching the current filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-cream-100/70 border-b border-warmbrown-500/15 text-[11px] uppercase tracking-wider text-warmbrown-500">
                <tr>
                  <th className="px-4 py-3 font-bold">Ride & Status</th>
                  <th className="px-4 py-3 font-bold">Passenger</th>
                  <th className="px-4 py-3 font-bold">Driver & Vehicle</th>
                  <th className="px-4 py-3 font-bold">Route</th>
                  <th className="px-4 py-3 font-bold">Rating / Notes</th>
                  <th className="px-4 py-3 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-warmbrown-500/10">
                {rides.map((r) => {
                  const isActive = ['REQUESTED', 'ACCEPTED', 'ARRIVED', 'IN_TRANSIT'].includes(r.status);
                  return (
                    <tr key={r.id || r.rideId} className="hover:bg-cream-50/70">
                      <td className="px-4 py-3.5 space-y-1">
                        <div className="font-mono font-bold text-forest-900">{r.rideId}</div>
                        <Badge variant={statusBadgeVariant(r.status)} size="sm" dot>
                          {r.status}
                        </Badge>
                        {r.createdAt && (
                          <div className="text-[10px] text-warmbrown-500">
                            {new Date(r.createdAt).toLocaleString()}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-semibold text-forest-900">{r.passengerName}</div>
                        {r.passengerPhone && (
                          <div className="text-[11px] text-warmbrown-500 font-mono">{r.passengerPhone}</div>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-semibold text-forest-900">{r.driverName || 'Unassigned'}</div>
                        <div className="text-[11px] text-warmbrown-500 font-mono">
                          {r.vehicleReg || r.vehicleType || '—'}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 max-w-xs">
                        <div className="truncate font-medium text-forest-900">
                          From: {r.pickup?.address}
                        </div>
                        <div className="truncate text-warmbrown-500">
                          To: {r.dropoff?.address}
                        </div>
                        {typeof r.distanceKm === 'number' && (
                          <div className="text-[10px] text-olive-700 font-semibold mt-0.5">
                            {r.distanceKm} km
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 max-w-xs">
                        {r.rating ? (
                          <div className="space-y-0.5">
                            <div className="inline-flex items-center gap-1 font-bold text-amber-700">
                              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                              <span>{r.rating}/5</span>
                            </div>
                            {r.review && <p className="text-[11px] text-warmbrown-500 line-clamp-2">{r.review}</p>}
                          </div>
                        ) : r.cancelReason ? (
                          <span className="text-[11px] text-cherry-700">{r.cancelReason}</span>
                        ) : (
                          <span className="text-warmbrown-500/60">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        {isActive && (
                          <button
                            type="button"
                            disabled={actionId === r.rideId}
                            onClick={() => handleCancelRide(r.rideId)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-cherry-500/10 hover:bg-cherry-500/20 text-cherry-700 font-bold transition-colors disabled:opacity-50"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Cancel</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        <div className="px-4 py-3 border-t border-warmbrown-500/10 flex items-center justify-between text-xs text-warmbrown-500">
          <span>
            Total: <strong className="text-forest-900">{total}</strong> rides
          </span>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Prev
            </Button>
            <span>
              Page {page} of {totalPages}
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default RidesPage;
