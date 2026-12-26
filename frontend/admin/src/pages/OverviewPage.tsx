import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Users,
  Truck,
  MapPin,
  Clock,
  ArrowRight,
  ShieldAlert,
  Loader2,
  RefreshCw,
  Navigation,
  Star,
  UserCheck,
  Radio,
} from 'lucide-react';
import { driverService } from '../services/driverService';
import { vehicleService } from '../services/vehicleService';
import { townService } from '../services/townService';
import { operationsService } from '../services/operationsService';
import { Driver, Vehicle, Town, AdminAnalytics } from '../types';
import Button from '../components/common/Button';
import Badge from '../components/common/Badge';

export const OverviewPage: React.FC = () => {
  const navigate = useNavigate();

  const [isLoading, setIsLoading] = useState(true);
  const [pendingDrivers, setPendingDrivers] = useState<Driver[]>([]);
  const [pendingVehicles, setPendingVehicles] = useState<Vehicle[]>([]);
  const [totalDrivers, setTotalDrivers] = useState(0);
  const [totalVehicles, setTotalVehicles] = useState(0);
  const [towns, setTowns] = useState<Town[]>([]);
  const [analytics, setAnalytics] = useState<AdminAnalytics | null>(null);

  const loadMetrics = async () => {
    setIsLoading(true);
    try {
      const [
        driversPendingRes,
        vehiclesPendingRes,
        driversAllRes,
        vehiclesAllRes,
        townsRes,
        analyticsRes,
      ] = await Promise.all([
        driverService.listDrivers({ status: 'PENDING', limit: 5 }),
        vehicleService.listVehicles({ status: 'PENDING', limit: 5 }),
        driverService.listDrivers({ limit: 1 }),
        vehicleService.listVehicles({ limit: 1 }),
        townService.listTowns(),
        operationsService.getAnalytics().catch(() => null),
      ]);

      setPendingDrivers(driversPendingRes.drivers);
      setPendingVehicles(vehiclesPendingRes.vehicles);
      setTotalDrivers(driversAllRes.total);
      setTotalVehicles(vehiclesAllRes.total);
      setTowns(townsRes);
      setAnalytics(analyticsRes);
    } catch (err) {
      console.error('Failed to load dashboard metrics:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadMetrics();
  }, []);

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-warmbrown-500/15">
        <div>
          <h1 className="font-serif text-3xl font-bold text-forest-900 tracking-tight">
            Town Transit Overview
          </h1>
          <p className="text-xs text-warmbrown-500 mt-1">
            Real-time status of driver verifications, vehicle authorizations, and corridors.
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={loadMetrics}
          isLoading={isLoading}
          icon={<RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />}
        >
          Refresh Data
        </Button>
      </div>

      {/* Live Operations & Analytics KPI Row */}
      {analytics && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div
            onClick={() => navigate('/rides')}
            className="p-5 rounded-2xl bg-white border border-warmbrown-500/15 shadow-sm hover:border-forest-900/40 hover:shadow-md transition-all cursor-pointer space-y-2 group"
          >
            <div className="flex items-center justify-between text-xs text-warmbrown-500">
              <span className="font-semibold uppercase tracking-wider">Live & Total Rides</span>
              <div className="w-8 h-8 rounded-xl bg-olive-600/15 text-olive-700 flex items-center justify-center">
                <Navigation className="w-4 h-4" />
              </div>
            </div>
            <div className="font-serif text-3xl font-bold text-forest-900">
              {analytics.rides.active}{' '}
              <span className="text-sm font-sans font-semibold text-warmbrown-500">
                active / {analytics.rides.total} total
              </span>
            </div>
            <p className="text-[11px] text-warmbrown-500 group-hover:text-forest-900 flex items-center gap-1 font-medium">
              <span>{analytics.rides.completed} completed • {analytics.rides.cancelled} cancelled</span>
              <ArrowRight className="w-3 h-3" />
            </p>
          </div>

          <div
            onClick={() => navigate('/drivers')}
            className="p-5 rounded-2xl bg-white border border-warmbrown-500/15 shadow-sm hover:border-forest-900/40 hover:shadow-md transition-all cursor-pointer space-y-2 group"
          >
            <div className="flex items-center justify-between text-xs text-warmbrown-500">
              <span className="font-semibold uppercase tracking-wider">On-Duty Fleet</span>
              <div className="w-8 h-8 rounded-xl bg-sage-500/20 text-forest-900 flex items-center justify-center">
                <Radio className="w-4 h-4" />
              </div>
            </div>
            <div className="font-serif text-3xl font-bold text-forest-900">
              {analytics.fleet.onDutyDrivers}
            </div>
            <p className="text-[11px] text-warmbrown-500 flex items-center gap-1 font-medium">
              <span>{analytics.fleet.onlineVehicles} vehicles transmitting GPS</span>
            </p>
          </div>

          <div
            onClick={() => navigate('/users')}
            className="p-5 rounded-2xl bg-white border border-warmbrown-500/15 shadow-sm hover:border-forest-900/40 hover:shadow-md transition-all cursor-pointer space-y-2 group"
          >
            <div className="flex items-center justify-between text-xs text-warmbrown-500">
              <span className="font-semibold uppercase tracking-wider">Registered Users</span>
              <div className="w-8 h-8 rounded-xl bg-forest-900/10 text-forest-900 flex items-center justify-center">
                <UserCheck className="w-4 h-4" />
              </div>
            </div>
            <div className="font-serif text-3xl font-bold text-forest-900">
              {analytics.users.total}
            </div>
            <p className="text-[11px] text-warmbrown-500 group-hover:text-forest-900 flex items-center gap-1 font-medium">
              <span>{analytics.users.passengers} passengers • {analytics.users.suspended} suspended</span>
              <ArrowRight className="w-3 h-3" />
            </p>
          </div>

          <div
            onClick={() => navigate('/reports')}
            className="p-5 rounded-2xl bg-white border border-warmbrown-500/15 shadow-sm hover:border-forest-900/40 hover:shadow-md transition-all cursor-pointer space-y-2 group"
          >
            <div className="flex items-center justify-between text-xs text-warmbrown-500">
              <span className="font-semibold uppercase tracking-wider">Safety & Ratings</span>
              <div className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-700 flex items-center justify-center">
                <Star className="w-4 h-4" />
              </div>
            </div>
            <div className="font-serif text-3xl font-bold text-forest-900">
              {analytics.rides.averageRating !== null ? `${analytics.rides.averageRating}/5` : '—'}
            </div>
            <p className="text-[11px] text-warmbrown-500 group-hover:text-forest-900 flex items-center gap-1 font-medium">
              <span>{analytics.reports.open} open reports ({analytics.reports.total} total)</span>
              <ArrowRight className="w-3 h-3" />
            </p>
          </div>
        </div>
      )}

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {/* Pending Drivers */}
        <div
          onClick={() => navigate('/drivers?status=PENDING')}
          className="p-5 rounded-2xl bg-white border border-warmbrown-500/15 shadow-sm hover:border-forest-900/40 hover:shadow-md transition-all cursor-pointer space-y-2 group"
        >
          <div className="flex items-center justify-between text-xs text-warmbrown-500">
            <span className="font-semibold uppercase tracking-wider">Pending Drivers</span>
            <div className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-700 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="font-serif text-3xl font-bold text-forest-900">
            {pendingDrivers.length}
          </div>
          <p className="text-[11px] text-warmbrown-500 group-hover:text-forest-900 flex items-center gap-1 font-medium transition-colors">
            <span>Review applications</span>
            <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
          </p>
        </div>

        {/* Pending Vehicles */}
        <div
          onClick={() => navigate('/vehicles?status=PENDING')}
          className="p-5 rounded-2xl bg-white border border-warmbrown-500/15 shadow-sm hover:border-forest-900/40 hover:shadow-md transition-all cursor-pointer space-y-2 group"
        >
          <div className="flex items-center justify-between text-xs text-warmbrown-500">
            <span className="font-semibold uppercase tracking-wider">Pending Vehicles</span>
            <div className="w-8 h-8 rounded-xl bg-cherry-500/15 text-cherry-700 flex items-center justify-center">
              <Truck className="w-4 h-4" />
            </div>
          </div>
          <div className="font-serif text-3xl font-bold text-forest-900">
            {pendingVehicles.length}
          </div>
          <p className="text-[11px] text-warmbrown-500 group-hover:text-forest-900 flex items-center gap-1 font-medium transition-colors">
            <span>{totalVehicles} total • Inspect registrations</span>
            <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
          </p>
        </div>

        {/* Total Drivers */}
        <div
          onClick={() => navigate('/drivers')}
          className="p-5 rounded-2xl bg-white border border-warmbrown-500/15 shadow-sm hover:border-forest-900/40 hover:shadow-md transition-all cursor-pointer space-y-2 group"
        >
          <div className="flex items-center justify-between text-xs text-warmbrown-500">
            <span className="font-semibold uppercase tracking-wider">Total Drivers</span>
            <div className="w-8 h-8 rounded-xl bg-forest-900/10 text-forest-900 flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="font-serif text-3xl font-bold text-forest-900">
            {totalDrivers}
          </div>
          <p className="text-[11px] text-warmbrown-500 group-hover:text-forest-900 flex items-center gap-1 font-medium transition-colors">
            <span>All profiles</span>
            <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
          </p>
        </div>

        {/* Operational Towns */}
        <div
          onClick={() => navigate('/towns')}
          className="p-5 rounded-2xl bg-white border border-warmbrown-500/15 shadow-sm hover:border-forest-900/40 hover:shadow-md transition-all cursor-pointer space-y-2 group"
        >
          <div className="flex items-center justify-between text-xs text-warmbrown-500">
            <span className="font-semibold uppercase tracking-wider">Active Towns</span>
            <div className="w-8 h-8 rounded-xl bg-olive-600/15 text-olive-700 flex items-center justify-center">
              <MapPin className="w-4 h-4" />
            </div>
          </div>
          <div className="font-serif text-3xl font-bold text-forest-900">
            {towns.length}
          </div>
          <p className="text-[11px] text-warmbrown-500 group-hover:text-forest-900 flex items-center gap-1 font-medium transition-colors">
            <span>Manage corridors</span>
            <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
          </p>
        </div>
      </div>

      {/* Review Queues Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Pending Driver Review Queue */}
        <div className="bg-white rounded-2xl border border-warmbrown-500/15 shadow-sm p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-warmbrown-500/10">
            <div>
              <h2 className="font-serif text-lg font-bold text-forest-900">
                Driver Applications Needing Review
              </h2>
              <p className="text-xs text-warmbrown-500">Awaiting identity and license verification</p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate('/drivers?status=PENDING')}
              className="text-xs"
            >
              View All
            </Button>
          </div>

          {isLoading ? (
            <div className="py-8 text-center text-xs text-warmbrown-500">
              <Loader2 className="w-5 h-5 mx-auto animate-spin mb-2" />
              Loading drivers...
            </div>
          ) : pendingDrivers.length === 0 ? (
            <div className="py-8 text-center space-y-1">
              <p className="text-xs font-semibold text-forest-900">All caught up!</p>
              <p className="text-[11px] text-warmbrown-500">No pending driver applications at this time.</p>
            </div>
          ) : (
            <div className="divide-y divide-warmbrown-500/10">
              {pendingDrivers.map((driver) => (
                <div
                  key={driver.id}
                  className="py-3 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-0.5">
                    <p className="font-bold text-forest-900">
                      {driver.user?.name || 'Driver Application'}
                    </p>
                    <p className="text-[11px] text-warmbrown-500 font-mono">
                      {driver.user?.phoneNumber || 'No phone'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="amber" size="sm" dot>
                      Pending
                    </Badge>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => navigate('/drivers?status=PENDING')}
                      className="text-xs"
                    >
                      Review
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Pending Vehicles Queue */}
        <div className="bg-white rounded-2xl border border-warmbrown-500/15 shadow-sm p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-warmbrown-500/10">
            <div>
              <h2 className="font-serif text-lg font-bold text-forest-900">
                Vehicle Authorizations Needing Review
              </h2>
              <p className="text-xs text-warmbrown-500">Awaiting registration and permit verification</p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate('/vehicles?status=PENDING')}
              className="text-xs"
            >
              View All
            </Button>
          </div>

          {isLoading ? (
            <div className="py-8 text-center text-xs text-warmbrown-500">
              <Loader2 className="w-5 h-5 mx-auto animate-spin mb-2" />
              Loading vehicles...
            </div>
          ) : pendingVehicles.length === 0 ? (
            <div className="py-8 text-center space-y-1">
              <p className="text-xs font-semibold text-forest-900">All clear!</p>
              <p className="text-[11px] text-warmbrown-500">No pending vehicle authorizations right now.</p>
            </div>
          ) : (
            <div className="divide-y divide-warmbrown-500/10">
              {pendingVehicles.map((vehicle) => (
                <div
                  key={vehicle.id}
                  className="py-3 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-0.5">
                    <p className="font-bold text-forest-900 font-mono">
                      {vehicle.registrationNumber}
                    </p>
                    <p className="text-[11px] text-warmbrown-500 capitalize">
                      {vehicle.vehicleType.toLowerCase().replace('_', ' ')} • Capacity: {vehicle.capacity || 3}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="amber" size="sm" dot>
                      Pending
                    </Badge>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => navigate('/vehicles?status=PENDING')}
                      className="text-xs"
                    >
                      Review
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Security Banner */}
      <div className="p-4 rounded-2xl bg-forest-950 text-cream-100 flex items-start gap-3 text-xs border border-forest-900">
        <ShieldAlert className="w-5 h-5 text-sage-400 shrink-0 mt-0.5" />
        <div className="space-y-0.5 leading-relaxed">
          <p className="font-bold text-cream-50">Authorized Administrator Role Confirmed</p>
          <p className="text-cream-200/70 text-[11px]">
            Every verification action is audited and permanently recorded with your admin ID.
            Verifying a driver transitions their user account to DRIVER and grants live GPS telemetry ingestion permissions.
          </p>
        </div>
      </div>
    </div>
  );
};

export default OverviewPage;
